// Toggleable Full-City Winter Snow & Christmas Wonderland Layer for Villa Lago (Bungalow Lake City).
// Strictly hidden (0 draw calls, 0.00 ms GPU) when Snowy Winter City Mode is OFF.
// When ON, adds strictly 5 batched draw calls (<= 6 budget):
//   1. vlc-xmas-evergreen     — 3 sculpted multi-bough hero Christmas trees (Bellagio Piazza, Villa Aurelia
//                               front court, Verona Terrace) + evergreen pine wreaths & draped lamp garlands
//   2. vlc-xmas-ornaments     — brushed champagne-gold & deep crimson velvet ornaments, wreath bows & brass star toppers
//   3. vlc-xmas-lights        — ~1,800 warm 2400K champagne-gold micro-lights (trees, bridge garlands, all 8 bungalow eaves)
//   4. vlc-xmas-icicles       — translucent crystalline icicle trim along Central Bridge cornices & veranda eaves
//   5. vlc-xmas-chimney-smoke — soft curling downwind woodsmoke wisps rising from bungalow hearths
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import {
  Frame2D, addBox, addCyl, addRotBox, addSphere,
  buildBucketGeo, makeBucket, pushQuad, pushTri, s2t, samplePolyline,
} from './geo.js';
import { calibratedRgb, patchWinterSnowRoof } from './pbr.js';

const XMAS_LIGHTS_VERT = /* glsl */`
attribute vec3 aPos;
attribute vec4 aMeta; // (radius, phase, speed, warmth)
uniform float uTime;
uniform float uBrightness;
varying vec3 vColor;
varying float vTwinkle;
void main() {
  float tw = 0.78 + 0.22 * sin(uTime * aMeta.z + aMeta.y);
  vTwinkle = tw * uBrightness;
  vec3 cWarm = vec3(1.00, 0.76, 0.36);
  vec3 cChamp = vec3(1.00, 0.88, 0.62);
  vColor = mix(cWarm, cChamp, aMeta.w);
  vec3 wp = aPos + position * (aMeta.x * (0.94 + 0.10 * tw));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(wp, 1.0);
}`;

const XMAS_LIGHTS_FRAG = /* glsl */`
precision highp float;
varying vec3 vColor;
varying float vTwinkle;
void main() {
  gl_FragColor = vec4(vColor * vTwinkle, 1.0);
}`;

const SMOKE_VERT = /* glsl */`
attribute vec3 aOrigin;
attribute vec4 aSeed; // (phase, speed, radius, spread)
uniform float uTime;
uniform vec2 uWindDir;
varying float vAlpha;
void main() {
  float age = fract(uTime * aSeed.y + aSeed.x);
  float rise = age * 7.8;
  vec2 wn = normalize(uWindDir + vec2(1e-4));
  float curl = sin(age * 6.28318 + aSeed.x * 12.0) * (0.28 + age * 0.95);
  vec3 wp = aOrigin + vec3(
    wn.x * age * 4.4 - wn.y * curl,
    rise,
    wn.y * age * 4.4 + wn.x * curl
  );
  vAlpha = smoothstep(0.0, 0.16, age) * (1.0 - smoothstep(0.45, 1.0, age)) * 0.32;
  vec4 mv = modelViewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp((aSeed.z * (1.0 + age * 2.6)) * (320.0 / max(1.0, -mv.z)), 4.0, 56.0);
}`;

const SMOKE_FRAG = /* glsl */`
precision highp float;
uniform vec3 uSmokeCol;
varying float vAlpha;
void main() {
  vec2 d = (gl_PointCoord - 0.5) * 2.0;
  float r2 = dot(d, d);
  if (r2 >= 1.0) discard;
  float soft = pow(1.0 - r2, 1.85);
  gl_FragColor = vec4(uSmokeCol, vAlpha * soft);
}`;

