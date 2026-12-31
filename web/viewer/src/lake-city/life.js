// Serene, High-Craft Live City ambient engine for Villa Lago (Bungalow Lake City):
//   1. 10 Curated, Blender-Sculpted 30-Bone Fair North Indian Citizens (powered by people-kit.js —
//      3 draw calls/character: skin+eyes+3D blinking lashes, tailored modern/sober garment, natural hair;
//      zero toyish primitive shapes, distance-coupled stride, natural contrapposto idle, player gaze & yield):
//      - 5 calm strollers spaced across 5 distinct scenic districts (cute schoolboy, cute casual boy,
//        handsome young adult man, and 2 fair graceful sober women — never crowding Villa Aurelia!)
//      - 3 open-market artisans tending the chai, pottery & spice stalls (exact 2-bone 30-bone arm IK for chai!)
//      - 2 quiet seated Lakeside Bazaar café guests with closed-form grounded feet & relaxed café posture
//   2. Weather-Reactive Colorful Umbrellas (1 InstancedMesh — anchored to real 30-bone right hand in Rain [R]!)
//   3. Evening Handheld Warm Brass Lanterns (1 InstancedMesh — anchored to real 30-bone left hand at dusk, hidden in Diwali!)
//   4. 64 Floating Terracotta Diyas on Lago Sereno (2 InstancedMeshes — warm bobbing water lamps!)
//   5. 10 Green Beautiful Peacocks (3 InstancedMeshes — sculpted emerald-blue body, articulated legs
//      & animated iridescent ocelli fan tail + GTA 6 sloshing garden terracotta water bowl!)
//   6. Foot-tracked dynamic contact shadows, evening lantern moths & surface spray/petal/snow pool.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { calibratedRgb, chainCompile, makePeacockPlumeTex, patchIridescentPlumage } from './pbr.js';
import { evalGerstnerWave, sampleWindGust, stepLiquidSlosh, waveSlopeToLocalPitchRoll } from './physics.js';
import { addBeam, addBox, addCyl, addSphere, buildBucketGeo, makeBucket, pushQuad, pushTri, s2t } from './geo.js';
import { awarenessState, awarenessStats, lookAtPlayer, resetAwarenessStats, yieldToPlayer } from './npc-awareness.js';
import { createSculptedPerson, stepPersonPose } from './people-kit.js';

function makeContactShadowTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const gr = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  gr.addColorStop(0.0, 'rgba(10,14,18,0.44)');
  gr.addColorStop(0.52, 'rgba(12,16,20,0.20)');
  gr.addColorStop(1.0, 'rgba(12,16,20,0.0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeSoftParticleTex() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const gr = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  gr.addColorStop(0.0, 'rgba(255,255,255,0.92)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.42)');
  gr.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 32, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildRouteLengths(pts) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segs.push({ a, b, start: total, len: Math.max(1e-4, len) });
    total += len;
  }
  return { segs, total: Math.max(1e-3, total) };
}

function sampleClosedRoute(route, dist) {
  const d = ((dist % route.total) + route.total) % route.total;
  for (let i = 0; i < route.segs.length; i++) {
    const s = route.segs[i];
    if (d <= s.start + s.len || i === route.segs.length - 1) {
      const t = (d - s.start) / s.len;
      return {
        x: s.a[0] + (s.b[0] - s.a[0]) * t,
        y: s.a[1] + (s.b[1] - s.a[1]) * t,
        dx: (s.b[0] - s.a[0]) / s.len,
        dy: (s.b[1] - s.a[1]) / s.len,
      };
    }
  }
  return { x: 0, y: -18.5, dx: 1, dy: 0 };
}

function smoothstep(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
  return t * t * (3 - 2 * t);
}

// ---------------------------------------------------------------------------------------------------------
// Peacock neck/head rig, shared by the body vertex shader and the CPU-side drink IK (and the unit tests).
// The neck and head are rigid sub-parts of the single instanced peacock body mesh. They hinge about the
// body's lateral X axis like a kinematic chain, driven by a per-instance `aPkPose` = (a1, a2, a3) in radians
// ("forward-down" positive) and a per-vertex `aPkPart` id:
//   part 1 lower neck        -> pivot j1 (neck base, hidden inside the breast)
//   part 2 upper neck        -> pivot j2 (mid-neck, capped by a small ball joint)
//   part 3 head, beak, crest -> pivot j3 (top of the neck, hidden inside the head)
// Points are body-local three.js coordinates (origin at the hip joint, +Y up, -Z forward, +X right).
// ---------------------------------------------------------------------------------------------------------
const PK_HIP_Z = 0.375;
// Bucket (x, forward, up) neck polyline and beak axis, measured from the hip joint.
const PK_NECK = [[0, 0.16, 0.50 - PK_HIP_Z], [0, 0.215, 0.67 - PK_HIP_Z], [0, 0.190, 0.83 - PK_HIP_Z], [0, 0.210, 0.935 - PK_HIP_Z]];
const PK_BEAK = [[0, 0.270, 0.954 - PK_HIP_Z], [0, 0.356, 0.932 - PK_HIP_Z]];
const bucketToLocal = (p) => Object.freeze([p[0], p[2], -p[1]]);
export const PEACOCK_NECK_RIG = Object.freeze({
  hipHeight: PK_HIP_Z,
  j1: bucketToLocal(PK_NECK[0]),
  j2: bucketToLocal(PK_NECK[1]),
  j3: bucketToLocal(PK_NECK[3]),
  beakBase: bucketToLocal(PK_BEAK[0]),
  beakTip: bucketToLocal(PK_BEAK[1]),
  parts: Object.freeze({ torso: 0, lowerNeck: 1, upperNeck: 2, head: 3 }),
});

// Hero peacock drinking pose at the terracotta bowl: the hip stands `standDist` from the bowl centre, leans the
// torso forward by `torsoPitch`, arches the neck over the rim and enters the water `touchR` from the centre with
// the beak `beakAngle` below horizontal, its tip `submerge` under the mean water line at the bottom of each sip.
export const PEACOCK_DRINK = Object.freeze({
  standDist: 0.76,
  touchR: 0.12,
  torsoPitch: 0.42,
  beakAngle: 70 * Math.PI / 180,
  submerge: 0.003,
  sipRate: 2.4,                      // rad/s: one dip + swallow every ~2.6 s
  liftPitch: -0.06,                  // swallow: torso settles back a little ...
  liftPose: Object.freeze([-0.06, -0.04, -0.34]), // ... neck straightens and the head tips up
});

// Courtship-fan amount and drinking/foraging window of a peacock spec at `time` (pure functions of time).
function peacockFanAmount(pk, time, rainBoost) {
  const cycle = Math.sin(time * 0.22 + pk.ph * 1.7);
  return smoothstep(0.56 - rainBoost, 0.86 - rainBoost * 0.4, cycle + (pk.fanBias - 0.50));
}
function peacockDrinkWindow(pk, time, rainBoost) {
  return smoothstep(0.58, 0.84, Math.sin(time * 0.31 + pk.ph * 2.3 + 2.1)) * (1.0 - peacockFanAmount(pk, time, rainBoost));
}

// Forward-down rotation by angle a in the body's (y, z) plane (mirrors vlcPkRot() in the body vertex shader).
function pkRotYZ(y, z, a, out) {
  const c = Math.cos(a), s = Math.sin(a);
  out[0] = y * c + z * s;
  out[1] = z * c - y * s;
  return out;
}

const _pkYZ = [0, 0];
const _pkJoints = [PEACOCK_NECK_RIG.j3, PEACOCK_NECK_RIG.j2, PEACOCK_NECK_RIG.j1];
// CPU mirror of the body vertex shader: rest-pose body-local point `v` of rig part `part` posed by `pose` = [a1, a2, a3].
export function deformPeacockLocal(v, part, pose, out = new THREE.Vector3()) {
  let y = v.y, z = v.z;
  for (let k = 0; k < 3; k++) {
    const level = 3 - k; // head about j3, then upper neck about j2, then lower neck about j1 (rest-frame pivots)
    if (part < level) continue;
    const j = _pkJoints[k];
    pkRotYZ(y - j[1], z - j[2], pose[level - 1], _pkYZ);
    y = j[1] + _pkYZ[0];
    z = j[2] + _pkYZ[1];
  }
  return out.set(v.x, y, z);
}

// Planar 3-joint neck IK. With the torso pitched forward-down by `pitch` and uniformly scaled by `s`, returns
// [a1, a2, a3] that put the beak tip `fwd` metres ahead of and `up` metres above the hip joint (in the bird's
// sagittal plane) with the beak `beakAngle` below horizontal. The elbow-up branch arches the neck over the rim.
export function solvePeacockNeckIK(fwd, up, pitch, s, beakAngle, out = [0, 0, 0]) {
  const R = PEACOCK_NECK_RIG;
  // Work in (f, u) = (-z, y), undoing the torso pitch & scale so the target is in the rest body frame.
  const j1f = -R.j1[2], j1u = R.j1[1], j2f = -R.j2[2], j2u = R.j2[1], j3f = -R.j3[2], j3u = R.j3[1];
  const bf = -R.beakTip[2], bu = R.beakTip[1];
  const cP = Math.cos(pitch), sP = Math.sin(pitch);
  const tf = (fwd * cP - up * sP) / s;
  const tu = (up * cP + fwd * sP) / s;
  const beakRest = Math.atan2(bu - R.beakBase[1], bf + R.beakBase[2]); // slightly below horizontal at rest (< 0)
  const psi = beakAngle + beakRest - pitch; // total head rotation needed relative to the torso
  const hf = bf - j3f, hu = bu - j3u;
  const cH = Math.cos(psi), sH = Math.sin(psi);
  const wf = tf - (hf * cH + hu * sH);   // wrist (j3) target = beak target minus the rotated head offset
  const wu = tu - (hu * cH - hf * sH);
  const l1 = Math.hypot(j2f - j1f, j2u - j1u), l2 = Math.hypot(j3f - j2f, j3u - j2u);
  const df = wf - j1f, du = wu - j1u;
  const d = Math.min(l1 + l2 - 1e-6, Math.max(Math.abs(l1 - l2) + 1e-6, Math.hypot(df, du)));
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const g1 = Math.atan2(du, df) + Math.acos(cosA);
  const e2f = j1f + l1 * Math.cos(g1), e2u = j1u + l1 * Math.sin(g1);
  const g2 = Math.atan2(wu - e2u, wf - e2f);
  out[0] = Math.atan2(j2u - j1u, j2f - j1f) - g1;
  out[1] = Math.atan2(j3u - j2u, j3f - j2f) - g2 - out[0];
  out[2] = psi - out[0] - out[1];
  return out;
}

