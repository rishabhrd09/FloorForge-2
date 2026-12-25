// The small moving things of Braj that make air, water and grass read as real (Dream Lake City's Vrindavan corner and
// krishna-world). One module for both worlds:
//   water    vrindavan-water.js: live waves, drops, fish, glitter; put on lc.waterFx for people, animals and boats
//   petals   leaves and petals coming off the trees near the visitor: they swing from side to side as they fall (a flat
//            thing sheds its air first over one edge, then the other), ride the gusts, and lie a while where they land
//   motes    pollen and lint adrift in low sun, bright only when looked at towards the light
//   dragonflies over the lotuses: they hang still, then are somewhere else
//   grass    who stands in the meadow (people, cows): the blades round their feet lean away (lake-city/meadow-grass.js)
// Petals, motes and dragonflies are one instanced draw, moved entirely on the GPU; the instance table is rewritten only
// when the visitor has walked a few metres. Everything is deterministic from its seed.
import * as THREE from 'three';
import { GLSL_WIND_GUST_FN } from '../lake-city/physics.js';
import { FINITE_COLOR } from '../lake-city/pbr.js';
import { B } from '../lake-city/people-kit.js';
import { mulberry32 } from '../util.js';
import { createWaders, createWaterFx, patchLakeWaves } from './vrindavan-water.js';

const TREES = 8, PER_TREE = 150, MOTES = 280, FLIES = 7, COUNT = TREES * PER_TREE + MOTES + FLIES, REACH = 46, FEET = 12;
// what each tree lets go: [petal share, petal colours, leaf colours, crown height, crown radius]
const SHED = {
  dream_kadamba: [0.7, ['#e8a02c', '#f2c25a', '#d98a1c'], ['#6d8a34', '#9a9a3c'], 5.6, 3.4], champa: [0.8, ['#f3c65a', '#f6dc94', '#e79a2c'], ['#7f9a4a'], 5.0, 1.9], parijat: [0.95, ['#fdf6ea', '#ffffff', '#f3a45a'], ['#7f9a4a'], 3.6, 2.2], kachnar: [0.97, ['#f3a9c6', '#e78db2', '#fbdde9'], ['#7f9a4a'], 3.3, 2.0],
  mango: [0.12, ['#d9c98a'], ['#5f7a2c', '#8f8a34', '#a8842c'], 5.4, 3.6], neem: [0.3, ['#efeccd'], ['#7d963a', '#b2a13e'], 7.2, 3.8], tree_shade: [0.05, ['#e8dfb4'], ['#6c842f', '#a98f35'], 6.6, 3.8],
};
const AMB = { day: [0.62, 0.7, 0.8], overcast: [0.6, 0.64, 0.68], golden: [0.5, 0.46, 0.44], sunset: [0.4, 0.27, 0.32], dusk: [0.12, 0.13, 0.2], night: [0.05, 0.06, 0.1], aurora: [0.06, 0.08, 0.11] }, MOTE = { day: 0.3, overcast: 0.05, golden: 1, sunset: 0.85, dusk: 0.08, night: 0, aurora: 0 };

