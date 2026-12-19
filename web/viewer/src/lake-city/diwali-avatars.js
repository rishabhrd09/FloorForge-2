// Sculpted 30-bone Realistic Fair North Indian Affluent Family Diwali Avatars for Villa Lago (Bungalow Lake City).
// Powered by shared people-kit.js (3 draw calls/character, zero male stubble on women/boys, 3D blinking lashes,
// fair warm North Indian complexions, cute boys, handsome young men, dignified sober adults & graceful women).
// Strictly hidden (0 draw calls, 0 update cost) whenever Diwali Mode is OFF.

import * as THREE from 'three';
import { clamp } from '../util.js';
import { Frame2D, s2t } from './geo.js';
import { createSculptedPerson, stepPersonPose } from './people-kit.js';

export const DIWALI_CROWD_PRESETS = Object.freeze({
  solo: 0,
  intimate: 6,
  festive: 12,
  grand: 16,
});

function buildClosedRoute(pts) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 0.05) continue;
    segs.push({ a, b, start: total, len, dx: (b[0] - a[0]) / len, dy: (b[1] - a[1]) / len });
    total += len;
  }
  return { segs, total };
}

function sampleRoute(route, d) {
  let u = ((d % route.total) + route.total) % route.total;
  for (const s of route.segs) {
    if (u <= s.start + s.len) {
      const f = (u - s.start) / s.len;
      return { x: s.a[0] + (s.b[0] - s.a[0]) * f, y: s.a[1] + (s.b[1] - s.a[1]) * f, dx: s.dx, dy: s.dy };
    }
  }
  const s = route.segs[0];
  return { x: s.a[0], y: s.a[1], dx: s.dx, dy: s.dy };
}