export function buildAmbientLife(viewer, spec, sampler, extraObstacles = [], marketStalls = [], heroAvatar = null) {
  const rnd = mulberry32((spec.seed || 20261207) ^ 0x73b91d);
  const group = new THREE.Group();
  group.name = 'lake-city-ambient-life';
  const geometries = [];
  const materials = [];

  const rawObstacles = (Array.isArray(extraObstacles) ? extraObstacles : []).map((o) => {
    if (o.kind === 'obb') {
      const y = -(o.yaw || 0);
      return { kind: 'obb', cx: o.cx, cy: o.cy, hx: (o.hx || 0.5) + 0.24, hy: (o.hy || 0.5) + 0.24, c: Math.cos(y), s: Math.sin(y) };
    }
    return { kind: 'circle', cx: o.cx, cy: o.cy, r: (o.r || 0.8) + 0.24 };
  });
  const isBlockedObs = (x, y) => {
    for (let i = 0; i < rawObstacles.length; i++) {
      const ob = rawObstacles[i];
      const dx = x - ob.cx, dy = y - ob.cy;
      if (ob.kind === 'circle') {
        if (dx * dx + dy * dy < ob.r * ob.r) return true;
      } else {
        const lx = dx * ob.c - dy * ob.s, ly = dx * ob.s + dy * ob.c;
        if (Math.abs(lx) < ob.hx && Math.abs(ly) < ob.hy) return true;
      }
    }
    return false;
  };

  // =========================================================================
  // 1. 56 WEATHER-REACTIVE LIVING CITIZENS (Strollers, Market Shoppers, Vendors & Seated Guests!)
  // =========================================================================
  const pathPtsInX = (pathId, xMin, xMax, yOff = 0, fallback = []) => {
    const p = (spec.paths || []).find((it) => it.id === pathId);
    const pts = (p?.points || []).filter(([x]) => x >= xMin && x <= xMax).map(([x, y]) => [x, y + yOff]);
    if (pts.length >= 2) {
      const rev = [...pts].reverse().slice(1, -1).map(([x, y]) => [x, y + 0.55]);
      return [...pts, ...rev];
    }
    return fallback;
  };
  const spPts = (spec.paths || []).find((it) => it.id === 'south-promenade')?.points || [];
  const spWest = spPts.filter(([x]) => x >= -11 && x <= 17).map(([x, y]) => [x, y]);
  const spEast = spPts.filter(([x]) => x > 17 && x <= 48).map(([x, y]) => [x, y]);
  const hohRing = [];
  for (let k = 0; k < 16; k++) {
    const a = Math.PI * 0.5 - (k / 16) * Math.PI * 2;
    const dStat = Math.atan2(Math.sin(a - 2.172), Math.cos(a - 2.172));
    const dBoug = Math.atan2(Math.sin(a - (-0.464)), Math.cos(a - (-0.464)));
    const rad = 9.25 + Math.exp(-(dStat * dStat) / 0.14) * 0.42 - Math.exp(-(dBoug * dBoug) / 0.14) * 0.40;
    hohRing.push([16.0 + Math.cos(a) * rad, -148.0 + Math.sin(a) * rad]);
  }
  hohRing.push([hohRing[0][0] + 0.35, hohRing[0][1]]);
  const r2Pts = spWest.length >= 2
    ? [
      ...spWest,
      [16.0, -135.0],
      ...hohRing,
      [16.4, -135.0],
      ...spEast,
      ...[...spEast].reverse().slice(1).map(([x, y]) => [x, y - 0.55]),
      ...[...spWest].reverse().slice(1, -1).map(([x, y]) => [x, y - 0.55]),
    ]
    : [[-6.75, -131.46], [10.0, -131.0], [16.0, -131.26], [16.0, -135.0], ...hohRing, [16.4, -135.0], [10.0, -131.55]];

  const gpWestRaw = ((spec.paths || []).find((it) => it.id === 'grand-promenade')?.points || [])
    .filter(([x]) => x >= -88 && x <= -18);
  const detourBellagio = (pts, baseOff) => {
    const out = [];
    for (const [x, y] of pts) {
      if (Math.abs(x + 42.0) < 2.5) {
        out.push([-45.2, -19.25 + baseOff], [-42.0, -19.95 + baseOff], [-38.8, -19.25 + baseOff]);
      } else {
        out.push([x, y + baseOff]);
      }
    }
    return out;
  };
  const r0Pts = gpWestRaw.length >= 2
    ? [...detourBellagio(gpWestRaw, 0.0), ...detourBellagio([...gpWestRaw].reverse().slice(1, -1), -0.45)]
    : [[-85.7, -19.5], [-45.2, -19.25], [-42.0, -19.95], [-38.8, -19.25], [-19.3, -18.5], [-42.0, -20.4]];

  const borgoRaw = ((spec.paths || []).find((it) => it.id === 'borgo-pietra-lane')?.points || []).slice(1, -1);
  const borgoLoop = borgoRaw.length >= 2
    ? [...borgoRaw, ...[...borgoRaw].reverse().slice(1, -1).map(([x, y]) => [x + 0.5, y - 0.4])]
    : [[-50, -10], [-60, 0], [-72, 12], [-60, -0.5]];

  const routes = [
    // 0: West Grand Promenade (Bellagio <-> Sunset Alley)
    buildRouteLengths(r0Pts),
    // 1: Central-East Grand Promenade (Hero <-> Market <-> Verona)
    buildRouteLengths(pathPtsInX('grand-promenade', -12, 68, 0.0, [[-10, -18.5], [16, -18.5], [38, -18.5], [64, -19.0], [36, -18.0]])),
    // 2: South Shore Promenade -> Hohematte Fountain loop
    buildRouteLengths(r2Pts),
    // 3: Viale Verde shaded neem boulevard
    buildRouteLengths(pathPtsInX('viale-verde', -52, 62, 0.0, [[-52, 32.2], [28, 32.8], [62, 32.0], [24, 31.2]])),
    // 4: Ponte dei Fiori west lane rainy stroll
    buildRouteLengths([[-140.4, -58.7], [-140.4, -89.8], [-139.8, -93.6], [-140.8, -90.2], [-140.8, -58.7]]),
    // 5: Main Open Lakeside Market Square inner browsing ring (strictly clears stalls, flower cart & cafe tables!)
    buildRouteLengths([
      [28.5, -15.6], [33.2, -15.6], [38.0, -15.6],
      [38.1, -12.3], [38.1, -7.6],
      [33.4, -7.5], [28.6, -7.6],
      [28.4, -12.3],
    ]),
    // 6: Market Square <-> Hero Promenade & Amphitheatre front stroll
    buildRouteLengths([
      [14.0, -17.6], [26.5, -17.4], [34.5, -17.2], [44.5, -17.5],
      [54.0, -17.6], [44.5, -19.2], [26.5, -19.2], [14.0, -19.0],
    ]),
    // 7: Verona Market & East Promenade Wing
    buildRouteLengths([
      [46.5, -17.2], [53.8, -16.8], [62.0, -17.2], [68.5, -18.8],
      [62.0, -19.6], [53.8, -19.2], [46.5, -18.8],
    ]),
    // 8: Bellagio Sunset Chai Pocket <-> Via del Tramonto entrance
    buildRouteLengths([
      [-31.6, -15.4], [-26.2, -15.4], [-25.6, -12.4], [-28.8, -12.4], [-31.6, -13.0],
    ]),
    // 9: Borgo Pietra Alberobello artisan festoon lane
    buildRouteLengths(borgoLoop),
    // 10: Far-West Lugano Tulip Promenade stroll (strictly west of west-canal at x=-96!)
    buildRouteLengths([
      [-130.0, -19.6], [-115.0, -19.4], [-102.0, -19.4], [-115.0, -18.8], [-130.0, -19.0],
    ]),
  ];

  const umbrellaPalette = [
    '#c9483b', '#d48d28', '#2f5d96', '#3c7b5c', '#9c4b6e', '#d6cbb8', '#b8613a', '#48768c',
  ].map((h) => new THREE.Color().setRGB(...calibratedRgb(h, 1.0, 0.07, 0.68)));

  // Curated sober modern fair North Indian citizen archetypes for everyday city life!
  const walkerLooks = [
    // 0: West Grand Promenade (Bellagio <-> Villa Aurelia) — Cute Fair North Indian Schoolboy!
    {
      id: 'arav-schoolboy', archetype: 'schoolboy',
      skinMesh: 'skin_boy', garment: 'garment_school_boy', hair: 'hair_boy_neat',
      skinTint: '#fde9d7', hScale: 0.80,
      primary: '#92b4d0', accent: '#1e2b44', zari: '#9c2e38', ivory: '#e4e2dc',
      roughness: 0.82, sheen: 0.14, zariMetallic: 0.08,
    },
    // 1: Central-East Grand Promenade & Market Front (Spot 3 Yield Walker) — Graceful Fair Young Woman (Kurti + Jeans)
    {
      id: 'ishita-promenade', archetype: 'young_woman',
      skinMesh: 'skin_female', garment: 'garment_kurti_jeans', hair: 'hair_woman_half_up',
      skinTint: '#fde8d6', hScale: 0.935,
      primary: '#cf8c88', accent: '#243248', zari: '#ceb276', ivory: '#c4ae98',
      roughness: 0.78, sheen: 0.24, zariMetallic: 0.16,
    },
    // 2: South Promenade & Hohematte — Handsome Fair Young Man (Crisp Oxford Shirt + Slim Chinos)
    {
      id: 'kabir-south', archetype: 'young_man',
      skinMesh: 'skin_male_young', garment: 'garment_modern_shirt', hair: 'hair_man_modern',
      skinTint: '#f5dac2', hScale: 1.00,
      primary: '#86a8c6', accent: '#242c3e', zari: '#b4a894', ivory: '#402c22',
      roughness: 0.80, sheen: 0.18, zariMetallic: 0.10,
    },
    // 3: Viale Verde Shaded Boulevard — Cute Fair Casual Boy (Mint Polo + Khaki Chinos + White Sneakers)
    {
      id: 'advait-boy', archetype: 'boy_casual',
      skinMesh: 'skin_boy', garment: 'garment_boy_casual', hair: 'hair_boy_neat',
      skinTint: '#fde8d6', hScale: 0.785,
      primary: '#7aa292', accent: '#b4a286', zari: '#24324a', ivory: '#e4e2dc',
      roughness: 0.82, sheen: 0.16, zariMetallic: 0.06,
    },
    // 4: Ponte dei Fiori Flower Bridge — Beautiful Fair Sober Woman (Modest Daytime Midi Linen Dress + Silky Waves)
    {
      id: 'mehak-bridge', archetype: 'sober_woman',
      skinMesh: 'skin_female', garment: 'garment_sober_dress', hair: 'hair_woman_waves',
      skinTint: '#fce7d4', hScale: 0.94,
      primary: '#bac8d6', accent: '#647c96', zari: '#c6b27c', ivory: '#c8b6a2',
      roughness: 0.78, sheen: 0.24, zariMetallic: 0.10,
    },
  ];

  const vendorLooks = [
    // 0: Chai Tapri (Spot 3 Interactive Chai-Wallah!) — Dignified Clean Modern Adult (Sand Kurta-Pyjama)
    {
      id: 'ramesh-chai', archetype: 'sober_adult',
      skinMesh: 'skin_male_sober', garment: 'garment_kurta_pyjama', hair: 'hair_man_sober',
      skinTint: '#f0d4ba', hScale: 0.99,
      primary: '#d6c4a4', accent: '#442d20', zari: '#bfa476', ivory: '#e2ded6',
      roughness: 0.80, sheen: 0.20, zariMetallic: 0.10,
    },
    // 1: Artisan Pottery Stall — Graceful Fair Sober Woman (Matte Rosewood Designer Saree + Sleek Bun)
    {
      id: 'radhika-pottery', archetype: 'sober_woman',
      skinMesh: 'skin_female', garment: 'garment_saree', hair: 'hair_woman_sleek_bun',
      skinTint: '#fae4d0', hScale: 0.935,
      primary: '#8c4a48', accent: '#743c3a', zari: '#c8aa66', ivory: '#c6b4a0',
      roughness: 0.72, sheen: 0.34, zariMetallic: 0.38,
    },
    // 2: Kashmiri Saffron & Spice Stall — Dignified Sober Adult Man (Stone-Linen Tailored Jacket + White Shirt)
    {
      id: 'vikrant-spice', archetype: 'sober_adult',
      skinMesh: 'skin_male_sober', garment: 'garment_sober_jacket', hair: 'hair_man_sober',
      skinTint: '#edd0b6', hScale: 1.00,
      primary: '#b2a692', accent: '#262b36', zari: '#746654', ivory: '#e4e2dc',
      roughness: 0.78, sheen: 0.22, zariMetallic: 0.12,
    },
  ];

  const seatedLooks = [
    // 0: Inner Bazaar Café Table — Beautiful Fair Young Woman (Soft Sage Midi Linen Dress)
    {
      id: 'saanvi-cafe', archetype: 'young_woman',
      skinMesh: 'skin_female', garment: 'garment_sober_dress', hair: 'hair_woman_waves',
      skinTint: '#fde8d6', hScale: 0.935,
      primary: '#b6c4b4', accent: '#6c826c', zari: '#c4b078', ivory: '#c6b4a0',
      roughness: 0.78, sheen: 0.24, zariMetallic: 0.08,
    },
    // 1: Lakeside Bazaar Café Chair (Spot 3 Guest!) — Handsome Fair Young Man (Crisp White Linen Shirt + Navy Chinos)
    {
      id: 'pranav-cafe', archetype: 'young_man',
      skinMesh: 'skin_male_young', garment: 'garment_modern_shirt', hair: 'hair_man_modern',
      skinTint: '#f5dac2', hScale: 0.99,
      primary: '#dedad0', accent: '#243046', zari: '#b4a894', ivory: '#402c20',
      roughness: 0.80, sheen: 0.18, zariMetallic: 0.10,
    },
  ];

  const residents = [];
  const pushWalker = (routeIdx, d, spd, opts = {}) => {
    const idx = residents.length;
    const look = walkerLooks[idx % walkerLooks.length];
    const st0 = sampleClosedRoute(routes[routeIdx], d);
    const initYaw = Math.atan2(-st0.dx, st0.dy);
    residents.push({
      id: look.id,
      archetype: look.archetype,
      look,
      role: 'walk',
      route: routes[routeIdx],
      d,
      spd,
      curSpeed: spd,
      curYaw: initYaw,
      headYaw: 0,
      phase: idx * 1.9,
      pausePhase: opts.pausePhase ?? (idx * 1.47) % 6.28,
      hScale: opts.hScale ?? look.hScale,
      umbColor: umbrellaPalette[idx % umbrellaPalette.length],
      hasUmbrella: opts.hasUmbrella ?? true,
      hasLantern: opts.hasLantern ?? (idx % 2 === 0),
      zBridge: Boolean(opts.zBridge),
    });
  };

  // 5 Serene, widely spaced strollers across 5 distinct districts (zero crowding near Villa Aurelia or player benches!)
  pushWalker(0, 42, 0.86, { pausePhase: 0.4 });   // West Grand Promenade — cute schoolboy
  pushWalker(1, 62, 0.84, { pausePhase: 2.1 });   // East Promenade & Market Front — fair young woman (Spot 3 Yield)
  pushWalker(2, 118, 0.84, { pausePhase: 3.7 });  // South Promenade (>= 18 m from Hohematte lens) — handsome young man
  pushWalker(3, 46, 0.88, { pausePhase: 4.9 });   // Viale Verde shaded boulevard — cute casual boy
  pushWalker(4, 14, 0.78, { zBridge: true, pausePhase: 1.3 }); // Ponte dei Fiori flower bridge — fair sober woman

  // 3 Key Open-Market Artisans behind the counters of stall anchors 0, 2, 4 = chai-tapri, artisan-pottery & spice-apothecary
  const vendorIndices = [0, 2, 4];
  let vLookIdx = 0;
  for (const s of vendorIndices) {
    if (s >= marketStalls.length) continue;
    const st = marketStalls[s];
    const [vx, vy] = st.vendorPos;
    if (sampler.isWater(vx, vy, 0.1)) continue;
    const idx = residents.length;
    const look = vendorLooks[vLookIdx++ % vendorLooks.length];
    residents.push({
      id: look.id,
      archetype: look.archetype,
      look,
      role: 'vendor',
      route: buildRouteLengths([[vx, vy], [vx + 0.04, vy + 0.04]]),
      d: 0,
      spd: 0,
      curSpeed: 0,
      curYaw: st.vendorYaw,
      headYaw: 0,
      phase: idx * 1.1,
      fixedX: vx,
      fixedY: vy,
      fixedYaw: st.vendorYaw,
      pausePhase: idx * 0.93,
      hScale: look.hScale,
      umbColor: umbrellaPalette[idx % umbrellaPalette.length],
      hasUmbrella: false,
      hasLantern: false,
      zBridge: false,
    });
  }

  // 2 Quiet Seated Bazaar Café Guests (keeps ALL lakeside promenade benches & amphitheatre 100% open for player!)
  const seatedSpots = [
    [30.2 + Math.cos(0.35) * 0.78, -10.8 + Math.sin(0.35) * 0.78, Math.PI + 0.35, 0.44, false],
    [36.2 - 0.80, -14.0 + 0.04, Math.PI, 0.44, true],
  ];
  let sLookIdx = 0;
  for (const [sx, sy, sYaw, seatH, needsUmb] of seatedSpots) {
    if (sampler.isWater(sx, sy, 0.1)) continue;
    const idx = residents.length;
    const look = seatedLooks[sLookIdx++ % seatedLooks.length];
    residents.push({
      id: look.id,
      archetype: look.archetype,
      look,
      role: 'seated',
      route: buildRouteLengths([[sx, sy], [sx + 0.03, sy + 0.03]]),
      d: 0,
      spd: 0,
      curSpeed: 0,
      curYaw: sYaw,
      headYaw: 0,
      phase: idx * 0.9,
      fixedX: sx,
      fixedY: sy,
      fixedYaw: sYaw,
      seatH,
      pausePhase: idx * 1.31,
      hScale: look.hScale,
      umbColor: umbrellaPalette[idx % umbrellaPalette.length],
      hasUmbrella: needsUmb,
      hasLantern: false,
      zBridge: false,
    });
  }

  const baseResidentCount = residents.length; // Strictly <= 10 sculpted 30-bone citizens in Normal Mode!
  const nRes = residents.length;
  let activeResCount = baseResidentCount;

  // ---- Build 10 Blender-Sculpted 30-Bone Fair North Indian Citizen Rigs (3 draws/char, ZERO primitive figures!) ----
  const residentsGroup = new THREE.Group();
  residentsGroup.name = 'vlc-life-residents';
  const peopleRes = { materials };
  for (let i = 0; i < nRes; i++) {
    const res = residents[i];
    const lk = res.look;
    const person = createSculptedPerson({
      id: `vlc-life-res-${lk.id}`,
      skinMesh: lk.skinMesh,
      garment: lk.garment,
      hair: lk.hair,
      skinTint: lk.skinTint,
      heightScale: res.hScale,
      phase: res.pausePhase,
      primary: lk.primary,
      accent: lk.accent,
      zari: lk.zari,
      ivory: lk.ivory,
      roughness: lk.roughness,
      sheen: lk.sheen,
      zariMetallic: lk.zariMetallic,
    }, heroAvatar, peopleRes);
    res.person = person;
    res.hands = [[0, 0, 0], [0, 0, 0]];
    const st0 = res.role === 'walk' ? sampleClosedRoute(res.route, res.d) : { x: res.fixedX, y: res.fixedY };
    const z0 = res.role === 'walk' ? sampler.landHeight(st0.x, st0.y) + 0.05 : sampler.landHeight(res.fixedX, res.fixedY) + 0.05;
    res.px = st0.x; res.py = st0.y; res.bodyYaw = res.curYaw;
    const w0 = s2t(st0.x, st0.y, z0);
    res.wx = w0.x; res.wy = w0.y; res.wz = w0.z;
    person.root.position.copy(w0);
    person.root.rotation.set(0, res.curYaw, 0);
    stepPersonPose(person, 0.016, 1.0, {
      mode: res.role === 'seated' ? 'seated' : res.role === 'vendor' ? 'vendor' : 'walk',
      phase: res.pausePhase, walkPhase: res.phase, moveBlend: res.role === 'walk' ? 0.5 : 0,
      bodyYaw: res.curYaw, seatH: res.seatH ?? 0.44, outHands: res.hands,
    });
    residentsGroup.add(person.root);
  }
  group.add(residentsGroup);

  // =========================================================================
  // 2. WEATHER-REACTIVE RAIN UMBRELLAS (1 InstancedMesh — pop open in Rain [R]!)
  // =========================================================================
  const umbB = makeBucket();
  // Shaft + handle (origin at hand grip z = 0; dome crowns at z = 0.72..0.95)
  addCyl(umbB, 0, 0, -0.06, 0.90, 0.014, 0.012, 6, [0.42, 0.34, 0.28]);
  // 8-panel sculpted domed canopy (tinted per-instance by umbColor!)
  const uSegs = 8;
  const rMid = 0.34, rOut = 0.56, zTop = 0.92, zMid = 0.85, zRim = 0.72;
  for (let k = 0; k < uSegs; k++) {
    const a0 = (k / uSegs) * Math.PI * 2;
    const a1 = ((k + 1) / uSegs) * Math.PI * 2;
    const shade = k % 2 === 0 ? [1.0, 1.0, 1.0] : [0.88, 0.88, 0.88];
    const pT = [0, 0, zTop];
    const m0 = [Math.cos(a0) * rMid, Math.sin(a0) * rMid, zMid];
    const m1 = [Math.cos(a1) * rMid, Math.sin(a1) * rMid, zMid];
    const o0 = [Math.cos(a0) * rOut, Math.sin(a0) * rOut, zRim];
    const o1 = [Math.cos(a1) * rOut, Math.sin(a1) * rOut, zRim];
    pushTri(umbB, pT, m0, m1, [0, 0, 1], [0.5, 1], [0, 0.5], [1, 0.5], shade);
    pushQuad(umbB, m0, o0, o1, m1, [0, 0, 1], [0, 0.5], [0, 0], [1, 0], [1, 0.5], shade);
    // Underside for upward angles
    pushTri(umbB, pT, m1, m0, [0, 0, -1], [0.5, 1], [1, 0.5], [0, 0.5], [0.76, 0.76, 0.76]);
    pushQuad(umbB, m1, o1, o0, m0, [0, 0, -1], [1, 0.5], [1, 0], [0, 0], [0, 0.5], [0.76, 0.76, 0.76]);
  }
  const umbGeo = buildBucketGeo(umbB);
  geometries.push(umbGeo);
  const umbMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#ffffff', roughness: 0.42, metalness: 0.04, side: THREE.FrontSide,
  });
  materials.push(umbMat);
  // (sixteen more places for the dream residents, who keep their own: dream-city/cast.js. One batch, one draw.)
  const umbrellas = { mesh: null, base: nRes, guests: spec.dream ? 16 : 0, dirty: false };
  const umbInst = umbrellas.mesh = new THREE.InstancedMesh(umbGeo, umbMat, nRes + umbrellas.guests);
  umbInst.name = 'vlc-life-umbrellas';
  umbInst.castShadow = true;
  umbInst.frustumCulled = false;
  umbInst.userData.skipPlanarRefl = true;
  for (let i = 0; i < nRes; i++) umbInst.setColorAt(i, residents[i].umbColor);
  const closed = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < umbrellas.guests; i++) { umbInst.setMatrixAt(nRes + i, closed); umbInst.setColorAt(nRes + i, umbrellaPalette[(i * 5 + 2) % umbrellaPalette.length]); }
  umbInst.instanceColor.needsUpdate = true;
  umbInst.visible = false;
  group.add(umbInst);

  // =========================================================================
  // 3. DUSK / NIGHT / AURORA HANDHELD LANTERNS (1 InstancedMesh!)
  // =========================================================================
  const lanB = makeBucket();
  // Origin at bail handle z = 0 -> lantern hangs cleanly down to z = -0.28!
  addCyl(lanB, 0, 0, -0.06, 0.0, 0.075, 0.025, 7, [0.42, 0.34, 0.22]);
  addCyl(lanB, 0, 0, -0.22, -0.06, 0.064, 0.068, 8, [1.0, 0.92, 0.70]);
  addCyl(lanB, 0, 0, -0.26, -0.22, 0.078, 0.072, 7, [0.42, 0.34, 0.22]);
  const lanGeo = buildBucketGeo(lanB);
  geometries.push(lanGeo);
  const lanMat = new THREE.MeshStandardMaterial({
    vertexColors: true, color: '#fff3d4', emissive: new THREE.Color('#ffaa38'), emissiveIntensity: 6.5, roughness: 0.22,
  });
  materials.push(lanMat);
  const lanInst = new THREE.InstancedMesh(lanGeo, lanMat, nRes);
  lanInst.name = 'vlc-life-hand-lanterns';
  lanInst.frustumCulled = false;
  lanInst.userData.skipPlanarRefl = true;
  lanInst.visible = false;
  group.add(lanInst);

  // =========================================================================
  // 4. 64 FLOATING TERRACOTTA DIYAS ON LAGO SERENO (2 InstancedMeshes!)
  // =========================================================================
  const diyaSpots = [];
  const waterZ = spec.lake?.waterZ ?? -1.35;
  const tryAddDiya = (x, y) => {
    // Strictly open lake water away from islands & Raj Niwas palace plinth!
    if (!sampler.isWater(x, y, 1.4)) return;
    if (x > -63 && x < -28 && y > -108 && y < -83) return; // clear Raj Niwas marble plinth
    if (Math.hypot(x - 10, y + 70) < 20.5) return; // clear Isola dei Fiori
    if (x > -89 && x < -55 && y > -70 && y < -20) return; // clear Punta Bellagio peninsula
    diyaSpots.push({
      bx: x, by: y,
      driftR: 0.45 + rnd() * 0.95,
      driftSpd: 0.16 + rnd() * 0.18,
      bobPh: rnd() * Math.PI * 2,
      flickPh: rnd() * Math.PI * 2,
      scale: 0.85 + rnd() * 0.42,
    });
  };
  // Cluster 1: Sparkling golden ring framing Raj Niwas floating lake palace (22 diyas)
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + 0.18;
    const rx = 20.5 + (i % 3) * 4.2, ry = 14.5 + ((i + 1) % 3) * 3.6;
    tryAddDiya(-46.0 + Math.cos(a) * rx, -96.0 + Math.sin(a) * ry);
  }
  // Cluster 2: Open Lakeside Market & Villa Aurelia / Amphitheatre waterfront (24 diyas)
  for (let i = 0; i < 26; i++) {
    const x = -14.0 + i * 2.55 + (rnd() - 0.5) * 2.4;
    const y = -30.5 - (i % 4) * 5.2 - rnd() * 3.8;
    tryAddDiya(x, y);
  }
  // Cluster 3: Bhojtal Dakshin Ghat ceremonial river of lamps (18 diyas)
  for (let i = 0; i < 20; i++) {
    const x = -12.0 + i * 1.9 + (rnd() - 0.5) * 1.8;
    const y = -119.0 + (i % 4) * 3.8 + rnd() * 2.4;
    tryAddDiya(x, y);
  }
  const nDiyas = diyaSpots.length;

  // Sculpted lotus-leaf saucer + terracotta diya clay bowl (1 InstancedMesh)
  const dBoatB = makeBucket();
  const cLotusLeaf = calibratedRgb('#386940', 1.0, 0.08, 0.22);
  const cDiyaClay = calibratedRgb('#ba5c34', 1.0, 0.14, 0.34);
  const cMarigold = calibratedRgb('#e4941e', 1.0, 0.28, 0.56);
  addCyl(dBoatB, 0, 0, 0.0, 0.022, 0.21, 0.22, 10, cLotusLeaf);
  addCyl(dBoatB, 0, 0, 0.022, 0.088, 0.09, 0.14, 10, cDiyaClay);
  // Tiny marigold petal ring around the clay diya!
  for (let p = 0; p < 5; p++) {
    const a = (p / 5) * Math.PI * 2;
    addSphere(dBoatB, Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0.045, 0.042, 0.042, 0.032, 5, 4, cMarigold);
  }
  const diyaBoatGeo = buildBucketGeo(dBoatB);

  // Glowing teardrop warm flame + soft golden inner glow core (1 InstancedMesh)
  const dFlameB = makeBucket();
  addSphere(dFlameB, 0, 0, 0.14, 0.052, 0.052, 0.105, 7, 5, [1.0, 0.90, 0.56]);
  const diyaFlameGeo = buildBucketGeo(dFlameB);
  geometries.push(diyaBoatGeo, diyaFlameGeo);

  const diyaBoatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.0 });
  const diyaFlameMat = new THREE.MeshStandardMaterial({
    color: '#fff6d0', emissive: new THREE.Color('#ffaa28'), emissiveIntensity: 9.0, roughness: 0.12,
  });
  materials.push(diyaBoatMat, diyaFlameMat);

  const diyaBoatInst = new THREE.InstancedMesh(diyaBoatGeo, diyaBoatMat, Math.max(1, nDiyas));
  const diyaFlameInst = new THREE.InstancedMesh(diyaFlameGeo, diyaFlameMat, Math.max(1, nDiyas));
  diyaBoatInst.name = 'vlc-life-diya-boats';
  diyaFlameInst.name = 'vlc-life-diya-flames';
  diyaBoatInst.frustumCulled = false;
  diyaFlameInst.frustumCulled = false;
  // Let floating diyas reflect magically in Lago Sereno's planar mirror!
  diyaBoatInst.visible = false;
  diyaFlameInst.visible = false;
  group.add(diyaBoatInst, diyaFlameInst);

  // =========================================================================
  // 5. 10 PHOTOREALISTIC INDIAN BLUE PEACOCKS (Pavo cristatus) + TERRACOTTA GARDEN WATER BOWL
  //    Inspired directly by real home-garden peafowl: articulated stepping legs, iridescent
  //    cobalt-blue neck/breast, barred tan-brown wings, graceful folded emerald-bronze train
  //    while strolling/pecking/drinking + alpha-feathered ocelli fan during courtship display!
  // =========================================================================
  const pBodyB = makeBucket();
  const cPeaLeg = calibratedRgb('#9d8c74', 1.0, 0.16, 0.34);          // slender pale grey-tan avian legs
  const cPeaNeck = calibratedRgb('#0f3d82', 1.0, 0.055, 0.22);        // natural deep royal cobalt-blue neck & breast
  const cPeaTeal = calibratedRgb('#126270', 1.0, 0.085, 0.26);        // luminous teal-cyan lower throat
  const cPeaBack = calibratedRgb('#1c583f', 1.0, 0.080, 0.22);        // deep iridescent bronze-green upper back
  const cPeaWing = calibratedRgb('#927d62', 1.0, 0.17, 0.34);         // realistic mottled tan-brown wing coverts!
  const cPeaWingBar = calibratedRgb('#584a3c', 1.0, 0.075, 0.18);     // dark barred wing feather striations
  const cPeaPrimary = calibratedRgb('#8c5334', 1.0, 0.12, 0.26);      // chestnut flight primary wingtips
  const cPeaBeak = calibratedRgb('#a69882', 1.0, 0.22, 0.42);         // natural pale horn beak
  const cPeaCheek = calibratedRgb('#ebe6da', 1.0, 0.56, 0.76);        // crisp ivory facial eye-patch
  const cPeaEye = calibratedRgb('#242220', 1.0, 0.036, 0.07);

  // Origin at hip/pelvis joint (z = 0 in local bucket -> mounted at hipY = 0.375 m above ground so
  // pecking/drinking pitches the torso naturally while staying locked onto the articulated legs!)
  const hipZ = PK_HIP_Z;
  const pkVertCount = () => pBodyB.pos.length / 3;
  addSphere(pBodyB, 0, -0.04, 0.435 - hipZ, 0.122, 0.255, 0.132, 12, 8, cPeaBack);
  addSphere(pBodyB, 0,  0.13, 0.470 - hipZ, 0.104, 0.138, 0.118, 10, 8, cPeaNeck);
  addSphere(pBodyB, 0, -0.18, 0.415 - hipZ, 0.088, 0.145, 0.088, 8, 6, cPeaTeal); // rump covert cushion
  // Layered mottled barred tan-brown folded wings + chestnut wingtip primaries (authentic Indian peacock!)
  for (const s of [-1, 1]) {
    addSphere(pBodyB, s * 0.108, -0.03, 0.448 - hipZ, 0.050, 0.215, 0.098, 9, 6, cPeaWing);
    addSphere(pBodyB, s * 0.118,  0.02, 0.462 - hipZ, 0.028, 0.125, 0.062, 7, 5, cPeaWingBar);
    addSphere(pBodyB, s * 0.094, -0.18, 0.420 - hipZ, 0.034, 0.115, 0.052, 7, 5, cPeaPrimary);
  }
  const pkTorsoEnd = pkVertCount();
  // Graceful slender S-curved iridescent royal-blue neck (3 naturally tapered avian segments!)
  // Rig part 1 (lower neck) = first segment + a ball joint capping its open end at j2, so the mid-neck can flex.
  addBeam(pBodyB, PK_NECK[0], PK_NECK[1], 0.036, cPeaNeck, 9);
  addSphere(pBodyB, PK_NECK[1][0], PK_NECK[1][1], PK_NECK[1][2], 0.036, 0.036, 0.036, 9, 6, cPeaNeck);
  const pkLowerNeckEnd = pkVertCount();
  // Rig part 2 (upper neck) + a small throat ball capping its open end at j3 (where the head hinges).
  addBeam(pBodyB, PK_NECK[1], PK_NECK[2], 0.026, cPeaNeck, 9);
  addBeam(pBodyB, PK_NECK[2], PK_NECK[3], 0.021, cPeaTeal, 8);
  addSphere(pBodyB, PK_NECK[3][0], PK_NECK[3][1], PK_NECK[3][2], 0.021, 0.021, 0.021, 8, 5, cPeaTeal);
  const pkUpperNeckEnd = pkVertCount();
  // Rig part 3 (head, beak & crest): sculpted head + crisp white facial patches + glossy dark eyes + tapered horn beak
  addSphere(pBodyB, 0, 0.228, 0.960 - hipZ, 0.037, 0.058, 0.040, 10, 7, cPeaNeck);
  for (const s of [-1, 1]) {
    addSphere(pBodyB, s * 0.032, 0.238, 0.964 - hipZ, 0.012, 0.024, 0.015, 6, 4, cPeaCheek);
    addSphere(pBodyB, s * 0.036, 0.246, 0.970 - hipZ, 0.007, 0.008, 0.008, 5, 4, cPeaEye);
  }
  addBeam(pBodyB, PK_BEAK[0], PK_BEAK[1], 0.012, cPeaBeak, 6);
  // Iconic delicate 5-filament royal feathered aigrette crown crest!
  for (const ca of [-0.36, -0.18, 0.0, 0.18, 0.36]) {
    const tipX = Math.sin(ca) * 0.046;
    const tipY = 0.218 - Math.abs(ca) * 0.032;
    const tipZ = 1.078 + Math.cos(ca) * 0.020 - hipZ;
    addBeam(pBodyB, [0, 0.218, 0.992 - hipZ], [tipX, tipY, tipZ], 0.0038, cPeaNeck, 4);
    addSphere(pBodyB, tipX, tipY, tipZ + 0.008, 0.009, 0.008, 0.012, 5, 4, cPeaTeal);
  }
  const peacockBodyGeo = buildBucketGeo(pBodyB);
  const pkPartIds = new Float32Array(pkVertCount());
  pkPartIds.fill(PEACOCK_NECK_RIG.parts.lowerNeck, pkTorsoEnd, pkLowerNeckEnd);
  pkPartIds.fill(PEACOCK_NECK_RIG.parts.upperNeck, pkLowerNeckEnd, pkUpperNeckEnd);
  pkPartIds.fill(PEACOCK_NECK_RIG.parts.head, pkUpperNeckEnd);
  peacockBodyGeo.setAttribute('aPkPart', new THREE.BufferAttribute(pkPartIds, 1));

  // Articulated single avian walking leg geometry (origin at hip joint z = 0, descends 0.38 m to splayed 3-toe foot!)
  const pLegB = makeBucket();
  addBeam(pLegB, [0, 0.0, 0.0], [0, -0.042, -0.165], 0.017, cPeaLeg, 6);        // upper thigh / tibia
  addBeam(pLegB, [0, -0.042, -0.165], [0, 0.006, -0.365], 0.012, cPeaLeg, 6);    // slender avian tarsus
  // Splayed 3-toed foot + rear hallux toe
  addBeam(pLegB, [0, 0.006, -0.365], [0, 0.088, -0.376], 0.008, cPeaLeg, 5);
  addBeam(pLegB, [0, 0.006, -0.365], [-0.042, 0.068, -0.376], 0.007, cPeaLeg, 4);
  addBeam(pLegB, [0, 0.006, -0.365], [ 0.042, 0.068, -0.376], 0.007, cPeaLeg, 4);
  addBeam(pLegB, [0, 0.006, -0.365], [0, -0.036, -0.376], 0.007, cPeaLeg, 4);
  const peacockLegGeo = buildBucketGeo(pLegB);

  // Photorealistic curved parabolic multi-segment feather plume fan (pivot at rump = 0,0,0; fans upward in +Y!)
  // Mapped with 512x512 alpha-bled makePeacockPlumeTex() showing delicate feather barbules & concentric ocelli!
  const pPlumeTex = makePeacockPlumeTex();
  if (pPlumeTex) materials.push(pPlumeTex);
  const peacockPlumeGeo = (() => {
    const cols = 10, rows = 6;
    const W = 1.62, H = 1.24;
    const g = new THREE.PlaneGeometry(W, H, cols, rows);
    const pos = g.attributes.position;
    const vCol = new Float32Array(pos.count * 3);
    const cBase = calibratedRgb('#1f6e44', 1.0, 0.09, 0.28);
    const cTip = calibratedRgb('#2d9c62', 1.0, 0.14, 0.38);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);             // -W/2 .. +W/2
      const y = pos.getY(i) + H * 0.5;   // 0 (rump pivot) .. H (outer plume crown)
      const nx = x / (W * 0.5);          // -1 .. +1
      const ny = y / H;                  // 0 .. 1
      // Natural downward feather droop (+Z in local plume frame -> bends gracefully toward grass when folded
      // under +1.72 rad X-rotation AND arches softly rearward at outer crown tips when fanned upright!)
      const zCurve = ny * ny * 0.10 - nx * nx * 0.08 * ny;
      pos.setXYZ(i, x, y, zCurve);
      if (pPlumeTex) {
        vCol[i * 3] = 1.0; vCol[i * 3 + 1] = 1.0; vCol[i * 3 + 2] = 1.0;
      } else {
        vCol[i * 3] = cBase[0] + (cTip[0] - cBase[0]) * ny;
        vCol[i * 3 + 1] = cBase[1] + (cTip[1] - cBase[1]) * ny;
        vCol[i * 3 + 2] = cBase[2] + (cTip[2] - cBase[2]) * ny;
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(vCol, 3));
    g.computeVertexNormals();
    return g;
  })();
  geometries.push(peacockBodyGeo, peacockLegGeo, peacockPlumeGeo);

  const peacockBodyMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.36, metalness: 0.12, envMapIntensity: 1.2,
  });
  const peacockLegMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.72, metalness: 0.0,
  });
  const peacockPlumeMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: pPlumeTex || null,
    alphaTest: pPlumeTex ? 0.28 : 0.0,
    side: THREE.DoubleSide,
    roughness: 0.34,
    metalness: 0.14,
    envMapIntensity: 1.35,
  });
  patchIridescentPlumage(peacockBodyMat, { strength: 0.42, shiftScale: 0.88 });
  patchIridescentPlumage(peacockPlumeMat, { strength: 0.52, shiftScale: 1.05 });
  // Articulated neck & head (same material & program, extended vertex stage): rigid rig parts hinge about their
  // pivots by the per-instance aPkPose angles. Mirrors deformPeacockLocal() exactly.
  const pkVec2 = (p) => `vec2(${p[1].toFixed(5)}, ${p[2].toFixed(5)})`;
  chainCompile(peacockBodyMat, 'vlc-pk-neck-v1', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aPkPart;
attribute vec3 aPkPose;
vec2 vlcPkRot(vec2 yz, float a) {
  float c = cos(a), s = sin(a);
  return vec2(yz.x * c + yz.y * s, yz.y * c - yz.x * s);
}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
float vlcPkA1 = aPkPose.x * step(0.5, aPkPart);
float vlcPkA2 = aPkPose.y * step(1.5, aPkPart);
float vlcPkA3 = aPkPose.z * step(2.5, aPkPart);
objectNormal.yz = vlcPkRot(objectNormal.yz, vlcPkA1 + vlcPkA2 + vlcPkA3);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.yz = ${pkVec2(PEACOCK_NECK_RIG.j3)} + vlcPkRot(transformed.yz - ${pkVec2(PEACOCK_NECK_RIG.j3)}, vlcPkA3);
transformed.yz = ${pkVec2(PEACOCK_NECK_RIG.j2)} + vlcPkRot(transformed.yz - ${pkVec2(PEACOCK_NECK_RIG.j2)}, vlcPkA2);
transformed.yz = ${pkVec2(PEACOCK_NECK_RIG.j1)} + vlcPkRot(transformed.yz - ${pkVec2(PEACOCK_NECK_RIG.j1)}, vlcPkA1);`);
  });
  materials.push(peacockBodyMat, peacockLegMat, peacockPlumeMat);

  // Handcrafted Terracotta Garden Water Bowl for Villa Aurelia's Hero Peacock (from user's real video!)
  // Features GTA 6 beer-bottle-inspired liquid shader: gravity-locked normal, inertial slosh tilt,
  // fill-level vertical plane control & motion-driven concentric ripples when peacock drinks!
  const bowlPosPlan = [13.8, -9.2];
  const bowlZ = sampler.landHeight(bowlPosPlan[0], bowlPosPlan[1]);
  const bowlB = makeBucket();
  const cTerraOut = calibratedRgb('#b4633e', 1.0, 0.16, 0.36);
  const cTerraIn = calibratedRgb('#8c492c', 1.0, 0.09, 0.24);
  const cTerraRim = calibratedRgb('#c4754d', 1.0, 0.20, 0.42);
  addCyl(bowlB, 0, 0, 0.0, 0.045, 0.28, 0.32, 16, cTerraOut);
  // Hollow terracotta basin rim wall (16 staves so real recessed water sits cleanly inside!)
  const bSegs = 16;
  for (let s = 0; s < bSegs; s++) {
    const a0 = (s / bSegs) * Math.PI * 2;
    const a1 = ((s + 1) / bSegs) * Math.PI * 2;
    const r0b = 0.27, r1b = 0.34, r0t = 0.33, r1t = 0.40;
    const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    pushQuad(bowlB, [c0 * r1b, s0 * r1b, 0.03], [c1 * r1b, s1 * r1b, 0.03], [c1 * r1t, s1 * r1t, 0.165], [c0 * r1t, s0 * r1t, 0.165], [c0, s0, 0.1], [0, 0], [1, 0], [1, 1], [0, 1], cTerraOut);
    pushQuad(bowlB, [c1 * r0b, s1 * r0b, 0.04], [c0 * r0b, s0 * r0b, 0.04], [c0 * r0t, s0 * r0t, 0.165], [c1 * r0t, s1 * r0t, 0.165], [-c0, -s0, 0.2], [0, 0], [1, 0], [1, 1], [0, 1], cTerraIn);
    pushQuad(bowlB, [c0 * r0t, s0 * r0t, 0.165], [c1 * r0t, s1 * r0t, 0.165], [c1 * r1t, s1 * r1t, 0.165], [c0 * r1t, s0 * r1t, 0.165], [0, 0, 1], [0, 0], [1, 0], [1, 1], [0, 1], cTerraRim);
  }
  const bowlGeo = buildBucketGeo(bowlB);
  const bowlMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.80, metalness: 0.0 });
  const bowlMesh = new THREE.Mesh(bowlGeo, bowlMat);
  bowlMesh.name = 'vlc-life-peacock-bowl';
  bowlMesh.position.copy(s2t(bowlPosPlan[0], bowlPosPlan[1], bowlZ));
  bowlMesh.castShadow = true;
  bowlMesh.receiveShadow = true;
  bowlMesh.userData.skipPlanarRefl = true;

  // GTA 6-style liquid surface disc inside terracotta bowl (gravity-locked normal + slosh tilt + drinking ripples!)
  const bowlWaterGeo = new THREE.CircleGeometry(0.325, 24);
  bowlWaterGeo.rotateX(-Math.PI / 2);
  const bowlSloshState = { tiltX: 0, tiltZ: 0, velX: 0, velZ: 0, rippleAmp: 0.08, fillLevel: 0.76 };
  // Mean water line above the bowl base (mirrors fillY in the vertex shader below) + slosh tilt at local (x, z).
  const bowlWaterLevel = (lx, lz) => 0.055 + (0.148 - 0.055) * Math.max(0, Math.min(1, bowlSloshState.fillLevel))
    + lx * bowlSloshState.tiltX + lz * bowlSloshState.tiltZ;
  const bowlWaterMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSloshTilt: { value: new THREE.Vector2(0, 0) },
      uRippleAmp: { value: 0.08 },
      uRippleOrigin: { value: new THREE.Vector2(0, 0) }, // bowl-local XZ where the rings start (the beak's touch point)
      uFillLevel: { value: 0.76 },
      uSunDir: { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() },
      uSkyCol: { value: new THREE.Color('#9ac7e8') },
      uSunCol: { value: new THREE.Color('#fff2dc') },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      uniform vec2 uSloshTilt;
      uniform float uRippleAmp;
      uniform vec2 uRippleOrigin;
      uniform float uFillLevel;
      varying vec2 vLocXZ;
      varying vec3 vWorld;
      void main() {
        vec3 p = position;
        float r = length(p.xz);
        float rr = length(p.xz - uRippleOrigin);
        // Fill-level control + gravity-locked plane with inertial slosh tilt + layered sine/radial ripples!
        // Rings spread from the drink point (rr); the rim fade stays tied to the bowl centre (r).
        float fillY = mix(0.055, 0.148, clamp(uFillLevel, 0.0, 1.0));
        float sloshY = dot(p.xz, uSloshTilt);
        float rip = (sin(rr * 42.0 - uTime * 8.4) * 0.65 + sin(p.x * 26.0 + uTime * 5.1) * cos(p.z * 24.0 - uTime * 4.6) * 0.35)
                  * 0.0085 * uRippleAmp * (1.0 - smoothstep(0.24, 0.325, r));
        p.y = fillY + sloshY + rip;
        vLocXZ = p.xz;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      uniform float uTime;
      uniform vec2 uSloshTilt;
      uniform float uRippleAmp;
      uniform vec2 uRippleOrigin;
      uniform vec3 uSunDir;
      uniform vec3 uSkyCol;
      uniform vec3 uSunCol;
      varying vec2 vLocXZ;
      varying vec3 vWorld;
      void main() {
        float r = length(vLocXZ);
        vec2 rv = vLocXZ - uRippleOrigin;
        float rr = length(rv);
        vec2 rDir = rr > 1e-4 ? (rv / rr) : vec2(1.0, 0.0);
        // Analytic ripple (rings centred on the drink point) + gravity-locked slosh surface normal
        float dR = cos(rr * 42.0 - uTime * 8.4) * 0.32 * uRippleAmp * (1.0 - smoothstep(0.22, 0.32, r));
        vec2 g = uSloshTilt + rDir * dR + vec2(cos(vLocXZ.x * 26.0 + uTime * 5.1), -sin(vLocXZ.y * 24.0 - uTime * 4.6)) * 0.09 * uRippleAmp;
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
        vec3 V = normalize(cameraPosition - vWorld);
        vec3 L = normalize(uSunDir);
        float ndv = max(dot(N, V), 0.02);
        // Schlick Fresnel (F0 = 0.0204) blending wet terracotta bowl floor with sky reflection + crisp sun glint
        float fres = clamp(0.0204 + 0.9796 * pow(1.0 - ndv, 5.0), 0.02, 0.78);
        vec3 bedCol = mix(vec3(0.16, 0.11, 0.08), vec3(0.26, 0.16, 0.10), smoothstep(0.0, 0.32, r));
        vec3 col = mix(bedCol, uSkyCol * 0.82, fres);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0) * smoothstep(0.0, 0.2, L.y) * 0.85;
        col += uSunCol * spec;
        gl_FragColor = vec4(col, 0.92);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const bowlWaterMesh = new THREE.Mesh(bowlWaterGeo, bowlWaterMat);
  bowlWaterMesh.name = 'vlc-life-peacock-bowl-water';
  bowlWaterMesh.position.copy(bowlMesh.position);
  bowlWaterMesh.renderOrder = 2;
  bowlWaterMesh.userData.skipPlanarRefl = true;
  geometries.push(bowlGeo, bowlWaterGeo);
  materials.push(bowlMat, bowlWaterMat);
  group.add(bowlMesh, bowlWaterMesh);

  // 10 Lush Dry Garden & Waterfront Lawn Homes for our Realistic Indian Blue Peacocks!
  // Peacock #0 lives right beside Villa Aurelia's terracotta water bowl so it strolls, drinks & occasionally dances!
  const peacockSpecs = [
    // Villa Aurelia sunlit monsoon front lawn (2 lifelike birds completely clear of hedges, tea table & trees!)
    { cx: 15.6, cy: -9.3,  rx: 1.15, ry: 0.95, spd: 0.22, ph: 0.2,  fanBias: 0.46, scale: 1.04, hasBowl: true, bowlX: bowlPosPlan[0], bowlY: bowlPosPlan[1] },
    { cx: 8.6,  cy: -7.4,  rx: 1.5,  ry: 1.4,  spd: 0.20, ph: 2.4,  fanBias: 0.42, scale: 1.00 },
    // Open Lakeside Market / Hero-East garden border (clear of Villa Aurelia East hedge & stalls!)
    { cx: 24.4, cy: -8.6,  rx: 1.1,  ry: 1.5,  spd: 0.22, ph: 1.1,  fanBias: 0.56, scale: 1.06 },
    // Olive Sculpture Lawn garden edge
    { cx: 65.2, cy: -10.4, rx: 1.8, ry: 1.4, spd: 0.20, ph: 3.6,  fanBias: 0.44, scale: 1.04 },
    // Punta Bellagio peninsula garden
    { cx: -68.5, cy: -34.0, rx: 2.4, ry: 2.0, spd: 0.19, ph: 0.9, fanBias: 0.48, scale: 1.06 },
    // Isola dei Fiori fairytale island lawn
    { cx: 14.5, cy: -67.5, rx: 2.2, ry: 1.6, spd: 0.21, ph: 4.1,  fanBias: 0.58, scale: 1.08 },
    // Bhojtal Raj Ghat / South Shore royal lawn
    { cx: -6.5, cy: -136.5, rx: 2.4, ry: 1.4, spd: 0.18, ph: 1.8, fanBias: 0.48, scale: 1.06 },
    // Höhematte Turquoise Fountain park lawn
    { cx: 22.8, cy: -141.5, rx: 1.8, ry: 1.5, spd: 0.22, ph: 5.0, fanBias: 0.44, scale: 1.04 },
    // Surya Mahal / Leela Court Udaipur royal garden
    { cx: 158.0, cy: 6.2,  rx: 2.2, ry: 1.6, spd: 0.20, ph: 2.9,  fanBias: 0.62, scale: 1.10 },
    // East Lily Pond lush green bank (well clear of pond water & v-mn-4!)
    { cx: 56.0, cy: 22.5,  rx: 1.8, ry: 1.4, spd: 0.19, ph: 0.5,  fanBias: 0.44, scale: 1.02 },
  ].filter((p) => !sampler.isWater(p.cx, p.cy, 0.4));

  const nPeacocks = peacockSpecs.length;
  // Per-instance neck/head pose (a1, a2, a3) read by the body vertex shader; all zeros = rest pose.
  const pkPoseAttr = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, nPeacocks) * 3), 3);
  pkPoseAttr.setUsage(THREE.DynamicDrawUsage);
  peacockBodyGeo.setAttribute('aPkPose', pkPoseAttr);
  const peacockBodyInst = new THREE.InstancedMesh(peacockBodyGeo, peacockBodyMat, Math.max(1, nPeacocks));
  const peacockLegInst = new THREE.InstancedMesh(peacockLegGeo, peacockLegMat, Math.max(1, nPeacocks * 2));
  const peacockPlumeInst = new THREE.InstancedMesh(peacockPlumeGeo, peacockPlumeMat, Math.max(1, nPeacocks));
  peacockBodyInst.name = 'vlc-life-peacock-body';
  peacockLegInst.name = 'vlc-life-peacock-legs';
  peacockPlumeInst.name = 'vlc-life-peacock-plume';
  peacockBodyInst.castShadow = true;
  peacockLegInst.castShadow = true;
  peacockPlumeInst.castShadow = true;
  for (const im of [peacockBodyInst, peacockLegInst, peacockPlumeInst]) {
    im.frustumCulled = false;
    im.userData.skipPlanarRefl = true;
  }
  group.add(peacockBodyInst, peacockLegInst, peacockPlumeInst);

  // =========================================================================
  // 6. SOFT CONTACT SHADOWS UNDER ACTIVA, AVATAR, RESIDENTS, PEACOCKS & BENCHES (1 draw call)
  // =========================================================================
  const csTex = makeContactShadowTex();
  if (csTex) materials.push(csTex);
  const csGeo = new THREE.PlaneGeometry(1, 1);
  csGeo.rotateX(-Math.PI / 2);
  geometries.push(csGeo);
  const csMat = new THREE.MeshBasicMaterial({
    map: csTex, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  });
  materials.push(csMat);

  const staticBenches = [];
  for (const s of spec.outdoorSeats || []) {
    if (s.style === 'swing' || s.id === 'seat-amphitheatre' || s.id === 'seat-bellagio-cafe' || s.id === 'seat-infinity-pool') continue;
    staticBenches.push([s.pos[0], s.pos[1], s.pos[2] + 0.012, s.yaw || 0, 1.95, 0.78]);
  }
  for (const [bx, by, yaw] of [[-78, -21.2, Math.PI], [-22, -21.0, Math.PI], [48, -21.2, Math.PI], [-72, -62.5, Math.PI], [92, -21.8, Math.PI]]) {
    staticBenches.push([bx, by, sampler.landHeight(bx, by) + 0.052, yaw, 1.95, 0.78]);
  }
  // Dynamic slots: 0..1=Activa tires, 2..3=Avatar feet, 4..4+nRes-1=Residents, 4+nRes..4+nRes+nPeacocks-1=Peacocks
  const dynSlots = 4 + nRes + nPeacocks;
  const totalCS = dynSlots + staticBenches.length;
  const contactShadows = new THREE.InstancedMesh(csGeo, csMat, totalCS);
  contactShadows.name = 'vlc-contact-shadows';
  contactShadows.renderOrder = 1;
  contactShadows.frustumCulled = false;
  contactShadows.userData.skipPlanarRefl = true;
  const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _sc = new THREE.Vector3(), _pos = new THREE.Vector3();
  const _up = new THREE.Vector3(0, 1, 0), _eul = new THREE.Euler();
  const _pkPose = [0, 0, 0], _pkIk = [0, 0, 0], _pkTip = new THREE.Vector3();
  const _pkBeakRest = new THREE.Vector3(...PEACOCK_NECK_RIG.beakTip);
  // Live drinking state of the bowl peacock (read by the tests / debug tools): world-space beak tip, the mean water
  // line under it, sip dip (1 = bottom of the sip) & whether the beak is in the water this frame.
  const peacockDrink = { index: -1, dip: 0, touching: false, sips: 0, beakTip: new THREE.Vector3(), waterY: 0 };
  for (let i = 0; i < staticBenches.length; i++) {
    const [bx, by, bz, yaw, sx, sy] = staticBenches[i];
    _q4.setFromAxisAngle(_up, yaw);
    _m4.compose(s2t(bx, by, bz), _q4, _sc.set(sx, 1, sy));
    contactShadows.setMatrixAt(dynSlots + i, _m4);
  }
  contactShadows.instanceMatrix.needsUpdate = true;
  group.add(contactShadows);

  // =========================================================================
  // 7. EVENING LANTERN MOTHS (including Open Lakeside Market fairy lights!)
  // =========================================================================
  const lampAnchors = [
    [-3.30, -11.2, 1.88], [-3.30, -7.2, 1.88], [2.63, -1.6, 2.25],
    [-16.5, -10.5, 2.2], [-16.2, -3.5, 2.2], [-42, -11, 3.6],
    [-141.6, -80.5, 4.3], [-141.6, -71.1, 4.3], [-131.6, -61.5, 3.4], [-127.3, -89.5, 3.4],
    [10, -21, 3.4], [36, -24, 3.2],
    // Open Lakeside Market fairy-light anchors
    [30.0, -6.5, 2.6], [36.5, -6.5, 2.6], [33.2, -13.5, 3.0], [-27.8, -12.0, 2.5],
  ];
  const mothsPerLamp = 4;
  const mothCount = lampAnchors.length * mothsPerLamp;
  const mothPos = new Float32Array(mothCount * 3);
  const mothSeed = [];
  for (let i = 0; i < mothCount; i++) {
    const a = lampAnchors[Math.floor(i / mothsPerLamp)];
    mothSeed.push({
      ax: a[0], ay: a[1], az: a[2],
      r: 0.22 + rnd() * 0.42,
      spd: 2.1 + rnd() * 2.4,
      ph: rnd() * Math.PI * 2,
      vSpd: 1.5 + rnd() * 2.0,
    });
  }
  const pTex = makeSoftParticleTex();
  if (pTex) materials.push(pTex);
  const mothGeo = new THREE.BufferGeometry();
  mothGeo.setAttribute('position', new THREE.BufferAttribute(mothPos, 3));
  geometries.push(mothGeo);
  const mothMat = new THREE.PointsMaterial({
    color: '#ffeec2', map: pTex, size: 0.085, sizeAttenuation: true,
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  materials.push(mothMat);
  const moths = new THREE.Points(mothGeo, mothMat);
  moths.name = 'vlc-lantern-moths';
  moths.frustumCulled = false;
  moths.visible = false;
  moths.userData.skipPlanarRefl = true;
  group.add(moths);

  // =========================================================================
  // 8. WHEEL-SPRAY / GRAVEL-DUST / KICKED-PETAL / SNOW PARTICLE POOL (1 draw call)
  // =========================================================================
  const maxP = 96;
  const spPos = new Float32Array(maxP * 3);
  const spCol = new Float32Array(maxP * 3);
  const spVel = new Float32Array(maxP * 3);
  const spLife = new Float32Array(maxP);
  const spSize = new Float32Array(maxP).fill(1);
  for (let i = 0; i < maxP; i++) spPos[i * 3 + 1] = -999;
  let spCursor = 0;
  const sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
  sprayGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3));
  sprayGeo.setAttribute('aSize', new THREE.BufferAttribute(spSize, 1));
  geometries.push(sprayGeo);
  const sprayMat = new THREE.PointsMaterial({
    vertexColors: true, map: pTex, size: 0.24, sizeAttenuation: true,
    transparent: true, opacity: 0.68, depthWrite: false,
  });
  // (drops thrown up by a step are millimetres across, not the size of a puff of dust: a size for each particle)
  sprayMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSize;').replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;'); };
  sprayMat.customProgramCacheKey = () => 'vlc-surface-particles-v2';
  materials.push(sprayMat);
  const spray = new THREE.Points(sprayGeo, sprayMat);
  spray.name = 'vlc-surface-particles';
  spray.frustumCulled = false;
  spray.userData.skipPlanarRefl = true;
  group.add(spray);

  function emitParticle(worldPos, velVec, kind = 'spray') {
    if (kind === 'spray') for (let k = 0; k < 5; k++) emitOne(worldPos, velVec, kind); else emitOne(worldPos, velVec, kind);
  }
  function emitOne(worldPos, velVec, kind) {
    const i = spCursor;
    spCursor = (spCursor + 1) % maxP;
    const o = i * 3;
    spPos[o] = worldPos.x + (rnd() - 0.5) * 0.14;
    spPos[o + 1] = worldPos.y + 0.05 + rnd() * 0.06;
    spPos[o + 2] = worldPos.z + (rnd() - 0.5) * 0.14;
    spVel[o] = velVec.x + (rnd() - 0.5) * 0.55;
    spVel[o + 1] = Math.max(0.35, velVec.y + rnd() * 0.65);
    spVel[o + 2] = velVec.z + (rnd() - 0.5) * 0.55;
    spSize[i] = kind === 'spray' ? 0.1 + rnd() * 0.12 : kind === 'dust' ? 0.8 : 1;
    spLife[i] = kind === 'petal' ? 1.15 : kind === 'snow' ? 0.62 + rnd() * 0.28 : 0.48 + rnd() * 0.25;
    if (kind === 'petal') {
      spCol[o] = 0.88; spCol[o + 1] = 0.56; spCol[o + 2] = 0.68;
    } else if (kind === 'snow') {
      const tint = 0.88 + rnd() * 0.10;
      spCol[o] = tint * 0.94; spCol[o + 1] = tint * 0.98; spCol[o + 2] = tint;
    } else if (kind === 'dust') {
      spCol[o] = 0.66; spCol[o + 1] = 0.62; spCol[o + 2] = 0.54;
    } else {
      spCol[o] = 0.78; spCol[o + 1] = 0.84; spCol[o + 2] = 0.88;
    }
  }

  function residentZ(res, x, y) {
    if (res.zFixed !== null && res.zFixed !== undefined) return res.zFixed;
    if (res.zNorthBridge) {
      const tb = Math.max(0, Math.min(1, (-21.5 - y) / 36.0));
      return -0.58 + Math.sin(tb * Math.PI) * 2.35 + 0.05;
    }
    if (res.zBridge) {
      const u = y - (-75.8);
      if (Math.abs(u) <= 14.0) return -0.45 + 1.54 + Math.cos((u / 14.0) * Math.PI * 0.5) * 0.32;
      if (u > 14.0 && u <= 17.5) return 1.09 - ((u - 14.0) / 3.5) * (1.09 - 0.36);
      if (u < -14.0 && u >= -18.2) return 1.09 - ((-u - 14.0) / 4.2) * (1.09 - 0.42);
      return u > 0 ? 0.36 : 0.42;
    }
    return sampler.landHeight(x, y) + 0.05;
  }

  const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const _footL = new THREE.Vector3(), _footR = new THREE.Vector3();
  const _wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  let _lastPlayer = null, _playerSpeed = 0, lastPlayerPlan = null;
  for (const res of residents) res.aw = awarenessState();

  // A scene (the chai ritual) can pose a vendor through res.pose, set every frame it wants it:
  //   { w: 0..1, lean: rad forward from the hips, turn: rad (torso yaw), headDown: rad,
  //     hands: [left, right], each { x, y, z, w } (scene coordinates of the hand's centre) or null }
  // It is eased in and out here (weights move at most POSE_RATE per second), so a scene starting, stopping or being
  // cancelled never pops; res._pose keeps the last pose asked for while it fades.
  const POSE_RATE = 4;
  const approach = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));
  function stepPose(res, dt) {
    const pose = res.pose || null;
    if (pose) res._pose = { lean: pose.lean || 0, turn: pose.turn || 0, headDown: pose.headDown ?? 0.3 };
    res._poseW = approach(res._poseW || 0, pose ? Math.min(1, Math.max(0, pose.w ?? 1)) : 0, POSE_RATE * dt);
    const hw = res._handW || (res._handW = [0, 0]);
    const ht = res._handT || (res._handT = [[0, 0, 0], [0, 0, 0]]);
    for (let l = 0; l < 2; l++) {
      const h = pose?.hands?.[l] || null;
      if (h) { ht[l][0] = h.x; ht[l][1] = h.y; ht[l][2] = h.z; }
      hw[l] = approach(hw[l], h ? Math.min(1, Math.max(0, h.w ?? 1)) : 0, POSE_RATE * dt);
    }
    return res._poseW;
  }
  let activeParticles = 0;

  function update(dt, time, {
    clockHour = 16,
    gradeName = 'day',
    rain = 0,
    serenoFreeze = 0,
    cinematicPure = false,
    residentsVisible = true,
    festivalCrowd = false,
    diwaliMode = false,
    activa = null,
    avatar = null,
    avatarVisible = false,
    playerPos = null,
  } = {}) {
    const safeDt = Math.min(0.05, Math.max(0.0, dt));
    let player = null;
    if (playerPos) {
      const ppx = playerPos.x, ppy = -playerPos.z;
      if (_lastPlayer && safeDt > 0) {
        const v = Math.min(12, Math.hypot(ppx - _lastPlayer.x, ppy - _lastPlayer.y) / safeDt);
        _playerSpeed += (v - _playerSpeed) * (1 - Math.exp(-8 * safeDt));
      }
      _lastPlayer = { x: ppx, y: ppy };
      player = { x: ppx, y: ppy, speed: _playerSpeed };
    } else {
      _lastPlayer = null;
      _playerSpeed = 0;
    }
    lastPlayerPlan = player;
    const darkEvening = (gradeName === 'dusk' || gradeName === 'night' || gradeName === 'sunset' || gradeName === 'aurora' || clockHour >= 17.9 || clockHour < 6.0);
    const nightQuiet = gradeName === 'night' || gradeName === 'aurora' || clockHour >= 21.6 || clockHour < 5.8;
    const hideAll = Boolean(cinematicPure);
    // During Diwali Mode, hide legacy low-poly residents & ALL handheld lanterns so ONLY our
    // Blender-sculpted 30-bone Indian festive avatars (diwali-avatars.js) populate the festival!
    const hideResidents = hideAll || !residentsVisible || Boolean(diwaliMode);
    activeResCount = baseResidentCount;

    const umbOpen = hideResidents ? 0 : smoothstep(0.08, 0.36, rain);
    const lanGlow = (hideResidents || diwaliMode) ? 0 : (darkEvening ? 1.0 : smoothstep(17.1, 18.0, clockHour));
    lanMat.emissiveIntensity = (gradeName === 'aurora' || gradeName === 'night') ? 8.2 : 6.4;

    umbInst.count = umbrellas.guests ? nRes + umbrellas.guests : activeResCount;
    lanInst.count = activeResCount;

    residentsGroup.visible = !hideResidents;
    umbInst.visible = !hideResidents && umbOpen > 0.02;
    lanInst.visible = !hideResidents && lanGlow > 0.05;
    peacockBodyInst.visible = !hideAll;
    peacockLegInst.visible = !hideAll;
    peacockPlumeInst.visible = !hideAll;
    contactShadows.visible = !hideAll;

    if (!hideResidents) {
    const yawAlpha = 1 - Math.exp(-5.5 * safeDt);
    const spdAlpha = 1 - Math.exp(-4.5 * safeDt);
    for (let i = 0; i < activeResCount; i++) {
      const res = residents[i];
      const hs = res.hScale;
      const person = res.person;
      let px, py, pz, yaw, moveBlend = 0, isSeated = false, isVendor = false, poseW = 0;

      if (res.role === 'vendor') {
        isVendor = true;
        px = res.fixedX;
        py = res.fixedY;
        pz = sampler.landHeight(px, py) + 0.06;
        poseW = stepPose(res, safeDt);
        yaw = res.fixedYaw + Math.sin(time * 0.55 + res.pausePhase) * 0.16 * (1 - poseW) + (res._pose ? res._pose.turn * poseW : 0);
        res.curYaw = yaw;
        res.headYaw = lookAtPlayer(res.aw, px, py, yaw, Math.sin(time * 0.72 + res.pausePhase) * 0.22, player, safeDt);
      } else if (res.role === 'seated') {
        isSeated = true;
        px = res.fixedX;
        py = res.fixedY;
        pz = sampler.landHeight(px, py) + 0.05;
        yaw = res.fixedYaw;
        res.curYaw = yaw;
        res.headYaw = lookAtPlayer(res.aw, px, py, yaw, Math.sin(time * 0.42 + res.pausePhase) * 0.26, player, safeDt);
      } else {
        const pauseWave = Math.sin(time * 0.14 + res.pausePhase);
        const pausing = pauseWave > 0.80;
        const targetSpd = res.spd * (nightQuiet ? 0.65 : rain > 0.3 ? 1.08 : 1.0) * (pausing ? 0 : 1) * res.aw.slow;
        res.curSpeed += (targetSpd - res.curSpeed) * spdAlpha;
        const stepDist = res.curSpeed * safeDt;
        res.d += stepDist;
        const st = sampleClosedRoute(res.route, res.d);
        px = st.x; py = st.y;
        const off = yieldToPlayer(res.aw, px, py, st.dx, st.dy, player, safeDt, res.zBridge
          ? (cx) => cx > -141.1 && cx < -139.6
          : res.zNorthBridge
            ? (cx) => cx > 8.7 && cx < 11.3
            : res.zFixed !== null && res.zFixed !== undefined
              ? () => true
              : (cx, cy) => !sampler.isWater(cx, cy, 0.35) && !isBlockedObs(cx, cy));
        px += st.dy * off;
        py -= st.dx * off;
        pz = residentZ(res, px, py);
        const wantYaw = pausing ? Math.PI : Math.atan2(-st.dx, st.dy);
        res.curYaw = res.curYaw + _wrapAng(wantYaw - res.curYaw) * yawAlpha;
        const biasWant = -Math.max(-0.45, Math.min(0.45, Math.atan2(res.aw.offVel, Math.max(0.35, res.curSpeed))));
        res.yawBias = (res.yawBias || 0) + (biasWant - (res.yawBias || 0)) * (1 - Math.exp(-6 * safeDt));
        yaw = res.curYaw + res.yawBias;
        const strideLen = (person.isSkirted ? 0.92 : person.isBoy ? 0.98 : 1.04) * hs;   // (an easy stroll: about 95 steps a minute)
        if (stepDist > 1e-4) res.phase += (stepDist / strideLen) * Math.PI * 2;
        moveBlend = Math.min(1, res.curSpeed / Math.max(0.35, res.spd));
        res.headYaw = lookAtPlayer(res.aw, px, py, yaw,
          _wrapAng(wantYaw - yaw) * 0.55 + Math.sin(time * 0.45 + res.pausePhase) * 0.18 * (1 - moveBlend * 0.65), player, safeDt);
      }
      res.px = px; res.py = py; res.bodyYaw = yaw;

      const baseW = s2t(px, py, pz);
      res.wx = baseW.x; res.wy = baseW.y; res.wz = baseW.z;
      person.root.position.copy(baseW);
      person.root.rotation.set(0, yaw, 0);

      const holdUmb = umbOpen > 0.02 && res.hasUmbrella;
      const holdLan = lanGlow > 0.05 && res.hasLantern && !isSeated && !isVendor;
      const needHands = isVendor || holdUmb || holdLan || Boolean(res._handW && (res._handW[0] > 0 || res._handW[1] > 0 || res.pose));
      const vendorPoseArg = isVendor && (poseW > 0 || (res._handW && (res._handW[0] > 0 || res._handW[1] > 0)))
        ? {
            w: poseW,
            lean: res._pose?.lean || 0,
            turn: res._pose?.turn || 0,
            headDown: res._pose?.headDown ?? 0.30,
            handW: res._handW,
            handT: res._handT,
          }
        : null;

      stepPersonPose(person, safeDt, time, {
        mode: isSeated ? 'seated' : isVendor ? 'vendor' : 'walk',
        phase: res.pausePhase,
        walkPhase: res.phase,
        moveBlend,
        curSpeed: res.curSpeed,
        headYaw: res.headYaw,
        gazeYaw: res.aw.aim,
        calm: poseW,
        bodyYaw: yaw,
        seatH: res.seatH ?? 0.44,
        holdUmbrella: holdUmb,
        holdLantern: holdLan,
        vendorPose: vendorPoseArg,
        outHands: needHands ? res.hands : null,
      });

      const leftHandPos = needHands ? res.hands[0] : null;
      const rightHandPos = needHands ? res.hands[1] : null;

      // Weather-reactive Umbrella anchored directly inside the real 30-bone right hand!
      if (holdUmb && rightHandPos) {
        const tilt = Math.sin(time * 2.2 + i) * 0.04;
        _eul.set(0.08 + tilt, yaw, -0.06, 'YXZ');
        _q4.setFromEuler(_eul);
        _m4.compose(_pos.set(rightHandPos[0], rightHandPos[1] + 0.02, rightHandPos[2]), _q4, _sc.set(hs * umbOpen, hs * umbOpen, hs * umbOpen));
        umbInst.setMatrixAt(i, _m4);
      } else {
        umbInst.setMatrixAt(i, _zeroMat);
      }

      // Dusk / Night / Aurora Handheld Brass Lantern hanging cleanly from real 30-bone left hand (NEVER in Diwali!)
      if (holdLan && leftHandPos) {
        const sway = Math.sin(time * 3.2 + i * 1.9) * 0.09;
        _eul.set(sway, yaw, sway * 0.55, 'YXZ');
        _q4.setFromEuler(_eul);
        const ls = hs * lanGlow;
        _m4.compose(_pos.set(leftHandPos[0], leftHandPos[1] - 0.02, leftHandPos[2]), _q4, _sc.set(ls, ls, ls));
        lanInst.setMatrixAt(i, _m4);
      } else {
        lanInst.setMatrixAt(i, _zeroMat);
      }

      // Contact shadow under citizen
      _q4.identity();
      _m4.compose(_pos.set(baseW.x, pz + 0.014, baseW.z), _q4, _sc.set(0.56 * hs, 1, 0.56 * hs));
      contactShadows.setMatrixAt(4 + i, _m4);
    }
    if (umbInst.visible) umbInst.instanceMatrix.needsUpdate = true;
    if (lanInst.visible) lanInst.instanceMatrix.needsUpdate = true;
    } else {
      for (let i = 0; i < nRes; i++) contactShadows.setMatrixAt(4 + i, _zeroMat);
    }

    // ---- 4. Update 64 Floating Terracotta Diyas on Lago Sereno ----
    const diyaHourFac = smoothstep(16.6, 17.8, clockHour) + (clockHour < 6.4 ? 1.0 - smoothstep(5.4, 6.4, clockHour) : 0.0);
    const diyaMoodFac = (gradeName === 'golden' || gradeName === 'sunset' || gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora')
      ? 1.0 : Math.min(1.0, diyaHourFac);
    const diyaScaleGlobal = diyaMoodFac * (1.0 - Math.min(0.85, serenoFreeze));
    diyaBoatInst.visible = diyaScaleGlobal > 0.04 && nDiyas > 0;
    diyaFlameInst.visible = diyaBoatInst.visible;
    if (diyaBoatInst.visible) {
      diyaFlameMat.emissiveIntensity = (gradeName === 'aurora' || gradeName === 'night' || gradeName === 'dusk') ? 10.5
        : gradeName === 'sunset' ? 9.2 : 6.8;
      for (let i = 0; i < nDiyas; i++) {
        const d = diyaSpots[i];
        const a = time * d.driftSpd + d.bobPh;
        const wx = d.bx + Math.cos(a) * d.driftR;
        const wy = d.by + Math.sin(a * 0.82) * d.driftR * 0.72;
        const wv = evalGerstnerWave(wx, wy, time, { calm: 0.76, rain, freeze: serenoFreeze, shoreDist: 9.0, waveScale: 1.0 });
        const wp = s2t(wx, wy, waterZ + 0.012 + wv.height);
        const s = d.scale * diyaScaleGlobal;
        const dYaw = a * 0.35;
        const { pitch: dP, roll: dR } = waveSlopeToLocalPitchRoll(wv.nx, wv.nz, dYaw);
        _eul.set(dP * 0.85, dYaw, dR * 0.85, 'YXZ');
        _q4.setFromEuler(_eul);
        _m4.compose(wp, _q4, _sc.set(s, s, s));
        diyaBoatInst.setMatrixAt(i, _m4);

        const flick = 0.86 + 0.24 * Math.sin(time * 8.6 + d.flickPh) + 0.10 * Math.cos(time * 14.3 + d.flickPh * 1.7);
        _q4.identity();
        _m4.compose(wp, _q4, _sc.set(s * flick, s * (0.9 + flick * 0.25), s * flick));
        diyaFlameInst.setMatrixAt(i, _m4);
      }
      diyaBoatInst.instanceMatrix.needsUpdate = true;
      diyaFlameInst.instanceMatrix.needsUpdate = true;
    }

    // ---- 5. Update 10 Photorealistic Indian Blue Peacocks (Independent of Residents toggle!) ----
    let bowlDrinkImpulse = 0;
    if (!hideAll) {
    for (let i = 0; i < nPeacocks; i++) {
      const pk = peacockSpecs[i];
      // Natural 3-state peafowl rhythm: ~55% strolling with sleek folded train, ~25% foraging/drinking, ~20% courtship fan!
      const rainBoost = rain > 0.15 ? 0.38 : (gradeName === 'golden' ? 0.18 : 0.0);
      const fanAmount = peacockFanAmount(pk, time, rainBoost);
      const drinkWindow = peacockDrinkWindow(pk, time, rainBoost);
      const walkFactor = Math.max(0, 1.0 - fanAmount * 0.95 - drinkWindow * 0.95);

      // Integrate the loop angle: its speed changes as the bird fans or drinks, and time * speed would then jump by
      // an amount growing with elapsed time (the bird raced around its loop on every change).
      pk.walkPhase = (pk.walkPhase ?? pk.ph) + safeDt * pk.spd * (0.35 + 0.65 * walkFactor);
      const walkAngle = pk.walkPhase;
      let px = pk.cx + Math.cos(walkAngle) * pk.rx;
      let py = pk.cy + Math.sin(walkAngle) * pk.ry;
      let dx = -Math.sin(walkAngle) * pk.rx;
      let dy =  Math.cos(walkAngle) * pk.ry;

      // Hero garden peacock #0 blends neatly toward the terracotta garden water bowl during its drinking phase!
      let peckPitch = 0;
      let drinkDip = 0, drinkLift = 0;
      if (pk.hasBowl && drinkWindow > 0.02) {
        const standX = pk.bowlX + PEACOCK_DRINK.standDist;
        const standY = pk.bowlY;
        px = px * (1.0 - drinkWindow) + standX * drinkWindow;
        py = py * (1.0 - drinkWindow) + standY * drinkWindow;
        dx = dx * (1.0 - drinkWindow) + (pk.bowlX - standX) * drinkWindow;
        dy = dy * (1.0 - drinkWindow) + (pk.bowlY - standY) * drinkWindow;
        // Authentic avian drink cycle once settled at the bowl: lean in and arch the neck down until the beak dips into
        // the water (held briefly at the bottom), then tip the head up to swallow. The neck pose is solved below.
        // A half sip (dip / swallow) only plays when the bird stays settled at the bowl for that whole half, so every
        // dip is a complete one that reaches the water: never started before the bird has arrived nor cut short as it
        // walks off. Both halves start and end at rest, so this on/off gate never pops the pose (no per-frame state).
        const sipPhase = time * PEACOCK_DRINK.sipRate + pk.ph;
        const sipWave = Math.sin(sipPhase);
        const halfT0 = (Math.floor(sipPhase / Math.PI) * Math.PI - pk.ph) / PEACOCK_DRINK.sipRate;
        const halfDur = Math.PI / PEACOCK_DRINK.sipRate;
        const settled = Math.min(
          peacockDrinkWindow(pk, halfT0, rainBoost),
          peacockDrinkWindow(pk, halfT0 + halfDur * 0.5, rainBoost),
          peacockDrinkWindow(pk, halfT0 + halfDur, rainBoost),
        ) >= 0.97 ? 1 : 0;
        drinkDip = settled * smoothstep(0.0, 0.85, sipWave);
        drinkLift = settled * smoothstep(0.0, 0.7, -sipWave);
        peckPitch = PEACOCK_DRINK.torsoPitch * drinkDip + PEACOCK_DRINK.liftPitch * drinkLift;
      } else if (drinkWindow > 0.05) {
        // Gentle foraging grain pecks on garden grass/pavers
        const peckWave = Math.max(0, Math.sin(time * 3.8 + pk.ph * 3.1));
        peckPitch = drinkWindow * Math.pow(peckWave, 2.0) * 0.92;
      }

      const pz = sampler.landHeight(px, py) + 0.015;
      const baseYaw = Math.atan2(-dx, dy);
      const danceYaw = baseYaw + fanAmount * Math.sin(time * 1.25 + pk.ph) * 0.48;
      const stridePhase = time * 4.6 + i * 2.1;
      const stride = walkFactor * Math.sin(stridePhase) * 0.42;
      const walkBob = walkFactor * Math.abs(Math.sin(stridePhase)) * 0.016;
      const headBobPitch = walkFactor * Math.sin(stridePhase * 2.0) * 0.045;
      const s = pk.scale;
      const wp = s2t(px, py, pz + walkBob);

      // Articulated torso + neck/head pivoted cleanly at hip joint (y = 0.375*s) so legs stay 100% locked!
      const bodyPitch = -peckPitch + headBobPitch; // negative X rotation pitches local -Z (beak) downward!
      _eul.set(bodyPitch, danceYaw, walkFactor * Math.sin(stridePhase) * 0.028, 'YXZ');
      _q4.setFromEuler(_eul);
      _m4.compose(_pos.set(wp.x, wp.y + hipZ * s, wp.z), _q4, _sc.set(s, s, s));
      peacockBodyInst.setMatrixAt(i, _m4);

      // Neck & head pose (rest = 0). While drinking, the neck is solved each frame for the bird standing at its
      // drinking spot facing the bowl (it is within a few cm of it whenever it dips), so that at the bottom of the sip
      // the beak tip meets the live water line at a touch point `touchR` from the bowl centre; the lowering and
      // raising phases scale that pose, so the beak travels along one smooth arc.
      _pkPose[0] = 0; _pkPose[1] = 0; _pkPose[2] = 0;
      if (drinkDip > 0) {
        const standX = pk.bowlX + PEACOCK_DRINK.standDist, standY = pk.bowlY;
        const tlx = ((standX - pk.bowlX) / PEACOCK_DRINK.standDist) * PEACOCK_DRINK.touchR; // bowl-local three XZ
        const tlz = -((standY - pk.bowlY) / PEACOCK_DRINK.standDist) * PEACOCK_DRINK.touchR;
        const targetY = bowlMesh.position.y + bowlWaterLevel(tlx, tlz) - PEACOCK_DRINK.submerge;
        const standHipY = sampler.landHeight(standX, standY) + 0.015 + walkBob + hipZ * s;
        solvePeacockNeckIK(PEACOCK_DRINK.standDist - PEACOCK_DRINK.touchR, targetY - standHipY,
          PEACOCK_DRINK.torsoPitch - headBobPitch, s, PEACOCK_DRINK.beakAngle, _pkIk);
        _pkPose[0] = _pkIk[0] * drinkDip; _pkPose[1] = _pkIk[1] * drinkDip; _pkPose[2] = _pkIk[2] * drinkDip;
      }
      if (drinkLift > 0) {
        _pkPose[0] += PEACOCK_DRINK.liftPose[0] * drinkLift;
        _pkPose[1] += PEACOCK_DRINK.liftPose[1] * drinkLift;
        _pkPose[2] += PEACOCK_DRINK.liftPose[2] * drinkLift;
      }
      pkPoseAttr.setXYZ(i, _pkPose[0], _pkPose[1], _pkPose[2]);
      if (pk.hasBowl) {
        // Where is the beak tip really (CPU mirror of the body vertex shader)? Ripples start only on actual contact.
        const tip = deformPeacockLocal(_pkBeakRest, PEACOCK_NECK_RIG.parts.head, _pkPose, _pkTip).applyMatrix4(_m4);
        const blx = tip.x - bowlMesh.position.x, blz = tip.z - bowlMesh.position.z;
        const surfY = bowlMesh.position.y + bowlWaterLevel(blx, blz);
        const touching = drinkDip > 0.5 && tip.y <= surfY + 0.002 && Math.hypot(blx, blz) < 0.29;
        if (touching) {
          bowlDrinkImpulse = Math.max(bowlDrinkImpulse, 0.62);
          bowlWaterMat.uniforms.uRippleOrigin.value.set(blx, blz);
          if (!peacockDrink.touching) peacockDrink.sips++;
        }
        peacockDrink.index = i;
        peacockDrink.dip = drinkDip;
        peacockDrink.touching = touching;
        peacockDrink.beakTip.copy(tip);
        peacockDrink.waterY = surfY;
      }

      // Articulated 2-leg avian stride (left & right legs pivot from hip height y = 0.37*s!)
      const rightX = Math.cos(danceYaw), rightZ = -Math.sin(danceYaw);
      for (let l = 0; l < 2; l++) {
        const lSide = l === 0 ? -0.062 : 0.062;
        const legSwing = l === 0 ? stride : -stride;
        _eul.set(legSwing, danceYaw, 0, 'YXZ');
        _q4.setFromEuler(_eul);
        _m4.compose(
          _pos.set(wp.x + rightX * lSide * s, wp.y + 0.375 * s, wp.z + rightZ * lSide * s),
          _q4,
          _sc.set(s, s, s),
        );
        peacockLegInst.setMatrixAt(i * 2 + l, _m4);
      }

      // Feathered plume train: sleek folded emerald-bronze trail during stroll/forage -> proud iridescent arched fan in courtship!
      const wGust = sampleWindGust(wp.x, wp.z, time, { rain });
      const backX = Math.sin(danceYaw) * 0.21 * s;
      const backZ = Math.cos(danceYaw) * 0.21 * s;
      const windSway = Math.sin(time * 2.8 + i) * 0.032 * wGust.gust;
      const shimmer = fanAmount * Math.sin(time * 11.5 + i * 1.7) * 0.028 + windSway;
      // Folded trailing train (+1.72 rad gently sweeping ~11 cm above grass!) -> upright arched display (-0.10 rad);
      // bowing forward to drink/peck naturally lifts the rump & tail (-peckPitch * 0.28) so tips never clip ground!
      const plumePitch = 1.72 * (1.0 - fanAmount) - 0.10 * fanAmount - peckPitch * 0.28 * (1.0 - fanAmount);
      const fanWidth = (0.18 + 0.88 * fanAmount) * s;
      const fanHeight = (1.18 - 0.08 * fanAmount) * s;
      const rumpLift = Math.sin(peckPitch) * 0.14 * s * (1.0 - fanAmount);
      _eul.set(plumePitch, danceYaw + shimmer, shimmer * 0.65, 'YXZ');
      _q4.setFromEuler(_eul);
      _m4.compose(_pos.set(wp.x + backX, wp.y + 0.42 * s + rumpLift, wp.z + backZ), _q4, _sc.set(fanWidth, fanHeight, s));
      peacockPlumeInst.setMatrixAt(i, _m4);

      // Peacock ground contact shadow (elongates when trailing folded train!)
      _q4.setFromAxisAngle(_up, danceYaw);
      _m4.compose(_pos.set(wp.x + backX * (1.0 - fanAmount) * 1.6, pz + 0.015, wp.z + backZ * (1.0 - fanAmount) * 1.6),
        _q4, _sc.set((0.46 + 0.16 * fanAmount) * s, 1, (1.22 - 0.52 * fanAmount) * s));
      contactShadows.setMatrixAt(4 + nRes + i, _m4);
    }
    if (nPeacocks > 0) {
      peacockBodyInst.instanceMatrix.needsUpdate = true;
      pkPoseAttr.needsUpdate = true;
      peacockLegInst.instanceMatrix.needsUpdate = true;
      peacockPlumeInst.instanceMatrix.needsUpdate = true;
    }
    }

    // Step GTA 6-inspired liquid slosh & drinking-ripple state on Villa Aurelia's garden water bowl!
    const bowlWind = sampleWindGust(bowlMesh.position.x, bowlMesh.position.z, time, { rain });
    stepLiquidSlosh(bowlSloshState, {
      accelX: bowlWind.dirX * bowlWind.gust * 0.25,
      accelZ: bowlWind.dirZ * bowlWind.gust * 0.25,
      impulse: bowlDrinkImpulse + (rain > 0.12 ? rain * 0.25 : 0),
      fillLevel: 0.76,
    }, safeDt);
    bowlWaterMat.uniforms.uTime.value = time;
    bowlWaterMat.uniforms.uSloshTilt.value.set(bowlSloshState.tiltX, bowlSloshState.tiltZ);
    bowlWaterMat.uniforms.uRippleAmp.value = bowlSloshState.rippleAmp;
    bowlWaterMat.uniforms.uFillLevel.value = bowlSloshState.fillLevel;
    if (viewer?.env) {
      bowlWaterMat.uniforms.uSunDir.value.copy(viewer.env.sunDir);
      bowlWaterMat.uniforms.uSunCol.value.copy(viewer.env.sun.color);
      bowlWaterMat.uniforms.uSkyCol.value.set(darkEvening ? '#1a2844' : gradeName === 'golden' ? '#e8b98a' : '#8ec0e6');
    }

    // ---- 6. Contact Shadows under Activa & Avatar ----
    if (activa) {
      const pitch = activa.pitch || 0;
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const fx = -Math.sin(activa.yaw), fz = -Math.cos(activa.yaw);
      const ax = activa.position.x, ay = activa.position.y + 0.016, az = activa.position.z;
      _eul.set(pitch, activa.yaw, 0, 'YXZ');
      _q4.setFromEuler(_eul);
      _m4.compose(_pos.set(ax + fx * 0.56 * cp, ay + sp * 0.56, az + fz * 0.56 * cp), _q4, _sc.set(0.42, 1, 0.76));
      contactShadows.setMatrixAt(0, _m4);
      _m4.compose(_pos.set(ax - fx * 0.56 * cp, ay - sp * 0.56, az - fz * 0.56 * cp), _q4, _sc.set(0.48, 1, 0.86));
      contactShadows.setMatrixAt(1, _m4);
    } else {
      contactShadows.setMatrixAt(0, _zeroMat);
      contactShadows.setMatrixAt(1, _zeroMat);
    }

    if (avatar && avatarVisible) {
      const p = avatar.group.position;
      const yaw = avatar.group.rotation.y || 0;
      _q4.setFromAxisAngle(_up, yaw);
      if (avatar.legL?.ankle && avatar.legR?.ankle) {
        avatar.group.updateMatrixWorld(true);
        avatar.legL.ankle.getWorldPosition(_footL);
        avatar.legR.ankle.getWorldPosition(_footR);
        const liftL = Math.max(0, (_footL.y - p.y) - 0.11);
        const liftR = Math.max(0, (_footR.y - p.y) - 0.11);
        const scL = Math.max(0.18, 1.0 - liftL * 1.6);
        const scR = Math.max(0.18, 1.0 - liftR * 1.6);
        const gL = (Number.isFinite(avatar.footGroundL) && Math.abs(avatar.footGroundL - p.y) < 0.45 ? avatar.footGroundL : p.y) + 0.014;
        const gR = (Number.isFinite(avatar.footGroundR) && Math.abs(avatar.footGroundR - p.y) < 0.45 ? avatar.footGroundR : p.y) + 0.014;
        _m4.compose(_pos.set(_footL.x, gL, _footL.z), _q4, _sc.set(0.28 * scL, 1, 0.40 * scL));
        contactShadows.setMatrixAt(2, _m4);
        _m4.compose(_pos.set(_footR.x, gR, _footR.z), _q4, _sc.set(0.28 * scR, 1, 0.40 * scR));
        contactShadows.setMatrixAt(3, _m4);
      } else {
        const y = p.y + 0.015;
        const rx = Math.cos(yaw) * 0.11, rz = -Math.sin(yaw) * 0.11;
        _m4.compose(_pos.set(p.x - rx, y, p.z - rz), _q4, _sc.set(0.32, 1, 0.42));
        contactShadows.setMatrixAt(2, _m4);
        _m4.compose(_pos.set(p.x + rx, y, p.z + rz), _q4, _sc.set(0.32, 1, 0.42));
        contactShadows.setMatrixAt(3, _m4);
      }
    } else {
      contactShadows.setMatrixAt(2, _zeroMat);
      contactShadows.setMatrixAt(3, _zeroMat);
    }
    contactShadows.instanceMatrix.needsUpdate = true;

    // ---- 7. Evening Lantern Moths ----
    const mothOp = darkEvening ? Math.max(0, (1 - rain * 0.75) * 0.78) : 0;
    moths.visible = mothOp > 0.02;
    if (moths.visible) {
      mothMat.opacity = mothOp;
      for (let i = 0; i < mothCount; i++) {
        const m = mothSeed[i];
        const a = time * m.spd + m.ph;
        const r = m.r * (0.78 + 0.25 * Math.sin(time * 1.9 + m.ph * 2.1));
        const wx = m.ax + Math.cos(a) * r;
        const wy = m.ay + Math.sin(a) * r;
        const wz = m.az + Math.sin(time * m.vSpd + m.ph) * 0.18;
        mothPos[i * 3] = wx;
        mothPos[i * 3 + 1] = wz;
        mothPos[i * 3 + 2] = -wy;
      }
      mothGeo.attributes.position.needsUpdate = true;
    }

    // ---- 8. Active Surface Spray / Snow / Petal Particles ----
    let anyAlive = false;
    for (let i = 0; i < maxP; i++) {
      if (spLife[i] <= 0) continue;
      spLife[i] -= safeDt;
      const o = i * 3;
      if (spLife[i] <= 0) {
        spPos[o + 1] = -999;
      } else {
        anyAlive = true;
        spVel[o + 1] -= (spSize[i] < 0.3 ? 7.5 : 3.2) * safeDt;
        spPos[o] += spVel[o] * safeDt;
        spPos[o + 1] += spVel[o + 1] * safeDt;
        spPos[o + 2] += spVel[o + 2] * safeDt;
      }
    }
    if (anyAlive || activeParticles > 0) {
      sprayGeo.attributes.position.needsUpdate = true;
      sprayGeo.attributes.color.needsUpdate = true;
      sprayGeo.attributes.aSize.needsUpdate = true;
      activeParticles = anyAlive ? 1 : 0;
    }
    spray.visible = anyAlive;
  }

  const baseResidents = residents.slice(0, baseResidentCount);
  const festivalResidents = residents.slice(baseResidentCount);
  return {
    group,
    residents: baseResidents,
    umbrellas,
    festivalResidents,
    allResidents: residents,
    baseResidentCount,
    activeResidentCount: () => activeResCount,
    peacocks: peacockSpecs,
    diyas: diyaSpots,
    bowlSloshState,
    peacockDrink,
    emitParticle,
    nonShadowObjects: [contactShadows, moths, spray, lanInst, diyaFlameInst, bowlWaterMesh],
    update,
    // NPC awareness summary (npc-awareness.js) against the player as last seen by update()
    awareness: () => awarenessStats(residents.slice(0, activeResCount), lastPlayerPlan),
    resetAwareness: () => resetAwarenessStats(residents),
    dispose() {
      const seenSkel = new Set();
      group.traverse((o) => {
        if (o.isSkinnedMesh && o.skeleton && !seenSkel.has(o.skeleton)) {
          seenSkel.add(o.skeleton);
          o.skeleton.dispose();
        }
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
