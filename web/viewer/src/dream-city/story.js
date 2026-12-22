// Dream Lake City — story mode (LIVE module): Bal Krishna and Balram in the city's Vrindavan.
//   * a living tableau in the kadamba grove whenever story mode is on (Krishna's flute, Balram, a calf, a peacock)
//   * six directed episodes (./story-episodes.js) with camera, captions, music and foley (./story-audio.js)
//   * the city-wide painterly look (warm grade, cloud blooms, fireflies, petals that drift with the tune)
// Characters: ./story-figures.js (sculpted, skinned) animated by ./story-anim.js; calves, peacocks and props by
// ./story-creatures.js. Everything is built and compiled up front, hidden while story mode is off (zero draw calls,
// no per-frame work, no audio nodes) and faded by state.storyBlend. See ./index.js for the module contract.
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';
import { mulberry32 } from '../util.js';
import { rgb, sstep, lerp, clamp01, drift, Spring } from './story-sculpt.js';
import { createFigureMaterial, buildChild } from './story-figures.js';
import { ChildActor } from './story-anim.js';
import { buildCalves, CalfActor, buildPeacocks, PeacockActor, buildProps, PROP_LAMPS, SWING_ROPE, CALF_MUZZLE } from './story-creatures.js';
import { EPISODES, fingering, parsePhrase } from './story-episodes.js';
import { StoryAudio } from './story-audio.js';
import { createStoryUI } from './story-ui.js';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const XAX = new THREE.Vector3(1, 0, 0);
const TAU = Math.PI * 2;
const _gp = [0, 0];