const wrapAng = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function buildDiwaliAvatarsLayer(spec, sampler, heritage, heroAvatar = null) {
  const group = new THREE.Group();
  group.name = 'lake-city-diwali-avatars';
  group.visible = false; // Strictly OFF when Diwali Mode is OFF (0 draw calls!)

  const resources = { materials: [] };

  const wz = spec.lake?.waterZ ?? -1.27;
  const taj = heritage?.tajInfo || null;
  const tajF = taj?.frame || (spec.heritage?.tajLakePalace
    ? new Frame2D(spec.heritage.tajLakePalace.center[0], spec.heritage.tajLakePalace.center[1], wz, spec.heritage.tajLakePalace.yaw || 0)
    : null);
  const tajDeckW = taj?.deckW ?? 1.85;
  const lp = spec.heritage?.leelaPalace || null;
  const suryaCourtZ = (lp?.z ?? -0.58) + 0.18;

  const sampleZ = (x, y) => sampler.landHeight(x, y) + 0.03;
  const yawTo = (fx, fy, tx, ty) => Math.atan2(-(tx - fx), ty - fy);

  // Refined sober & festive modern North Indian family wardrobe palettes (linear luminance strictly in [0.04, 0.80]!)
  const PAL = {
    wineSaree:      { primary: '#7a2534', accent: '#681e2c', zari: '#c9a658', ivory: '#d0c0ac', roughness: 0.64, sheen: 0.44, zariMetallic: 0.62 },
    tealSaree:      { primary: '#1f5a64', accent: '#194a52', zari: '#ccb066', ivory: '#d0c2ae', roughness: 0.64, sheen: 0.44, zariMetallic: 0.62 },
    mauveSaree:     { primary: '#82475c', accent: '#6e3a4e', zari: '#ceb26c', ivory: '#d2c2ae', roughness: 0.66, sheen: 0.42, zariMetallic: 0.58 },
    indigoSaree:    { primary: '#2a3e68', accent: '#223356', zari: '#cbb066', ivory: '#d0c2ae', roughness: 0.64, sheen: 0.44, zariMetallic: 0.62 },
    coralKurtiJ:    { primary: '#cb7e74', accent: '#25334a', zari: '#d4b472', ivory: '#c4ab96', roughness: 0.76, sheen: 0.28, zariMetallic: 0.24 },
    mintKurtiJ:     { primary: '#568476', accent: '#273040', zari: '#ceb26e', ivory: '#c2aa96', roughness: 0.76, sheen: 0.28, zariMetallic: 0.22 },
    lavenderKurtiJ: { primary: '#756b9e', accent: '#243048', zari: '#d2b878', ivory: '#c2ac98', roughness: 0.76, sheen: 0.28, zariMetallic: 0.22 },
    sageLehenga:    { primary: '#275c4e', accent: '#d0bc9c', zari: '#cca658', ivory: '#d0c2ac', roughness: 0.64, sheen: 0.42, zariMetallic: 0.60 },
    ivoryKurtaP:    { primary: '#dcd2be', accent: '#482e20', zari: '#c6ac76', ivory: '#e2ded4', roughness: 0.74, sheen: 0.30, zariMetallic: 0.26 },
    skyBoyKurta:    { primary: '#8eb2ce', accent: '#3e2a1e', zari: '#ccb276', ivory: '#e4e0d8', roughness: 0.74, sheen: 0.28, zariMetallic: 0.24 },
    sandKurtaP:     { primary: '#c29e6c', accent: '#40281c', zari: '#ccb276', ivory: '#e2ddd4', roughness: 0.74, sheen: 0.30, zariMetallic: 0.24 },
    stoneBlazer:    { primary: '#b4aa98', accent: '#262b36', zari: '#746654', ivory: '#e4e2dc', roughness: 0.78, sheen: 0.22, zariMetallic: 0.14 },
    navyBlazer:     { primary: '#2b3952', accent: '#242830', zari: '#8c7e64', ivory: '#e4e2dc', roughness: 0.78, sheen: 0.22, zariMetallic: 0.14 },
    skyShirtP:      { primary: '#82a4c2', accent: '#232d42', zari: '#b6aa96', ivory: '#3e2a20', roughness: 0.80, sheen: 0.18, zariMetallic: 0.12 },
    whiteShirtP:    { primary: '#ded9ce', accent: '#2c3442', zari: '#b6aa94', ivory: '#402c22', roughness: 0.80, sheen: 0.18, zariMetallic: 0.12 },
    boyPoloFestive: { primary: '#92b4c8', accent: '#b2a288', zari: '#26344c', ivory: '#e4e2dc', roughness: 0.82, sheen: 0.16, zariMetallic: 0.08 },
    maroonShirtP:   { primary: '#74323e', accent: '#2b303c', zari: '#b6aa94', ivory: '#3a261e', roughness: 0.80, sheen: 0.18, zariMetallic: 0.12 },
  };

  const rjHostA = tajF ? tajF.pt(8.6, 3.8, tajDeckW) : [-37.4, -92.2, 0.58];
  const rjHostB = tajF ? tajF.pt(9.4, 4.8, tajDeckW) : [-36.6, -91.2, 0.58];
  const rjCharA = tajF ? tajF.pt(-23.0, 4.4, tajDeckW) : [-69.0, -91.6, 0.58];
  const rjCharB = tajF ? tajF.pt(-24.2, 5.1, tajDeckW) : [-70.2, -90.9, 0.58];
  const rjSouth = tajF ? tajF.pt(1.8, -12.6, tajDeckW) : [-44.2, -108.6, 0.58];
  const rjAnarTarget = tajF ? tajF.pt(6.2, -12.4, tajDeckW) : [-39.8, -108.4, 0.58];

  const isolaStrollRoute = buildClosedRoute([
    [5.2, -66.8], [13.2, -66.2], [14.2, -73.8], [5.4, -74.0],
  ]);
  const promStrollRoute = buildClosedRoute([
    [-22.0, -21.2], [4.0, -21.2], [28.0, -21.2], [4.0, -22.2],
  ]);

  // 16 Curated Fair North Indian Family Members:
  // Includes cute boys, handsome young men, dignified sober adults in blazers, and graceful fair sober women!
  const configs = [
    // --- 0..1: Villa Aurelia Modern Family Welcome Couple (scope 0) ---
    {
      id: 'ananya', scope: 0, seed: 1.1, role: 'converse',
      skinMesh: 'skin_female', garment: 'garment_saree', hair: 'hair_woman_sleek_bun', palette: PAL.wineSaree,
      skinTint: '#fce7d4', heightScale: 0.94,
      x: 4.85, y: -4.75, z: -0.556, yaw: yawTo(4.85, -4.75, 5.85, -5.20),
    },
    {
      id: 'aarav', scope: 0, seed: 2.3, role: 'converse',
      skinMesh: 'skin_male_young', garment: 'garment_kurta_pyjama', hair: 'hair_man_modern', palette: PAL.ivoryKurtaP,
      skinTint: '#f6dcc4', heightScale: 1.00,
      x: 5.85, y: -5.20, z: -0.556, yaw: yawTo(5.85, -5.20, 4.85, -4.75),
    },

    // --- 2..3: Raj Niwas Marble Courtyard Dignified Sober Hosts (scope 0) ---
    {
      id: 'devraj', scope: 0, seed: 3.7, role: 'converse',
      skinMesh: 'skin_male_sober', garment: 'garment_sober_jacket', hair: 'hair_man_sober', palette: PAL.stoneBlazer,
      skinTint: '#eed2b8', heightScale: 1.01,
      x: rjHostA[0], y: rjHostA[1], z: rjHostA[2], yaw: yawTo(rjHostA[0], rjHostA[1], rjHostB[0], rjHostB[1]),
    },
    {
      id: 'meera', scope: 0, seed: 4.5, role: 'converse',
      skinMesh: 'skin_female', garment: 'garment_saree', hair: 'hair_woman_sleek_bun', palette: PAL.tealSaree,
      skinTint: '#fae4d0', heightScale: 0.94,
      x: rjHostB[0], y: rjHostB[1], z: rjHostB[2], yaw: yawTo(rjHostB[0], rjHostB[1], rjHostA[0], rjHostA[1]),
    },

    // --- 4..5: Bellagio Promenade Fireworks Spectators (Fair Young Woman + Cute Fair Boy in Festive Kurta!) ---
    {
      id: 'kavya', scope: 1, seed: 5.2, role: 'spectator', plazaIdx: 2,
      skinMesh: 'skin_female', garment: 'garment_kurti_jeans', hair: 'hair_woman_half_up', palette: PAL.coralKurtiJ,
      skinTint: '#fde8d6', heightScale: 0.935,
      x: -33.2, y: -15.6, z: sampleZ(-33.2, -15.6), yaw: yawTo(-33.2, -15.6, -37.2, -16.8),
    },
    {
      id: 'vivaan', scope: 1, seed: 6.4, role: 'spectator', plazaIdx: 2,
      skinMesh: 'skin_boy', garment: 'garment_kurta_pyjama', hair: 'hair_boy_neat', palette: PAL.skyBoyKurta,
      skinTint: '#fde8d6', heightScale: 0.80,
      x: -32.7, y: -16.5, z: sampleZ(-32.7, -16.5), yaw: yawTo(-32.7, -16.5, -37.2, -16.8),
    },

    // --- 6..7: Raj Niwas West Mughal Charbagh Couple (scope 0) ---
    {
      id: 'diya', scope: 0, seed: 7.1, role: 'admire',
      skinMesh: 'skin_female', garment: 'garment_saree', hair: 'hair_woman_waves', palette: PAL.mauveSaree,
      skinTint: '#fce6d2', heightScale: 0.945,
      x: rjCharA[0], y: rjCharA[1], z: rjCharA[2], yaw: yawTo(rjCharA[0], rjCharA[1], -72.5, -96.0),
    },
    {
      id: 'vikram', scope: 0, seed: 8.3, role: 'converse',
      skinMesh: 'skin_male_young', garment: 'garment_kurta_pyjama', hair: 'hair_man_modern', palette: PAL.sandKurtaP,
      skinTint: '#f2d6bc', heightScale: 1.005,
      x: rjCharB[0], y: rjCharB[1], z: rjCharB[2], yaw: yawTo(rjCharB[0], rjCharB[1], rjCharA[0], rjCharA[1]),
    },

    // --- 8..9: Villa Cristallo Pebble-Cove Resort Patio Couple ---
    {
      id: 'tara', scope: 1, seed: 9.2, role: 'spectator', plazaIdx: 7,
      skinMesh: 'skin_female', garment: 'garment_lehenga', hair: 'hair_woman_waves', palette: PAL.sageLehenga,
      skinTint: '#fce7d4', heightScale: 0.94,
      x: 136.55, y: -28.78, z: -0.556, yaw: yawTo(136.55, -28.78, 132.4, -24.5),
    },
    {
      id: 'kabir', scope: 1, seed: 10.6, role: 'spectator', plazaIdx: 7,
      skinMesh: 'skin_male_young', garment: 'garment_modern_shirt', hair: 'hair_man_modern', palette: PAL.whiteShirtP,
      skinTint: '#f4d9c0', heightScale: 1.00,
      x: 137.35, y: -29.85, z: -0.556, yaw: yawTo(137.35, -29.85, 132.4, -24.5),
    },

    // --- 10..11: Surya Mahal Fountain Court Dignified Couple (scope 0) ---
    {
      id: 'priya', scope: 0, seed: 11.4, role: 'spectator', plazaIdx: 8,
      skinMesh: 'skin_female', garment: 'garment_saree', hair: 'hair_woman_sleek_bun', palette: PAL.indigoSaree,
      skinTint: '#fae4d0', heightScale: 0.94,
      x: 130.8, y: 24.4, z: suryaCourtZ, yaw: yawTo(130.8, 24.4, 135.4, 21.4),
    },
    {
      id: 'arjun', scope: 0, seed: 12.8, role: 'converse',
      skinMesh: 'skin_male_sober', garment: 'garment_sober_jacket', hair: 'hair_man_sober', palette: PAL.navyBlazer,
      skinTint: '#edd0b6', heightScale: 1.005,
      x: 130.2, y: 25.4, z: suryaCourtZ, yaw: yawTo(130.2, 25.4, 130.8, 24.4),
    },

    // --- 12..13: Calm Festive Strollers (Fair Young Woman + Cute Casual Boy; ZERO hand lanterns!) ---
    {
      id: 'neha', scope: 0, seed: 13.5, role: 'stroll',
      skinMesh: 'skin_female', garment: 'garment_kurti_jeans', hair: 'hair_woman_half_up', palette: PAL.mintKurtiJ,
      skinTint: '#fde9d7', heightScale: 0.935,
      route: isolaStrollRoute, initDist: 2.0, speed: 0.72, sampleZ,
      x: 5.2, y: -66.8, z: sampleZ(5.2, -66.8), yaw: 0,
    },
    {
      id: 'reyansh', scope: 1, seed: 14.7, role: 'stroll',
      skinMesh: 'skin_boy', garment: 'garment_boy_casual', hair: 'hair_boy_neat', palette: PAL.boyPoloFestive,
      skinTint: '#fde8d6', heightScale: 0.79,
      route: promStrollRoute, initDist: 8.0, speed: 0.80, sampleZ,
      x: -14.0, y: -21.2, z: sampleZ(-14.0, -21.2), yaw: 0,
    },

    // --- 14..15: Raj Niwas South Terrace & Verona Promenade Spectators (Grand = 16) ---
    {
      id: 'riya', scope: 0, seed: 15.2, role: 'spectator', plazaIdx: 6,
      skinMesh: 'skin_female', garment: 'garment_kurti_jeans', hair: 'hair_woman_waves', palette: PAL.lavenderKurtiJ,
      skinTint: '#fce6d2', heightScale: 0.94,
      x: rjSouth[0], y: rjSouth[1], z: rjSouth[2], yaw: yawTo(rjSouth[0], rjSouth[1], rjAnarTarget[0], rjAnarTarget[1]),
    },
    {
      id: 'rohan', scope: 1, seed: 16.4, role: 'spectator', plazaIdx: 9,
      skinMesh: 'skin_male_young', garment: 'garment_modern_shirt', hair: 'hair_man_modern', palette: PAL.skyShirtP,
      skinTint: '#f4d8be', heightScale: 1.005,
      x: 54.4, y: -17.2, z: sampleZ(54.4, -17.2), yaw: yawTo(54.4, -17.2, 58.5, -18.5),
    },
  ];

  const avatars = configs.map((cfg) => {
    const person = createSculptedPerson({
      id: `vlc-diwali-av-${cfg.id}`,
      skinMesh: cfg.skinMesh,
      garment: cfg.garment,
      hair: cfg.hair,
      skinTint: cfg.skinTint,
      heightScale: cfg.heightScale,
      phase: cfg.seed,
      ...cfg.palette,
    }, heroAvatar, resources);
    group.add(person.root);
    return {
      cfg,
      person,
      root: person.root,
      active: false,
      curX: cfg.x,
      curY: cfg.y,
      curZ: cfg.z,
      curYaw: cfg.yaw,
      headYaw: 0,
      headPitch: 0,
      routeDist: cfg.initDist || 0,
      walkPhase: cfg.seed * 1.3,
      curSpeed: 0,
    };
  });

  function stepDiwaliAvatar(av, dt, time, playerPos, burn) {
    const cfg = av.cfg;
    let mode = cfg.role;
    let moveBlend = 0;

    if (cfg.role === 'stroll' && cfg.route) {
      const pauseW = Math.sin(time * 0.16 + cfg.seed);
      const pausing = pauseW > 0.80;
      const tgtSpd = pausing ? 0 : (cfg.speed || 0.74);
      av.curSpeed += (tgtSpd - av.curSpeed) * (1 - Math.exp(-4.5 * dt));
      const stepDist = av.curSpeed * dt;
      av.routeDist += stepDist;
      const st = sampleRoute(cfg.route, av.routeDist);
      av.curX = st.x;
      av.curY = st.y;
      av.curZ = cfg.sampleZ(st.x, st.y);
      const wantYaw = Math.atan2(-st.dx, st.dy);
      av.curYaw += wrapAng(wantYaw - av.curYaw) * (1 - Math.exp(-5.0 * dt));
      const strideLen = (av.person.isSkirted ? 0.96 : av.person.isBoy ? 1.06 : 1.14) * av.person.heightScale;
      if (stepDist > 1e-4) av.walkPhase += (stepDist / strideLen) * Math.PI * 2;
      moveBlend = clamp(av.curSpeed / Math.max(0.35, cfg.speed || 0.74), 0, 1);
      mode = 'walk';
    }

    // Subtle natural player-proximity gaze awareness inside 5.5 m (smooth glance, zero snapping!)
    let wantHeadYaw = Math.sin(time * 0.45 + cfg.seed * 2.1) * 0.18;
    let wantHeadPitch = cfg.role === 'spectator' ? (0.14 + burn * 0.16) : Math.sin(time * 0.35 + cfg.seed) * 0.04;
    if (playerPos) {
      const ppx = playerPos.x, ppy = -playerPos.z;
      const dist = Math.hypot(ppx - av.curX, ppy - av.curY);
      if (dist < 5.5 && dist > 0.5) {
        const toPlayer = Math.atan2(-(ppx - av.curX), ppy - av.curY);
        const rel = wrapAng(toPlayer - av.curYaw);
        if (Math.abs(rel) < 1.25) {
          const w = smoothstep(5.5, 2.2, dist) * 0.72;
          wantHeadYaw = wantHeadYaw * (1 - w) + clamp(rel, -0.62, 0.62) * w;
          wantHeadPitch *= (1 - w * 0.6);
        }
      }
    }
    const hAlpha = 1 - Math.exp(-4.5 * dt);
    av.headYaw += (wantHeadYaw - av.headYaw) * hAlpha;
    av.headPitch += (wantHeadPitch - av.headPitch) * hAlpha;

    av.root.position.copy(s2t(av.curX, av.curY, av.curZ));
    av.root.rotation.set(0, av.curYaw, 0);

    stepPersonPose(av.person, dt, time, {
      mode,
      phase: cfg.seed,
      walkPhase: av.walkPhase,
      moveBlend,
      curSpeed: av.curSpeed,
      headYaw: av.headYaw,
      headPitch: av.headPitch,
      bodyYaw: av.curYaw,
    });
  }

  for (const av of avatars) {
    stepDiwaliAvatar(av, 0.016, 1.5, null, 0.7);
  }

  let enabled = false;
  let scope = 'grand';
  let densityKey = 'festive';
  let activeCount = 0;

  function applyVisibility() {
    group.visible = enabled;
    const cap = DIWALI_CROWD_PRESETS[densityKey] ?? DIWALI_CROWD_PRESETS.festive;
    let shown = 0;
    for (let i = 0; i < avatars.length; i++) {
      const av = avatars[i];
      const scopeOk = scope !== 'palace' || av.cfg.scope === 0;
      const show = enabled && scopeOk && shown < cap;
      av.root.visible = show;
      av.active = show;
      if (show) shown++;
    }
    activeCount = shown;
  }

  function update(dt, time, {
    diwaliEnabled = false,
    diwaliScope = 'grand',
    crowdDensity = 'festive',
    cinematicPure = false,
    residentsVisible = true,
    playerPos = null,
    anarsEnabled = true,
  } = {}) {
    const wantOn = Boolean(diwaliEnabled && !cinematicPure && residentsVisible && crowdDensity !== 'solo');
    if (wantOn !== enabled || diwaliScope !== scope || crowdDensity !== densityKey) {
      enabled = wantOn;
      scope = diwaliScope === 'palace' ? 'palace' : 'grand';
      densityKey = (crowdDensity in DIWALI_CROWD_PRESETS) ? crowdDensity : 'festive';
      applyVisibility();
    }
    if (!enabled || activeCount === 0) return;

    const safeDt = clamp(dt, 0.001, 0.05);
    for (const av of avatars) {
      if (!av.active) continue;
      let burn = 0.0;
      if (anarsEnabled && av.cfg.plazaIdx !== undefined) {
        const cyc = (time + av.cfg.plazaIdx * 1.9) % 11.5;
        burn = cyc < 8.8 ? Math.min(1, cyc / 0.5) * Math.min(1, (8.8 - cyc) / 0.7) : 0;
      }
      stepDiwaliAvatar(av, safeDt, time, playerPos, burn);
    }
  }

  function setPrewarmVisible(on) {
    if (on) {
      group.visible = true;
      for (let i = 0; i < avatars.length; i++) avatars[i].root.visible = (i === 0);
    } else {
      applyVisibility();
    }
  }

  return {
    group,
    avatars,
    getActiveCount: () => activeCount,
    getTotalCount: () => avatars.length,
    getDensityKey: () => densityKey,
    setPrewarmVisible,
    update,
    dispose() {
      const seenSkel = new Set();
      group.traverse((o) => {
        if (o.isSkinnedMesh && o.skeleton && !seenSkel.has(o.skeleton)) {
          seenSkel.add(o.skeleton);
          o.skeleton.dispose();
        }
      });
      for (const m of resources.materials) m.dispose();
    },
  };
}