const ICICLE_VERT = /* glsl */`
varying vec3 vWorld;
varying vec3 vNorm;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  vNorm = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const ICICLE_FRAG = /* glsl */`
precision highp float;
varying vec3 vWorld;
varying vec3 vNorm;
varying vec2 vUv;
uniform vec3 uSunDir;
uniform vec3 uSunCol;
uniform float uSunIntensity;
void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 N = normalize(vNorm);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uSunDir);
  float fres = 0.08 + 0.84 * pow(1.0 - max(dot(N, V), 0.04), 4.0);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 64.0) * 0.72 * uSunIntensity;
  vec3 base = mix(vec3(0.70, 0.83, 0.92), vec3(0.84, 0.90, 0.95), fres);
  vec3 col = base * (0.48 + 0.42 * max(0.2, L.y + 0.2)) + uSunCol * spec;
  float alpha = mix(0.46, 0.86, fres) * smoothstep(0.0, 0.18, vUv.y);
  gl_FragColor = vec4(min(col, vec3(0.92)), alpha);
}`;

export function buildWinterChristmasLayer(viewer, spec, sampler, sharedUniforms = null) {
  const rnd = mulberry32((spec.seed || 20261207) ^ 0xc1225a);
  const group = new THREE.Group();
  group.name = 'lake-city-winter-christmas';
  group.visible = false;

  const geometries = [];
  const materials = [];
  const nonShadowObjects = [];

  const evergreenB = makeBucket();
  const ornamentB = makeBucket();
  const icicleB = makeBucket();

  const lightPos = [];
  const lightMeta = [];
  const pushBulb = (x, y, z, radius = 0.042, warmth = null) => {
    const p = s2t(x, y, z);
    lightPos.push(p.x, p.y, p.z);
    lightMeta.push(radius, rnd() * Math.PI * 2, 1.4 + rnd() * 2.4, warmth ?? rnd());
  };

  // Calibrated dielectric & metallic Christmas palette (luxury London Mayfair / Zurich / Fifth Ave)
  const cSpruceDk = calibratedRgb('#1f3b28', 1.0, 0.036, 0.082);
  const cSpruceMd = calibratedRgb('#2d5237', 1.0, 0.048, 0.115);
  const cSpruceLt = calibratedRgb('#3f6b48', 1.0, 0.068, 0.155);
  const cPlinth   = calibratedRgb('#cfc7b8', 1.0, 0.36, 0.56);
  const cTimber   = calibratedRgb('#583c26', 1.0, 0.055, 0.11);
  const cCrimson  = calibratedRgb('#8c2228', 1.0, 0.065, 0.18);
  const cGoldOrn  = calibratedRgb('#d6b262', 1.0, 0.34, 0.62);
  const cChamp    = calibratedRgb('#e2d2ad', 1.0, 0.48, 0.72);
  const cWhite    = [1, 1, 1];

  // Helper: Sculpted tiered multi-bough Christmas tree (layered radiating needle fans + stone plinth + ornaments + spiral warm lights!)
  const addHeroChristmasTree = (cx, cy, height = 5.8) => {
    const z0 = sampler.landHeight(cx, cy);
    // Octagonal dressed limestone planter collar + timber trunk
    addCyl(evergreenB, cx, cy, z0 - 0.18, z0 + 0.42, 0.96, 0.88, 8, cPlinth, 1.4);
    addCyl(evergreenB, cx, cy, z0 + 0.32, z0 + height * 0.88, 0.22, 0.05, 8, cTimber, 1.2);
    const tiers = 10;
    const baseR = height * 0.36;
    for (let t = 0; t < tiers; t++) {
      const f = t / (tiers - 1);
      const zTier = z0 + 0.72 + f * (height - 1.15);
      const rTier = baseR * (1.0 - f * 0.84);
      const nBoughs = Math.max(5, Math.round(12 - f * 6));
      for (let b = 0; b < nBoughs; b++) {
        const ang = (b / nBoughs) * Math.PI * 2 + t * 0.48 + (rnd() - 0.5) * 0.16;
        const len = rTier * (0.86 + rnd() * 0.24);
        const drop = 0.24 * (1 - f * 0.5);
        const bx = cx + Math.cos(ang) * len * 0.54;
        const by = cy + Math.sin(ang) * len * 0.54;
        const col = (b + t) % 3 === 0 ? cSpruceLt : (b + t) % 2 === 0 ? cSpruceMd : cSpruceDk;
        // Layered fan bough (two crossed tilted slabs -> feathery evergreen silhouette, never a flat cone!)
        addRotBox(evergreenB, bx, by, zTier - drop * 0.45, len, Math.max(0.20, rTier * 0.42), 0.17, ang, col, 1.2);
        addRotBox(evergreenB, bx, by, zTier - drop * 0.22, len * 0.82, Math.max(0.16, rTier * 0.30), 0.20, ang + 0.22, cSpruceLt, 1.2);
        // Ornaments nestled at outer bough tips
        if ((b + t) % 2 === 0 && t < tiers - 1) {
          const ox = cx + Math.cos(ang) * (len * 0.88);
          const oy = cy + Math.sin(ang) * (len * 0.88);
          const oz = zTier - drop * 0.65;
          const oCol = (b + t) % 4 === 0 ? cCrimson : (b % 3 === 0 ? cChamp : cGoldOrn);
          addSphere(ornamentB, ox, oy, oz, 0.082, 0.082, 0.082, 7, 5, oCol);
        }
      }
    }
    // Crown tip evergreen spire + sculpted 8-point antique brass star topper
    const zTop = z0 + height;
    addCyl(evergreenB, cx, cy, zTop - 0.58, zTop + 0.06, 0.26, 0.03, 7, cSpruceLt);
    addRotBox(ornamentB, cx, cy, zTop + 0.28, 0.46, 0.08, 0.46, 0.0, cGoldOrn);
    addRotBox(ornamentB, cx, cy, zTop + 0.28, 0.46, 0.08, 0.46, Math.PI * 0.25, cGoldOrn);
    addRotBox(ornamentB, cx, cy, zTop + 0.28, 0.08, 0.46, 0.46, 0.0, cChamp);
    pushBulb(cx, cy, zTop + 0.28, 0.095, 0.95);

    // Spiraling warm 2400K champagne-gold micro fairy lights (220 bulbs per hero tree!)
    const turns = 11.5;
    const nLights = 210;
    for (let i = 0; i < nLights; i++) {
      const u = i / (nLights - 1);
      const ang = u * turns * Math.PI * 2;
      const rL = baseR * (1.0 - u * 0.88) * 0.94 + 0.08;
      const zL = z0 + 0.76 + u * (height - 1.05);
      pushBulb(cx + Math.cos(ang) * rL, cy + Math.sin(ang) * rL, zL, 0.044 + (i % 4 === 0 ? 0.012 : 0));
    }
  };

  // Helper: Evergreen pine wreath with crimson velvet bow & warm micro-lights mounted on a lamp post or column
  const addWreath = (wx, wy, wz, yaw = 0, radius = 0.34) => {
    const segs = 10;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const lu = Math.cos(a) * radius;
      const lz = Math.sin(a) * radius;
      const px = wx + ca * lu;
      const py = wy + sa * lu;
      addRotBox(evergreenB, px, py, wz + lz, 0.16, 0.14, 0.15, yaw + a * 0.5, i % 2 === 0 ? cSpruceMd : cSpruceLt);
      if (i % 2 === 0) pushBulb(px - sa * 0.09, py + ca * 0.09, wz + lz, 0.032, 0.8);
    }
    // Crimson velvet ribbon bow at bottom of wreath
    addRotBox(ornamentB, wx - sa * 0.08, wy + ca * 0.08, wz - radius * 0.92, 0.20, 0.08, 0.10, yaw, cCrimson);
    addRotBox(ornamentB, wx - sa * 0.08, wy + ca * 0.08, wz - radius * 1.16, 0.14, 0.06, 0.18, yaw, cCrimson);
  };

  // Helper: Draped evergreen garland catenary with warm fairy lights between two world plan points
  const addGarlandSpan = (a, b, sag = 0.42, steps = 9) => {
    for (let i = 0; i < steps; i++) {
      const f0 = i / steps, f1 = (i + 1) / steps, fm = (f0 + f1) * 0.5;
      const x = a[0] + (b[0] - a[0]) * fm;
      const y = a[1] + (b[1] - a[1]) * fm;
      const z = a[2] + (b[2] - a[2]) * fm - Math.sin(fm * Math.PI) * sag;
      const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]) / steps;
      const yaw = Math.atan2(b[1] - a[1], b[0] - a[0]);
      addRotBox(evergreenB, x, y, z, segLen * 1.06, 0.18, 0.16, yaw, i % 2 === 0 ? cSpruceDk : cSpruceMd);
      pushBulb(x, y, z - 0.09, 0.038);
      if (i === Math.floor(steps * 0.5)) {
        addSphere(ornamentB, x, y, z - 0.12, 0.085, 0.085, 0.085, 7, 5, cCrimson);
      }
    }
  };

  // Helper: Row of delicate translucent crystalline icicles hanging along an eave or bridge cornice
  const addIcicleLine = (x0, y0, x1, y1, zTop, spacing = 0.55, maxLen = 0.34) => {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.floor(dist / spacing));
    const ux = (x1 - x0) / Math.max(1e-4, dist), uy = (y1 - y0) / Math.max(1e-4, dist);
    const nx = -uy, ny = ux;
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      const px = x0 + (x1 - x0) * f;
      const py = y0 + (y1 - y0) * f;
      const len = maxLen * (0.48 + 0.52 * Math.abs(Math.sin(i * 1.93 + px * 0.7)));
      const hw = 0.028 + 0.016 * (len / maxLen);
      // Two crossed triangular ice spikes (zero heavy cylinder vertices!)
      pushTri(icicleB, [px - ux * hw, py - uy * hw, zTop], [px + ux * hw, py + uy * hw, zTop], [px, py, zTop - len], [nx, ny, 0.15], [0, 1], [1, 1], [0.5, 0], cWhite);
      pushTri(icicleB, [px - nx * hw, py - ny * hw, zTop], [px + nx * hw, py + ny * hw, zTop], [px, py, zTop - len], [ux, uy, 0.15], [0, 1], [1, 1], [0.5, 0], cWhite);
    }
  };

  // ---- 1. Three Sculpted Hero Christmas Trees (Bellagio Piazza, Villa Aurelia Front Court, Verona Terrace) ----
  const treeCoords = [
    { x: -46.8, y: -13.2, h: 6.4, lightHex: 0xffd280, lightDist: 24 },
    { x: -5.4,  y: -11.2, h: 5.2, lightHex: 0xffcf78, lightDist: 20 },
    { x: 53.8,  y: -14.6, h: 5.8, lightHex: 0xffd280, lightDist: 22 },
  ];
  const lightDefs = [];
  for (const tc of treeCoords) {
    addHeroChristmasTree(tc.x, tc.y, tc.h);
    const tz = sampler.landHeight(tc.x, tc.y);
    lightDefs.push({
      pos: s2t(tc.x, tc.y, tz + tc.h * 0.56),
      color: tc.lightHex,
      distance: tc.lightDist,
      decay: 1.5,
      intensity: 0,
      priority: 2.8,
      _baseInt: 18.0,
    });
  }

  // ---- 2. Grand Promenade Wreaths & Draped Lamp-Post Garlands ----
  const promPath = (spec.paths || []).find((p) => p.id === 'grand-promenade');
  if (promPath?.points?.length) {
    const samples = samplePolyline(promPath.points, 12.0);
    let prevPost = null;
    for (let i = 1; i < samples.length - 1; i++) {
      const s = samples[i];
      if (s.x < -98 || s.x > 96) continue;
      if (Math.abs(s.x - 10) < 6.0 || Math.abs(s.x + 42) < 6.5 || Math.abs(s.x - 53.5) < 6.5) {
        prevPost = null;
        continue;
      }
      const lx = s.x + s.nx * 2.55, ly = s.y + s.ny * 2.55;
      const lz = sampler.landHeight(lx, ly);
      const yaw = Math.atan2(s.ny, s.nx);
      addWreath(lx, ly, lz + 2.45, yaw + Math.PI * 0.5, 0.30);
      const curPost = [lx, ly, lz + 3.05];
      if (prevPost && Math.hypot(curPost[0] - prevPost[0], curPost[1] - prevPost[1]) < 15.0) {
        addGarlandSpan(prevPost, curPost, 0.45, 7);
      }
      prevPost = curPost;
    }
  }

  // ---- 3. Grand Lake Arch Bridges (north-island, south-island & Raj Niwas South Bridge) Festive Garlands, Wreaths & Icicles ----
  for (const br of spec.bridges || []) {
    if (br.id !== 'bridge-north-island' && br.id !== 'bridge-south-island' && br.id !== 'bridge-raj-south') continue;
    const dx = br.end[0] - br.start[0], dy = br.end[1] - br.start[1];
    const span = Math.hypot(dx, dy);
    const yaw = Math.atan2(dy, dx);
    const f = new Frame2D((br.start[0] + br.end[0]) * 0.5, (br.start[1] + br.end[1]) * 0.5, 0, yaw);
    const hw = (br.width || 3.6) * 0.5 + 0.08;
    const zBase = br.baseZ ?? -0.56;
    const rise = br.archRise ?? 1.24;
    const zAt = (u) => {
      const t = (u + span * 0.5) / span;
      return zBase + Math.sin(t * Math.PI) * rise;
    };
    for (const side of [-1, 1]) {
      const posts = [-span * 0.44, -span * 0.16, span * 0.16, span * 0.44];
      for (let pi = 0; pi < posts.length; pi++) {
        const u = posts[pi];
        const pz = zAt(u);
        const wp = f.pt(u, side * hw, pz + 1.05);
        addWreath(wp[0], wp[1], wp[2] - 0.18, yaw, 0.28);
        if (pi < posts.length - 1) {
          const uNext = posts[pi + 1];
          const wpNext = f.pt(uNext, side * hw, zAt(uNext) + 1.05);
          addGarlandSpan(wp, wpNext, 0.28, 7);
        }
      }
      // Subtle translucent winter icicle fringe under outer bridge cornice stone
      const aIc = f.pt(-span * 0.36, side * (hw + 0.10), zAt(-span * 0.36) - 0.14);
      const bIc = f.pt(span * 0.36, side * (hw + 0.10), zAt(span * 0.36) - 0.14);
      addIcicleLine(aIc[0], aIc[1], bIc[0], bIc[1], (aIc[2] + bIc[2]) * 0.5 + 0.32, 0.72, 0.36);
    }
    lightDefs.push({
      pos: s2t((br.start[0] + br.end[0]) * 0.5, (br.start[1] + br.end[1]) * 0.5, zBase + rise + 1.8),
      color: 0xffd17c,
      distance: 22,
      decay: 1.5,
      intensity: 0,
      priority: 2.2,
      _baseInt: 14.0,
    });
  }

  // ---- 4. Warm 2400K Champagne-Gold Eave Lights, Porch Wreaths & Icicles on Hero Villa Aurelia + All 7 Curated Bungalows ----
  const addEaveLightLine = (x0, y0, x1, y1, z, step = 0.75) => {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.floor(dist / step));
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      pushBulb(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z, 0.036);
    }
  };
  // Hero Villa Aurelia front & west eaves + porch wreaths (never touching indoor geometry!)
  addEaveLightLine(-0.2, -0.35, 20.0, -0.35, 3.36, 0.70);
  addEaveLightLine(-0.2, -0.35, 20.0, -0.35, 6.42, 0.85);
  addEaveLightLine(-0.35, -0.35, -0.35, 19.9, 3.36, 0.85);
  addEaveLightLine(20.1, -0.35, 20.1, 19.9, 3.36, 0.85);
  addIcicleLine(0.2, -0.45, 19.6, -0.45, 3.32, 0.68, 0.28);
  addWreath(2.63, -4.82, 2.86, 0, 0.30);
  addWreath(11.42, -0.18, 2.32, 0, 0.28);
  lightDefs.push({
    pos: s2t(6.0, -4.5, 3.2),
    color: 0xffd07a,
    distance: 20,
    decay: 1.5,
    intensity: 0,
    priority: 2.5,
    _baseInt: 13.5,
  });

  // All 7 Curated Neighbor Bungalows: warm eave outlines, front-column wreaths & chimney smoke anchors!
  const chimneyAnchors = [
    [16.8, 12.2, 7.6], // Hero Villa Aurelia hearth chimney
  ];
  for (const v of spec.villas || []) {
    const [cx, cy] = v.center;
    const [w, d] = v.size;
    const scEntry = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    const cb = (scEntry && Array.isArray(scEntry.coreBounds) && scEntry.coreBounds.length === 4) ? scEntry.coreBounds : null;
    const u0 = cb ? cb[0] - 0.16 : -(w * 0.5 + 0.22);
    const v0 = cb ? cb[1] - 0.16 : -(d * 0.5 + 0.22);
    const u1 = cb ? cb[2] + 0.16 : (w * 0.5 + 0.22);
    const v1 = cb ? cb[3] + 0.16 : (d * 0.5 + 0.22);
    const uMid = (u0 + u1) * 0.5;
    const z0 = sampler.landHeight(cx, cy);
    const f = new Frame2D(cx, cy, z0, v.yaw || 0);
    const zEave1 = scEntry ? 4.22 : 3.85;
    const zEave2 = v.showcaseId === 'coastal-mediterranean-villa' ? 8.38
      : v.showcaseId === 'grand-40x60-duplex' ? 8.18
      : v.archetype === 'alpine_chalet' ? 7.02 : 7.05;
    const c1 = f.pt(u0, v0, zEave1), c2 = f.pt(u1, v0, zEave1);
    const c3 = f.pt(u1, v1, zEave1), c4 = f.pt(u0, v1, zEave1);
    addEaveLightLine(c1[0], c1[1], c2[0], c2[1], c1[2], 0.82);
    addEaveLightLine(c2[0], c2[1], c3[0], c3[1], c2[2], 0.95);
    addEaveLightLine(c4[0], c4[1], c1[0], c1[1], c4[2], 0.95);
    if (v.showcaseId === 'coastal-mediterranean-villa' || v.showcaseId === 'grand-40x60-duplex') {
      // Upper left 2nd-storey roof parapet lights (strictly along the real taller left roof block!)
      const uA = f.pt(u0 + 0.15, v0 + 0.15, zEave2), uB = f.pt(uMid - 0.15, v0 + 0.15, zEave2);
      addEaveLightLine(uA[0], uA[1], uB[0], uB[1], uA[2], 0.85);
    } else if (v.archetype !== 'santorini_step') {
      const spanU = (u1 - u0) * 0.43;
      const uA = f.pt(uMid - spanU, v0 + 0.45, zEave2), uB = f.pt(uMid + spanU, v0 + 0.45, zEave2);
      addEaveLightLine(uA[0], uA[1], uB[0], uB[1], uA[2], 0.88);
    }
    addIcicleLine(c1[0], c1[1], c2[0], c2[1], c1[2] - 0.04, 0.85, 0.26);
    // Mount festive evergreen wreath cleanly onto each house's SOLID porch canopy fascia / upper balcony lintel
    // (NEVER floating inside an open walk-in front doorway!)
    let wrU = uMid;
    let wrV = v0 - 0.08;
    let wrZ = 2.45;
    if (v.showcaseId === 'coastal-mediterranean-villa') {
      wrU = scEntry.entryU ?? 3.06; wrV = cb ? (cb[1] - 2.44) : -10.91; wrZ = 3.68;
    } else if (v.showcaseId === 'grand-40x60-duplex') {
      wrU = scEntry.entryU ?? -0.97; wrV = cb ? (cb[1] - 1.88) : -7.34; wrZ = 3.62;
    } else if (v.showcaseId === 'bungalow-part-2') {
      wrU = scEntry.entryU ?? -6.83; wrV = -11.02; wrZ = 3.82;
    } else if (v.showcaseId === 'villa-aurelia') {
      wrU = -1.2; wrV = v0 - 0.08; wrZ = 3.92;
    }
    const wrP = f.pt(wrU, wrV, wrZ);
    addWreath(wrP[0], wrP[1], wrP[2], v.yaw || 0, 0.30);
    // Chimney smoke anchor above each estate's stone hearth flue
    const chP = f.pt(uMid + (u1 - u0) * 0.21, (v0 + v1) * 0.5 + (v1 - v0) * 0.07, zEave2 + 1.85);
    chimneyAnchors.push(chP);
  }

  // ---- Build & Attach Strictly 5 Batched Draw Calls ----
  const evergreenGeo = buildBucketGeo(evergreenB);
  const evergreenMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.72,
  });
  if (sharedUniforms) patchWinterSnowRoof(evergreenMat, sharedUniforms, { minNormalY: 0.36, maxNormalY: 0.78, snowStrength: 0.72 });
  geometries.push(evergreenGeo);
  materials.push(evergreenMat);
  const evergreenMesh = new THREE.Mesh(evergreenGeo, evergreenMat);
  evergreenMesh.name = 'vlc-xmas-evergreen';
  evergreenMesh.castShadow = true;
  evergreenMesh.receiveShadow = true;
  group.add(evergreenMesh);

  const ornGeo = buildBucketGeo(ornamentB);
  const ornMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.28,
    metalness: 0.62,
    envMapIntensity: 1.45,
  });
  geometries.push(ornGeo);
  materials.push(ornMat);
  const ornMesh = new THREE.Mesh(ornGeo, ornMat);
  ornMesh.name = 'vlc-xmas-ornaments';
  ornMesh.castShadow = false;
  ornMesh.receiveShadow = true;
  ornMesh.userData.skipPlanarRefl = true;
  group.add(ornMesh);

  // 3. Instanced Warm 2400K Champagne-Gold Micro Fairy-Lights (1 draw call!)
  const nBulbs = Math.max(1, lightPos.length / 3);
  const bulbBase = new THREE.IcosahedronGeometry(1.0, 0);
  const bulbGeo = new THREE.InstancedBufferGeometry();
  bulbGeo.index = bulbBase.index;
  bulbGeo.attributes.position = bulbBase.attributes.position;
  bulbGeo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(lightPos), 3));
  bulbGeo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(new Float32Array(lightMeta), 4));
  bulbGeo.instanceCount = nBulbs;
  bulbBase.dispose();
  geometries.push(bulbGeo);
  const bulbUniforms = {
    uTime: { value: 0 },
    uBrightness: { value: 1.85 },
  };
  const bulbMat = new THREE.ShaderMaterial({
    uniforms: bulbUniforms,
    vertexShader: XMAS_LIGHTS_VERT,
    fragmentShader: XMAS_LIGHTS_FRAG,
    depthWrite: true,
    toneMapped: true,
  });
  materials.push(bulbMat);
  const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
  bulbMesh.name = 'vlc-xmas-lights';
  bulbMesh.frustumCulled = false;
  bulbMesh.castShadow = false;
  bulbMesh.receiveShadow = false;
  nonShadowObjects.push(bulbMesh);
  group.add(bulbMesh);

  // 4. Translucent Crystalline Icicle Trim (1 draw call!)
  const icicleGeo = buildBucketGeo(icicleB, { withColor: false });
  geometries.push(icicleGeo);
  const icicleUniforms = {
    uSunDir: sharedUniforms?.uSunDir || { value: new THREE.Vector3(0.4, 0.6, 0.5).normalize() },
    uSunCol: sharedUniforms?.uSunCol || { value: new THREE.Color('#fff2dc') },
    uSunIntensity: sharedUniforms?.uSunIntensity || { value: 1.05 },
  };
  const icicleMat = new THREE.ShaderMaterial({
    uniforms: icicleUniforms,
    vertexShader: ICICLE_VERT,
    fragmentShader: ICICLE_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  materials.push(icicleMat);
  const icicleMesh = new THREE.Mesh(icicleGeo, icicleMat);
  icicleMesh.name = 'vlc-xmas-icicles';
  icicleMesh.renderOrder = 3;
  icicleMesh.userData.skipPlanarRefl = true;
  nonShadowObjects.push(icicleMesh);
  group.add(icicleMesh);

  // 5. Curling Downwind Chimney Woodsmoke Wisps (1 Points draw call!)
  const puffsPerChimney = 14;
  const totalPuffs = chimneyAnchors.length * puffsPerChimney;
  const smPos = new Float32Array(totalPuffs * 3);
  const smOrigin = new Float32Array(totalPuffs * 3);
  const smSeed = new Float32Array(totalPuffs * 4);
  let spIdx = 0;
  for (const ch of chimneyAnchors) {
    const p3 = s2t(ch[0], ch[1], ch[2]);
    for (let k = 0; k < puffsPerChimney; k++) {
      smPos[spIdx * 3] = p3.x; smPos[spIdx * 3 + 1] = p3.y; smPos[spIdx * 3 + 2] = p3.z;
      smOrigin[spIdx * 3] = p3.x; smOrigin[spIdx * 3 + 1] = p3.y; smOrigin[spIdx * 3 + 2] = p3.z;
      smSeed[spIdx * 4]     = k / puffsPerChimney + rnd() * 0.06;
      smSeed[spIdx * 4 + 1] = 0.085 + rnd() * 0.028;
      smSeed[spIdx * 4 + 2] = 0.55 + rnd() * 0.35;
      smSeed[spIdx * 4 + 3] = 0.5 + rnd() * 0.5;
      spIdx++;
    }
  }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smPos, 3));
  smokeGeo.setAttribute('aOrigin', new THREE.BufferAttribute(smOrigin, 3));
  smokeGeo.setAttribute('aSeed', new THREE.BufferAttribute(smSeed, 4));
  geometries.push(smokeGeo);
  const smokeUniforms = {
    uTime: { value: 0 },
    uWindDir: sharedUniforms?.uWindDir || { value: new THREE.Vector2(0.84, 0.54) },
    uSmokeCol: { value: new THREE.Color('#dde4ec') },
  };
  const smokeMat = new THREE.ShaderMaterial({
    uniforms: smokeUniforms,
    vertexShader: SMOKE_VERT,
    fragmentShader: SMOKE_FRAG,
    transparent: true,
    depthWrite: false,
  });
  materials.push(smokeMat);
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  smokePoints.name = 'vlc-xmas-chimney-smoke';
  smokePoints.frustumCulled = false;
  smokePoints.renderOrder = 4;
  smokePoints.userData.skipPlanarRefl = true;
  nonShadowObjects.push(smokePoints);
  group.add(smokePoints);

  let enabled = false;
  let decorEnabled = true;

  function _syncVis() {
    group.visible = enabled;
    evergreenMesh.visible = enabled && decorEnabled;
    ornMesh.visible = enabled && decorEnabled;
    bulbMesh.visible = enabled && decorEnabled;
    icicleMesh.visible = enabled;
    smokePoints.visible = enabled;
    for (const ld of lightDefs) {
      ld.intensity = (enabled && decorEnabled) ? ld._baseInt : 0;
    }
  }

  return {
    group,
    lightDefs,
    nonShadowObjects,
    bulbCount: nBulbs,
    treeCount: treeCoords.length,
    isEnabled() { return enabled; },
    isDecorEnabled() { return decorEnabled; },
    setEnabled(on) {
      enabled = Boolean(on);
      _syncVis();
      return enabled;
    },
    setDecorEnabled(on) {
      decorEnabled = Boolean(on);
      _syncVis();
      return decorEnabled;
    },
    setPrewarmVisible(on) {
      if (on) {
        group.visible = true;
        evergreenMesh.visible = true;
        ornMesh.visible = true;
        bulbMesh.visible = true;
        icicleMesh.visible = true;
        smokePoints.visible = true;
      } else {
        _syncVis();
      }
    },
    update(time, gradeName = 'day') {
      if (!enabled) return;
      bulbUniforms.uTime.value = time;
      smokeUniforms.uTime.value = time;
      const dark = gradeName === 'dusk' || gradeName === 'night' || gradeName === 'aurora' || gradeName === 'sunset';
      const warm = gradeName === 'golden';
      bulbUniforms.uBrightness.value = dark ? 2.55 : warm ? 1.85 : 1.15;
      smokeUniforms.uSmokeCol.value.set(dark ? '#6c7c92' : warm ? '#efe3d6' : '#dce4ec');
      const lightMul = dark ? 1.15 : warm ? 0.85 : 0.35;
      for (const ld of lightDefs) {
        ld.intensity = (enabled && decorEnabled) ? ld._baseInt * lightMul : 0;
      }
    },
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