const VS = /* glsl */`attribute vec4 aA; attribute vec4 aB; attribute vec3 aC; uniform float uT, uRainK, uMote, uPx, uFlies; uniform vec3 uCam; uniform vec2 uWindDir; uniform float uWindStr; uniform vec3 uSunDir, uSunC, uAmb;
varying vec2 vQ; varying vec3 vC; varying float vK; varying float vA;
${GLSL_WIND_GUST_FN}
float hh(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
mat3 turn(vec3 a, float r) { float c = cos(r), s = sin(r), o = 1.0 - c; return mat3(a.x * a.x * o + c, a.x * a.y * o + a.z * s, a.x * a.z * o - a.y * s, a.x * a.y * o - a.z * s, a.y * a.y * o + c, a.y * a.z * o + a.x * s, a.x * a.z * o + a.y * s, a.y * a.z * o - a.x * s, a.z * a.z * o + c); }
void main() {
  float k = aB.z, sd = aB.y; vQ = position.xy; vK = k; vA = 1.0; vC = vec3(0.0); vec2 wn = normalize(uWindDir + vec2(1e-4)); vec3 c = vec3(0.0, -900.0, 0.0), off = vec3(0.0), N = vec3(0.0, 1.0, 0.0); float sz = aB.w;
  if (k < 1.5) {
    float fall = k < 0.5 ? 0.55 + 0.3 * hh(sd + 1.0) : 0.7 + 0.45 * hh(sd + 1.0), H = max(aA.y - aA.w, 0.5), T = H / fall, life = T + 11.0, q = uT / life + sd * 7.0, ph = fract(q) * life, s2 = hh(sd * 13.7 + mod(floor(q), 97.0) * 0.731), air = min(ph, T), rest = ph - T;
    float a = 6.2832 * hh(s2 + 3.0), r = aB.x * sqrt(hh(s2 + 5.0)), w = 2.3 + 1.7 * hh(s2 + 7.0), am = (k < 0.5 ? 0.15 : 0.24) * (0.7 + 0.6 * hh(s2 + 9.0)), p0 = sd * 40.0, ya = 6.2832 * hh(s2 + 11.0) + (hh(s2 + 2.0) - 0.5) * 2.4 * air; vec2 ax = vec2(cos(ya), sin(ya));
    // the slow drift of the breeze plus gusts; whichever way the blade leans, it slides that way and lifts at the turn
    float gust = 0.34 * air + 0.55 * (sin(uT * 0.42 - dot(aA.xz, wn) * 0.05) + 1.0) * min(air, 2.5) * 0.35; vec2 xz = aA.xz + vec2(cos(a), sin(a)) * r + wn * gust * uWindStr + ax * am * sin(w * air + p0) * smoothstep(0.0, 0.8, air);
    float y = aA.w + H - fall * air + 0.055 * cos(2.0 * (w * air + p0)) * step(rest, 0.0); if (rest > 0.0) y = aA.w + 0.012; float lean = rest > 0.0 ? 0.12 : 1.05 * cos(w * air + p0), tip = rest > 0.0 ? 0.1 : 0.5 * sin(w * 0.63 * air + p0 * 1.7);
    mat3 M = turn(vec3(-ax.y, 0.0, ax.x), -lean) * turn(vec3(ax.x, 0.0, ax.y), tip + (k < 0.5 && hh(s2 + 4.0) > 0.7 && rest < 0.0 ? air * 7.0 : 0.0)); c = vec3(xz.x, y, xz.y); float d = distance(c, uCam), s = max(sz, d * uPx * 0.8);
    vec3 e = vec3(ax.x, 0.0, ax.y), f = vec3(-ax.y, 0.0, ax.x), curl = vec3(0.0, 0.32 * position.y * position.y - 0.1, 0.0); off = M * ((e * position.x * 0.72 + f * position.y + curl) * s); N = normalize(M * vec3(0.0, 1.0, 0.0));
    vA = smoothstep(0.0, 0.5, ph) * smoothstep(life, life - 1.6, ph) * min(1.0, sz * sz / (s * s) * 1.6) * smoothstep(${REACH.toFixed(1)}, ${(REACH - 10).toFixed(1)}, d) * smoothstep(0.25, 0.7, d);
    vec3 V = normalize(uCam - c); float nl = dot(N, uSunDir), nv = dot(N, V), same = step(0.0, nl * nv); vC = aC * (uAmb * (0.75 + 0.25 * N.y * sign(nv)) + uSunC * (same * abs(nl) * 0.8 + (1.0 - same) * abs(nl) * 0.62 * aC));
  } else if (k < 2.5) {
    vec3 box = vec3(13.0, 4.6, 13.0), dr = vec3(wn.x * 0.12, 0.012, wn.y * 0.12) * uT + 0.2 * vec3(sin(uT * 0.31 + sd * 60.0), 0.7 * sin(uT * 0.23 + sd * 91.0), cos(uT * 0.27 + sd * 37.0)); vec3 q = aA.xyz * box + dr - uCam; c = uCam + mod(q, box) - box * 0.5; vec3 to = c - uCam; float d = length(to), s = max(sz, d * uPx * 1.1), g = max(dot(to / max(d, 0.01), uSunDir), 0.0);
    vec3 X = normalize(cross(to, vec3(0.0, 1.0, 0.0)) + vec3(1e-4)), Y = normalize(cross(X, to)); off = (X * position.x + Y * position.y) * s; float tw = 0.6 + 0.4 * sin(uT * (0.7 + aA.w) + sd * 50.0);
    vA = uMote * (1.0 - uRainK) * (0.1 + 1.3 * pow(g, 3.0)) * smoothstep(6.4, 4.0, d) * smoothstep(0.7, 1.7, d) * min(1.0, 5.0 * sz * sz / (s * s)) * tw; vC = uSunC * 1.7 + uAmb * 0.3;
  } else {
    // a dragonfly: hangs on the air over the lotuses, then darts
    float q = uT * 0.42 + sd * 23.0, i = mod(floor(q), 89.0), f = smoothstep(0.76, 0.93, fract(q)); vec3 a = vec3(hh(i + sd * 9.0), hh(i * 1.7 + sd), hh(i * 2.3 + sd * 5.0)), b = vec3(hh(mod(i + 1.0, 89.0) + sd * 9.0), hh(mod(i + 1.0, 89.0) * 1.7 + sd), hh(mod(i + 1.0, 89.0) * 2.3 + sd * 5.0)), p = mix(a, b, f) - vec3(0.5, 0.0, 0.5); c = aA.xyz + vec3(p.x * 2.0 * aB.x, 0.16 + 0.5 * p.y + 0.012 * sin(uT * 5.0 + sd * 40.0), p.z * 2.0 * aB.x);
    vec3 h = normalize(vec3(b.x - a.x, 0.08, b.z - a.z) + vec3(1e-3)), r = normalize(cross(h, vec3(0.0, 1.0, 0.0))); off = (r * position.x + h * position.y) * sz; N = normalize(cross(r, h)); float d = distance(c, uCam); vA = uFlies * smoothstep(20.0, 14.0, d); vC = uAmb + uSunC * max(uSunDir.y, 0.0) * 0.7; vQ = position.xy;
  }
  if (vA < 0.004) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; } gl_Position = projectionMatrix * viewMatrix * vec4(c + off, 1.0);
}`;
const FS = /* glsl */`uniform float uT; varying vec2 vQ; varying vec3 vC; varying float vK; varying float vA;
void main() {
  float a; vec3 c = vC; vec2 q = vQ;
  if (vK < 0.5) { float w = 0.86 * sqrt(max(0.0, 1.0 - q.y * q.y)) * (0.78 + 0.22 * q.y); a = smoothstep(0.0, 0.08, w - abs(q.x)) * smoothstep(0.02, 0.1, length(q - vec2(0.0, 1.0)) - 0.12); c *= 0.84 + 0.2 * q.y - 0.1 * smoothstep(0.1, 0.0, abs(q.x)); }
  else if (vK < 1.5) { float w = 0.56 * pow(max(0.0, 1.0 - q.y * q.y), 0.8) * (1.0 - 0.3 * q.y); a = smoothstep(0.0, 0.07, w - abs(q.x)); c *= 0.85 + 0.35 * smoothstep(0.09, 0.02, abs(q.x)) + 0.08 * sin((abs(q.x) * 1.4 + q.y) * 26.0); }
  else if (vK < 2.5) { float r = length(q); a = exp(-r * r * 3.4) * smoothstep(1.0, 0.7, r); }
  else { float body = smoothstep(0.075, 0.045, abs(q.x)) * step(-0.92, q.y) * step(q.y, 0.42) + smoothstep(0.13, 0.09, length(q - vec2(0.0, 0.36))); float beat = 0.72 + 0.28 * sin(uT * 190.0), x = abs(q.x), w1 = smoothstep(0.02, 0.1, 0.13 * sqrt(max(0.0, x)) + 0.045 - abs(q.y - 0.24 - 0.1 * x)) , w2 = smoothstep(0.02, 0.1, 0.14 * sqrt(max(0.0, x)) + 0.05 - abs(q.y - 0.02 + 0.12 * x)); float wing = max(w1, w2) * step(x, 0.97) * step(0.05, x); a = clamp(body + wing * 0.3 * beat, 0.0, 1.0); c *= mix(vec3(0.8, 0.9, 0.95), mix(vec3(0.05, 0.32, 0.4), vec3(0.62, 0.12, 0.05), smoothstep(-0.2, -0.8, q.y)), clamp(body, 0.0, 1.0)); }
  a *= vA; if (a < 0.012) discard; gl_FragColor = vec4(c, a);
${FINITE_COLOR}
#include <colorspace_fragment>
}`;

