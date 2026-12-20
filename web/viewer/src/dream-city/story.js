// Dream Lake City — story mode (LIVE module): Bal Krishna, Balram and a calf in the kadamba grove, plus the
// city-wide painterly atmosphere (warm grade, cloud blooms, fireflies, petals). Everything is built up front, hidden
// while story mode is off (zero draw calls) and faded by state.storyBlend. See ./index.js for the module contract.
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';
import { mulberry32 } from '../util.js';
import { rgb, sstep, lerp, clamp01, drift, Spring } from './story-sculpt.js';
import { createFigureMaterial, buildChild, buildCalf, buildProps } from './story-figures.js';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _a = new THREE.Vector3();
const _ex = new THREE.Vector3();
const _ey = new THREE.Vector3();
const _ez = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _E = new THREE.Vector3();
const _t1 = new THREE.Vector3();
const _t2 = new THREE.Vector3();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _c = new THREE.Color();

const KRISHNA = {
  k: 1.0, girth: 1.0, headScale: 1.0, seed: 11, curly: true, diadem: true, feather: true, flute: true, garland: true, uttariya: 'L', pelvisShift: 0.012, pleatLean: 0.012,
  skin: { base: rgb('#7c9fd0'), shade: rgb('#5c7cb4'), light: rgb('#a3c0e6'), blush: rgb('#b094c6') },
  dhoti: { base: rgb('#ecb62e'), shade: rgb('#c4851a'), light: rgb('#f8d867'), border: rgb('#a83a2c') },
  sash: { base: rgb('#c9544c'), shade: rgb('#993a38'), light: rgb('#e07c6c') },
  hair: { base: rgb('#1b1c30'), light: rgb('#3a4068') },
  lip: rgb('#74406a'), tilak: { main: rgb('#f3d680'), dot: rgb('#c8343a') },
  legs: {
    L: { hip: [0.066, 0.557, 0], knee: [0.052, 0.305, 0.006], ankle: [0.030, 0.058, -0.008], footDir: [0.20, 0, 1] },
    R: { hip: [-0.058, 0.550, 0.004], knee: [-0.016, 0.335, 0.098], ankle: [0.094, 0.128, 0.074], footDir: [0.35, -0.80, 0.48], footUp: [0, 0.3, 1], hem: 0.70, kneeBulge: [-0.004, 0, 0.008] },
  },
};
const BALRAM = {
  k: 1.135, girth: 1.07, headScale: 0.965, seed: 23, curly: false, diadem: true, garland: true, garlandLow: 0.50, uttariya: 'R',
  skin: { base: rgb('#f0cfb2'), shade: rgb('#d6a685'), light: rgb('#fae3cd'), blush: rgb('#e89c8c') },
  dhoti: { base: rgb('#3d68b8'), shade: rgb('#27478c'), light: rgb('#6a92d8'), border: rgb('#1f3570') },
  sash: { base: rgb('#ecc766'), shade: rgb('#c99a3c'), light: rgb('#f7e09a') },
  hair: { base: rgb('#221c1e'), light: rgb('#4a3d3a'), volume: 0.002 },
  lip: rgb('#b0605e'), ink: rgb('#2a1f1c'), tilak: { main: rgb('#e8c46a'), dot: rgb('#c8343a') }, jewel: rgb('#2f6fb6'),
  legs: {
    L: { hip: [0.064, 0.555, 0], knee: [0.066, 0.302, 0.006], ankle: [0.070, 0.058, -0.006], footDir: [0.22, 0, 1] },
    R: { hip: [-0.064, 0.555, 0], knee: [-0.074, 0.303, 0.030], ankle: [-0.092, 0.058, 0.026], footDir: [-0.34, 0, 1] },
  },
};

// Story look: deltas blended onto the grade's own values by storyBlend (tunable at runtime through module.look).
const LOOK = {
  warmth: 0.30, saturation: 0.11, lift: 0.016, contrast: -0.045, exposure: 0.035, vignette: 0.05, punch: -0.04, bloom: 0.10,
  fogMix: 0.5, fogDensity: 0.4, fogDay: '#f3d3a0', fogNight: '#34365e',
};

function makeTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildStory(ctx) {
  const { lc, viewer, spec, sampler, city } = ctx;
  const st0 = spec.dream?.vrindavan?.story || {};
  const group = new THREE.Group();
  group.name = 'dream-story';
  const disposables = [];
  const rnd = mulberry32(0x57a1);
  let enabled = false;
  let blend = 0;
  let prewarm = false;

  // ---- tableau ------------------------------------------------------------------------------------------------------
  // Krishna stands at his spec position facing the postcard camera (yaw in the walker convention). The spec spots for
  // Balram and the calf are 2.5 m apart and line up behind Krishna from that camera, so they are composed around him:
  // Balram a step to his left, the calf close under Balram's hand.
  const kp = st0.krishna?.pos || [169.3, 104.8];
  const kyaw = st0.krishna?.yaw ?? 2.6;
  const kf = [-Math.sin(kyaw), Math.cos(kyaw)], kl = [-kf[1], kf[0]];
  const bp = [kp[0] + kl[0] * 1.78 - kf[0] * 0.12, kp[1] + kl[1] * 1.78 - kf[1] * 0.12];
  const bfl = Math.hypot(kp[0] - bp[0], kp[1] - bp[1]);
  const bfDir = [(kp[0] - bp[0]) / bfl + kf[0] * 0.45, (kp[1] - bp[1]) / bfl + kf[1] * 0.45]; // facing Krishna, opened towards the viewer
  const bn = Math.hypot(bfDir[0], bfDir[1]);
  const bf = [bfDir[0] / bn, bfDir[1] / bn], bl = [-bf[1], bf[0]];
  const cp = [bp[0] - bl[0] * 0.43 + bf[0] * 0.10, bp[1] - bl[1] * 0.43 + bf[1] * 0.10];
  const pot = st0.butterPot || [kp[0] + kl[0] * 0.9 + kf[0] * 0.4, kp[1] + kl[1] * 0.9 + kf[1] * 0.4];
  const stage = st0.stage || [(kp[0] + bp[0]) / 2, (kp[1] + bp[1]) / 2];
  const gz = (p) => sampler.landHeight(p[0], p[1]) + 0.012;
  const rotY = (f) => Math.atan2(f[0], -f[1]); // character +Z -> plan direction f
  const anchors = { krishna: [kp[0], kp[1], gz(kp)], balram: [bp[0], bp[1], gz(bp)], calf: [cp[0], cp[1], gz(cp)], stage: [stage[0], stage[1], gz(stage)] };

  const fig = createFigureMaterial();
  disposables.push(fig.material);
  const figures = new THREE.Group();
  figures.name = 'dream-story-figures';
  figures.visible = false;
  group.add(figures);
  const place = (obj, p, f) => { obj.position.copy(s2t(p[0], p[1], gz(p))); obj.rotation.y = rotY(f); figures.add(obj); };
  const K = buildChild(KRISHNA, fig.material);
  const Bm = buildChild(BALRAM, fig.material);
  const C = buildCalf(fig.material);
  const props = buildProps(fig.material);
  const kRoot = new THREE.Group(), bRoot = new THREE.Group(), cRoot = new THREE.Group();
  kRoot.add(K.mesh); bRoot.add(Bm.mesh); cRoot.add(C.mesh);
  place(kRoot, kp, kf); place(bRoot, bp, bf); place(cRoot, cp, bf);
  props.mesh.position.copy(s2t(pot[0], pot[1], gz(pot)));
  figures.add(props.mesh);
  disposables.push(K.geometry, Bm.geometry, C.geometry, props.geometry);
  const castMeshes = [K.mesh, Bm.mesh, C.mesh, props.mesh];
  const stageScene = s2t(stage[0], stage[1], gz(stage) + 0.75);

  // aureole: a faint warm glow behind the brothers
  const glowTex = makeTexture(128, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,236,190,0.85)'); gr.addColorStop(0.35, 'rgba(255,214,140,0.34)'); gr.addColorStop(0.7, 'rgba(255,196,110,0.08)'); gr.addColorStop(1, 'rgba(255,190,100,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
  const glowMat = new THREE.SpriteMaterial({ map: glowTex, color: '#ffe2a8', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const glow = new THREE.Sprite(glowMat);
  glow.scale.set(3.4, 3.0, 1);
  glow.renderOrder = 3;
  figures.add(glow);
  disposables.push(glowTex, glowMat);
  const lightDef = { pos: s2t(stage[0] - kf[0] * 0.2, stage[1] - kf[1] * 0.2, gz(stage) + 1.7), color: 0xffcf8a, distance: 9, decay: 1.6, intensity: 0, priority: 2.2 };

  // ---- animation ------------------------------------------------------------------------------------------------------
  const kS = { play: 1, playT: 1, timer: 9, flourish: 0, gar: new Spring(1.1, 0.35), tail: new Spring(0.9, 0.3), fea: new Spring(2.0, 0.3), lastLean: 0 };
  const handQ = (out, right) => {
    // hand frame from the flute frame (ex = towards the mouth end, ey = up, ez = ex x ey)
    if (right) { _t1.copy(_ey).negate(); _t2.copy(_ez).negate(); _m.makeBasis(_t1, _t2, _ex); } else { _t2.copy(_ey).negate(); _m.makeBasis(_ez, _t2, _ex); }
    return out.setFromRotationMatrix(_m);
  };
  const eyes = (rig, e) => {
    // e = 1 serene closed lids, e = -1 smiling eyes; the two strokes swap through a flat line
    const a = Math.max(0.03, e), b = Math.max(0.03, -e);
    rig.eyeAL.bone.scale.set(e > 0 ? 1 : 0.001, a, 1); rig.eyeAR.bone.scale.copy(rig.eyeAL.bone.scale);
    rig.eyeBL.bone.scale.set(e > 0 ? 0.001 : 1, b, 1); rig.eyeBR.bone.scale.copy(rig.eyeBL.bone.scale);
  };
  const spineFK = (rig) => { rig.calc(rig.hips); rig.calc(rig.spine); rig.calc(rig.chest); rig.calc(rig.neck); rig.calc(rig.head); };
  const arm = (rig, side, k, wrist, q, pole, curlA, curlB) => {
    const ua = rig['uarm' + side], fa = rig['farm' + side], hd = rig['hand' + side];
    rig.ik(ua, fa, hd, wrist, pole, 1);
    rig.setWorldQuat(hd, q);
    rig['finA' + side].bone.rotation.z = (side === 'L' ? -1 : 1) * curlA;
    rig['finB' + side].bone.rotation.z = (side === 'L' ? -1 : 1) * curlB;
  };

  function animateKrishna(dt, t) {
    const rig = K.rig, k = K.k;
    kS.timer -= dt;
    if (kS.timer <= 0) { kS.playT = kS.playT > 0.5 ? 0 : 1; kS.timer = kS.playT ? 17 + 9 * (0.5 + 0.5 * drift(t, 4)) : 6.5 + 2.5 * (0.5 + 0.5 * drift(t, 5)); }
    if (kS.flourish > 0) { kS.flourish -= dt; kS.playT = 1; kS.timer = Math.max(kS.timer, 4); }
    kS.play += (kS.playT - kS.play) * Math.min(1, dt * 1.5);
    const p = sstep(0, 1, kS.play), r = 1 - p;
    const fl = kS.flourish > 0 ? 1.6 : 1;
    const breath = Math.sin(t * 1.25) * 0.5 + 0.5;
    const sway = Math.sin(t * 0.62 + drift(t, 1) * 0.8) * fl;
    const sway2 = drift(t * 0.7, 2);
    // whole-body balance about the standing foot, then the three bends of the tribhanga
    kRoot.rotation.z = (sway * 0.010 + sway2 * 0.006);
    kRoot.rotation.x = drift(t * 0.5, 3) * 0.006;
    rig.spine.bone.rotation.set(0.02 + breath * 0.006, r * 0.14 + sway2 * 0.03, 0.085 + sway * 0.022 * p);
    rig.chest.bone.rotation.set(-0.03 - breath * 0.012, r * 0.12 + sway * 0.02 * p, 0.045 + sway * 0.014);
    rig.chest.bone.scale.setScalar(1 + breath * 0.012);
    rig.neck.bone.rotation.set(0.04, r * 0.20, -0.06);
    rig.head.bone.rotation.set(lerp(0.02, 0.10, p) + drift(t * 0.9, 6) * 0.025 + Math.sin(t * 1.24) * 0.012 * p * fl, r * 0.30 - p * 0.10 + drift(t * 0.6, 7) * 0.05, -0.115 * p - 0.03 * r + sway * 0.02);
    spineFK(rig);
    // flute frame at the lips
    const head = rig.head;
    _a.set(-0.965, -0.17 + sway * 0.02, 0.20).normalize().applyQuaternion(head.wq);
    _ex.copy(_a).negate();
    _ey.set(0, 1, 0).applyQuaternion(head.wq); _ey.addScaledVector(_ex, -_ey.dot(_ex)).normalize();
    _ez.crossVectors(_ex, _ey);
    const lips = _v.set(K.lm.lips[0] - rig.head.bind.x, K.lm.lips[1] - rig.head.bind.y, K.lm.lips[2] - rig.head.bind.z).applyQuaternion(head.wq).add(head.wp);
    const E = _E.copy(lips).addScaledVector(_ez, 0.013 * k).addScaledVector(_ey, -0.004 * k);
    // right hand: grip 0.212 along the flute from the blow hole
    handQ(_qA, true);
    const wristR = _pole.copy(E).addScaledVector(_a, 0.212 * k);
    _v.set(0.019 * k, -0.060 * k, 0).applyQuaternion(_qA); wristR.sub(_v);
    // rest pose of the right hand: flute lowered across the body
    _t1.set(0.8, -0.3, -0.25).normalize(); _t2.set(0.30, 0.82, 0.48).normalize(); _w.crossVectors(_t1, _t2).normalize(); _t1.crossVectors(_t2, _w); _w.negate();
    _m.makeBasis(_t1, _w, _t2); _qB.setFromRotationMatrix(_m);
    _v.set(-0.140 * k, 0.630 * k, 0.115 * k);
    wristR.lerp(_v, r); wristR.z += Math.sin(p * Math.PI) * 0.05 * k;
    _qA.slerp(_qB, r);
    const lift = Math.sin(t * 3.1) * Math.sin(t * 1.3);
    _v.set(-0.5, -0.75, -0.42);
    arm(rig, 'R', k, wristR, _qA, _v, 0.15 + p * (0.55 - 0.30 * Math.max(0, lift)), 0.12 + p * (0.60 - 0.30 * Math.max(0, -lift)));
    // left hand on the flute nearer the lips, or relaxed at the side
    rig.calc(rig.flute);
    handQ(_qA, false);
    const wristL = _pole.copy(E).addScaledVector(_a, 0.098 * k);
    _v.set(-0.019 * k, -0.060 * k, 0).applyQuaternion(_qA); wristL.sub(_v);
    _e.set(0.25, 0.3, 0.22); _qB.setFromEuler(_e);
    _v.set(0.165 * k, 0.560 * k, 0.050 * k);
    wristL.lerp(_v, r); wristL.z += Math.sin(p * Math.PI) * 0.04 * k;
    _qA.slerp(_qB, r);
    const lift2 = Math.sin(t * 2.3 + 1.1) * Math.sin(t * 0.9);
    _v.set(0.62, -0.72, -0.3);
    arm(rig, 'L', k, wristL, _qA, _v, 0.12 + p * (1.05 - 0.35 * Math.max(0, lift2)), 0.14 + p * (1.10 - 0.35 * Math.max(0, -lift2)));
    // face
    eyes(rig, lerp(-1, 1, sstep(0.25, 0.75, kS.play)));
    rig.mouth.bone.scale.set(lerp(1.15, 0.85, p), lerp(1.2, 0.8, p), 1);
    rig.brows.bone.position.y = rig.brows.rest.y + r * 0.0022 * k;
    // secondary motion: garland, pleats, sash ends and the feather lag behind the body
    const lean = kRoot.rotation.z + rig.spine.bone.rotation.z + rig.chest.bone.rotation.z;
    const g = kS.gar.step(-lean * 0.85, dt), wind = drift(t * 1.3, 9) * 0.03;
    rig.garland.bone.rotation.set(0.03 * breath, 0, g * 0.5 + wind * 0.4);
    rig.garland2.bone.rotation.set(-0.02, 0, g * 0.5 + wind);
    const tl = kS.tail.step(-lean * 0.6 + wind * 2, dt);
    rig.pleat.bone.rotation.set(wind * 0.5, 0, tl * 0.25);
    rig.sashTail.bone.rotation.set(0.04 + wind, 0, tl * 0.6 + 0.05);
    rig.uttTail.bone.rotation.set(-0.06 - wind * 1.5, 0, -lean * 0.7 + tl * 0.3);
    const fe = kS.fea.step(rig.head.bone.rotation.z * -0.6 + wind * 2.5, dt);
    rig.feather.bone.rotation.set(wind * 1.2, 0, fe);
  }

  const bS = { gar: new Spring(1.0, 0.35), stroke: 0 };
  const calfBack = new THREE.Vector3();
  function animateBalram(dt, t) {
    const rig = Bm.rig, k = Bm.k;
    const breath = Math.sin(t * 1.1 + 1) * 0.5 + 0.5;
    const nod = Math.sin(t * 1.24) * 0.5 + 0.5; // keeps time with the flute
    const listen = sstep(0.2, 0.8, kS.play);
    const sway = drift(t * 0.55, 21);
    bRoot.rotation.z = sway * 0.008;
    rig.spine.bone.rotation.set(0.02 + breath * 0.006, 0.04 + sway * 0.03, -0.045 + sway * 0.012);
    rig.chest.bone.rotation.set(-0.02 - breath * 0.012, 0.05, -0.03);
    rig.chest.bone.scale.setScalar(1 + breath * 0.011);
    rig.neck.bone.rotation.set(0.03, 0.10, 0.03);
    rig.head.bone.rotation.set(0.03 + nod * 0.05 * listen + drift(t * 0.8, 22) * 0.02, 0.16 + drift(t * 0.45, 23) * 0.10 - (1 - listen) * 0.12, 0.06 + drift(t * 0.5, 24) * 0.03);
    spineFK(rig);
    // right hand rests on the calf and strokes it now and then
    const s = sstep(0.55, 0.95, drift(t * 0.33, 25)) * Math.sin(t * 1.7);
    _pole.copy(calfBack).addScaledVector(_ez.set(0, 0, 1), s * 0.05 * k);
    _t1.set(0.12, -0.99, 0.05).normalize(); _t2.set(0.99, 0.12, -0.10 + s * 0.1).normalize(); _ez.crossVectors(_t1, _t2).normalize(); _t2.crossVectors(_ez, _t1); _m.makeBasis(_t1, _t2, _ez); _qA.setFromRotationMatrix(_m);
    _v.set(-0.5, -0.5, -0.7);
    arm(rig, 'R', k, _pole, _qA, _v, 0.05, 0.08);
    _pole.set(0.172 * k, 0.545 * k + breath * 0.002, 0.035 * k + sway * 0.006);
    _e.set(0.12, 0.25, 0.14); _qA.setFromEuler(_e);
    _v.set(0.5, -0.6, -0.62);
    arm(rig, 'L', k, _pole, _qA, _v, 0.14, 0.18);
    eyes(rig, lerp(-1, 0.9, sstep(0.3, 0.7, 0.5 + 0.5 * drift(t * 0.21, 26)) * listen));
    rig.mouth.bone.scale.set(1.05 + 0.08 * (1 - listen), 1.05 + 0.12 * (1 - listen), 1);
    const g = bS.gar.step(-(bRoot.rotation.z + rig.spine.bone.rotation.z), dt), wind = drift(t * 1.2, 27) * 0.03;
    rig.garland.bone.rotation.set(0.02 * breath, 0, g * 0.5 + wind * 0.4);
    rig.garland2.bone.rotation.set(0, 0, g * 0.5 + wind);
    rig.pleat.bone.rotation.set(wind * 0.5, 0, g * 0.2);
    rig.sashTail.bone.rotation.set(0.04 + wind, 0, g * 0.5);
    rig.uttTail.bone.rotation.set(-0.05 - wind * 1.5, 0, g * 0.5);
  }

  function animateCalf(dt, t) {
    const rig = C.rig;
    const look = drift(t * 0.37, 31), dip = sstep(0.5, 0.95, drift(t * 0.19, 32));
    rig.body.bone.rotation.set(Math.sin(t * 1.5) * 0.004, 0, drift(t * 0.4, 33) * 0.012);
    rig.neck.bone.rotation.set(0.14 + 0.10 * dip + drift(t * 0.5, 34) * 0.04, 0.10 + look * 0.16, look * 0.05);
    rig.head.bone.rotation.set(0.22 + 0.12 * dip + drift(t * 0.7, 35) * 0.05, 0.10 + look * 0.14, drift(t * 0.6, 36) * 0.10);
    const fl = Math.pow(Math.max(0, Math.sin(t * 0.83 + drift(t, 37) * 2)), 24), fr = Math.pow(Math.max(0, Math.sin(t * 0.67 + 2 + drift(t, 38) * 2)), 24);
    rig.earL.bone.rotation.set(0, -0.15 + fl * 0.5, -0.12 - fl * 0.45 + drift(t * 0.9, 39) * 0.06);
    rig.earR.bone.rotation.set(0, 0.15 - fr * 0.5, 0.12 + fr * 0.45 - drift(t * 0.8, 40) * 0.06);
    const sw = Math.sin(t * 2.1) * (0.25 + 0.75 * sstep(0.1, 0.8, drift(t * 0.3, 41)));
    rig.tail1.bone.rotation.set(0.05, 0, sw * 0.30);
    rig.tail2.bone.rotation.set(-0.05, 0, Math.sin(t * 2.1 - 0.9) * 0.45 * Math.abs(sw) + sw * 0.2);
  }
  {
    // where Balram's palm rests: on the calf's back, expressed in Balram's character space
    const rel = [cp[0] - bp[0], cp[1] - bp[1]];
    calfBack.set(rel[0] * bl[0] + rel[1] * bl[1] + 0.03, 0.795, rel[0] * bf[0] + rel[1] * bf[1] - 0.04);
  }
  eyes(Bm.rig, -1);
  animateKrishna(0.016, 0); animateBalram(0.016, 0); animateCalf(0.016, 0);

  // ---- atmosphere: particles and cloud blooms --------------------------------------------------------------------------
  const atmo = new THREE.Group();
  atmo.name = 'dream-story-atmosphere';
  atmo.visible = false;
  group.add(atmo);
  const uTime = { value: 0 }, uFocus = { value: new THREE.Vector3() }, uWind = { value: new THREE.Vector2(0.84, 0.54) };
  const particleVert = /* glsl */`
    attribute vec4 aSeed;
    uniform float uTime; uniform vec3 uFocus; uniform vec3 uBox; uniform vec2 uWind; uniform float uSize; uniform float uFall; uniform float uPx;
    varying vec4 vSeed; varying float vFade;
    void main() {
      vSeed = aSeed;
      float t = uTime;
      vec3 p = position * uBox;
      p.xz += uWind * t * (0.25 + aSeed.x * 0.35) * uFall + vec2(sin(t * (0.3 + aSeed.y * 0.4) + aSeed.z * 6.28), cos(t * (0.27 + aSeed.x * 0.4) + aSeed.w * 6.28)) * (0.6 + aSeed.w);
      p.y += -t * uFall * (0.28 + aSeed.y * 0.3) + sin(t * (0.5 + aSeed.z * 0.6) + aSeed.x * 6.28) * 0.35;
      p = mod(p - uFocus, uBox) - 0.5 * uBox;                    // wrap-around volume that travels with the focus
      vec3 e = abs(p) / (0.5 * uBox);
      vFade = (1.0 - smoothstep(0.75, 1.0, max(e.x, e.z))) * (1.0 - smoothstep(0.8, 1.0, e.y));
      vec4 mv = viewMatrix * vec4(p + uFocus, 1.0);
      gl_Position = projectionMatrix * mv;
      vFade *= smoothstep(1.2, 3.5, -mv.z);                       // never a big blurred disc in front of the lens
      gl_PointSize = min(uSize * (0.6 + aSeed.w * 0.8) * uPx / max(0.5, -mv.z), 22.0);
    }`;
  const mkPoints = (count, box, frag, { size, fall, blending }) => {
    const pos = new Float32Array(count * 3), seed = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { pos[i * 3] = rnd(); pos[i * 3 + 1] = rnd(); pos[i * 3 + 2] = rnd(); for (let j = 0; j < 4; j++) seed[i * 4 + j] = rnd(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime, uFocus, uWind, uBox: { value: new THREE.Vector3(...box) }, uSize: { value: size }, uFall: { value: fall }, uPx: { value: 800 }, uOpacity: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uBurst: { value: 0 } },
      vertexShader: particleVert, fragmentShader: frag, transparent: true, depthWrite: false, blending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 4;
    atmo.add(pts);
    disposables.push(geo, mat);
    return pts;
  };
  const petals = mkPoints(420, [46, 13, 46], /* glsl */`
    uniform float uTime; uniform float uOpacity; uniform vec3 uTint; varying vec4 vSeed; varying float vFade;
    void main() {
      float a = uTime * (0.8 + vSeed.x * 1.4) + vSeed.z * 6.28;
      vec2 q = gl_PointCoord - 0.5;
      q = mat2(cos(a), -sin(a), sin(a), cos(a)) * q;
      q.y /= 0.38 + 0.5 * abs(sin(uTime * (0.9 + vSeed.y) + vSeed.w * 6.28));   // flutter: the petal turns edge-on
      float d = length(q * vec2(1.0, 1.0)) * 2.0;
      float al = (1.0 - smoothstep(0.72, 1.0, d)) * vFade * uOpacity;
      if (al < 0.01) discard;
      vec3 c = vSeed.y < 0.42 ? vec3(0.98, 0.94, 0.84) : (vSeed.y < 0.74 ? vec3(0.95, 0.56, 0.68) : vec3(0.97, 0.62, 0.12));
      c *= (0.78 + 0.22 * (1.0 - d)) * uTint;
      gl_FragColor = vec4(c, al * 0.92);
    }`, { size: 0.15, fall: 1, blending: THREE.NormalBlending });
  const fireflies = mkPoints(260, [40, 5, 40], /* glsl */`
    uniform float uTime; uniform float uOpacity; uniform float uBurst; varying vec4 vSeed; varying float vFade;
    void main() {
      float d = length(gl_PointCoord - 0.5) * 2.0;
      float blink = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * (0.7 + vSeed.x * 1.6) + vSeed.y * 6.28), 3.0);
      float al = (exp(-d * d * 5.0) - 0.007) * vFade * uOpacity * mix(blink, 1.0, uBurst);
      if (al < 0.004) discard;
      gl_FragColor = vec4(vec3(1.0, 0.86, 0.42) * (1.6 + 2.2 * exp(-d * d * 30.0)) * al, al);
    }`, { size: 0.16, fall: 0.06, blending: THREE.AdditiveBlending });
  const uFocusFly = { value: new THREE.Vector3() };
  fireflies.material.uniforms.uFocus = uFocusFly;

  // cloud blooms: hand-shaped cumulus impostors on a far ring that travels with the camera
  const cloudTex = makeTexture(256, (g, s) => {
    const r2 = mulberry32(0xc10d);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < 46; i++) {
        const u = r2(), x = s * (0.14 + 0.72 * u), top = Math.sin(u * Math.PI) ** 0.7;
        const y = s * (0.70 - top * 0.36 * r2()), rr = s * (0.07 + 0.11 * r2() * (0.4 + top));
        const gr = g.createRadialGradient(x, y - rr * 0.25 * pass, 0, x, y, rr);
        if (pass === 0) { gr.addColorStop(0, 'rgba(206,196,214,0.55)'); gr.addColorStop(0.6, 'rgba(206,196,214,0.26)'); gr.addColorStop(1, 'rgba(206,196,214,0)'); }
        else { gr.addColorStop(0, 'rgba(255,252,244,0.60)'); gr.addColorStop(0.5, 'rgba(255,250,240,0.22)'); gr.addColorStop(1, 'rgba(255,250,240,0)'); }
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, rr, 0, 6.2832); g.fill();
      }
    }
    const fade = g.createLinearGradient(0, s * 0.62, 0, s * 0.84);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = fade; g.fillRect(0, 0, s, s);
  });
  const CLOUDS = 9;
  const cloudGeo = new THREE.PlaneGeometry(1, 1);
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, CLOUDS);
  clouds.frustumCulled = false;
  clouds.renderOrder = -1;
  const cloudDefs = [];
  for (let i = 0; i < CLOUDS; i++) cloudDefs.push({ az: (i / CLOUDS) * Math.PI * 2 + rnd() * 0.4, el: 0.20 + rnd() * 0.24, w: 520 + rnd() * 380, flip: rnd() > 0.5 ? -1 : 1, sp: 0.6 + rnd() * 0.8 });
  atmo.add(clouds);
  disposables.push(cloudTex, cloudGeo, cloudMat);
  const dummy = new THREE.Object3D();

  // ---- painterly grade: blend onto uniforms that already exist, restore them exactly ------------------------------------
  const look = { ...LOOK };
  const fogDay = new THREE.Color(look.fogDay), fogNight = new THREE.Color(look.fogNight);
  const slots = {}; // name -> { base, wrote }
  const drive = (name, get, set, fn, b) => {
    const cur = get();
    if (cur === undefined || cur === null || Number.isNaN(cur)) return;
    const s = slots[name] || (slots[name] = { base: cur, wrote: cur, get, set });
    if (cur !== s.wrote) s.base = cur; // someone (applyGrade / updateLighting) re-wrote it: that is the new base
    s.wrote = b > 0 ? fn(s.base, b) : s.base;
    if (s.wrote !== cur) set(s.wrote);
  };
  const fogSlot = { base: new THREE.Color(), wrote: new THREE.Color(-1, -1, -1), has: false };
  let nightK = 0;
  function applyGrade(b) {
    const ge = viewer.gradeEffect?.uniforms;
    if (ge) {
      const u = (n) => ge.get(n);
      const num = (n, fn) => { const un = u(n); if (un) drive(n, () => un.value, (v) => { un.value = v; }, fn, b); };
      num('warmth', (x, k) => x + look.warmth * k * (1 - 0.45 * nightK));
      num('saturation', (x, k) => x * (1 + look.saturation * k));
      num('lift', (x, k) => x + look.lift * k);
      num('contrast', (x, k) => x * (1 + look.contrast * k));
      num('exposure', (x, k) => x * (1 + look.exposure * k));
      num('vignette', (x, k) => x + look.vignette * k);
      num('punch', (x, k) => x + look.punch * k);
    }
    const bloom = viewer.bloom;
    if (bloom) drive('bloom', () => bloom.intensity, (v) => { bloom.intensity = v; }, (x, k) => x + look.bloom * k, b);
    const fog = viewer.env?.fog;
    if (fog) {
      drive('fogDensity', () => fog.density, (v) => { fog.density = v; }, (x, k) => x * (1 + look.fogDensity * k), b);
      if (!fogSlot.has || !fog.color.equals(fogSlot.wrote)) { fogSlot.base.copy(fog.color); fogSlot.has = true; }
      _c.copy(fogDay).lerp(fogNight, nightK).multiplyScalar(lerp(1, 0.45, nightK));
      fogSlot.wrote.copy(fogSlot.base);
      if (b > 0) fogSlot.wrote.lerp(_c, look.fogMix * b);
      fog.color.copy(fogSlot.wrote);
    }
  }

  // ---- per-frame ---------------------------------------------------------------------------------------------------------
  let lastPoolBlend = 0;
  let burst = 0;
  let animT = 0;
  const sunCol = new THREE.Color(1, 0.95, 0.85);
  function setFigureVisibility(b, cam) {
    const d = cam ? cam.position.distanceTo(stageScene) : 0;
    const fade = b * (1 - sstep(150, 190, d));
    figures.visible = prewarm || fade > 0.004;
    fig.uniforms.uStoryFade.value = prewarm ? 1 : fade;
    const cast = prewarm || fade > 0.5;
    for (const m of castMeshes) m.castShadow = cast;
    return fade;
  }

  function update(dt, time, state) {
    blend = state.storyBlend || 0;
    nightK = state.night || 0;
    if (blend <= 0.0005 && !enabled) {
      if (atmo.visible || figures.visible || slots.touched) {
        applyGrade(0); slots.touched = false;
        atmo.visible = prewarm; setFigureVisibility(0, state.camera);
      }
      return;
    }
    slots.touched = true;
    applyGrade(blend);
    const cam = state.camera;
    const fade = setFigureVisibility(blend, cam);
    const env = viewer.env;
    if (env?.sun?.color) sunCol.copy(env.sun.color); else sunCol.setRGB(1, 0.95, 0.85);
    const sunI = clamp01((env?.sun?.intensity ?? 3) / 3.2);
    if (fade > 0.004) {
      animT += dt;
      const near = cam.position.distanceToSquared(stageScene) < 90 * 90;
      if (near) { animateKrishna(dt, animT); animateBalram(dt, animT); animateCalf(dt, animT); }
      const s = 0.94 + 0.06 * sstep(0, 1, fade);
      kRoot.scale.setScalar(s); bRoot.scale.setScalar(s); cRoot.scale.setScalar(s);
      // aureole sits just behind the pair as seen from the camera
      _v.copy(stageScene).sub(cam.position).normalize();
      glow.position.copy(stageScene).addScaledVector(_v, 0.9); glow.position.y += 0.25;
      glowMat.opacity = fade * (0.16 + 0.03 * nightK + 0.03 * Math.sin(time * 0.7)) * (1 + burst * 0.8) + (1 - fade) * fade * 0.9;
      fig.uniforms.uStoryRim.value.set(sunCol.r, sunCol.g * 0.95, sunCol.b * 0.85, 0.22 + 0.5 * sunI * (1 - nightK) + 0.18 * nightK);
    }
    if (Math.abs(blend - lastPoolBlend) > 0.05 || (blend > 0.999) !== (lastPoolBlend > 0.999)) {
      lastPoolBlend = blend;
      lightDef.intensity = blend * (2.2 + 5.5 * nightK);
      lc._updateLightPool?.(true);
    }
    // atmosphere follows the focus / camera
    atmo.visible = true;
    burst = Math.max(0, burst - dt * 0.22);
    uTime.value = time;
    uFocus.value.copy(state.focus); uFocus.value.y += 2.6;
    uFocusFly.value.copy(state.focus); uFocusFly.value.y = sampler.landHeight(state.focus.x, -state.focus.z) + 1.9;
    if (ctx.shared?.uWindDir) uWind.value.copy(ctx.shared.uWindDir.value);
    const px = (viewer.renderer?.domElement?.height || 800) / (2 * Math.tan(((cam.fov || 45) * Math.PI) / 360));
    const dry = 1 - clamp01((state.rain || 0) * 1.5);
    const pu = petals.material.uniforms, fu = fireflies.material.uniforms;
    pu.uPx.value = px; fu.uPx.value = px;
    pu.uOpacity.value = blend * dry * lerp(1, 0.25, nightK);
    pu.uTint.value.copy(sunCol).multiplyScalar(lerp(0.55 + 0.6 * sunI, 0.16, nightK));
    fu.uOpacity.value = blend * dry * Math.min(1, lerp(state.grade === 'golden' || state.grade === 'sunset' ? 0.3 : 0.0, 1, nightK) + burst);
    fu.uBurst.value = burst;
    petals.visible = pu.uOpacity.value > 0.003 || prewarm;
    fireflies.visible = fu.uOpacity.value > 0.003 || prewarm;
    // clouds
    cloudMat.opacity = blend * lerp(0.92, 0.30, nightK);
    cloudMat.color.setRGB(lerp(0.8 + 0.5 * sunCol.r * sunI, 0.20, nightK), lerp(0.78 + 0.5 * sunCol.g * sunI, 0.22, nightK), lerp(0.80 + 0.45 * sunCol.b * sunI, 0.34, nightK));
    for (let i = 0; i < CLOUDS; i++) {
      const cd = cloudDefs[i];
      const az = cd.az + time * 0.0016 * cd.sp, R = 1250;
      dummy.position.set(cam.position.x + Math.cos(az) * R, 40 + Math.sin(cd.el) * R, cam.position.z + Math.sin(az) * R);
      dummy.rotation.set(0, Math.atan2(-Math.cos(az), -Math.sin(az)), 0);
      dummy.scale.set(cd.w * cd.flip, cd.w * 0.62, 1);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.instanceMatrix.needsUpdate = true;
  }

  function updateLighting(grade, rain, state) {
    nightK = state?.night ?? nightK;
    const b = state?.storyBlend ?? blend;
    lightDef.intensity = (enabled ? Math.max(b, 0.35) : b) * (2.2 + 5.5 * (state?.dark ? 1 : nightK));
    if (b > 0.0005) applyGrade(b); // grades overwrite the uniforms: put the story look back before the next frame
  }

  const fluteUse = () => {
    kS.flourish = 16; kS.playT = 1; kS.timer = 16;
    burst = 1;
    city.emit?.('ritual', { type: 'flute', pos: anchors.krishna });
    viewer.onStatus?.('Bal Krishna plays the bansuri · the grove listens');
  };
  const interactables = [{ id: 'story-flute', pos: anchors.stage, radius: 4.2, label: 'Listen to the flute', priority: 0.5, enabled: () => enabled && blend > 0.6, onUse: fluteUse }];

  return {
    group, anchors, lightDefs: [lightDef], interactables, look,
    setEnabled(on) { enabled = Boolean(on); },
    playFlute: fluteUse,
    update, updateLighting,
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      figures.visible = prewarm || blend > 0.004;
      atmo.visible = prewarm || blend > 0.0005;
      petals.visible = fireflies.visible = true;
      fig.uniforms.uStoryFade.value = prewarm ? 1 : blend;
      for (const m of castMeshes) m.castShadow = prewarm || blend > 0.5;
    },
    telemetry() {
      const on = blend > 0.0005;
      const figs = figures.visible ? 5 : 0;
      return { enabled, blend: Math.round(blend * 1000) / 1000, drawCalls: on ? figs + 1 + (petals.visible ? 1 : 0) + (fireflies.visible ? 1 : 0) : 0, triangles: K.tris + Bm.tris + C.tris + props.tris, playing: kS.play > 0.5 };
    },
    dispose() {
      applyGrade(0); // restore every grade / fog / bloom value we blended
      for (const d of disposables) d.dispose?.();
      K.mesh.skeleton?.dispose?.(); Bm.mesh.skeleton?.dispose?.(); C.mesh.skeleton?.dispose?.();
      clouds.dispose?.();
      group.removeFromParent();
    },
  };
}
