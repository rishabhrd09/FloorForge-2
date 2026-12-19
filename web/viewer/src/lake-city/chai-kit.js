// The chai tapri's kit, turned like the real thing: kulhads (unglazed clay cups with a narrow foot, a bellied wall and
// a rolled lip; stacked, nested, and drying upside down), a copper patila of chai simmering on a mud chulha whose
// fire-mouth glows with embers, a steel strainer on its rim, and a brass kettle. Every piece is a surface of
// revolution with normals that follow its profile, so the clay and the metal shade smooth.
//
// The static pieces go into the market's batched buckets (clay with the wares, metal with the brass, embers with the
// glow, chai with the liquid), so the kit costs no extra draw calls. The kettle and the kulhad the chai-wallah pours
// into are their own small meshes on the same materials so the [E] ritual can move them.
//
// Plan space as everywhere in Lake City: (x, y) on the ground, z up; s2t() takes it to the scene.

import * as THREE from 'three';
import { addBeam, addSphere, buildBucketGeo, makeBucket } from './geo.js';
import { calibratedRgb } from './pbr.js';

export const KIT_COLORS = {
  clay: calibratedRgb('#b4643c', 1.0, 0.13, 0.34),       // fired terracotta
  clayInner: calibratedRgb('#8a4a2c', 1.0, 0.085, 0.24), // the inside, darker and smoke-touched
  clayLip: calibratedRgb('#c47a50', 1.0, 0.16, 0.38),    // the rolled lip, rubbed lighter
  mud: calibratedRgb('#94694a', 1.0, 0.10, 0.28),        // mud-plastered chulha
  soot: calibratedRgb('#261d18', 1.0, 0.035, 0.06),
  chai: calibratedRgb('#9c6a40', 1.0, 0.11, 0.28),       // milky masala chai
  brass: [0.85, 0.66, 0.28],
  copper: [0.82, 0.46, 0.26],
  tin: [0.70, 0.70, 0.67],                                 // the patila's tinned inside, the strainer
};

const smoothTri = (out, a, b, c, na, nb, nc, ua, ub, uc, ca, cb, cc) => {
  out.pos.push(a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1]);
  out.nor.push(na[0], na[2], -na[1], nb[0], nb[2], -nb[1], nc[0], nc[2], -nc[1]);
  out.uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  out.col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
};

// A surface of revolution about the vertical through plan (cx, cy), base at z0. `profile` is [[r, z], ...] traced
// so the surface's outside is on the left going along it (outside bottom, up the wall, over the lip, down the
// inside); colAt(j) colours point j.
export function addLathe(out, cx, cy, z0, profile, { segs = 14, col = [1, 1, 1], colAt = null, tile = 0.3 } = {}) {
  const n = profile.length;
  const nr = new Array(n), nz = new Array(n), s = new Array(n).fill(0);
  for (let j = 0; j < n; j++) {
    const a = profile[Math.max(0, j - 1)], b = profile[Math.min(n - 1, j + 1)];
    const dr = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dr, dz) || 1;
    nr[j] = dz / l; nz[j] = -dr / l;
    if (j) s[j] = s[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]);
  }
  const cols = profile.map((_, j) => (colAt ? colAt(j) : col));
  let rMax = 0;
  for (const p of profile) rMax = Math.max(rMax, p[0]);
  const circ = (2 * Math.PI * rMax) / tile;
  const P = (j, a) => [cx + Math.cos(a) * profile[j][0], cy + Math.sin(a) * profile[j][0], z0 + profile[j][1]];
  const N = (j, a) => [Math.cos(a) * nr[j], Math.sin(a) * nr[j], nz[j]];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
    const u0 = (i / segs) * circ, u1 = ((i + 1) / segs) * circ;
    for (let j = 0; j + 1 < n; j++) {
      const r0 = profile[j][0], r1 = profile[j + 1][0];
      if (r0 < 1e-6 && r1 < 1e-6) continue;
      const A = P(j, a0), B = P(j, a1), C = P(j + 1, a1), D = P(j + 1, a0);
      const v0 = s[j] / tile, v1 = s[j + 1] / tile;
      if (r0 >= 1e-6) smoothTri(out, A, B, C, N(j, a0), N(j, a1), N(j + 1, a1), [u0, v0], [u1, v0], [u1, v1], cols[j], cols[j], cols[j + 1]);
      if (r1 >= 1e-6) smoothTri(out, A, C, D, N(j, a0), N(j + 1, a1), N(j + 1, a0), [u0, v0], [u1, v1], [u0, v1], cols[j], cols[j + 1], cols[j + 1]);
    }
  }
}