const BOW = { day: 0.55, golden: 1, sunset: 0.8, dawn: 0.5 };      // how clearly the rainbow stands in the spray of the falls
/** Petals, leaves, pollen and dragonflies: `trees` [{ species, x, y, scale }] in plan metres, `ground(x, y)` their foot. */
export function createDrift({ uniforms, trees = [], ground = () => 0, ponds = () => [], seed = 0x3e7a } = {}) {
  const T = trees.filter((t) => SHED[t.species]).map((t, i) => ({ ...t, i, z: null })), rnd = mulberry32(seed), A = new Float32Array(COUNT * 4), Bb = new Float32Array(COUNT * 4), C = new Float32Array(COUNT * 3), col = new THREE.Color(), slot = new Array(TREES).fill(null), last = new THREE.Vector3(1e9, 0, 0); let flyPond = null;
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3)); geo.setIndex([0, 1, 3, 0, 3, 2, 2, 3, 5, 2, 5, 4]); const at = [['aA', A, 4], ['aB', Bb, 4], ['aC', C, 3]].map(([n, a, k]) => { const q = new THREE.InstancedBufferAttribute(a, k).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, q); return q; }); geo.instanceCount = COUNT;
  const u = { uT: uniforms.uTime || { value: 0 }, uRainK: uniforms.uRain || { value: 0 }, uWindDir: uniforms.uWindDir || { value: new THREE.Vector2(1, 0.3) }, uWindStr: uniforms.uWindStrength || { value: 0.85 }, uSunDir: uniforms.uSunDir || { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 0.95, 0.85) }, uAmb: { value: new THREE.Color(0.6, 0.7, 0.8) }, uCam: { value: new THREE.Vector3() }, uMote: { value: 0.3 }, uPx: { value: 0.001 }, uFlies: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide }), mesh = new THREE.Mesh(geo, mat); mat.name = mesh.name = 'braj-drift'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = 7; mesh.userData.noSpeckCull = true; mesh.userData.skipPlanarRefl = true;
  for (let i = 0; i < COUNT; i++) { const m = i - TREES * PER_TREE; A.set([rnd(), rnd(), rnd(), rnd()], i * 4); Bb.set([0, rnd(), m < 0 ? 0 : m < MOTES ? 2 : 3, m < 0 ? 0.02 : m < MOTES ? 0.0022 + 0.003 * rnd() ** 2 : 0.042], i * 4); if (m < 0) A[i * 4 + 1] = A[i * 4 + 3] = -900; else if (m >= MOTES) A[i * 4 + 1] = -900; }
  const seat = (s, t) => { slot[s] = t; const [share, pc, lc, h, r] = SHED[t.species], k = t.scale || 1; if (t.z === null) t.z = ground(t.x, t.y); for (let i = 0; i < PER_TREE; i++) { const o = s * PER_TREE + i, q = mulberry32(t.i * 977 + i), petal = q() < share; A.set([t.x, t.z + h * k * (0.62 + 0.5 * q()), -t.y, t.z], o * 4); Bb.set([r * k, q(), petal ? 0 : 1, petal ? 0.02 + 0.007 * q() : 0.036 + 0.018 * q()], o * 4); const l = petal ? pc : lc; col.set(l[Math.floor(q() * l.length)]); C.set([col.r, col.g, col.b], o * 3); } };
  return {
    mesh, uniforms: u, trees: T, slots: slot,
    refill(eye) {
      if (last.distanceToSquared(eye) < 9) return false; last.copy(eye); const near = []; for (const t of T) { const d = Math.hypot(t.x - eye.x, t.y + eye.z); if (d < REACH) near.push([d, t]); } near.sort((a, b) => a[0] - b[0]); const want = near.slice(0, TREES).map((q) => q[1]); let dirty = false;
      for (let s = 0; s < TREES; s++) if (slot[s] && !want.includes(slot[s])) { slot[s] = null; for (let i = 0; i < PER_TREE; i++) A[(s * PER_TREE + i) * 4 + 1] = A[(s * PER_TREE + i) * 4 + 3] = -900; dirty = true; } for (const t of want) if (!slot.includes(t)) { seat(slot.indexOf(null), t); dirty = true; }
      let best = null, bd = 24; for (const p of ponds()) { const b = p.bb || p.box?.(); if (!b) continue; const d = Math.hypot(eye.x - (b[0] + b[2]) / 2, eye.z - (b[1] + b[3]) / 2); if (d < bd) { bd = d; best = p; } } if (best !== flyPond) { flyPond = best; for (let i = 0; i < FLIES; i++) { const o = (TREES * PER_TREE + MOTES + i) * 4; if (!best) { A[o + 1] = -900; continue; } const b = best.bb; A.set([(b[0] + b[2]) / 2 + (rnd() - 0.5) * (b[2] - b[0]) * 0.55, best.y, (b[1] + b[3]) / 2 + (rnd() - 0.5) * (b[3] - b[1]) * 0.5, 0], o); Bb[o] = 1.1; } dirty = true; }
      if (dirty) for (const q of at) q.needsUpdate = true; return dirty;
    },
    dispose() { geo.dispose(); mat.dispose(); mesh.removeFromParent(); },
  };
}

