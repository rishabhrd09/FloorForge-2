// Dream Lake City — the six story episodes (leelas) of Bal Krishna and Balram.
// Pure data + small cue functions run by the director in ./story.js. Positions are plan coordinates (x east, y north,
// metres); camera heights are metres above the ground under the eye / target. Each episode:
//   id, title, leela (Sanskrit / Hindi name in Latin transliteration), place, hour, rain, duration
//   lines: [[t, text]]        narration captions (English)
//   score: { bpm, at, phrase } bansuri melody; its note onsets drive Krishna's fingering, petals and the audio
//   setup(D)                   place everyone (runs behind the fade-in, may allocate)
//   cues: [[t, fn(D)]]         one-shot beats, in time order
//   tick(D, t, dt)             continuous direction (no allocation)
//   shots: [{ t, eye, target, fov, to?, track? }]  camera; `to` dolly end, `track` 'K' | 'B' | 'KB' offsets eye/target
// Everything is gentle, family-friendly and celebrates sharing, care for the animals, music and joy.

// Melody notation: tokens 'G2' = Ga for 2 beats; degrees S R G M P D N, ' = upper octave, _ = lower octave,
// '-1' rest; a leading '~' glides into the note, a leading '^' adds a grace note from above.
const SEMI = { S: 0, R: 2, G: 4, M: 5, P: 7, D: 9, N: 11 };
export function parsePhrase(text) {
  const out = [];
  let beat = 0;
  for (const tok of text.trim().split(/\s+/)) {
    const m = /^([~^]?)([SRGMPDN-])(['_]?)([\d.]+)$/.exec(tok);
    if (!m) continue;
    const len = Number(m[4]);
    if (m[2] !== '-') out.push({ beat, semi: SEMI[m[2]] + (m[3] === "'" ? 12 : m[3] === '_' ? -12 : 0), len, glide: m[1] === '~', grace: m[1] === '^' });
    beat += len;
  }
  return { notes: out, beats: beat };
}

// Bansuri fingering (holes from the blowing end; 1 = open). Low Pa with all holes closed, Sa with three open, the
// upper octave by overblowing with the same fingers.
const FING = {
  '-5': [0, 0, 0, 0, 0, 0], '-3': [0, 0, 0, 0, 0, 1], '-1': [0, 0, 0, 0, 1, 1], 0: [0, 0, 0, 1, 1, 1], 2: [0, 0, 1, 1, 1, 1], 4: [0, 1, 1, 1, 1, 1],
  5: [1, 0, 1, 1, 1, 1], 7: [0, 0, 0, 0, 0, 0], 9: [0, 0, 0, 0, 0, 1], 11: [0, 0, 0, 0, 1, 1], 12: [0, 0, 0, 1, 1, 1], 14: [0, 0, 1, 1, 1, 1], 16: [0, 1, 1, 1, 1, 1],
};
export function fingering(semi) { return FING[semi] || FING[((semi % 12) + 12) % 12] || FING[0]; }

// Original phrases in a Bhoopali / Pahadi flavour (S R G P D), composed for this sample.
const VENU = parsePhrase(`
  ^G2 R1 S1 D_1 S1 ~R2 G1 P1 G1 R1 S3 -1
  G1 P1 ~D2 S'2 D1 P1 G1 R1 ~G2 P3 -1
  S'1 R'1 S'1 D1 P1 D1 P1 G1 R1 G1 ~P2 ^G2 R1 S1 D_1 S1 S3 -1`);
const CALL = parsePhrase(`P1 D1 ^S'2 D1 P1 ~G2 R1 G1 P1 ~D1 S'3`);
const DANCE = parsePhrase(`
  S1 R1 G1 P1 G1 R1 ~G2 P1 D1 S'1 D1 P1 G1 ~P2
  G1 G1 P1 D1 S'1 D1 P1 G1 R1 G1 R1 S1 D_1 S1 ~R2
  P1 P1 D1 S'1 ~R'2 S'1 D1 P1 D1 P1 G1 ~R2 S2`);
const SWING = parsePhrase(`G2 P2 D2 P2 G2 R2 S4 R2 G2 P2 G2 R2 S2 D_4 S2 R2 G2 P2 ~D2 S'2 D2 P2 S4`);
const SANDHYA = parsePhrase(`
  -2 D_2 S2 R2 ~G4 R2 S2 D_2 S4 -2
  P2 D2 S'2 D2 P2 G2 R2 ~G2 P2 G2 R2 S6`);

const PI = Math.PI;

export const EPISODES = [
  // ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'venu', title: 'The Flute under the Kadamba', leela: 'Venu Gaan', hour: 17.15, rain: false, duration: 50,
    place: [169.6, 104.6],
    lines: [
      [5, 'Under the kadamba tree, little Krishna lifts his bamboo flute to his lips.'],
      [15, 'The calves forget their grass; the peacocks come walking, and Balram listens with closed eyes.'],
      [31, 'Every note drifts away on the breeze like a petal — and the whole grove grows still and happy.'],
    ],
    score: { bpm: 84, at: 4.6, phrase: VENU, drone: true, title: 'venu' },
    setup(D) {
      D.sitFloor(D.K, 169.3, 104.8, 168.3, 102.5);
      D.placeChild(D.B, 170.75, 104.25, 169.4, 104.6);
      D.placeCalf(0, 175.0, 100.2, 170, 104); D.placeCalf(1, 164.4, 100.4, 169, 104); D.placeCalf(2, 173.8, 108.6, 170, 104);
      D.placePeacock(0, 163.8, 107.0, 168, 105); D.placePeacock(1, 175.6, 106.8, 171, 105); D.placePeacock(2, 166.2, 99.8, 168, 104);
      D.K.flutePlace = 'sash'; D.K.face.smile = 0.5;
      D.B.pose.hips = 1; D.B.face.smile = 0.55; D.B.lookAt(D.head(D.K), 1);
      D.K.lookAt(D.head(D.B), 1);
    },
    cues: [
      [1.4, (D) => { D.K.lookAt(D.v(169.4, 104.5, 0.35), 1); D.K.face.brow = 0.3; }],
      [2.4, (D) => { D.K.flutePlace = 'hands'; D.K.pose.flute = 1; D.K.tribhanga = 0; D.K.lookAt(D.v(167.2, 101.0, 0.9), 0.6); D.K.face.smile = 0.25; D.K.face.pucker = 0.7; D.K.face.open = 0.9; }],
      [5.0, (D) => { D.walkCalf(0, 171.4, 103.2, 0.45); D.walkCalf(1, 169.95, 105.4, 0.42); D.B.bounce = 0.4; }],
      [8.5, (D) => { D.walkCalf(2, 171.6, 105.9, 0.4); }],
      [11, (D) => { D.B.face.open = 0.25; D.B.face.smile = 0.75; D.B.headTilt = 0.12; }],
      [15, (D) => { D.walkPeacock(0, 167.4, 105.9, 0.3); D.walkPeacock(1, 172.6, 105.6, 0.3); }],
      [19.0, (D) => { const c = D.calves[1], [x, z] = D.sc(169.2, 103.3); c.faceYaw = Math.atan2(x - c.pos.x, z - c.pos.z); c.lie = 1; c.lookAt(D.head(D.K), 1); }],
      [20, (D) => { D.calves[0].graze = 0; D.calves[1].lookAt(D.head(D.K), 1); D.calves[0].lookAt(D.head(D.K), 1); D.calves[2].lookAt(D.head(D.K), 1); }],
      [23, (D) => { D.peacocks[0].fan = 1; D.peacocks[0].faceTo(...D.sc(169.2, 104.6)); }],
      [26.5, (D) => { D.peacocks[1].fan = 1; D.peacocks[1].shiver = 1; D.peacocks[1].faceTo(...D.sc(169.4, 104.6)); D.peacocks[0].shiver = 1; }],
      [30, (D) => { D.petalBurst(1.0); D.B.face.open = 1; D.B.lookAt(D.head(D.K), 1); }],
      [33, (D) => { D.B.face.open = 0.3; }],
      [43.6, (D) => { D.K.pose.flute = 0; D.K.face.pucker = 0; D.K.face.smile = 0.95; D.K.face.open = 1; D.K.tribhanga = 0.3; D.K.lookAt(D.head(D.B), 1); D.B.face.open = 1; D.B.face.smile = 1; D.B.lookAt(D.head(D.K), 1); D.B.bounce = 0; }],
      [44.6, (D) => { D.K.flutePlace = 'sash'; }],
      [46.2, (D) => { D.K.gazeCam = 0.75; D.B.gazeCam = 0.5; D.peacocks[0].fan = 0; }],
    ],
    tick(D, t) {
      // Balram nods on the beat while he listens; the calves graze a little between turns of the head
      D.B._nod = D.musicOn() ? Math.sin(D.beatPhase() * PI * 2) * 0.035 : 0;
      D.calves[2].graze = t > 12 && t < 20 ? 1 : 0;
    },
    shots: [
      { t: 0, eye: [164.4, 97.6, 2.3], to: [165.4, 98.9, 1.8], target: [169.9, 104.6, 0.8], fov: 40 },
      { t: 6.5, eye: [168.1, 102.9, 0.75], to: [168.35, 103.25, 0.68], target: [169.3, 104.8, 0.5], fov: 30 },
      { t: 13, eye: [174.5, 101.3, 1.05], target: [170.6, 104.0, 0.55], fov: 36 },
      { t: 18.5, eye: [169.9, 102.8, 0.92], to: [170.1, 103.1, 0.9], target: [170.75, 104.25, 0.84], fov: 26 },
      { t: 24, eye: [166.3, 103.0, 0.45], target: [168.4, 105.3, 0.5], fov: 42 },
      // the beauty close-up: Krishna seated with his flute, the calf resting at his side, the low sun behind
      { t: 31, eye: [168.45, 103.6, 0.62], to: [168.55, 103.7, 0.6], target: [169.15, 104.85, 0.48], fov: 26 },
      { t: 37, eye: [165.8, 99.4, 1.2], to: [164.6, 98.2, 3.4], target: [169.9, 104.8, 0.8], fov: 42 },
      { t: 43.2, eye: [169.0, 102.6, 0.85], target: [169.9, 104.6, 0.6], fov: 32 },
    ],
  },
  // ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'gocharan', title: 'Leading the Calves to Pasture', leela: 'Go-charan', hour: 6.75, rain: false, duration: 46,
    place: [158.5, 62.0],
    // staging prefers the Gokul village when it exists (see story.js resolveStage); facing = plan angle the set faces
    stage: { anchors: ['lane', 'gaushala'], origin: [157.9, 62.8], facing: Math.PI / 2 }, // the walk runs east along the lane, ending in the open by the ghat path
    lines: [
      [4, 'At sunrise the brothers lead the calves out of the gaushala to the sweet grass.'],
      [14, 'Krishna skips ahead and keeps looking back; Balram walks slowly, one hand on the smallest calf.'],
      [24, 'One call of the flute, and every calf comes running to him.'],
    ],
    score: { bpm: 95, at: 21.5, phrase: CALL, drone: true, title: 'call' },
    setup(D) {
      D.placeChild(D.K, 152.9, 62.8, 160, 65);
      D.placeChild(D.B, 152.1, 64.0, 160, 65);
      D.placeCalf(0, 151.7, 62.9, 160, 65, 0.85); D.placeCalf(1, 153.6, 64.6, 160, 65); D.placeCalf(2, 151.0, 64.7, 160, 65);
      D.hidePeacocks();
      D.K.joy = 1; D.K.face.smile = 0.85; D.B.face.smile = 0.6; D.B.pose.reachR = 1; D.K.flutePlace = 'sash';
    },
    cues: [
      [0.3, (D) => { D.walk(D.K, 157.6, 61.9, 1.05); D.walk(D.B, 163.2, 60.8, 0.5); D.walkCalf(1, 160.6, 62.1, 0.45); D.walkCalf(2, 158.2, 63.1, 0.42); }],
      [4.6, (D) => { D.K.lookAt(D.head(D.B), 1); D.K.pose.wave = 1; D.K.face.jaw = 0.25; }],
      [7.4, (D) => { D.K.pose.wave = 0; D.K.face.jaw = 0; D.walk(D.K, 161.6, 60.8, 1.0); D.K.lookAt(D.head(D.B), 0.6); }],
      [12, (D) => { D.K.lookAt(null); D.walk(D.K, 165.6, 60.2, 1.0); }],
      [16.5, (D) => { D.K.lookAt(D.head(D.B), 1); D.K.face.smile = 1; }],
      [19, (D) => { D.K.lookAt(D.v(160, 65.3, 0.6), 1); D.K.crouch = 0.1; }],
      [20.2, (D) => { D.K.flutePlace = 'hands'; D.K.pose.flute = 1; D.K.crouch = 0; D.K.joy = 0.2; D.K.face.pucker = 0.7; D.K.face.open = 0.8; D.K.tribhanga = 0.8; }],
      [24, (D) => { for (let i = 0; i < 3; i++) D.calves[i].lookAt(D.head(D.K), 1); }],
      [25.2, (D) => { D.walkCalf(1, 164.8, 59.3, 0.95); D.walkCalf(2, 164.6, 61.1, 0.9); }],
      [27.5, (D) => { D.B.pose.reachR = 0; D.walkCalf(0, 166.4, 61.4, 0.8); D.B.face.smile = 1; D.B.face.jaw = 0.3; }],
      [31.2, (D) => { D.K.pose.flute = 0; D.K.face.pucker = 0; D.K.face.open = 1; D.K.face.smile = 1; D.K.tribhanga = 0; }],
      [32.2, (D) => { D.K.flutePlace = 'sash'; D.K.lookAt(D.head(D.calves[1]), 1); D.B.face.jaw = 0; }],
      [33.0, (D) => { D.K.pose.reachL = 1; }],
      [37.5, (D) => { D.K.pose.reachL = 0; D.walk(D.B, 164.6, 59.9, 0.5); D.B.lookAt(D.head(D.K), 1); D.K.lookAt(D.head(D.B), 1); }],
      [40.5, (D) => { D.B.pose.reachL = 1; D.faceDir(D.K, 1, 0.15); D.faceDir(D.B, 1, 0.15); D.K.lookAt(D.v(185, 66, 6), 0.8); D.B.lookAt(D.v(185, 66, 6), 0.8); }],
    ],
    tick(D, t) {
      // the little calf walks at Balram's right hand, which rests on its back
      const c = D.calves[0];
      if (t < 27.5) { D.besideOf(D.B, c, -0.42, 0.05); D.backOf(c, D.B.targets.reachR); }
      if (t >= 33 && t < 37.5) D.muzzleOf(D.calves[1], D.K.targets.reachL);
      if (t >= 40.5) D.shoulderOf(D.K, -1, D.B.targets.reachL);
      // Krishna glances back over his shoulder while he skips
      if (t > 7.4 && t < 12) D.K.lookW = 0.5 + 0.3 * Math.sin(t * 2.1);
    },
    shots: [
      { t: 0, eye: [153.6, 57.7, 1.25], target: [153.4, 63.3, 0.75], fov: 38, track: 'KB' },
      { t: 8, eye: [163.8, 59.1, 0.55], target: [158.6, 62.1, 0.8], fov: 34 },
      { t: 14, eye: [2.2, -1.9, 1.0], target: [0, 0, 0.82], fov: 32, track: 'K' },
      { t: 20, eye: [167.9, 58.9, 1.0], to: [167.6, 59.2, 1.0], target: [165.6, 60.2, 0.9], fov: 27 },
      { t: 25.5, eye: [169.4, 55.9, 2.4], target: [163.8, 61.5, 0.4], fov: 40 },
      { t: 33.5, eye: [167.6, 58.4, 0.85], target: [165.5, 60.3, 0.65], fov: 30 },
      { t: 39.5, eye: [160.4, 62.5, 1.35], to: [161.3, 62.1, 1.3], target: [176, 61.5, 2.2], fov: 46 },
    ],
    // the same beats framed by hand in the Gokul lane (absolute plan coords): the cameras stay in the open lane,
    // clear of the cowherd huts' verandahs south of it and the Nand Bhavan gate steps north of it
    gokulShots: [
      { t: 0, eye: [248.8, 98.7, 1.25], target: [248.6, 104.3, 0.75], fov: 38, track: 'KB', gk: true },
      { t: 8, eye: [261.6, 103.2, 0.9], target: [255.2, 103.0, 0.8], fov: 30, gk: true },
      { t: 14, eye: [263.4, 104.9, 1.05], to: [263.1, 104.7, 1.05], target: [258.4, 102.4, 0.8], fov: 36, gk: true },
      { t: 20, eye: [261.6, 106.0, 1.0], to: [261.3, 105.8, 1.0], target: [258.4, 102.2, 0.85], fov: 30, gk: true },
      { t: 25.5, eye: [264.5, 108.0, 2.4], target: [258.6, 102.0, 0.5], fov: 40, gk: true },
      { t: 33.5, eye: [262.6, 98.6, 1.3], target: [258.9, 101.7, 0.72], fov: 36, gk: true },
      { t: 39.5, eye: [261.8, 99.4, 1.0], to: [262.2, 99.1, 1.05], target: [259.2, 101.5, 0.9], fov: 36, gk: true },
    ],
  },
  // ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'makhan', title: 'A Pot of Butter to Share', leela: 'Makhan Leela', hour: 10.0, rain: false, duration: 46,
    place: [166.0, 101.8],
    stage: { anchors: ['courtyard', 'churn'], origin: [166.0, 102.05], facing: -Math.PI / 2 }, // the open courtyard leaves room for the cameras
    lines: [
      [4, 'Mother Yashoda has churned fresh makhan, and the brothers sit down with the pot between them.'],
      [16, 'Krishna gives the first handful to Balram, and then a little to the calf who came to watch.'],
      [30, 'Butter tastes best when it is shared — and the laughter tastes even better.'],
    ],
    score: null,
    setup(D) {
      // the brothers sit cross-legged on the ground with the butter pot between them
      D.sitFloor(D.K, 166.36, 102.05, 166.36, 101.0);
      D.sitFloor(D.B, 165.64, 102.05, 165.64, 101.0);
      D.placePot(166.0, 101.98, false);
      D.placeCalf(0, 170.2, 99.6, 166, 101); D.placeCalf(1, 160.0, 99.0, 163, 102); D.placeCalf(2, 171.0, 104.2, 168, 104);
      D.calves[1].graze = 1; D.calves[2].graze = 1;
      D.hidePeacocks();
      D.K.pose.hips = 1; D.B.pose.hips = 1;
      D.K.lookAt(D.head(D.B), 1); D.B.lookAt(D.head(D.K), 1); D.K.face.smile = 0.8; D.B.face.smile = 0.7; D.K.flutePlace = 'sash';
    },
    cues: [
      [2.8, (D) => { D.K.lookAt(D.potTop(), 1); D.K.lean = 0.25; D.K.pose.hips = 0; D.K.pose.reachR = 1; D.potTarget(D.K.targets.reachR, -0.03); }],
      [4.8, (D) => { D.K.butter.R = 1; D.K.face.brow = 0.6; }],
      [5.6, (D) => { D.K.lean = 0; D.K.lookAt(D.head(D.B), 1); D.handover(D.K.targets.reachR, D.B, D.K); }],
      [6.6, (D) => { D.B.pose.hips = 0; D.B.pose.reachL = 1; D.handover(D.B.targets.reachL, D.B, D.K); D.B.face.brow = 0.5; }],
      [7.8, (D) => { D.K.butter.R = 0; D.B.butter.L = 1; D.K.pose.reachR = 0; D.K.pose.hips = 1; }],
      [8.4, (D) => { D.B.pose.reachL = 0; D.B.eatSide = 'L'; D.B.pose.eat = 1; D.B.face.jaw = 0.35; }],
      [9.6, (D) => { D.B.butter.L = 0; D.B.chew = 1; D.B.face.jaw = 0; D.K.face.jaw = 0.35; D.K.face.smile = 1; D.K.headTilt = -0.12; }],
      [11, (D) => { D.B.pose.eat = 0; D.B.pose.hips = 1; D.B.chew = 0; D.K.face.jaw = 0; D.K.headTilt = 0; D.K.pose.hips = 0; D.K.pose.reachR = 1; D.potTarget(D.K.targets.reachR, 0.02); D.K.lean = 0.22; D.K.lookAt(D.potTop(), 1); }],
      [12.8, (D) => { D.K.butter.R = 1; D.walkCalf(0, 166.7, 100.9, 0.4); }],
      [13.6, (D) => { D.K.lean = 0; D.K.pose.reachR = 0; D.K.eatSide = 'R'; D.K.pose.eat = 1; D.K.lookAt(D.v(166.3, 100.0, 0.6), 1); }],
      [14.6, (D) => { D.K.butter.R = 0.45; D.K.chew = 1; D.K.butterCheek = 1; }],
      [16.4, (D) => { D.K.chew = 0; D.K.face.laugh = 0.9; D.B.face.laugh = 0.6; D.K.headTilt = 0.1; }],
      [17.5, (D) => { D.K.face.laugh = 0; D.B.face.laugh = 0; D.K.headTilt = 0; D.K.pose.eat = 0; D.K.chew = 0; D.K.lookAt(D.head(D.calves[0]), 1); D.calves[0].lookAt(D.head(D.K), 1); }],
      [18.6, (D) => { D.K.pose.reachR = 1; D.K.butter.R = 1; D.K.face.smile = 1; D.K.face.brow = 0.5; }],
      [21.0, (D) => { D.calves[0].graze = 0.35; D.K.face.jaw = 0.4; D.K.headTilt = -0.15; D.B.pose.hips = 0; D.B.pose.clap = 1; D.B.face.jaw = 0.3; D.B.lookAt(D.head(D.calves[0]), 1); }],
      [23.4, (D) => { D.K.butter.R = 0; }],
      [25.0, (D) => { D.K.pose.reachR = 0; D.K.pose.hips = 1; D.K.face.jaw = 0; D.K.headTilt = 0; D.B.pose.clap = 0; D.B.face.jaw = 0; D.calves[0].graze = 0; D.K.lookAt(D.head(D.B), 1); D.B.lookAt(D.potTop(), 1); }],
      [26.2, (D) => { D.B.pose.hips = 0; D.B.lean = 0.22; D.B.pose.reachL = 1; D.potTarget(D.B.targets.reachL, -0.01); }],
      [28.0, (D) => { D.B.butter.L = 1; }],
      [28.8, (D) => { D.B.lean = 0; D.B.lookAt(D.head(D.K), 1); D.mouthOf(D.K, D.B.targets.reachL); D.K.face.jaw = 0.4; D.K.face.brow = 0.6; }],
      [31.2, (D) => { D.B.butter.L = 0; D.K.chew = 1; D.K.face.jaw = 0; D.K.face.smile = 1; }],
      [33.2, (D) => { D.K.chew = 0; D.K.face.laugh = 1; D.B.face.laugh = 0.8; }],
      [32.2, (D) => { D.B.pose.reachL = 0; D.B.pose.hips = 1; D.B.face.jaw = 0.3; D.B.headTilt = 0.1; }],
      [35.0, (D) => { D.K.face.laugh = 0.3; D.B.face.laugh = 0.3; D.K.chew = 0; D.B.face.jaw = 0; D.B.headTilt = 0; D.K.pose.hips = 0; D.K.pose.reachR = 1; D.B.pose.hips = 0; D.B.pose.reachL = 1; }],
      [40.5, (D) => { D.K.gazeCam = 0.8; D.B.gazeCam = 0.6; D.K.face.smile = 1; D.B.face.smile = 1; }],
    ],
    tick(D, t) {
      if (t >= 12.8 && t < 25) D.besideOf(D.K, D.calves[0], 0.12, 0.95, true);
      if (t >= 18.6 && t < 25) D.muzzleOf(D.calves[0], D.K.targets.reachR);
      if (t >= 35) { D.shoulderOf(D.B, 1, D.K.targets.reachR); D.shoulderOf(D.K, -1, D.B.targets.reachL); }
      D.chewing(D.K, t); D.chewing(D.B, t);
    },
    shots: [
      { t: 0, eye: [166.0, 97.6, 1.6], to: [166.0, 98.6, 1.3], target: [166.0, 101.9, 0.55], fov: 36 },
      { t: 6, eye: [165.0, 100.5, 0.66], target: [165.85, 102.0, 0.48], fov: 30 },
      { t: 12, eye: [167.3, 100.3, 0.64], target: [166.3, 102.0, 0.48], fov: 30 },
      // the beauty close-up: Krishna with butter on his fingers, delighted
      { t: 15.8, eye: [166.12, 101.0, 0.58], to: [166.15, 101.08, 0.56], target: [166.36, 102.05, 0.44], fov: 30 },
      { t: 17.8, eye: [164.6, 100.0, 0.8], target: [166.3, 101.6, 0.42], fov: 34 },
      { t: 25.5, eye: [165.3, 100.7, 0.7], to: [165.45, 100.85, 0.7], target: [165.95, 102.0, 0.5], fov: 28 },
      { t: 34, eye: [166.0, 99.4, 0.62], to: [166.0, 99.9, 0.62], target: [166.0, 102.0, 0.45], fov: 32 }
    ],
    // in the Nand Bhavan aangan (absolute plan coords): the brothers sit facing each other across the pot, so the
    // cameras keep to the open north side of the courtyard where both faces read
    gokulShots: [
      { t: 0, eye: [250.4, 126.7, 1.3], to: [250.4, 126.1, 1.1], target: [250.4, 123.5, 0.5], fov: 36, gk: true },
      { t: 6, eye: [251.4, 124.95, 0.66], target: [250.55, 123.45, 0.48], fov: 30, gk: true },
      { t: 12, eye: [249.1, 125.15, 0.64], target: [250.1, 123.45, 0.48], fov: 30, gk: true },
      // the beauty: Krishna with butter on his fingers, delighted, Balram laughing beside him
      { t: 15.8, eye: [250.55, 124.85, 0.58], to: [250.5, 124.76, 0.56], target: [250.3, 123.42, 0.44], fov: 32, gk: true },
      { t: 17.8, eye: [250.9, 125.9, 0.8], target: [250.4, 123.5, 0.42], fov: 36, gk: true },
      { t: 25.5, eye: [251.1, 124.75, 0.7], to: [250.95, 124.6, 0.7], target: [250.45, 123.45, 0.5], fov: 28, gk: true },
      { t: 34, eye: [250.4, 126.05, 0.62], to: [250.4, 125.55, 0.62], target: [250.4, 123.45, 0.45], fov: 32, gk: true },
    ],
  },
  // ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'mayur', title: 'The Peacock Dance in the First Rain', leela: 'Mayur Nritya', hour: 15.6, rain: true, duration: 50,
    place: [166.8, 105.0],
    lines: [
      [3, 'The first monsoon clouds roll in, and the first drops fall on the warm earth.'],
      [12, 'The peacocks open their great fans — and Krishna dances with them, his anklet bells ringing.'],
      [28, 'Balram claps the rhythm, laughing, until he cannot help joining the dance.'],
    ],
    score: { bpm: 76, at: 6.2, phrase: DANCE, drone: true, bells: true, title: 'dance', noFlute: true },
    setup(D) {
      D.placeChild(D.K, 166.8, 105.0, 166.4, 102.4);
      D.placeChild(D.B, 168.3, 104.4, 166.8, 105.0);
      D.placePeacock(0, 165.2, 106.3, 166.8, 105.0); D.placePeacock(1, 168.6, 106.1, 166.8, 105.0); D.placePeacock(2, 166.8, 107.4, 166.8, 105.0);
      D.placeCalf(0, 171.4, 102.2, 167.8, 104.4); D.hideCalves(1);
      D.K.pose.hold = 1; D.holdAt(D.K, 0.24, 0.02); D.K.featherHand = 1; D.K.lookAt(D.v(166.6, 103.4, 6.0), 1);
      D.K.face.smile = 0.5; D.K.face.open = 1.1; D.K.face.brow = 0.8; D.K.face.jaw = 0.12; // wonder
      D.B.lookAt(D.v(167.8, 102.4, 6.0), 0.7); D.B.face.smile = 0.6; D.K.flutePlace = 'sash';
    },
    cues: [
      [3.4, (D) => { D.peacockCall(1); }],
      [4.2, (D) => { for (let i = 0; i < 3; i++) { D.peacocks[i].fan = 1; } D.K.lookAt(D.head(D.peacocks[0]), 1); D.K.face.open = 1; }],
      [5.6, (D) => { for (let i = 0; i < 3; i++) D.peacocks[i].shiver = 1; D.K.pose.hold = 0; D.K.face.smile = 1; D.B.lookAt(D.head(D.K), 1); }],
      [6.2, (D) => { D.K.danceW = 1; D.K.pose.dance = 1; D.K.lookAt(null); D.dancing(D.K, true); D.B.pose.clap = 1; D.B.face.smile = 1; D.K.face.brow = 0.2; D.K.face.jaw = 0; D.K.face.laugh = 0.8; }],
      [14, (D) => { D.peacockCall(0); }],
      [26, (D) => { D.peacockCall(2); D.K.gazeCam = 0.4; D.K.face.laugh = 1; D.B.face.laugh = 0.7; }],
      [34.5, (D) => { D.B.pose.clap = 0; D.B.danceW = 0.7; D.B.pose.dance = 0.8; D.dancing(D.B, true); D.B.face.jaw = 0.25; }],
      [45.0, (D) => { D.dancing(D.K, false); D.dancing(D.B, false); D.K.pose.dance = 0; D.B.pose.dance = 0; D.K.pose.hold = 1; D.holdAt(D.K, 0.3, 0.32); D.K.lookAt(D.v(166.8, 103.4, 6), 1); D.K.face.laugh = 0; D.B.face.laugh = 0; D.K.face.jaw = 0.35; D.B.face.jaw = 0.3; D.B.lookAt(D.head(D.K), 1); }],
      [47.2, (D) => { D.K.danceW = 0; D.B.danceW = 0; D.K.gazeCam = 0.8; D.B.gazeCam = 0.5; D.K.face.jaw = 0; D.B.face.jaw = 0; }],
    ],
    tick(D, t) {
      // the peacocks turn slowly while they display, showing the fan and then its back, like real birds do
      for (let i = 0; i < 3; i++) D.peacocks[i].turnSpin = t > 8 ? Math.sin(t * 0.35 + i * 2.1) * 0.9 : 0;
    },
    shots: [
      { t: 0, eye: [163.4, 100.8, 1.9], to: [163.8, 101.3, 1.6], target: [166.8, 105.4, 0.9], fov: 42 },
      // wonder: the feather held up, his eyes on the clouds
      { t: 1.4, eye: [167.45, 103.55, 0.5], to: [167.4, 103.62, 0.52], target: [166.8, 105.0, 0.68], fov: 34 },
      { t: 4.4, eye: [164.8, 103.8, 0.45], target: [165.3, 106.4, 0.8], fov: 36 },
      { t: 9, eye: [-1.2, -2.7, 1.0], target: [0, 0, 0.72], fov: 34, track: 'K' },
      { t: 17, eye: [167.1, 103.65, 0.95], target: [168.3, 104.4, 0.82], fov: 28 },
      { t: 22, eye: [165.7, 103.7, 0.22], target: [166.8, 105.0, 0.26], fov: 32, track: 'K', abs: true },
      { t: 27, orbit: { r: 2.9, h: 1.05, a0: -2.1, a1: -0.6, fov: 36 }, track: 'K' },
      { t: 36, eye: [169.8, 101.4, 1.6], target: [167.2, 105.4, 0.85], fov: 40 },
      { t: 44.5, eye: [166.8, 102.3, 1.0], target: [167.5, 104.8, 0.9], fov: 32 },
    ],
  },
  // ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'jhula', title: 'The Flower Swing', leela: 'Jhulan Leela', hour: 16.6, rain: false, duration: 44,
    place: [178.0, 106.5],
    stage: { anchors: ['swing'], origin: [178.0, 106.5], facing: Math.PI / 2 },
    lines: [
      [4, 'The swing under the pink mandap is wound with marigolds and jasmine.'],
      [15, 'Balram pushes, gently and then higher, and Krishna laughs at every swoop.'],
      [29, 'Back and forth, back and forth — the garland flutters a moment behind, like a happy song.'],
    ],
    score: { bpm: 'swing', at: 2.0, phrase: SWING, drone: true, title: 'swing', noFlute: true },
    setup(D) {
      D.hideJhula(true);
      D.placeSwing();
      D.seatOnSwing(D.K);
      D.placeChild(D.B, 178.0, 105.05, 178.0, 107);
      D.placeCalf(0, 181.6, 104.4, 178, 106); D.calves[0].graze = 1; D.hideCalves(1);
      D.placePeacock(0, 174.6, 104.8, 178, 106); D.hidePeacocks(1);
      D.K.pose.ropes = 1; D.K.face.smile = 0.85; D.K.kick = 0.2; D.B.face.smile = 0.7; D.K.flutePlace = 'sash';
    },
    cues: [
      [1.2, (D) => { D.swing.push = 0.5; }],
      [9, (D) => { D.swing.push = 0.85; D.K.face.laugh = 0.7; }],
      [17, (D) => { D.swing.push = 1.0; D.K.face.laugh = 1; D.K.headTilt = -0.12; D.B.face.laugh = 0.6; }],
      [22, (D) => { D.K.face.laugh = 0.4; D.K.headTilt = 0; D.B.face.laugh = 0; }],
      [33, (D) => { D.swing.push = 0.4; }],
      [38, (D) => { D.swing.push = 0; D.K.gazeCam = 0.7; D.B.gazeCam = 0.4; }],
    ],
    tick(D, t, dt) { D.stepSwing(t, dt); },
    shots: [
      { t: 0, eye: [178.0, 110.4, 1.5], to: [178.0, 109.6, 1.35], target: [178.0, 106.5, 1.05], fov: 42 },
      { t: 8.5, eye: [174.5, 106.4, 1.25], target: [178.0, 106.6, 1.05], fov: 40 },
      { t: 16, eye: [178.0, 108.6, 1.05], target: [178.0, 106.6, 0.95], fov: 30, follow: 'swing' },
      { t: 24, eye: [177.1, 104.4, 1.35], target: [178.0, 106.4, 0.95], fov: 34 },
      { t: 31, eye: [179.6, 108.6, 0.3], target: [178.0, 106.7, 1.5], fov: 48 },
      { t: 37.5, eye: [181.8, 110.8, 2.1], to: [182.4, 111.4, 2.6], target: [178.0, 106.5, 1.0], fov: 40 },
    ],
    // in the Nand Bhavan courtyard: Balram pushes from the north, so every camera keeps to the south half and
    // looks past Krishna's shoulder at both faces, clear of the kadamba trunk just west of the swing
    gokulShots: [
      { t: 0, eye: [251.6, 126.9, 1.3], to: [251.3, 127.1, 1.25], target: [248.0, 129.7, 1.0], fov: 32, gk: true },
      { t: 8.5, eye: [251.4, 129.1, 1.25], target: [247.9, 129.4, 1.05], fov: 40, gk: true },
      { t: 16, eye: [249.5, 126.8, 1.05], target: [247.9, 129.0, 0.95], fov: 32, follow: 'swing', gk: true },
      { t: 24, eye: [245.8, 126.2, 1.3], target: [247.9, 129.6, 1.0], fov: 34, gk: true },
      { t: 31, eye: [249.1, 127.2, 0.4], target: [247.9, 129.5, 1.2], fov: 46, gk: true },
      { t: 37.5, eye: [251.0, 124.8, 2.0], to: [251.4, 124.4, 2.3], target: [247.9, 129.2, 1.0], fov: 40, gk: true },
    ],
  },
  // ---------------------------------------------------------------------------------------------------------------------
  {
    id: 'sandhya', title: 'Lamps on the Yamuna at Dusk', leela: 'Sandhya Deep', hour: 19.05, rain: false, duration: 52,
    place: [213.5, 69.0],
    stage: { anchors: ['ghat'], frame: 'ghat' },
    lines: [
      [4, 'Evening comes to the ghat. The brothers carry little lamps in cups of leaf down to the water.'],
      [17, 'One by one the flames float out on the river, and the fireflies come to see.'],
      [33, 'Krishna plays the evening song; every lamp is a small wish for everyone to be happy and well.'],
    ],
    score: { bpm: 128, at: 18.6, phrase: SANDHYA, drone: true, title: 'sandhya' },
    setup(D) {
      D.setupGhat();
      D.hideCalves(); D.hidePeacocks();
      D.placeChildG(D.K, -2.6, -0.55, 0); D.placeChildG(D.B, -2.9, 0.5, 0);
      D.K.flutePlace = 'sash';
      D.K.pose.hold = 1; D.B.pose.hold = 1; D.lampInHands(0, D.K); D.lampInHands(1, D.B);
      D.K.face.smile = 0.6; D.B.face.smile = 0.6;
      D.walkG(D.K, -0.05, -0.45, 0.42); D.walkG(D.B, -0.05, 0.45, 0.38);
    },
    cues: [
      [7.0, (D) => { D.K.crouch = 0.85; D.B.crouch = 0.85; D.K.lookAt(D.gv(0.9, -0.4, 0), 1); D.B.lookAt(D.gv(0.9, 0.4, 0), 1); }],
      [8.6, (D) => { D.lampToWater(0, D.K); D.lampToWater(1, D.B); }],
      [10.8, (D) => { D.releaseLamp(0, 0.18, -0.06); D.releaseLamp(1, 0.16, 0.08); D.K.pose.hold = 0; D.B.pose.hold = 0; D.K.face.smile = 1; D.B.face.smile = 1; }],
      [12.6, (D) => { D.K.crouch = 0; D.B.crouch = 0; D.K.lookAt(D.lampPos(0), 1); D.B.lookAt(D.lampPos(1), 1); D.fireflyRise(); }],
      [16.5, (D) => { D.K.lookAt(D.head(D.B), 1); D.B.lookAt(D.head(D.K), 1); }],
      [17.6, (D) => { D.K.flutePlace = 'hands'; D.K.pose.flute = 1; D.K.face.pucker = 0.7; D.K.face.open = 0.85; D.K.tribhanga = 0.6; D.K.lookAt(D.gv(4, -1, 0.2), 0.5); }],
      [20.0, (D) => { D.B.lookAt(D.trayPos(), 1); D.B.pose.reachR = 1; D.trayTarget(D.B.targets.reachR); D.B.crouch = 0.25; }],
      [21.6, (D) => { D.lampInHands(2, D.B); D.B.pose.reachR = 0; D.B.pose.hold = 1; D.B.crouch = 0; D.B.lookAt(D.gv(0.9, 0.4, 0), 1); }],
      [23.6, (D) => { D.B.crouch = 0.85; }],
      [25.0, (D) => { D.lampToWater(2, D.B); }],
      [26.8, (D) => { D.releaseLamp(2, 0.14, 0.12); D.B.pose.hold = 0; }],
      [28.2, (D) => { D.B.crouch = 0; D.B.lookAt(D.lampPos(2), 1); }],
      [30.0, (D) => { D.B.lookAt(D.trayPos(), 1); D.B.pose.reachR = 1; D.trayTarget(D.B.targets.reachR); D.B.crouch = 0.25; }],
      [31.6, (D) => { D.lampInHands(3, D.B); D.B.pose.reachR = 0; D.B.pose.hold = 1; D.B.crouch = 0.85; D.B.lookAt(D.gv(0.9, 0.3, 0), 1); }],
      [34.0, (D) => { D.lampToWater(3, D.B); }],
      [35.6, (D) => { D.releaseLamp(3, 0.17, 0.03); D.B.pose.hold = 0; }],
      [37.0, (D) => { D.B.crouch = 0; D.B.lookAt(D.head(D.K), 1); D.B.face.open = 0.4; }],
      [43.0, (D) => { D.K.pose.flute = 0; D.K.face.pucker = 0; D.K.face.open = 1; D.K.tribhanga = 0; D.B.face.open = 1; D.K.lookAt(D.lampPos(1), 1); D.B.lookAt(D.lampPos(1), 1); }],
      [44.0, (D) => { D.K.flutePlace = 'sash'; D.B.pose.reachL = 1; }],
    ],
    tick(D, t) {
      if (t >= 44) D.shoulderOf(D.K, -1, D.B.targets.reachL);
      D.stepLamps();
    },
    shots: [
      { t: 0, g: true, eye: [3.6, 1.6, 0.7], target: [-1.5, 0, 0.85], fov: 40 },
      { t: 7.5, g: true, eye: [0.1, 2.6, 0.75], target: [0.1, 0, 0.45], fov: 34 },
      { t: 12.5, g: true, eye: [-2.2, -1.3, 1.5], to: [-2.0, -1.5, 1.4], target: [1.1, 0.1, 0.0], fov: 44 },
      { t: 19.5, g: true, eye: [1.4, -1.25, 0.95], target: [-0.05, -0.45, 0.95], fov: 26 },
      { t: 27.5, g: true, eye: [1.6, 2.4, 0.75], target: [-0.1, 0.1, 0.62], fov: 36 },
      { t: 37, g: true, eye: [7.2, -2.6, 2.3], to: [7.8, -2.9, 2.6], target: [0, 0, 0.6], fov: 40 },
      { t: 44.5, g: true, eye: [-2.3, 0.4, 1.25], to: [-2.1, 0.4, 1.2], target: [5.0, 0, -0.1], fov: 48 },
    ],
    // at the Gokul ghat (new lamp stands and railing posts on the flanks): every camera is out over the water
    // in front of the brothers, so both faces read against the lit steps
    gokulShots: [
      { t: 0, g: true, eye: [3.2, 1.0, 0.8], target: [-1.2, 0, 0.8], fov: 32 },
      { t: 7.5, g: true, eye: [1.7, 1.5, 0.7], target: [0.1, -0.1, 0.4], fov: 36 },
      { t: 12.5, g: true, eye: [2.5, -1.5, 1.0], to: [2.6, -1.3, 1.0], target: [0.1, 0.1, 0.6], fov: 40 },
      { t: 19.5, g: true, eye: [1.5, -1.1, 0.95], target: [-0.05, -0.15, 0.9], fov: 34 },
      { t: 27.5, g: true, eye: [1.6, 2.4, 0.75], target: [-0.1, 0.1, 0.62], fov: 36 },
      { t: 37, g: true, eye: [4.2, -1.6, 1.6], to: [4.6, -1.8, 1.9], target: [0, 0, 0.6], fov: 36 },
      { t: 44.5, g: true, eye: [2.2, 0.9, 0.75], to: [2.6, 1.0, 0.85], target: [-0.1, 0, 1.0], fov: 38 },
    ],
  },
];

export const EPISODE_IDS = EPISODES.map((e) => e.id);