// Upside down about height h (z flipped and the order reversed, so the outside stays outside).
const flipped = (profile, h) => profile.map(([r, z]) => [r, h - z]).reverse();

export const KULHAD_H = 0.0875;
export const KULHAD_NEST = 0.030; // how far each cup in a nested stack sits above the one below
const KULHAD_OUT = [[0, 0], [0.021, 0], [0.025, 0.003], [0.027, 0.012], [0.031, 0.035], [0.0345, 0.062], [0.0368, 0.080], [0.0375, 0.0855], [0.0362, 0.0875], [0.0338, 0.0858]];
const KULHAD_IN = [[0.0325, 0.077], [0.0300, 0.052], [0.0262, 0.026], [0.0222, 0.012]];
const kulhadInnerR = (z) => {
  if (z >= KULHAD_IN[0][1]) return KULHAD_IN[0][0];
  for (let i = 0; i + 1 < KULHAD_IN.length; i++) {
    const [ra, za] = KULHAD_IN[i], [rb, zb] = KULHAD_IN[i + 1];
    if (z <= za && z >= zb) return rb + ((ra - rb) * (z - zb)) / (za - zb);
  }
  return KULHAD_IN[KULHAD_IN.length - 1][0];
};

// A kulhad's clay, and (filled, 0..1) the chai surface inside it: { clay, liquid, lipIndex, innerFrom }.
export function kulhadProfile(fill = 0) {
  const clay = KULHAD_OUT.slice();
  const innerFrom = clay.length;
  if (fill > 0.01) {
    const zl = 0.014 + Math.min(1, fill) * 0.060;
    for (const p of KULHAD_IN) if (p[1] > zl) clay.push(p);
    clay.push([kulhadInnerR(zl), zl]);
    return { clay, liquid: [[kulhadInnerR(zl) + 0.0004, zl], [0, zl]], innerFrom, lipIndex: 7 };
  }
  clay.push(...KULHAD_IN, [0.018, 0.009], [0, 0.009]);
  return { clay, liquid: null, innerFrom, lipIndex: 7 };
}

const kulhadColors = (innerFrom, lipIndex) => (j) => (j >= innerFrom ? KIT_COLORS.clayInner : j >= lipIndex ? KIT_COLORS.clayLip : KIT_COLORS.clay);

export function addKulhad(B, cx, cy, z0, { fill = 0, upsideDown = false, segs = 14 } = {}) {
  const k = kulhadProfile(fill);
  if (upsideDown) {
    // a drying cup shows only its foot and outside
    addLathe(B.wares, cx, cy, z0, flipped(KULHAD_OUT, KULHAD_H), { segs, colAt: (j) => (j <= 2 ? KIT_COLORS.clayLip : KIT_COLORS.clay) });
    return;
  }
  addLathe(B.wares, cx, cy, z0, k.clay, { segs, colAt: kulhadColors(k.innerFrom, k.lipIndex) });
  if (k.liquid) addLathe(B.liquid || B.wares, cx, cy, z0, k.liquid, { segs, col: KIT_COLORS.chai });
}

// The copper patila (tinned inside) on its mud chulha, chai at `fill`; returns where its steam leaves.
const PATILA = [[0, 0], [0.122, 0], [0.130, 0.006], [0.135, 0.050], [0.139, 0.112], [0.1445, 0.121], [0.1425, 0.127], [0.1375, 0.122], [0.1335, 0.060], [0.127, 0.011], [0, 0.011]];
const CHULHA = [[0, 0], [0.188, 0], [0.190, 0.018], [0.180, 0.110], [0.168, 0.158], [0.155, 0.170], [0.118, 0.170], [0.108, 0.150], [0, 0.150]];