/**
 * Everything above for one world. ctx: the world's context; mats: its Braj materials (pools carry their own outlines);
 * trees: planted trees; lake: true puts the live waves and the sun's glitter on the open river as well.
 */
export function buildNature(ctx, { mats = ctx.braj, trees = [], lake = false, cast = () => null } = {}) {
  const { lc, viewer } = ctx; if (!mats?.u?.uWvTex) return null; const group = new THREE.Group(), shared = lc?.sharedUniforms || {}, sampler = ctx.sampler; group.name = 'braj-nature';
  const L = ctx.spec?.lake, open = lake && L?.polygon ? { polygon: L.polygon, waterZ: L.waterZ } : null, sunC = new THREE.Color(), amb = new THREE.Color(); let grade = 'day', rainK = 0;
  const fx = createWaterFx({ uniforms: mats.u, bodies: () => mats.bodies || [], lake: open, engineRipple: open ? (x, y, r, s) => lc.water?.addRipple?.(x, y, r, s) : null, light: (u) => { u.uSky.value.copy(amb).multiplyScalar(1.15); u.uSunC.value.copy(sunC); } });
  const drift = createDrift({ uniforms: shared, trees: [...trees, ...(ctx.city?.modules?.flora?.trees || [])], ground: (x, y) => sampler?.landHeight?.(x, y) ?? 0, ponds: () => (mats.bodies || []).filter((b) => b.kind === 'talab') });
  const waders = createWaders({ fx, bones: [B.HAND_L, B.HAND_R, B.FOOT_L, B.FOOT_R], cast }); group.add(fx.mesh, drift.mesh); if (lc) lc.waterFx = fx;
  if (open && lc.water) for (const m of (lc.water.allWaterMats || []).slice(0, 1)) patchLakeWaves(m, mats.u);   // [0] is the main lake
  // the first splash cloud of the cast stands down: its drops come from here now
  const quiet = () => { const o = cast()?.group?.getObjectByName?.('vrindavan-splashes'); if (o && !o.userData.stoodDown) { o.userData.stoodDown = true; o.layers.disableAll(); } };
  const near = [], P = new THREE.Vector3(), me = { x: 0, y: 0, z: 0, t: 0, was: false }; let oar = 0, bow = 0;
  const treadGrass = (eye) => { // the twelve nearest bodies in the grass; empty while Avatars are off
    const G = lc?.meadowGrass, feet = G?.feet; if (!feet) return; const c = cast(), v = feet.value; near.length = 0; if (c?.visible) { for (const e of c.people || []) { if (!e.shown || e.d > 24) continue; const r = e.fig.root.position; near.push([e.d, r.x, r.y, r.z, 0.3 * (e.fig.hs || 1) + 0.08]); } for (const h of c.herds || []) { if (!h.c?.mesh?.visible) continue; for (const a of h.c.actors) { const x = a.x, z = a.z, y = a.y; if (!(Number.isFinite(x) && Number.isFinite(z))) continue; const d = Math.hypot(x - eye.x, z - eye.z); if (d < 24) near.push([d, x, y || 0, z, 0.66 * (a.scale || 1)]); } } near.sort((a, b) => a[0] - b[0]); }
    G.feetCount.value = Math.min(FEET, near.length); for (let i = 0; i < FEET; i++) { const q = near[i]; if (q) v[i].set(q[1], q[2], q[3], q[4]); else v[i].set(0, -999, 0, 0); }
  };
  const mine = (dt, t) => { // the visitor's own legs, and the hulls and oars on the river
    const w = viewer?.walker?.position; if (w && viewer.mode === 'walk' && !lc.boating) { const lv = fx.levelAt(w.x, -w.z), wet = lv !== null && w.y < lv - 0.02, sp = dt > 0 ? Math.hypot(w.x - me.x, w.z - me.z) / dt : 0; if (wet && sp < 9) { if (!me.was) fx.splash(w.x, -w.z, lv, 0.7); me.t -= dt * (0.5 + sp); if (me.t < 0) { me.t = 0.62; const a = t * 9 % 2 < 1 ? 0.13 : -0.13, l = sp || 1; fx.ripple(w.x, -w.z, 0.5 + 0.7 * Math.min(1.5, sp), 0.16); if (sp > 0.4) fx.splash(w.x + a, -w.z + a, lv, 0.16 + 0.14 * sp, [(w.x - me.x) / (dt * l || 1), -(w.z - me.z) / (dt * l || 1)], { drops: 7, jet: false }); } } me.was = wet; me.x = w.x; me.z = w.z; }
    const E = viewer?.camera?.position, R = ctx.city?.modules?.river; if (E && R?.boats && (bow -= dt) < 0) { bow = 0.16; for (const b of R.boats) { if (b.moored || Math.hypot(b.x - E.x, b.y + E.z) > 34) continue; const s = Math.sin(b.yaw), c = Math.cos(b.yaw), l = 3.4 * b.k; fx.ripple(b.x - s * l, b.y + c * l, 0.8, 0.22); lc.water?.addRipple?.(b.x - s * l * 0.9, b.y + c * l * 0.9, 0.8, 0.12); } }
    if (lc?.boating && (oar -= dt) < 0) { const g = lc.boats?.getActiveMesh?.(); const st = lc.boats?.getActiveState?.(), sp = Math.abs(st?.speed ?? st?.v ?? 0); if (g && sp > 0.25) { oar = 0.75; g.getWorldPosition(P); const q = g.getWorldDirection(_d), side = (me.o = -(me.o || 1)); for (const k of [-1, 1]) fx.splash(P.x + q.z * 1.45 * k, -(P.z - q.x * 1.45 * k), null, 0.22, [q.x * side * 0.2, -q.z * 0.2], { drops: 8, jet: false }); } else oar = 0.2; }
  };
  const _d = new THREE.Vector3();
  const relight = () => { const s = viewer?.env?.sun, a = AMB[grade] || AMB.day, k = 1 - 0.35 * rainK; if (s) sunC.copy(s.color).multiplyScalar(Math.min(1.25, s.intensity * 0.3) * (grade === 'night' || grade === 'aurora' ? 0.2 : 1) * (1 - 0.75 * rainK)); amb.setRGB(a[0] * k, a[1] * k, a[2] * k); drift.uniforms.uSunC.value.copy(sunC); drift.uniforms.uAmb.value.copy(amb); drift.uniforms.uMote.value = MOTE[grade] ?? 0.2; drift.uniforms.uFlies.value = grade === 'day' || grade === 'golden' ? 1 - rainK : 0; };
  let tick = 1;
  return {
    group, fx, drift,
    update(dt, t) {
      const cam = viewer?.camera, eye = cam?.position; if (!eye) return; if ((tick += dt) > 0.25) { tick = 0; quiet(); relight(); } const rain = shared.uRain?.value ?? 0; fx.update(dt, t, cam, { rain }); waders.update(dt, eye); mine(dt, t); treadGrass(eye);
      drift.uniforms.uCam.value.copy(eye); drift.uniforms.uPx.value = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, viewer.renderer?.domElement?.height || 900); drift.refill(eye);
      if (mats.air) { const a = mats.air.uniforms, up = mats.u.uSunDir.value.y; a.uPx.value = 1 / drift.uniforms.uPx.value; a.uBow.value = (BOW[grade] || 0) * Math.max(0, Math.min(1, (up + 0.02) * 12)); }      // drops are as big on a Retina screen as anywhere; the bow needs a sun
    },
    updateLighting(g, rain) { grade = g; rainK = Math.min(1, rain || 0); relight(); },
    setPrewarmVisible(on) { fx.setPrewarmVisible(on); },
    telemetry: () => ({ ...fx.telemetry(), petals: drift.slots.filter(Boolean).length * PER_TREE, motes: MOTES, treading: near.length }),
    dispose() { waders.dispose(); fx.dispose(); drift.dispose(); if (lc && lc.waterFx === fx) lc.waterFx = null; group.removeFromParent(); },
  };
}