// ---- the two children -------------------------------------------------------------------------------------------------
export const KRISHNA = {
  k: 1.0, girth: 1.0, headScale: 1.34, seed: 11, toddler: { legs: 0.74, torso: 0.86, arms: 0.80, neck: 0.55 }, curly: true, crown: true, feather: true, flute: true, garland: true, uttariya: 'L', silkDhoti: true, alta: true,
  skin: { base: rgb('#62a6ee'), shade: rgb('#3f7ad0'), light: rgb('#b4dcfb'), blush: rgb('#f0a0bc') }, // light, luminous sky blue with warm pink
  dhoti: { base: rgb('#f4b81e'), shade: rgb('#c98410'), light: rgb('#ffdc62'), border: rgb('#c0302c') },
  sash: { base: rgb('#d8403c'), shade: rgb('#a42a2c'), light: rgb('#f07a64') },
  uttCloth: { base: rgb('#e86a8a'), shade: rgb('#b8446a'), light: rgb('#f9a8bc') },
  hair: { base: rgb('#10121f'), light: rgb('#3e4a7c'), volume: 0.006 }, curlScale: 1.3,
  lip: rgb('#c8587a'), iris: { outer: rgb('#1a0e08'), mid: rgb('#4a2a14'), inner: rgb('#86522a'), glow: rgb('#c89050'), pupil: rgb('#050304') }, tilak: { main: rgb('#f6dc8a'), dot: rgb('#d8243a') }, brow: rgb('#1a1626'),
};
export const BALRAM = {
  k: 1.06, girth: 1.06, headScale: 1.26, seed: 23, toddler: { legs: 0.80, torso: 0.90, arms: 0.84, neck: 0.62, tummy: 1.06 }, curly: false, crown: true, garland: true, garlandLow: 0.50, uttariya: 'R', silkDhoti: true, alta: true,
  skin: { base: rgb('#f8d6c0'), shade: rgb('#e0a68e'), light: rgb('#fff0e6'), blush: rgb('#f4949c') }, eyeOpen: 0.86,
  dhoti: { base: rgb('#2f62c0'), shade: rgb('#1f4290'), light: rgb('#6a98e6'), border: rgb('#e0a83a') },
  sash: { base: rgb('#f2c84a'), shade: rgb('#c89a2c'), light: rgb('#fbe39a') },
  hair: { base: rgb('#22160f'), light: rgb('#6a4c38'), volume: 0.005 },
  lip: rgb('#d0606a'), tilak: { main: rgb('#f0d27a'), dot: rgb('#d8243a') }, jewel: rgb('#2a62d0'), brow: rgb('#2a1e1a'),
  iris: { outer: rgb('#160d09'), mid: rgb('#3e2414'), inner: rgb('#7a4a22'), glow: rgb('#b88040'), pupil: rgb('#070506') },
};
// Story look: deltas blended onto the grade's own values by storyBlend (tunable at runtime through module.look).
const LOOK = {
  warmth: 0.30, saturation: 0.11, lift: 0.016, contrast: -0.045, exposure: 0.035, vignette: 0.05, punch: -0.04, bloom: 0.10,
  fogMix: 0.5, fogDensity: 0.4, fogDay: '#f3d3a0', fogNight: '#34365e',
};
const TABLEAU_TUNE = parsePhrase('^G2 R1 S1 D_1 S1 ~R2 G1 P1 G1 R1 S3 -2 G1 P1 ~D2 S\'2 D1 P1 G1 R1 ~G2 P3 -4');
// four dance steps per bar: [side, lateral (m), forward (m)]
const DANCE_STEPS = [['L', 0.10, 0.07], ['R', -0.10, 0.07], ['L', 0.02, -0.07], ['R', -0.02, -0.07]];
const FADE = 0.8;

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
  const vr = spec.dream?.vrindavan || {};
  const st0 = vr.story || {};
  const group = new THREE.Group();
  group.name = 'dream-story';
  const disposables = [];
  const rnd = mulberry32(0x57a1);
  let enabled = false;
  let blend = 0, audioFailed = false, seeking = false;
  let prewarm = false;

  // ---- ground: the highest Dream walk surface (ghat steps, plinths) else terrain, cached per 10 cm cell ----------------
  const hCache = new Map();
  const standH = (x, y) => {
    const key = Math.round(x * 10) * 100003 + Math.round(y * 10);
    let h = hCache.get(key);
    if (h === undefined) {
      if (hCache.size > 30000) hCache.clear();
      h = city?.standHeight ? city.standHeight(Math.round(x * 10) / 10, Math.round(y * 10) / 10) : sampler.landHeight(x, y);
      hCache.set(key, h);
    }
    return h;
  };
  const groundAt = (x, z) => standH(x, -z) + 0.008; // scene x / z -> scene y
  const waterZ = vr.ghat?.waterZ ?? -1.35;
  const camGround = (x, y) => Math.max(standH(x, y), waterZ);

  // ---- figures -------------------------------------------------------------------------------------------------------------
  const fig = createFigureMaterial();
  disposables.push(fig.material);
  const figures = new THREE.Group();
  figures.name = 'dream-story-figures';
  figures.visible = false;
  group.add(figures);
  const kFig = buildChild(KRISHNA, fig.material), bFig = buildChild(BALRAM, fig.material);
  const K = new ChildActor(kFig, { sampler, groundAt, name: 'krishna', seed: 1 });
  const B = new ChildActor(bFig, { sampler, groundAt, name: 'balram', seed: 2 });
  const herd = buildCalves(3, fig.material), flock = buildPeacocks(3, fig.material), props = buildProps(fig.material);
  const calves = [0, 1, 2].map((i) => new CalfActor(herd, i, { groundAt, seed: i + 1, scale: i === 0 ? 0.85 : i === 2 ? 0.95 : 1 }));
  const peacocks = [0, 1, 2].map((i) => new PeacockActor(flock, i, { groundAt, seed: i + 1 }));
  figures.add(K.root, B.root, herd.mesh, flock.mesh, props.mesh);
  disposables.push(kFig.geometry, bFig.geometry, herd.geometry, flock.geometry, props.geometry);
  const skinned = [kFig.mesh, bFig.mesh, herd.mesh, flock.mesh, props.mesh];
  const children = [K, B];
  const tris = kFig.tris + bFig.tris + herd.tris + flock.tris + props.tris;
  const PR = props.rig;
  const propRoots = ['pot', 'bench', 'swing', ...Array.from({ length: PROP_LAMPS }, (_, i) => `lamp${i}`)];
  const hideProps = () => { for (const n of propRoots) { PR[n].bone.scale.setScalar(0.0001); PR[n].bone.position.set(0, -50, 0); } };
  hideProps();

  // persistent look-at points (followed by reference)
  const headOf = new Map(), headActors = [], headVecs = [];
  const headV = (a) => { let v = headOf.get(a); if (!v) { v = new THREE.Vector3(); headOf.set(a, v); headActors.push(a); headVecs.push(v); } return v; };
  const refreshHeads = () => {
    for (let i = 0; i < headActors.length; i++) {
      const a = headActors[i], v = headVecs[i];
      if (a instanceof ChildActor) { a.rig.head.bone.updateWorldMatrix(true, false); a.rig.head.bone.localToWorld(v.set(0, 0.10 * a.k, 0.03 * a.k)); } else {
        const hb = a.n('head').bone; hb.updateWorldMatrix(true, false); hb.localToWorld(v.set(0, 0.03, 0.06));
      }
    }
  };
  for (const a of [K, B, ...calves, ...peacocks]) headV(a);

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

  // tableau anchors (spec)
  const kp = st0.krishna?.pos || [169.3, 104.8];
  const stage = st0.stage || [170, 105.5];
  const anchors = { krishna: [kp[0], kp[1], standH(kp[0], kp[1])], stage: [stage[0], stage[1], standH(stage[0], stage[1])] };
  const stageScene = s2t(stage[0], stage[1], anchors.stage[2] + 0.75);
  const lightDef = { pos: stageScene.clone().add(new THREE.Vector3(0, 1.0, 0)), color: 0xffcf8a, distance: 9, decay: 1.6, intensity: 0, priority: 2.2 };

  // ---- atmosphere: particles and cloud blooms --------------------------------------------------------------------------
  const atmo = new THREE.Group();
  atmo.name = 'dream-story-atmosphere';
  atmo.visible = false;
  group.add(atmo);
  const uTime = { value: 0 }, uFocus = { value: new THREE.Vector3() }, uWind = { value: new THREE.Vector2(0.84, 0.54) }, uGust = { value: 0 };
  const particleVert = /* glsl */`
    attribute vec4 aSeed;
    uniform float uTime; uniform vec3 uFocus; uniform vec3 uBox; uniform vec2 uWind; uniform float uSize; uniform float uFall; uniform float uPx; uniform float uGust;
    varying vec4 vSeed; varying float vFade;
    void main() {
      vSeed = aSeed;
      float t = uTime;
      vec3 p = position * uBox;
      p.xz += uWind * (t * (0.25 + aSeed.x * 0.35) * uFall + uGust * (0.6 + aSeed.y)) + vec2(sin(t * (0.3 + aSeed.y * 0.4) + aSeed.z * 6.28), cos(t * (0.27 + aSeed.x * 0.4) + aSeed.w * 6.28)) * (0.6 + aSeed.w);
      p.y += -t * uFall * (0.28 + aSeed.y * 0.3) + sin(t * (0.5 + aSeed.z * 0.6) + aSeed.x * 6.28) * 0.35 + uGust * 0.25 * (aSeed.z - 0.3);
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
      uniforms: { uTime, uFocus, uWind, uGust, uBox: { value: new THREE.Vector3(...box) }, uSize: { value: size }, uFall: { value: fall }, uPx: { value: 800 }, uOpacity: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uBurst: { value: 0 } },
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
      float d = length(q) * 2.0;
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
        if (pass === 0) { gr.addColorStop(0, 'rgba(228,222,234,0.55)'); gr.addColorStop(0.6, 'rgba(228,222,234,0.26)'); gr.addColorStop(1, 'rgba(228,222,234,0)'); }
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
  const slots = {};
  const drive = (name, get, set, fn, b) => {
    const cur = get();
    if (cur === undefined || cur === null || Number.isNaN(cur)) return;
    const s = slots[name] || (slots[name] = { base: cur, wrote: cur, get, set });
    if (cur !== s.wrote) s.base = cur;
    s.wrote = b > 0 ? fn(s.base, b) : s.base;
    if (s.wrote !== cur) set(s.wrote);
  };
  const fogSlot = { base: new THREE.Color(), wrote: new THREE.Color(-1, -1, -1), has: false };
  let nightK = 0;
  function applyGrade(b) {
    const ge = viewer.gradeEffect?.uniforms;
    if (ge) {
      const num = (n, fn) => { const un = ge.get(n); if (un) drive(n, () => un.value, (v) => { un.value = v; }, fn, b); };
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

  // ---- music clock: the score's note onsets drive fingering, petals, Balram's claps and the audio -----------------------
  const audio = new StoryAudio(lc.audio);
  const ui = createStoryUI(viewer);
  const mus = { score: null, at: 0, beatLen: 0.86, idx: -1, beats: 0, end: 0, silent: false, lastBeat: -1, gust: 0, gustV: 0, prevClap: 0 };
  const timing = { timeOf: (b) => mus.at + b * mus.beatLen, beatLen: () => mus.beatLen };
  const swingPeriod = 2 * Math.PI * Math.sqrt(SWING_ROPE / 9.81);
  function setMusic(score, silent = false) {
    mus.score = score; mus.idx = -1; mus.lastBeat = -1; mus.silent = silent;
    if (!score) return;
    mus.at = score.at;
    mus.beatLen = score.bpm === 'swing' ? swingPeriod / 4 : 60 / score.bpm;
    mus.beats = score.phrase.beats;
    mus.end = mus.at + mus.beats * mus.beatLen;
    score.endT = mus.end;
  }
  const musicOn = (t) => Boolean(mus.score) && t >= mus.at && t < mus.end;
  function stepMusic(t, dt) {
    const sc = mus.score;
    mus.gustV *= Math.exp(-dt * 1.6); mus.gust += mus.gustV * dt;
    uGust.value = mus.gust;
    if (!sc) return;
    const notes = sc.phrase.notes;
    if (t < mus.at) return;
    const beat = (t - mus.at) / mus.beatLen;
    while (mus.idx + 1 < notes.length && notes[mus.idx + 1].beat <= beat) {
      mus.idx++;
      const n = notes[mus.idx];
      mus.gustV += 0.55 + 0.1 * n.len; // a puff of breeze on every note: the petals drift to the tune
      if (!sc.noFlute) { const f = fingering(n.semi); for (let i = 0; i < 6; i++) K.fingerTarget[i] = f[i]; K.face.jaw = n.semi >= 12 ? 0.04 : 0; }
    }
    const playing = t < mus.end;
    for (let i = 0; i < 6; i++) K.fingerLift[i] += ((playing ? K.fingerTarget[i] : 0) - K.fingerLift[i]) * Math.min(1, dt * 32);
    const bi = Math.floor(beat);
    if (playing && bi !== mus.lastBeat) { mus.lastBeat = bi; onBeat(bi); }
  }
  K.fingerTarget = [0, 0, 0, 0, 0, 0];

  // ---- the director: the API episodes are written against ------------------------------------------------------------------
  const dancers = new Set();
  // ---- stage frame: an episode is authored at its Vrindavan spot; when the Gokul village module offers a
  // matching anchor (episode.stage.anchors, first found wins) the whole staging (actors, props, look points,
  // camera) is moved and turned onto it. Without Gokul the frame is the identity and nothing changes.
  const SF = { on: false, ox: 0, oy: 0, ax: 0, ay: 0, c: 1, s: 0, dth: 0, anchor: null };
  const _sp = [0, 0], _ss = [0, 0];
  const stageP = (x, y) => {
    if (!SF.on) { _sp[0] = x; _sp[1] = y; return _sp; }
    const dx = x - SF.ox, dy = y - SF.oy;
    _sp[0] = SF.ax + SF.c * dx - SF.s * dy; _sp[1] = SF.ay + SF.s * dx + SF.c * dy; return _sp;
  };
  const stageD = (dx, dy) => { _sp[0] = SF.c * dx - SF.s * dy; _sp[1] = SF.s * dx + SF.c * dy; return _sp; };
  const stageS = (x, y) => { stageP(x, y); _ss[0] = _sp[0]; _ss[1] = -_sp[1]; return _ss; }; // -> scene x, z
  // anchors may come as {pos|position|p: [x, y, z?], facing|yaw?} or {x, y, facing?} or [x, y, z?, facing?]
  function readAnchor(a) {
    if (!a) return null;
    const p = Array.isArray(a) ? a : (a.pos || a.position || a.p || (Number.isFinite(a.x) ? [a.x, a.y] : null));
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null;
    const f = Array.isArray(a) ? a[3] : (a.facing ?? a.yaw ?? a.heading);
    return { x: p[0], y: p[1], facing: Number.isFinite(f) ? f : null };
  }
  function resolveStage(def) {
    SF.on = false; SF.c = 1; SF.s = 0; SF.dth = 0; SF.anchor = null;
    const st = def.stage, anchors = city.modules?.gokul?.anchors;
    if (!st || !anchors) return;
    let an = null;
    for (const name of st.anchors || []) { an = readAnchor(anchors[name]); if (an) break; }
    if (!an) return;
    SF.anchor = an;
    if (st.frame === 'ghat') return; // the ghat episode reads the anchor through setupGhat()
    const [ox, oy] = st.origin || def.place;
    SF.on = true; SF.ox = ox; SF.oy = oy; SF.ax = an.x; SF.ay = an.y;
    SF.dth = an.facing !== null && Number.isFinite(st.facing) ? an.facing - st.facing : 0;
    SF.c = Math.cos(SF.dth); SF.s = Math.sin(SF.dth);
  }

  const D = {
    K, B, calves, peacocks, props: PR, swing: { phi: 0, omega: 0, push: 0, pivot: new THREE.Vector3(), yaw: Math.PI, gar: new Spring(1.6, 0.25), lastSign: 0, leanB: 0 },
    t: 0,
    sc: (x, y) => { stageP(x, y); return [_sp[0], -_sp[1]]; },
    v: (x, y, h = 0) => { stageP(x, y); return new THREE.Vector3(_sp[0], camGround(_sp[0], _sp[1]) + h, -_sp[1]); },
    head: (a) => headV(a),
    musicOn: () => musicOn(D.t),
    beatPhase: () => { const b = (D.t - mus.at) / mus.beatLen; return b - Math.floor(b); },
    placeChild(a, x, y, lx, ly) { a.reset(); a.place(...stageS(x, y), Math.atan2(lx - x, -(ly - y)) + SF.dth); a.root.visible = true; },
    walk(a, x, y, speed) { a.goTo(...stageS(x, y), speed); },
    faceDir(a, dx, dy) { a.setFacing(Math.atan2(dx, -dy) + SF.dth); },
    placeCalf(i, x, y, lx, ly, scale) { const c = calves[i]; c.visible = true; if (scale) c.scale = scale; c.graze = 0; c.lookW = 0; c.lie = 0; c.lieS = 0; c.place(...stageS(x, y), Math.atan2(lx - x, -(ly - y)) + SF.dth); },
    walkCalf(i, x, y, sp) { calves[i].goTo(...stageS(x, y), sp); },
    placePeacock(i, x, y, lx, ly) { const p = peacocks[i]; p.visible = true; p.fan = 0; p.shiver = 0; p.turnSpin = 0; p.place(...stageS(x, y), Math.atan2(lx - x, -(ly - y)) + SF.dth); },
    walkPeacock(i, x, y, sp) { peacocks[i].goTo(...stageS(x, y), sp); },
    hideCalves(from = 0) { for (let i = from; i < 3; i++) { calves[i].visible = false; calves[i]._apply(0, 0); } },
    hidePeacocks(from = 0) { for (let i = from; i < 3; i++) { peacocks[i].visible = false; peacocks[i]._apply(0, 0); } },
    petalBurst(k = 1) { mus.gustV += 2.5 * k; burst = Math.max(burst, 0.4 * k); },
    peacockCall(i) { peacocks[i].peck = -0.7; audio.peacockCall(i === 0 ? -0.4 : i === 1 ? 0.4 : 0); },
    holdAt(a, fwd, up) { a.holdFollow = a.holdFollow || { fwd: 0, up: 0 }; a.holdFollow.fwd = fwd; a.holdFollow.up = up; },
    dancing(a, on) { if (on) { dancers.add(a); a.bounce = 1; } else { dancers.delete(a); a.bounce = 0; } },
    // companions
    besideOf(leader, calf, lateral, forward, faceLeader = false) {
      const s = Math.sin(leader.yaw), c = Math.cos(leader.yaw);
      calf.goal.set(leader.pos.x + c * lateral + s * forward, 0, leader.pos.z - s * lateral + c * forward);
      calf.hasGoal = true; calf.goalSpeed = Math.max(0.35, leader.speed * 1.15 + 0.15);
      if (faceLeader) calf.faceTo(leader.pos.x, leader.pos.z); else calf.faceYaw = leader.yaw;
    },
    backOf(calf, out) { const b = calf.n('body').bone; b.updateWorldMatrix(true, false); b.localToWorld(out.set(0, 0.14, 0.02)); },
    muzzleOf(calf, out) { const h = calf.n('head').bone; h.updateWorldMatrix(true, false); h.localToWorld(out.set(CALF_MUZZLE[0], CALF_MUZZLE[1], CALF_MUZZLE[2])); },
    shoulderOf(a, side, out) { const n = a.rig[side > 0 ? 'uarmL' : 'uarmR'].bone; n.updateWorldMatrix(true, false); n.localToWorld(out.set(0, 0.02 * a.k, 0)); },
    mouthOf(a, out) { const h = a.rig.head.bone; h.updateWorldMatrix(true, false); h.localToWorld(out.set(0, 0.03 * a.k, 0.12 * a.k)); },
    handover(out, a, b) {
      a.rig.chest.bone.updateWorldMatrix(true, false); b.rig.chest.bone.updateWorldMatrix(true, false);
      a.rig.chest.bone.getWorldPosition(out); b.rig.chest.bone.getWorldPosition(_w);
      out.add(_w).multiplyScalar(0.5); out.x += Math.sin(a.yaw) * 0.2; out.z += Math.cos(a.yaw) * 0.2; out.y -= 0.02;
    },
    chewing(a, t) { if (a.chew > 0.5) a.face.jaw = 0.06 + 0.07 * (0.5 + 0.5 * Math.sin(t * 9)); },
    // bench + pot
    placeBench(x, y, yaw) {
      stageP(x, y); x = _sp[0]; y = _sp[1]; yaw += SF.dth;
      const g = standH(x, y);
      PR.bench.bone.position.set(x, g, -y); PR.bench.bone.rotation.set(0, yaw, 0); PR.bench.bone.scale.setScalar(1);
      D.benchTop = g + 0.373; D.benchFloor = g;
    },
    // sit on the ground, cross-legged, at plan (x, y) looking toward (lx, ly)
    sitFloor(a, x, y, lx, ly) {
      const yaw = Math.atan2(lx - x, -(ly - y)) + SF.dth;
      stageP(x, y); const X = _sp[0], Y = _sp[1];
      a.reset(); a.place(X, -Y, yaw); a.sitFloor(_v.set(X, standH(X, Y), -Y), yaw); a.root.visible = true;
    },
    seat(a, x, y, yaw) { stageP(x, y); x = _sp[0]; y = _sp[1]; yaw += SF.dth; a.reset(); a.place(x, -y, yaw); a.sit(_v.set(x, D.benchTop, -y), yaw, 0.07 * a.k, D.benchTop - D.benchFloor); },
    placePot(x, y, h) {
      stageP(x, y); x = _sp[0]; y = _sp[1];
      const g = h ? D.benchTop : standH(x, y);
      PR.pot.bone.position.set(x, g, -y); PR.pot.bone.scale.setScalar(h ? 0.82 : 1); PR.pot.bone.rotation.set(0, 0.6, 0);
      potTopV.set(x, g + (h ? 0.82 : 1) * 0.29, -y);
    },
    potTop: () => potTopV,
    potTarget(out, dx) { out.copy(potTopV); out.x += dx; out.y += 0.01; },
    // jhula
    hideJhula(on) {
      if (on && SF.on) return; // staged in Gokul: the Vrindavan jhula is far away and stays as it is
      jhulaMesh ||= viewer.scene?.getObjectByName?.('vrindavan-jhula') || null;
      if (jhulaMesh) jhulaMesh.visible = !on;
      jhulaHidden = Boolean(on);
    },
    placeSwing() {
      const [jx, jy] = vr.jhula?.pos || [178, 106.5];
      const sw = D.swing;
      sw.pivot.set(jx, (vr.z ?? -0.18) + 2.82, -jy);
      sw.yaw = Math.PI;
      if (SF.on) { // a Gokul swing anchor: hang the prop swing there, same height above its floor
        const lift = sw.pivot.y - standH(jx, jy);
        stageP(jx, jy); sw.pivot.set(_sp[0], standH(_sp[0], _sp[1]) + lift, -_sp[1]); sw.yaw += SF.dth;
      } sw.phi = 0.02; sw.omega = 0; sw.push = 0; sw.lastSign = 0; sw.leanB = 0;
      PR.swing.bone.scale.setScalar(1);
      D.stepSwing(0, 0);
    },
    seatOnSwing(a) { a.reset(); a.place(D.swing.pivot.x, D.swing.pivot.z, D.swing.yaw); a.seated = true; a.external = true; a.seatH = 0.07 * a.k; a.floorY = -3; },
    stepSwing(t, dt) {
      const sw = D.swing, L = SWING_ROPE;
      if (dt > 0) {
        const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n;
        for (let i = 0; i < n; i++) { sw.omega += (-(9.81 / L) * Math.sin(sw.phi) - 0.07 * sw.omega) * h; sw.phi += sw.omega * h; }
        const sign = Math.sign(sw.omega);
        if (sign !== sw.lastSign && sw.lastSign !== 0) {
          // an end of the arc: the rope creaks; at the back end Balram pushes
          audio.creak(Math.min(1, Math.abs(sw.phi) / 0.45));
          if (sign > 0 && sw.phi < 0 && sw.push > 0) {
            const target = 0.12 + 0.36 * sw.push;
            sw.omega += Math.max(0, target - Math.abs(sw.phi)) * 1.9 + 0.05 * sw.push;
            sw.leanB = 0.3;
          }
        }
        sw.lastSign = sign;
        sw.leanB = Math.max(0, sw.leanB - dt * 0.6);
      }
      // swing bone: yaw, then forward swing about the seat's x axis (forward = local +Z)
      _q.setFromAxisAngle(UP, sw.yaw); _q2.setFromAxisAngle(XAX, -sw.phi); _q.multiply(_q2);
      PR.swing.bone.position.copy(sw.pivot); PR.swing.bone.quaternion.copy(_q);
      const acc = -(9.81 / L) * Math.sin(sw.phi);
      const g = dt > 0 ? sw.gar.step(-acc * 0.05, dt) : 0;
      PR.swingGar.bone.rotation.set(g, 0, 0);
      // Krishna rides the seat; his hands hold the ropes
      _v.set(0, -L + 0.036, 0.02).applyQuaternion(_q).add(sw.pivot);
      K.pos.copy(_v); K.root.position.copy(_v); K.root.quaternion.copy(_q); K.yaw = sw.yaw;
      K.targets.ropeL.set(0.26, -L + 0.30, 0.0).applyQuaternion(_q).add(sw.pivot);
      K.targets.ropeR.set(-0.26, -L + 0.30, 0.0).applyQuaternion(_q).add(sw.pivot);
      K.lean = -sw.phi * 0.35; K.kick = 0.15 + 0.25 * Math.min(1, Math.abs(sw.omega));
      // Balram's palms meet the back of the seat when it comes to him
      if (dt > 0) {
        B.targets.reachL.set(0.18, -L + 0.10, -0.22).applyQuaternion(_q).add(sw.pivot);
        B.targets.reachR.set(-0.18, -L + 0.10, -0.22).applyQuaternion(_q).add(sw.pivot);
        const near = sw.phi < -0.06 || (sw.push > 0 && sw.phi < 0.02 && sw.omega < 0);
        B.pose.reachL = B.pose.reachR = near ? 1 : 0;
        B.pose.hips = near ? 0 : 0.6;
        B.lean = sw.leanB + (near ? 0.12 : 0);
        B.lookAt(headV(K), 1);
        if (t > 4 && Math.abs(sw.phi) > 0.3) K.lookAt(headV(B), 0.5); else K.lookAt(null);
      }
    },
    // ghat
    setupGhat() {
      const gh = vr.ghat || { center: [214.05, 68.5], yaw: -0.722 };
      const sp = city.modules?.vrindavan?.anchors?.ghatDiya?.[1];
      let spot = sp ? [sp[0], sp[1]] : (gh.diyaSpots?.[1] || [213.5, 69.0]), yaw = gh.yaw;
      const ga = SF.anchor; // a Gokul ghat anchor: its position is the lamp spot, its facing points at the water
      if (ga) { spot = [ga.x, ga.y]; if (ga.facing !== null) yaw = ga.facing; }
      G.spot = spot; G.U = [Math.cos(yaw), Math.sin(yaw)]; G.V = [-Math.sin(yaw), Math.cos(yaw)];
      G.tray = D.gv(0, 0.75, 0.06);
      for (const l of lamps) { l.mode = 'hidden'; l.actor = null; }
    },
    gp(u, v, out = _gp) { out[0] = G.spot[0] + G.U[0] * u + G.V[0] * v; out[1] = G.spot[1] + G.U[1] * u + G.V[1] * v; return out; },
    gv(u, v, h = 0) { const [x, y] = D.gp(u, v); return D.v(x, y, h); },
    placeChildG(a, u, v) { const [x, y] = D.gp(u, v); D.placeChild(a, x, y, x + G.U[0], y + G.U[1]); },
    walkG(a, u, v, speed) { const [x, y] = D.gp(u, v); a.goTo(x, -y, speed); a.setFacing(Math.atan2(G.U[0], -G.U[1])); },
    lampInHands(i, a) { const l = lamps[i]; l.mode = 'hand'; l.actor = a; a.pose.hold = 1; D.holdAt(a, 0.22, 0.17); PR[`lamp${i}`].bone.scale.setScalar(1); },
    lampToWater(i, a) {
      const l = lamps[i]; a.holdFollow = null;
      const pv = (a.pos.x - G.spot[0]) * G.V[0] + (-a.pos.z - G.spot[1]) * G.V[1];
      const [x, y] = D.gp(0.62, pv);
      a.targets.hold.set(x, waterZ + 0.05, -y); l.mode = 'hand';
    },
    releaseLamp(i, su, sv) { const l = lamps[i]; l.mode = 'float'; l.u = su; l.vv = sv; l.actor = null; l.pos.y = waterZ + 0.01; },
    lampPos: (i) => lamps[i].pos,
    trayPos: () => G.tray,
    trayTarget(out) { out.copy(G.tray); },
    fireflyRise() { burst = 1; },
    stepLamps() {},
  };
  const potTopV = new THREE.Vector3();
  const G = { spot: [0, 0], U: [1, 0], V: [0, 1], tray: new THREE.Vector3() };
  const lamps = Array.from({ length: PROP_LAMPS }, (_, i) => ({ i, mode: 'hidden', actor: null, pos: new THREE.Vector3(), u: 0, vv: 0, seed: i * 1.7 + 0.3 }));
  let jhulaMesh = null, jhulaHidden = false;
  let burst = 0;

  function stepLampsReal(t, dt) {
    for (const l of lamps) {
      const bone = PR[`lamp${l.i}`].bone;
      if (l.mode === 'hidden') { bone.scale.setScalar(0.0001); bone.position.set(0, -50, 0); continue; }
      bone.scale.setScalar(1);
      if (l.mode === 'hand' && l.actor) {
        l.pos.copy(l.actor.targets.hold); l.pos.y += 0.012;
        bone.quaternion.setFromAxisAngle(UP, l.actor.yaw);
      } else if (l.mode === 'float') {
        // carried out by the current, turning slowly, bobbing on the ripples
        l.u += (0.075 - l.u) * Math.min(1, dt * 0.35); l.vv += (0.02 * Math.sin(t * 0.21 + l.seed) - l.vv) * Math.min(1, dt * 0.35);
        const dx = G.U[0] * l.u + G.V[0] * l.vv, dy = G.U[1] * l.u + G.V[1] * l.vv;
        l.pos.x += dx * dt; l.pos.z -= dy * dt;
        l.pos.y = waterZ + 0.012 + Math.sin(t * 1.7 + l.seed) * 0.006;
        _q.setFromAxisAngle(UP, t * 0.12 + l.seed); _q2.setFromAxisAngle(XAX, Math.sin(t * 1.3 + l.seed) * 0.05); bone.quaternion.multiplyQuaternions(_q, _q2);
      }
      bone.position.copy(l.pos);
      const fl = PR[`flame${l.i}`].bone;
      const f = 0.85 + 0.15 * Math.sin(t * 13 + l.seed * 5) * Math.sin(t * 7.3 + l.seed);
      fl.scale.set(1 + (1 - f) * 0.4, f, 1 + (1 - f) * 0.4);
      fl.rotation.set(Math.sin(t * 3.1 + l.seed) * 0.08, 0, Math.sin(t * 2.3 + l.seed) * 0.08);
    }
  }

  function onBeat(bi) {
    for (const a of dancers) {
      const st = DANCE_STEPS[bi % 4];
      a.step(st[0], st[1] * a.k, st[2] * a.k, 0.09 * a.k);
      a.danceU += 0.5;
      if (bi % 8 === 7) a.setFacing(a.yaw + Math.PI / 2); // a quarter turn at the end of each bar pair
      a.clapRate = 1 / mus.beatLen;
    }
  }

  // footfalls: anklet bells; calves' brass bells
  for (const a of children) a.onFootfall = (actor, side, strength) => { if (ep.phase === 'run') audio.bells(dancers.has(actor) ? strength : 0.3 * strength, side > 0 ? -0.2 : 0.2); };
  for (const c of calves) c.onStep = (calf, k) => { if (k === 0 && ep.phase === 'run') audio.calfBell(0); };

  // ---- episodes --------------------------------------------------------------------------------------------------------------
  const knobs = { mood: 0.5, smile: 0.5, eyes: 0.85, gaze: 0, wind: 0.45 };
  const ep = { index: -1, def: null, t: 0, paused: false, phase: 'idle', phaseT: 0, all: false, pending: -1, cue: 0, line: -1, saved: null, owning: false, shot: -1, shotStart: new THREE.Vector3(), onChange: null, lastSync: 0 };
  const cam = viewer.camera;
  const camEye = new THREE.Vector3(), camTgt = new THREE.Vector3(), eyeA = new THREE.Vector3(), tgtA = new THREE.Vector3();
  const trackStart = [0, 0];

  function takeCamera() {
    if (lc.isInteractiveActive?.()) lc.exitAllInteractive?.();
    if (viewer.mode === 'walk') viewer.leaveWalk?.();
    viewer.mode = 'solid';
    viewer.focus = false; viewer.sideView = false; viewer.fitHeld = null; viewer.zoomAnim = null;
    if (viewer.controls) viewer.controls.enabled = false;
    ep.owning = true;
  }
  function releaseCamera() {
    if (!ep.owning) return;
    ep.owning = false;
    const ctl = viewer.controls;
    if (ctl) {
      ctl.enabled = true;
      cam.getWorldDirection(_v);
      ctl.target.copy(cam.position).addScaledVector(_v, 6);
      ctl.update();
    }
    viewer.settle = performance.now();
    viewer.dirty = true;
  }
  const onUser = () => { if (ep.owning && ep.phase === 'run') { releaseCamera(); notify(); } };
  const canvas = viewer.canvas || viewer.renderer?.domElement;
  canvas?.addEventListener?.('pointerdown', onUser, { passive: true });
  canvas?.addEventListener?.('wheel', onUser, { passive: true });

  const trackPos = (which, out) => {
    if (which === 'KB') out[0] = (K.pos.x + B.pos.x) / 2, out[1] = -(K.pos.z + B.pos.z) / 2;
    else { const a = which === 'B' ? B : K; out[0] = a.pos.x; out[1] = -a.pos.z; }
    return out;
  };
  const _tp = [0, 0];
  function shotPose(s, u, eye, tgt) {
    if (s.orbit) {
      trackPos(s.track || 'K', _tp);
      const a = lerp(s.orbit.a0, s.orbit.a1, u) + SF.dth, r = s.orbit.r;
      const ex = _tp[0] + Math.cos(a) * r, ey = _tp[1] + Math.sin(a) * r;
      eye.set(ex, camGround(ex, ey) + s.orbit.h, -ey);
      tgt.set(_tp[0], camGround(_tp[0], _tp[1]) + 0.75, -_tp[1]);
      return s.orbit.fov;
    }
    const e = s.to ? _w.set(lerp(s.eye[0], s.to[0], u), lerp(s.eye[1], s.to[1], u), lerp(s.eye[2], s.to[2], u)) : _w.set(s.eye[0], s.eye[1], s.eye[2]);
    let ex = e.x, ey = e.y, tx = s.target[0], ty = s.target[1];
    const rel = Boolean(s.track) && Math.abs(s.eye[0]) < 50;
    if (s.g) { D.gp(e.x, e.y); ex = _gp[0]; ey = _gp[1]; D.gp(s.target[0], s.target[1]); tx = _gp[0]; ty = _gp[1]; } else if (SF.on) {
      if (rel) { stageD(ex, ey); ex = _sp[0]; ey = _sp[1]; stageD(tx, ty); tx = _sp[0]; ty = _sp[1]; } else { stageP(ex, ey); ex = _sp[0]; ey = _sp[1]; stageP(tx, ty); tx = _sp[0]; ty = _sp[1]; }
    }
    if (s.track) {
      trackPos(s.track, _tp);
      if (rel) { ex += _tp[0]; ey += _tp[1]; tx += _tp[0]; ty += _tp[1]; } else {
        const ox = _tp[0] - trackStart[0], oy = _tp[1] - trackStart[1];
        if (!s.abs) { ex += ox; ey += oy; }
        tx += ox; ty += oy;
      }
    }
    eye.set(ex, camGround(ex, ey) + e.z, -ey);
    if (s.follow === 'swing') tgt.copy(headV(K)); else tgt.set(tx, camGround(tx, ty) + s.target[2], -ty);
    return s.fov;
  }
  // ---- sight lines: on each cut, make sure nothing of the world (a Gokul wall, a churn pole, a tree) stands between
  // the camera and the children's faces; if it does, swing / pull in / lift the camera to the first clear spot and keep
  // that offset for the shot. Runs only on cuts (a few times per episode), never per frame.
  const _ray = new THREE.Raycaster(), _hits = [], occ = [];
  const _sd = new THREE.Vector3(), _sc = new THREE.Vector3(), _sv = new THREE.Vector3(), nudge = new THREE.Vector3(), _kl = new THREE.Vector3(), _bl = new THREE.Vector3();
  const sight = { ms: 0, nudged: 0, checks: 0 };
  const CANDS = [[0, 1, 0], [0.22, 1, 0], [-0.22, 1, 0], [0, 0.72, 0], [0.45, 1, 0], [-0.45, 1, 0], [0.22, 0.7, 0.25], [-0.22, 0.7, 0.25], [0, 0.55, 0.3], [0.8, 0.9, 0.2], [-0.8, 0.9, 0.2], [0, 1, 0.9]];
  const collect = (o) => {
    if (!o.visible || o === group) return;
    if (o.isMesh && !o.isSkinnedMesh && !(o.isInstancedMesh && o.count > 96) && !o.material?.transparent) {
      const g = o.geometry;
      // brute-force triangle tests: leave out the huge merged meshes (terrain, whole-village batches) to bound the cost
      const tris = (g?.index ? g.index.count : g?.attributes?.position?.count || 0) / 3;
      if (g && tris < 30000) { if (!g.boundingSphere) g.computeBoundingSphere(); if (g.boundingSphere.radius < 40) occ.push(o); }
    }
    for (const c of o.children) collect(c);
  };
  // both ways: from the camera (walls seen from outside) and from the child (the camera stuck inside a house sees only
  // back faces, which one-sided materials do not hit)
  function ray1(from, to, nearFrom, nearTo) {
    _sd.subVectors(to, from); const L = _sd.length(); if (L < 0.3) return false;
    _ray.set(from, _sd.multiplyScalar(1 / L)); _ray.near = nearFrom; _ray.far = L - nearTo;
    _hits.length = 0; _ray.intersectObjects(occ, false, _hits);
    return _hits.length > 0;
  }
  const blocked = (eye, p) => ray1(eye, p, 0.05, 0.15) || ray1(p, eye, 0.15, 0.05);
  // a child is clear when the face and the chest below it can be seen
  function clearOf(eye, head, low) {
    return !blocked(eye, head) && !blocked(eye, low);
  }
  function inView(eye, tgt, p, fov) {
    _sd.subVectors(p, eye).normalize(); _sv.subVectors(tgt, eye).normalize();
    return _sd.dot(_sv) > Math.cos((fov * Math.PI / 180) * 0.6);
  }
  function sightNudge(fov) {
    nudge.set(0, 0, 0);
    if (!ep.owning) return;
    const t0 = performance.now();
    if (ep.shot === 0 || !occ.length) { occ.length = 0; collect(viewer.scene); }
    const hk = headV(K), hb = headV(B);
    _kl.copy(hk).y -= 0.16 * K.k; _bl.copy(hb).y -= 0.16 * B.k; // the face and the chest/hands below it
    const needK = K.root.visible && inView(eyeA, tgtA, hk, fov), needB = B.root.visible && inView(eyeA, tgtA, hb, fov);
    if (needK || needB) {
      for (let i = 0; i < CANDS.length; i++) {
        const [a, f, dh] = CANDS[i];
        _sv.subVectors(eyeA, tgtA); const c = Math.cos(a), sn = Math.sin(a);
        _sc.set(tgtA.x + (_sv.x * c - _sv.z * sn) * f, tgtA.y + _sv.y * f + dh, tgtA.z + (_sv.x * sn + _sv.z * c) * f);
        sight.checks++;
        if ((!needK || clearOf(_sc, hk, _kl)) && (!needB || clearOf(_sc, hb, _bl))) { nudge.subVectors(_sc, eyeA); if (i) sight.nudged++; break; }
      }
    }
    sight.ms = performance.now() - t0;
  }
  function stepCamera(t, dt) {
    const shots = ep.def.shots;
    let si = 0;
    while (si + 1 < shots.length && shots[si + 1].t <= t) si++;
    const s = shots[si];
    const cut = si !== ep.shot;
    if (cut) { ep.shot = si; if (s.track) trackPos(s.track, trackStart); }
    const tEnd = si + 1 < shots.length ? shots[si + 1].t : ep.def.duration;
    const u = sstep(0, 1, (t - s.t) / Math.max(0.1, tEnd - s.t));
    const fov = shotPose(s, u, eyeA, tgtA);
    if (cut) sightNudge(fov);
    eyeA.add(nudge);
    if (cut) { camEye.copy(eyeA); camTgt.copy(tgtA); } else {
      const k = s.track || s.follow ? 1 - Math.exp(-dt * 5) : 1;
      camEye.lerp(eyeA, k); camTgt.lerp(tgtA, k);
    }
    if (!ep.owning) return;
    cam.position.copy(camEye);
    cam.up.set(0, 1, 0);
    cam.lookAt(camTgt);
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (cut) {
      lc._updateLightPool?.(true);
      lc._updateAdaptiveShadow?.(true);
      lc.water?.invalidateReflection?.();
    }
    viewer.dirty = true;
  }

  function resetWorld() {
    for (const a of children) { a.reset(); a.holdFollow = null; a.root.visible = true; }
    dancers.clear();
    hideProps();
    for (const l of lamps) { l.mode = 'hidden'; l.actor = null; }
    if (jhulaHidden) D.hideJhula(false);
    D.hideCalves(); D.hidePeacocks();
    mus.gust = 0; mus.gustV = 0;
  }

  // the tableau: what story mode shows between episodes (no camera, no captions, no sound)
  function setupTableau() {
    resetWorld();
    D.placeChild(K, kp[0], kp[1], 168.3, 102.5);
    D.placeChild(B, 170.75, 104.25, 169.4, 104.6);
    D.placeCalf(0, 171.4, 103.9, 170, 104); calves[0].lookAt(headV(K), 0.6);
    D.placePeacock(0, 167.6, 105.6, 169, 104.6);
    B.pose.hips = 1; B.lookAt(headV(K), 1); B.face.smile = 0.6;
    K.flutePlace = 'hands'; K.pose.flute = 1; K.tribhanga = 1; K.face.pucker = 0.7; K.face.open = 0.88; K.face.smile = 0.3;
    setMusic({ bpm: 70, at: 1, phrase: TABLEAU_TUNE, noFlute: false }, true);
    tab.loop = 0;
  }
  const tab = { loop: 0 };
  function tickTableau(t, dt) {
    if (mus.score && t > mus.end + 0.5) { mus.at = t + 0.5; mus.end = mus.at + mus.beats * mus.beatLen; mus.idx = -1; mus.lastBeat = -1; tab.loop++; }
    B._nod = musicOn(t) ? Math.sin(D.beatPhase() * TAU) * 0.03 : 0;
    B.face.open = 0.5 + 0.5 * sstep(0.3, 0.7, drift(t * 0.2, 26));
    void dt;
  }

  function notify(force = false) {
    const now = performance.now();
    if (!force && now - ep.lastSync < 400) return;
    ep.lastSync = now;
    try { api.onChange?.(); } catch { /* panel gone */ }
  }

  function saveEnv() {
    if (ep.saved) return;
    ep.saved = { hour: lc.timeOfDay ?? 16, rain: (lc.rainTarget || 0) > 0.5 };
  }
  function restoreEnv() {
    const s = ep.saved;
    if (!s) return;
    ep.saved = null;
    if ((lc.rainTarget || 0) > 0.5 !== s.rain) lc.setRain?.(s.rain);
    if (Math.abs((lc.timeOfDay ?? s.hour) - s.hour) > 0.05) lc.setTimeOfDay?.(s.hour);
  }

  function begin(i) {
    const def = EPISODES[i];
    saveEnv();
    ep.index = i; ep.def = def; ep.t = 0; ep.cue = 0; ep.line = -1; ep.shot = -1; ep.paused = false;
    // rain first: switching it re-grades the city, the clock is set last so the episode's hour wins
    if (((lc.rainTarget || 0) > 0.5) !== def.rain) lc.setRain?.(def.rain);
    if (Math.abs((lc.timeOfDay ?? 0) - def.hour) > 0.05 || def.rain) lc.setTimeOfDay?.(def.hour);
    resetWorld();
    resolveStage(def);
    D.t = 0;
    def.setup(D);
    setMusic(def.score);
    // the warm pool light follows the action
    stageP(def.place[0], def.place[1]);
    const px = _sp[0], py = _sp[1];
    lightDef.pos.set(px, camGround(px, py) + 1.8, -py);
    lc._updateLightPool?.(true);
    takeCamera();
    stepCamera(0, 0);
    audio.stop();
    if (audio.start()) audio.setScore(def.score, 0);
    ui.title(def.title, def.leela); ui.line('');
    viewer.onStatus?.(`${def.leela} · ${def.title}`);
    notify(true);
  }

  function end() {
    audio.stop(); occ.length = 0; nudge.set(0, 0, 0);
    releaseCamera();
    restoreEnv();
    ep.index = -1; ep.def = null; ep.phase = 'idle'; ep.all = false; ep.paused = false;
    ui.clear();
    setupTableau();
    lightDef.pos.copy(stageScene).add(_v.set(0, 1.0, 0));
    lc._updateLightPool?.(true);
    notify(true);
  }

  function playEpisode(i, all = false) {
    i = ((i % EPISODES.length) + EPISODES.length) % EPISODES.length;
    if (!enabled) city.setStoryMode?.(true);
    ep.all = all;
    ep.pending = i;
    ep.phase = 'in'; ep.phaseT = 0;
    ui.fade(true);
    notify(true);
  }
  function stop() {
    if (ep.phase === 'idle') return;
    if (!enabled) { end(); return; }
    ep.pending = -1; ep.phase = 'out'; ep.phaseT = 0;
    ui.fade(true); ui.line(''); ui.title('');
    notify(true);
  }

  function runEpisode(dt) {
    const def = ep.def;
    if (ep.paused) { dt = 0; }
    ep.t += dt;
    const t = ep.t;
    D.t = t;
    while (ep.cue < def.cues.length && def.cues[ep.cue][0] <= t) { def.cues[ep.cue][1](D); ep.cue++; }
    // captions: the title for the first seconds, then each narration line until the next
    if (t > 4.6 && t - dt <= 4.6) ui.title('');
    let li = -1;
    for (let i = 0; i < def.lines.length; i++) if (def.lines[i][0] <= t) li = i;
    if (li !== ep.line) { ep.line = li; ui.line(li >= 0 ? def.lines[li][1] : ''); }
    if (t > def.duration - 2.4 && ep.line !== -2) { ep.line = -2; ui.line(''); }
    if (dt > 0) {
      stepMusic(t, dt);
      def.tick?.(D, t, dt);
    }
    // audio follows the Ambient sound switch
    const want = lc.audio?.enabled && !ep.paused && !seeking;
    try { // sound must never stop the picture
      if (want && !audio.running) { if (audio.start()) audio.setScore(def.score, t); } else if (!want && audio.running) audio.stop();
      audio.update(t, def.score ? timing : null);
    } catch (err) { if (!audioFailed) console.warn('[dream-story] audio', err); audioFailed = true; }
    stepCamera(t, dt);
    if (t >= def.duration) {
      if (ep.all && ep.index < EPISODES.length - 1) playEpisode(ep.index + 1, true);
      else stop();
    }
    notify();
    return dt;
  }

  // ---- per-frame ---------------------------------------------------------------------------------------------------------
  let lastPoolBlend = 0;
  let animT = 0;
  const sunCol = new THREE.Color(1, 0.95, 0.85);
  function setFigureVisibility(b, camera) {
    const active = ep.phase !== 'idle';
    const d = camera && !active ? camera.position.distanceTo(stageScene) : 0;
    const fade = b * (1 - sstep(150, 190, d));
    figures.visible = prewarm || fade > 0.004;
    fig.uniforms.uStoryFade.value = prewarm ? 1 : fade;
    const cast = prewarm || fade > 0.5;
    for (const m of skinned) m.castShadow = cast;
    return fade;
  }

  function applyKnobs() {
    for (const a of children) {
      a.bias.joy = (knobs.mood - 0.5) * 0.7;
      a.bias.smile = (knobs.smile - 0.5) * 0.8 + (knobs.mood - 0.5) * 0.25;
      a.bias.open = Math.max(0.3, Math.min(1.25, knobs.eyes / 0.85));
      a.bias.gaze = knobs.gaze;
      a.wind = a.windBase = knobs.wind * 1.3;
    }
  }
  applyKnobs();

  function updateActors(dt, t, camera) {
    for (const a of children) {
      a.camPos = camera.position;
      if (a.holdFollow) {
        const f = a.holdFollow;
        a.targets.hold.set(a.pos.x + Math.sin(a.yaw) * f.fwd * a.k, a.pos.y + a.lm.hipH + f.up * a.k, a.pos.z + Math.cos(a.yaw) * f.fwd * a.k);
      }
      if (a.pose.clap > 0.5) {
        const ph = musicOn(t) ? D.beatPhase() : (t * 1.6) % 1;
        if (ph < a.clapPhase && a === B && ep.phase === 'run') audio.clap();
        a.clapPhase = ph;
      }
    }
    for (const c of calves) if (c.visible) c.update(dt, t);
    for (const p of peacocks) if (p.visible) p.update(dt, t);
    if (ep.def?.id === 'jhula') { K.update(dt, t); B.update(dt, t); } else { K.update(dt, t); B.update(dt, t); }
    stepLampsReal(t, dt);
    refreshHeads();
  }

  function update(dt, time, state) {
    blend = state.storyBlend || 0;
    nightK = state.night || 0;
    if (!enabled && ep.phase !== 'idle') end();
    if (blend <= 0.0005 && !enabled) {
      if (atmo.visible || figures.visible || slots.touched) {
        applyGrade(0); slots.touched = false;
        atmo.visible = prewarm; setFigureVisibility(0, state.camera);
      }
      return;
    }
    slots.touched = true;
    applyGrade(blend);
    const camera = state.camera;
    // episode phases: fade to the curtain, switch scene behind it, fade back
    if (ep.phase === 'in' || ep.phase === 'out') {
      ep.phaseT += dt;
      if (ep.phaseT >= FADE) {
        if (ep.phase === 'in') { begin(ep.pending); ep.phase = 'run'; ui.fade(false); } else { end(); ui.fade(false); }
      }
    }
    let adt = dt;
    if (ep.phase === 'run') adt = runEpisode(dt);
    else if (ep.phase === 'idle') { animT += dt; D.t = animT; stepMusic(animT, dt); tickTableau(animT, dt); }
    const fade = setFigureVisibility(blend, camera);
    const env = viewer.env;
    if (env?.sun?.color) sunCol.copy(env.sun.color); else sunCol.setRGB(1, 0.95, 0.85);
    const sunI = clamp01((env?.sun?.intensity ?? 3) / 3.2);
    if (fade > 0.004) {
      const near = ep.phase !== 'idle' || camera.position.distanceToSquared(stageScene) < 90 * 90;
      if (near) updateActors(adt, ep.phase === 'run' ? ep.t : animT, camera);
      // aureole sits just behind the children as seen from the camera
      _w.copy(headV(K)).add(headV(B)).multiplyScalar(0.5);
      _v.copy(_w).sub(camera.position).normalize();
      glow.position.copy(_w).addScaledVector(_v, 0.9); glow.position.y += 0.05;
      glowMat.opacity = fade * (0.16 + 0.03 * nightK + 0.03 * Math.sin(time * 0.7)) * (1 + burst * 0.8) * (ep.phase === 'run' ? 0.6 : 1);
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
    uFocus.value.copy(ep.phase === 'run' ? camTgt : state.focus); uFocus.value.y += 2.6;
    uFocusFly.value.copy(ep.phase === 'run' ? camTgt : state.focus); uFocusFly.value.y = groundAt(uFocusFly.value.x, uFocusFly.value.z) + 1.9;
    if (ctx.shared?.uWindDir) uWind.value.copy(ctx.shared.uWindDir.value);
    const px = (viewer.renderer?.domElement?.height || 800) / (2 * Math.tan(((camera.fov || 45) * Math.PI) / 360));
    const dry = 1 - clamp01((state.rain || 0) * 1.5);
    const pu = petals.material.uniforms, fu = fireflies.material.uniforms;
    pu.uPx.value = px; fu.uPx.value = px;
    pu.uOpacity.value = blend * dry * lerp(1, 0.25, nightK);
    pu.uTint.value.copy(sunCol).multiplyScalar(lerp(0.55 + 0.6 * sunI, 0.16, nightK));
    fu.uOpacity.value = blend * dry * Math.min(1, lerp(state.grade === 'golden' || state.grade === 'sunset' ? 0.3 : 0.0, 1, nightK) + burst);
    fu.uBurst.value = burst;
    petals.visible = pu.uOpacity.value > 0.003 || prewarm;
    fireflies.visible = fu.uOpacity.value > 0.003 || prewarm;
    cloudMat.opacity = blend * lerp(0.92, 0.30, nightK);
    cloudMat.color.setRGB(lerp(0.8 + 0.5 * sunCol.r * sunI, 0.20, nightK), lerp(0.78 + 0.5 * sunCol.g * sunI, 0.22, nightK), lerp(0.80 + 0.45 * sunCol.b * sunI, 0.34, nightK));
    for (let i = 0; i < CLOUDS; i++) {
      const cd = cloudDefs[i];
      const az = cd.az + time * 0.0016 * cd.sp, R = 1250;
      dummy.position.set(camera.position.x + Math.cos(az) * R, 40 + Math.sin(cd.el) * R, camera.position.z + Math.sin(az) * R);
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
    if (b > 0.0005) applyGrade(b);
  }

  const fluteUse = () => playEpisode(0);
  const interactables = [{ id: 'story-flute', pos: anchors.stage, radius: 4.2, label: 'Watch the story: the flute under the kadamba', priority: 0.5, enabled: () => enabled && blend > 0.6 && ep.phase === 'idle', onUse: fluteUse }];

  setupTableau();
  updateActors(1 / 60, 0, cam);

  const api = {
    onChange: null,
    episodes: () => EPISODES.map((e) => ({ id: e.id, title: e.title, leela: e.leela, duration: e.duration, lines: e.lines.map((l) => l[1]) })),
    playEpisode: (i) => playEpisode(i, false),
    playAll: () => playEpisode(0, true),
    next: () => playEpisode((ep.phase === 'idle' ? -1 : (ep.phase === 'in' ? ep.pending : ep.index)) + 1, ep.all),
    pause(on = true) { if (ep.phase === 'run') { ep.paused = Boolean(on); notify(true); } },
    togglePause() { if (ep.phase === 'idle') playEpisode(0); else api.pause(!ep.paused); },
    stop,
    // scrub forward (tests, previews): the picture is simulated step by step, the sound skips silently to the new time
    seek(t) {
      if (ep.phase !== 'run') return;
      const target = Math.max(0, Math.min(ep.def.duration - 0.1, t));
      audio.stop(); seeking = true;
      while (ep.t < target) { const s = Math.min(1 / 30, target - ep.t); runEpisode(s); updateActors(s, ep.t, cam); }
      seeking = false;
    },
    setCaptions: (on) => ui.setCaptions(on),
    knobs: () => ({ ...knobs }),
    setKnob(key, v) { if (key in knobs) { knobs[key] = clamp01(Number(v) || 0); applyKnobs(); } },
    status: () => ({ active: ep.phase !== 'idle', phase: ep.phase, index: ep.phase === 'in' ? ep.pending : ep.index, title: (EPISODES[ep.phase === 'in' ? ep.pending : ep.index] || {}).title || '', t: ep.t, duration: ep.def?.duration || 0, paused: ep.paused, all: ep.all, owningCamera: ep.owning }),
  };

  return {
    group, anchors, lightDefs: [lightDef], interactables, look, story: api,
    ...api,
    mountPanel: (body) => ui.mountPanel(body, api),
    setEnabled(on) { enabled = Boolean(on); if (!enabled && ep.phase !== 'idle') end(); },
    playFlute: fluteUse,
    update, updateLighting,
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      figures.visible = prewarm || blend > 0.004;
      atmo.visible = prewarm || blend > 0.0005;
      petals.visible = fireflies.visible = true;
      fig.uniforms.uStoryFade.value = prewarm ? 1 : blend;
      for (const m of skinned) m.castShadow = prewarm || blend > 0.5;
    },
    telemetry() {
      const on = blend > 0.0005;
      const figs = figures.visible ? 6 : 0;
      return {
        enabled, blend: Math.round(blend * 1000) / 1000, drawCalls: on ? figs + 1 + (petals.visible ? 1 : 0) + (fireflies.visible ? 1 : 0) : 0, triangles: tris,
        actors: { K: [Math.round(K.pos.x * 100) / 100, Math.round(-K.pos.z * 100) / 100], B: [Math.round(B.pos.x * 100) / 100, Math.round(-B.pos.z * 100) / 100] },
        stage: SF.anchor ? { gokul: true, x: SF.anchor.x, y: SF.anchor.y, turn: Math.round(SF.dth * 1000) / 1000 } : null,
        episode: ep.phase === 'idle' ? null : { id: ep.def?.id || EPISODES[ep.pending]?.id, phase: ep.phase, t: Math.round(ep.t * 100) / 100, shot: ep.shot, cue: ep.cue, paused: ep.paused },
        music: { idx: mus.idx, on: musicOn(ep.phase === 'run' ? ep.t : animT), fingers: K.fingerLift.map((f) => Math.round(f * 100) / 100) },
        audio: audio.telemetry(), knobs: { ...knobs },
        sight: { ms: Math.round(sight.ms * 10) / 10, nudged: sight.nudged, checks: sight.checks, nudge: [Math.round(nudge.x * 100) / 100, Math.round(nudge.y * 100) / 100, Math.round(nudge.z * 100) / 100] },
      };
    },
    dispose() {
      if (ep.phase !== 'idle') end();
      applyGrade(0);
      audio.dispose();
      ui.dispose();
      canvas?.removeEventListener?.('pointerdown', onUser);
      canvas?.removeEventListener?.('wheel', onUser);
      for (const d of disposables) d.dispose?.();
      for (const m of skinned) m.skeleton?.dispose?.();
      clouds.dispose?.();
      hCache.clear();
      group.removeFromParent();
    },
  };
}