export function addPatilaOnChulha(B, cx, cy, z0, frontAngle, rnd) {
  // the chulha: a squat mud drum, its fire-mouth facing `frontAngle`, embers glowing in it
  addLathe(B.wares, cx, cy, z0, CHULHA, { segs: 18, col: KIT_COLORS.mud, tile: 0.5 });
  // the opening: a dark arch a hand wide, following the drum's curve just proud of it, embers glowing at its foot
  const drumR = (w) => 0.190 - Math.max(0, Math.min(0.092, w - 0.018)) * (0.010 / 0.092);
  const onDrum = (th, w, lift) => {
    const a = frontAngle + th, r = drumR(w) + lift;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z0 + w];
  };
  const nOut = (th) => [Math.cos(frontAngle + th), Math.sin(frontAngle + th), 0];
  const steps = 8, thMax = 0.33;
  for (let i = 0; i < steps; i++) {
    const f0 = Math.PI * (i / steps), f1 = Math.PI * ((i + 1) / steps);
    const t0 = Math.cos(f0) * thMax, t1 = Math.cos(f1) * thMax;
    const w0 = 0.064 + Math.sin(f0) * 0.044, w1 = 0.064 + Math.sin(f1) * 0.044;
    const q0 = onDrum(t0, 0.016, 0.0015), q1 = onDrum(t1, 0.016, 0.0015), p0 = onDrum(t0, w0, 0.0015), p1 = onDrum(t1, w1, 0.0015);
    // traced right to left as seen from the front, so the face looks out
    smoothTri(B.wares, q1, q0, p0, nOut(t1), nOut(t0), nOut(t0), [1, 0], [0, 0], [0, 1], KIT_COLORS.soot, KIT_COLORS.soot, KIT_COLORS.soot);
    smoothTri(B.wares, q1, p0, p1, nOut(t1), nOut(t0), nOut(t1), [1, 0], [0, 1], [1, 1], KIT_COLORS.soot, KIT_COLORS.soot, KIT_COLORS.soot);
  }
  // a bed of coals in the mouth: glowing pieces among dark charcoal, set just inside the opening
  for (let e = 0; e < 9; e++) {
    const th = (e / 8 - 0.5) * 0.46 + (rnd() - 0.5) * 0.04;
    const p = onDrum(th, 0.022 + rnd() * 0.014, -0.012 + rnd() * 0.01);
    const r = 0.009 + rnd() * 0.007;
    if (e % 3 === 1) addSphere(B.wares, p[0], p[1], p[2], r * 1.15, r * 1.05, r * 0.7, 5, 3, KIT_COLORS.soot);
    else addSphere(B.ember || B.glow, p[0], p[1], p[2], r, r * 0.9, r * 0.62, 6, 4, [1, 0.62, 0.28]);
  }
  // three clay rests on the rim, the patila on them
  const zp = z0 + 0.170 + 0.016;
  for (let k = 0; k < 3; k++) {
    const a = frontAngle + Math.PI / 3 + (k * Math.PI * 2) / 3;
    addSphere(B.wares, cx + Math.cos(a) * 0.137, cy + Math.sin(a) * 0.137, z0 + 0.172, 0.024, 0.024, 0.018, 7, 4, KIT_COLORS.mud);
  }
  const copperIn = PATILA.length - 5;
  addLathe(B.brass, cx, cy, zp, PATILA, { segs: 22, colAt: (j) => (j >= copperIn ? KIT_COLORS.tin : KIT_COLORS.copper) });
  const zl = zp + 0.088;
  addLathe(B.liquid || B.wares, cx, cy, zl, [[0.1345, 0], [0, 0]], { segs: 22, col: KIT_COLORS.chai });
  // a steel strainer resting across the rim
  const sa = frontAngle + Math.PI * 0.75;
  const scx = cx + Math.cos(sa) * 0.105, scy = cy + Math.sin(sa) * 0.105;
  addLathe(B.brass, scx, scy, zp + 0.098, [[0.004, 0], [0.036, 0.028], [0.0385, 0.031], [0.034, 0.029], [0.003, 0.003]], { segs: 12, col: KIT_COLORS.tin });
  addBeam(B.brass, [scx, scy, zp + 0.126], [scx + Math.cos(sa) * 0.16, scy + Math.sin(sa) * 0.16, zp + 0.15], 0.0045, KIT_COLORS.tin, 5);
  return { steam: [cx, cy, zl + 0.01], liquidZ: zl, radius: 0.12 };
}

// The brass kettle, standing at plan (cx, cy, z0), spout towards `spoutAngle`: belly, shoulder, lid and knob, a
// tapering spout and a bail handle. Returns the spout tip.
const KETTLE = [[0, 0], [0.070, 0], [0.078, 0.006], [0.089, 0.040], [0.088, 0.075], [0.074, 0.112], [0.052, 0.138], [0.046, 0.146], [0.047, 0.150]];
const KETTLE_LID = [[0.049, 0], [0.046, 0.008], [0.032, 0.020], [0.012, 0.026], [0.008, 0.030], [0.011, 0.036], [0.008, 0.044], [0, 0.046]];

export function addKettle(out, cx, cy, z0, spoutAngle = 0) {
  addLathe(out, cx, cy, z0, KETTLE, { segs: 20, col: KIT_COLORS.brass });
  addLathe(out, cx, cy, z0 + 0.149, KETTLE_LID, { segs: 16, col: KIT_COLORS.brass });
  const fx = Math.cos(spoutAngle), fy = Math.sin(spoutAngle);
  const sp = (r, z) => [cx + fx * r, cy + fy * r, z0 + z];
  const spout = [sp(0.072, 0.040), sp(0.100, 0.058), sp(0.122, 0.086), sp(0.138, 0.118), sp(0.152, 0.138)];
  const rad = [0.016, 0.0125, 0.0105, 0.0088, 0.0074];
  for (let i = 0; i + 1 < spout.length; i++) addBeam(out, spout[i], spout[i + 1], (rad[i] + rad[i + 1]) * 0.5, KIT_COLORS.brass, 8);
  // the bail handle, square to the spout, arching over the lid
  const sx = -fy, sy = fx, arc = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * (i / 8);
    arc.push([cx + sx * Math.cos(a) * 0.058, cy + sy * Math.cos(a) * 0.058, z0 + 0.142 + Math.sin(a) * 0.095]);
  }
  for (let i = 0; i + 1 < arc.length; i++) addBeam(out, arc[i], arc[i + 1], 0.0058, KIT_COLORS.brass, 6);
  return spout[spout.length - 1];
}

// The whole kit on a chai stall's counter (Frame2D f; counter top at w = top, centre line v = cy, the customer
// side at -v; the bulb's foot at w = bulbZ). Returns the steam sources, the bulb, and where the ritual's kettle and
// cup rest.
// A brass wind chime hanging under an awning from plan (cx, cy) at height zTop: a cord to a small domed cap, five
// tuned tubes on a ring beneath it (longest to shortest), a striker disc among them and a little bell below that
// catches the wind. All brass (one bucket). Returns where it sounds from (the striker), plan [x, y, z].
const CHIME_CAP = [[0, 0], [0.050, 0], [0.052, 0.006], [0.040, 0.018], [0.012, 0.025], [0, 0.026]];
const CHIME_STRIKER = [[0, 0], [0.022, 0], [0.022, 0.007], [0, 0.007]];
const CHIME_BELL = [[0, 0.006], [0.0175, 0.001], [0.019, 0], [0.019, 0.004], [0.016, 0.016], [0.010, 0.026], [0.004, 0.031], [0, 0.032]];
export const CHIME_TUBES = Object.freeze([0.26, 0.235, 0.21, 0.19, 0.17]);
export function addWindChime(out, cx, cy, zTop) {
  const brass = KIT_COLORS.brass, cord = KIT_COLORS.soot;
  const zCap = zTop - 0.125, zTube = zTop - 0.14;
  addBeam(out, [cx, cy, zTop], [cx, cy, zCap + 0.024], 0.0022, cord, 3);
  addLathe(out, cx, cy, zCap, CHIME_CAP, { segs: 12, col: brass });
  CHIME_TUBES.forEach((len, i) => {
    const a = (i / CHIME_TUBES.length) * Math.PI * 2 + 0.3;
    const tx = cx + Math.cos(a) * 0.036, ty = cy + Math.sin(a) * 0.036;
    addBeam(out, [tx, ty, zCap], [tx, ty, zTube], 0.0012, cord, 3);
    addLathe(out, tx, ty, zTube - len, [[0.0065, 0], [0.0065, len]], { segs: 7, col: brass });
  });
  const zStrike = zTube - 0.16;
  addBeam(out, [cx, cy, zCap], [cx, cy, zTube - 0.33], 0.0012, cord, 3);
  addLathe(out, cx, cy, zStrike, CHIME_STRIKER, { segs: 12, col: brass });
  addLathe(out, cx, cy, zTube - 0.362, CHIME_BELL, { segs: 10, col: brass });
  return [cx, cy, zStrike];
}

export function addChaiKit(B, f, { top = 0.94, cy, rnd, bulbZ = 1.98 }) {
  const yaw = f.yaw;
  const toFront = yaw - Math.PI / 2;          // plan angle of the customer side (-v)
  const P = (u, v) => f.pt(u, v, top);
  // patila on its chulha at the vendor's right hand (the customer's left), its fire-mouth towards the customer
  const st = P(-0.62, cy + 0.10);
  const patila = addPatilaOnChulha(B, st[0], st[1], st[2], toFront, rnd);
  // two nested stacks of kulhads and a row drying upside down
  for (const [u, n] of [[0.30, 6], [0.44, 5]]) {
    const p = P(u, cy + 0.17);
    for (let k = 0; k < n; k++) addKulhad(B, p[0], p[1], p[2] + k * KULHAD_NEST, { segs: 12 });
  }
  for (let k = 0; k < 4; k++) {
    const p = P(0.30 + k * 0.088, cy - 0.06);
    addKulhad(B, p[0], p[1], p[2], { upsideDown: true, segs: 12 });
  }
  // two poured and waiting at the front, one steaming
  const waiting = [P(0.68, cy - 0.22), P(0.78, cy - 0.15)];
  for (const p of waiting) addKulhad(B, p[0], p[1], p[2], { fill: 0.86 });
  // a bare tungsten bulb on its flex, hung from the awning behind and above the patila: at dusk it lights the
  // steam from behind as the customer sees it
  const bulb = f.pt(-0.50, cy + 0.66, bulbZ);
  const hook = f.pt(-0.50, cy + 0.66, bulbZ + 0.46);
  addBeam(B.wood, hook, [bulb[0], bulb[1], bulb[2] + 0.07], 0.0035, KIT_COLORS.soot, 4);
  addLathe(B.brass, bulb[0], bulb[1], bulb[2] + 0.045, [[0, 0], [0.016, 0.002], [0.017, 0.030], [0.006, 0.034], [0, 0.034]], { segs: 10, col: KIT_COLORS.brass });
  addSphere(B.glow, bulb[0], bulb[1], bulb[2], 0.03, 0.03, 0.038, 8, 6, [1, 0.9, 0.7]);
  return {
    bulb,
    steam: [
      { kind: 'patila', pos: patila.steam, radius: patila.radius },
      { kind: 'kulhad', pos: [waiting[0][0], waiting[0][1], waiting[0][2] + 0.078], radius: 0.026 },
    ],
    kettleRest: { pos: P(-0.12, cy + 0.02), yaw: toFront + Math.PI / 2 },
    // the ritual's cup is filled here, within the chai-wallah's reach, then slid on to the customer's edge
    servePos: P(0.12, cy + 0.18),
    stackPos: P(0.30, cy + 0.17),
    // where the chai-wallah stands: just behind the counter, the patila at his right hand and the stacks at his
    // left, so the kettle, the stack and the pour spot are all within an arm's reach (plan, at the floor)
    vendorPos: f.pt(0, cy + 0.62, 0),
  };
}

// The ritual's own kulhad: a group of the clay (wares material) and the chai (liquid material), its base at the
// origin. setFill(0..1) shows the chai at that level (none hides it).
export function makeHeroKulhad(waresMat, liquidMat) {
  const group = new THREE.Group();
  group.name = 'vlc-chai-kulhad';
  const clayB = makeBucket();
  const empty = kulhadProfile(0);
  addLathe(clayB, 0, 0, 0, empty.clay, { segs: 18, colAt: kulhadColors(empty.innerFrom, empty.lipIndex) });
  const clay = new THREE.Mesh(buildBucketGeo(clayB), waresMat);
  clay.castShadow = true;
  const liqB = makeBucket();
  addLathe(liqB, 0, 0, 0, [[kulhadInnerR(0.074) + 0.0004, 0], [0, 0]], { segs: 18, col: KIT_COLORS.chai });
  const liquid = new THREE.Mesh(buildBucketGeo(liqB), liquidMat);
  group.add(clay, liquid);
  const setFill = (fill) => {
    liquid.visible = fill > 0.01;
    const z = 0.014 + Math.min(1, fill) * 0.060;
    liquid.position.y = z;
    liquid.scale.setScalar(kulhadInnerR(z) / kulhadInnerR(0.074));
  };
  setFill(0);
  return { group, clay, liquid, setFill, height: KULHAD_H, dispose() { clay.geometry.dispose(); liquid.geometry.dispose(); } };
}

// The ritual's kettle (brass), its base at the origin, spout along +x (scene). Returns { mesh, spoutLocal }.
export function makeHeroKettle(brassMat) {
  const b = makeBucket();
  const tip = addKettle(b, 0, 0, 0, 0);
  const mesh = new THREE.Mesh(buildBucketGeo(b), brassMat);
  mesh.name = 'vlc-chai-kettle';
  mesh.castShadow = true;
  return { mesh, spoutLocal: new THREE.Vector3(tip[0], tip[2], -tip[1]), dispose() { mesh.geometry.dispose(); } };
}
