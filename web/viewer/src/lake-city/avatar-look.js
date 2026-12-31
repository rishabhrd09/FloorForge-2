// Lake City look for the hero avatars, added to each instance's own materials from Lake City code (the shared
// Bungalow Part 2 avatar, its materials and its programs are untouched):
//
// - Rain soaks the clothes. Fabric darkens, deepens in colour and loses its dry fuzz where the water reaches first:
//   the shoulders, the upper back and whatever faces up, then down the body the longer it rains, while splashes
//   from wet ground darken the hems. It dries slowly once the rain stops or the body is under a roof. Hair takes a
//   damp sheen, skin a little gloss, the shoes darken.
// - Cloth creases where the body bends: folds behind the knees, across the lap and groin as the hips flex, and at
//   the front or back of the armpits as the arms swing, deepening with the bend. They are a procedural bump in the
//   garment's rest space, so they stay on the cloth as it moves; no textures, and they fade out where they would
//   alias.
// - Cloth hangs: soft folds down the back and chest, bunching over the waistband and at the ankles (rest space again).
// - The face lives: eyes that jump from point to point and reach a new target before the head, lids that rest on the
//   iris, blinks at uneven intervals from a seed (./live-face.js); the arms hang from shoulders of a natural width.
//
// Everything that changes is a uniform or a material colour/roughness: rain, drying and bending never compile a
// program. All Lake City avatars share the same fabric programs (the key only depends on the garment).

import * as THREE from 'three';
import { chainCompile } from './pbr.js';
import { LiveFace } from './live-face.js';
import { DRAPE_GLSL, restHand, settleFingers, settleShoulders } from './people-kit.js';

const SOAK_S = 50;          // seconds of full rain to soak through
const SPLASH_S = 20;        // seconds of walking on wet ground to wet the hems
const DRY_S = 360;          // seconds to dry out

const CREASE_AMP = 0.0016;  // fold depth (m)
const CREASE_FREQ = 230.0;  // rad/m along the limb: folds ~2.7 cm apart

// Joints whose bend creases the cloth. The crease centre is the joint in rest space (offset to where the folds sit),
// `r` how far from the limb's axis they reach; the bend is measured between the parent segment (two bones, or a
// bone's own down axis) and the child segment, and mapped to strength over [b0, b1] radians.
const JOINTS = [
  { name: 'kneeL', at: 'shinL', off: [0, 0, 0], r: 0.12, parent: ['thighL', 'shinL'], child: ['shinL', 'footL'], b0: 0.12, b1: 1.5 },
  { name: 'kneeR', at: 'shinR', off: [0, 0, 0], r: 0.12, parent: ['thighR', 'shinR'], child: ['shinR', 'footR'], b0: 0.12, b1: 1.5 },
  { name: 'hipL', at: 'thighL', off: [0, -0.035, 0], r: 0.2, parentDown: 'hips', child: ['thighL', 'shinL'], b0: 0.25, b1: 1.45 },
  { name: 'hipR', at: 'thighR', off: [0, -0.035, 0], r: 0.2, parentDown: 'hips', child: ['thighR', 'shinR'], b0: 0.25, b1: 1.45 },
  { name: 'shoulderL', at: 'uarmL', off: [0, -0.06, 0], r: 0.15, parentDown: 'spine2', child: ['uarmL', 'farmL'], b0: 0.18, b1: 1.2 },
  { name: 'shoulderR', at: 'uarmR', off: [0, -0.06, 0], r: 0.15, parentDown: 'spine2', child: ['uarmR', 'farmR'], b0: 0.18, b1: 1.2 },
];
const NJ = JOINTS.length;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const FABRIC_GLSL = /* glsl */ `
uniform vec4 lcJointPos[${NJ}];   // xyz: crease centre (rest space), w: reach from the limb axis
uniform vec4 lcJointBend[${NJ}];  // xz: the inside of the bend (rest space, unit), w: crease strength 0..1
uniform float lcWet;              // 0..1: how far the soaking has spread over the body
uniform float lcSplash;           // 0..1: hems wet from the ground
varying vec3 vLcRestN;
${DRAPE_GLSL}
float lcWetMask(vec3 p, vec3 n) {
  float exposure = 0.55 * clamp(n.y, 0.0, 1.0) + 0.30 * smoothstep(1.15, 1.45, p.y) + 0.12 * clamp(-n.z, 0.0, 1.0);
  float n1 = lcNoise(p * 16.0), n2 = lcNoise(p * 55.0);
  float e = exposure + 0.22 * (n1 - 0.5) + 0.08 * (n2 - 0.5);
  float spread = lcWet * 1.35;
  float soaked = lcWet > 0.001 ? smoothstep(1.0 - spread, 1.12 - spread, e) : 0.0;
  float hem = lcSplash * (1.0 - smoothstep(0.10, 0.42, p.y));
  return max(soaked, smoothstep(0.25, 0.55, hem + 0.15 * (n1 - 0.5)));
}
float lcCrease(vec3 p) {
  float h = 0.0;
  for (int i = 0; i < ${NJ}; i++) {
    vec4 b = lcJointBend[i];
    if (b.w > 0.01) {
      vec4 j = lcJointPos[i];
      vec3 d = p - j.xyz;
      float along = -d.y;
      float rl = max(length(d.xz), 1e-4);
      float inside = dot(d.xz / rl, b.xz);
      float env = exp(-along * along * 260.0) * smoothstep(-0.2, 0.7, inside) * (1.0 - smoothstep(j.w * 0.7, j.w, rl));
      h += b.w * env * sin(along * ${CREASE_FREQ.toFixed(1)} + (lcNoise(p * 38.0) - 0.5) * 5.0 + inside * 2.0);
    }
  }
  return h;
}`;

function patchFabric(mat, uniforms) {
  chainCompile(mat, 'lc-look1', (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLcRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLcRestN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${FABRIC_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
float lcWetM = lcWetMask(vRestPos, normalize(vLcRestN));
float lcDr = lcDrape(vRestPos);
{
  diffuseColor.rgb *= 0.86 + 0.2 * lcDr;      // (less light reaches the bottom of a fold)
  diffuseColor.rgb *= mix(1.0, 0.55, lcWetM);
  vec3 lcG = vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)));
  diffuseColor.rgb = max(lcG + (diffuseColor.rgb - lcG) * (1.0 + 0.3 * lcWetM), 0.0);
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor *= mix(1.0, 0.58, lcWetM);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  float lcH = lcCrease(vRestPos);
  vec3 lcDx = dFdx(-vViewPosition), lcDy = dFdy(-vViewPosition);
  float lcLx = max(length(lcDx), 1e-6), lcLy = max(length(lcDy), 1e-6);
  float lcFade = clamp(1.0 - fwidth(vRestPos.y) * ${(CREASE_FREQ * 0.35).toFixed(1)}, 0.0, 1.0);
  vec2 lcSlope = vec2(dFdx(lcH) / lcLx, dFdy(lcH) / lcLy) * ${CREASE_AMP.toFixed(5)} * lcFade;
  lcSlope += vec2(dFdx(lcDr) / lcLx, dFdy(lcDr) / lcLy) * 0.0058 * clamp(1.15 - fwidth(vRestPos.y) * 60.0, 0.0, 1.0);
  normal = lcPerturb(normal, lcDx / lcLx, lcDy / lcLy, lcSlope, faceDirection);
}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#ifdef USE_SHEEN
material.sheenColor *= 1.0 - 0.8 * lcWetM;
#endif`);
  });
}

// The avatar's own hair (thin shells grown from the scalp). Its front ended in a cut edge and it shone like moulded plastic:
// here the strands thin out over a full centimetre, each catches the light at its own angle, and locks differ in tone.
function patchHair(mat) {
  chainCompile(mat, 'lc-hair1', (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('smoothstep(0.16, 0.66, edge) * 1.1', '(0.06 + 1.1 * smoothstep(0.2, 0.98, edge)) * smoothstep(0.16, 0.26, edge)')
      .replace('float shade = mix(0.34, 1.12, pow(vHairT, 0.8));', `float shade = mix(0.34, 1.12, pow(vHairT, 0.8));
  shade *= mix(mix(0.62, 1.0, smoothstep(0.0, 0.5, vHairT)), 1.0, smoothstep(0.3, 0.9, vHairF)) * (0.84 + 0.34 * bp2HairNoise(vHairRoot * vec3(70.0, 34.0, 34.0)));
  lcStrand = jit;`)
      .replace('varying float vHairF;', 'varying float vHairF;\nvec3 lcStrand = vec3(0.0);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + 0.16 + 0.2 * lcStrand.x, 0.3, 1.0);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + lcStrand * 0.5);');
  });
}

// The eye: the painted iris is 17.6 mm wide on a 28 mm eyeball (a doll's stare); a living one takes 13.6 mm of it. It is
// drawn at that size, its lower half lit through by the light that falls in from above, the white shaded at the lids.
function patchEye(mat) {
  chainCompile(mat, 'lc-eye1', (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvec3 lcEye = vec3(1.0);')
      .replace('#include <map_fragment>', `
#ifdef USE_MAP
{
  vec2 e = vMapUv - 0.5; float r = length(e);
  lcEye = texture2D(map, 0.5 + e * mix(1.3, 1.0, smoothstep(0.21, 0.45, r))).rgb;
  float iris = 1.0 - smoothstep(0.195, 0.215, r);
  lcEye *= mix(mix(vec3(0.94), vec3(0.6, 0.47, 0.43), smoothstep(0.26, 0.46, r)), vec3(0.82 + 0.42 * smoothstep(0.06, -0.16, e.y)), iris);
  diffuseColor.rgb *= lcEye;
}
#endif`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= lcEye;');
  });
}

// Skin under thinning hair is not bare: the roots show through. The hair patch's own density field is handed to the skin.
function rootsOnSkin(avatar) {
  const skin = avatar.skinMesh?.geometry, hair = avatar.meshes?.hairShells?.geometry;
  if (!skin?.attributes.position || !hair?.attributes.hairRoot || skin.attributes.lcRoots) return;
  const key = (a, i) => `${Math.round(a.getX(i) * 1e4)},${Math.round(a.getY(i) * 1e4)},${Math.round(a.getZ(i) * 1e4)}`;
  const R = hair.attributes.hairRoot, F = hair.attributes.hairF, first = hair.attributes.hairT.getX(0), field = new Map();
  for (let i = 0; i < R.count && (i < 64 || hair.attributes.hairT.getX(i) === first || hair.attributes.hairT.getX(i) === 2); i++) field.set(key(R, i), F.getX(i));
  const P = skin.attributes.position, a = new Uint8Array(P.count);
  for (let i = 0; i < P.count; i++) a[i] = Math.round(255 * (field.get(key(P, i)) || 0));
  skin.setAttribute('lcRoots', new THREE.BufferAttribute(a, 1, true));
}

const isFabric = (m) => String(m?.customProgramCacheKey?.() || '').startsWith('bp2-fabric-');
const isHair = (m) => String(m?.customProgramCacheKey?.() || '').startsWith('bp2-hair-');

// The rest-space position of a bone's joint, in the skinned meshes' own space.
function restJoint(avatar, bone, out) {
  const mesh = avatar.skinMesh;
  const i = avatar.bones.indexOf(bone);
  if (!mesh?.skeleton || i < 0) return out.set(0, 0, 0);
  _m.copy(mesh.skeleton.boneInverses[i]).invert();
  return out.setFromMatrixPosition(_m).applyMatrix4(mesh.bindMatrixInverse);
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qInv = new THREE.Quaternion();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _P = new THREE.Vector3();
const _C = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);

export class AvatarLook {
  constructor(avatar) {
    this.avatar = avatar;
    const bone = (name) => avatar.bones.find((b) => b.name === name);
    this.joints = JOINTS.map((j) => ({
      ...j,
      bone: bone(j.at),
      parentBones: j.parent ? j.parent.map(bone) : null,
      downBone: j.parentDown ? bone(j.parentDown) : null,
      childBones: j.child.map(bone),
    }));
    this.uniforms = {
      lcJointPos: { value: this.joints.map((j) => {
        const p = restJoint(avatar, j.bone, new THREE.Vector3()).add(_a.fromArray(j.off));
        return new THREE.Vector4(p.x, p.y, p.z, j.r);
      }) },
      lcJointBend: { value: this.joints.map(() => new THREE.Vector4(0, 0, 1, 0)) },
      lcWet: { value: 0 },
      lcSplash: { value: 0 },
    };
    this.fabrics = avatar.materials.filter(isFabric);
    for (const m of this.fabrics) patchFabric(m, this.uniforms);
    const base = (m) => (m ? { mat: m, color: m.color.clone(), roughness: m.roughness } : null);
    const hair = avatar.materials.find(isHair);
    if (hair) patchHair(hair);
    rootsOnSkin(avatar);
    this.hair = base(hair);
    this.skin = base(avatar.skinMesh?.material);
    this.shoes = ['shoes.shoeUpper', 'shoes.shoeAccent', 'shoes.shoeLace'].map((n) => base(avatar.meshes?.[n]?.material)).filter(Boolean);
    this.wet = -1;
    this.splash = -1;
    // (the painted iris glowed by itself in dusk and shade: a stare; it keeps just enough for the ambient occlusion)
    for (const m of avatar.materials) if (m.clearcoat === 1 && m.emissiveMap) { m.emissiveIntensity = 0.06; patchEye(m); }
    settleShoulders(avatar.bones, 0.024, 0.008);
    settleFingers(avatar.skinMesh.geometry);
    const setGrip = avatar.setGrip;
    avatar.setGrip = function (left = 0, right = left) {
      setGrip.call(this, left, right);
      for (const [f, g] of [[this.armL.fingers, left], [this.armR.fingers, right]]) restHand(f.grip, f.mid, f.thumb, f.axis, f.side > 0, smoothstep(-0.12, 0.02, g) * (1 - smoothstep(0.25, 0.6, g)));
    };
    this.face = new LiveFace(avatar.preset === 'companion' ? 5 : 3);
    /** Where the avatar's interest lies: yaw / pitch from the body's front, and how strongly (0: nowhere in particular). */
    this.interest = { yaw: 0, pitch: 0, w: 0, turn: 0, head: avatar.bones.find((b) => b.name === 'head') };
    avatar._updateBlink = (dt, lookYaw = 0, lookPitch = 0) => this.live(dt, lookYaw, lookPitch);
  }

  live(dt, lookYaw, lookPitch) {
    const q = this.interest, f = this.face, near = q.w > 0.3;
    // (what the eyes are given is relative to the head, which already carries part of the look)
    f.update(dt, 0, 0, near ? clamp(q.yaw - lookYaw * 0.6 - q.turn, -0.6, 0.6) : clamp(lookYaw * 0.42, -0.4, 0.4), near ? q.pitch : clamp(lookPitch * 0.3, -0.2, 0.2), near ? 0.7 : 0);
    const lid = -0.012 + f.lid * (1 - f.shut) - 0.56 * f.shut;
    for (const l of this.avatar.eyelids) l.rotation.x = lid;
    this.avatar.eyes[0].rotation.set(f.eyePitch - 0.08 * f.shut, f.eyeYaw - 0.01, 0);
    this.avatar.eyes[1].rotation.set(f.eyePitch - 0.08 * f.shut, f.eyeYaw + 0.01, 0);
  }

  /**
   * Someone comes by: the avatar glances at them, and looks for longer when standing. `lists` are arrays of
   * residents (plan position in px/py or pos); the choice is made twice a second, the bearing follows every frame.
   */
  notice(dt, lists, speed = 0) {
    const q = this.interest, g = this.avatar.group;
    q.t = (q.t ?? 0) - dt; q.hold = (q.hold ?? 0) - dt;
    if (q.t <= 0) {
      q.t = 0.5;
      let best = null, bd = q.who && q.hold > 0 ? 5.5 : 3.6;
      for (const list of lists) if (list) for (const r of list) {
        const x = r.pos ? r.pos[0] : r.px, y = r.pos ? r.pos[1] : r.py, dx = x - g.position.x, dz = -y - g.position.z, d = Math.hypot(dx, dz);
        if (!(d < bd) || d < 0.3 || Math.abs((r.pos ? r.pos[2] : r.pz ?? g.position.y) - g.position.y) > 1.2) continue;
        if (Math.abs(Math.atan2(Math.sin(Math.atan2(-dx, -dz) - g.rotation.y), Math.cos(Math.atan2(-dx, -dz) - g.rotation.y))) > 1.25) continue;
        bd = d; best = r;
      }
      if (best !== q.who) { q.who = best; q.hold = best ? 1.6 + this.face._r(1) * (speed > 0.4 ? 1.2 : 4) : 0; }
      else if (q.hold < -(4 + 5 * (speed > 0.4 ? 1 : 0.4))) q.hold = best ? 1.4 + this.face._r(1) * 3 : 0;
    }
    if (q.who && q.hold > 0) {
      const r = q.who, dx = (r.pos ? r.pos[0] : r.px) - g.position.x, dz = -(r.pos ? r.pos[1] : r.py) - g.position.z, b = Math.atan2(-dx, -dz) - g.rotation.y;
      q.yaw = Math.atan2(Math.sin(b), Math.cos(b)); q.pitch = -0.02; q.w = Math.abs(q.yaw) < 1.35 ? 1 : 0;
    } else q.w = 0;
  }

  /** After the walking or standing pose: the arms hang from the shoulders with some bend left in the elbow, the palms to the thighs. */
  hangArms() {
    for (const arm of [this.avatar.armL, this.avatar.armR]) {
      const k = 1 - smoothstep(0.5, 1, arm.elbow.rotation.x), side = arm.fingers.side;
      arm.elbow.rotation.x += 0.17 * k; arm.shoulder.rotation.x -= 0.06 * k; arm.elbow.rotation.y += side * 0.14 * k;
    }
  }

  /** After the pose: the head follows the eyes to whoever is near, a second later and only part of the way. */
  turnToInterest(dt) {
    const q = this.interest; if (!q.head || !(dt > 0)) return;
    const goal = q.w > 0.3 ? clamp(q.yaw * 0.55, -0.5, 0.5) : 0;
    q.turn += (goal - q.turn) * (1 - Math.exp(-dt * 2.6));
    q.head.rotation.y += q.turn;
  }

  // Soaking (0..1, spread over the body) and wet hems (0..1).
  setWetness(wet, splash = 0) {
    wet = clamp(wet, 0, 1); splash = clamp(splash, 0, 1);
    if (Math.abs(wet - this.wet) < 1e-4 && Math.abs(splash - this.splash) < 1e-4) return;
    this.wet = wet; this.splash = splash;
    this.uniforms.lcWet.value = wet;
    this.uniforms.lcSplash.value = splash;
    const damp = smoothstep(0, 0.6, wet);
    if (this.hair) {
      this.hair.mat.color.copy(this.hair.color).multiplyScalar(1 - 0.28 * damp);
      this.hair.mat.roughness = this.hair.roughness * (1 - 0.42 * damp);
    }
    if (this.skin) this.skin.mat.roughness = this.skin.roughness * (1 - 0.3 * damp);
    const shoeWet = Math.max(splash, wet * 0.6);
    for (const s of this.shoes) {
      s.mat.color.copy(s.color).multiplyScalar(1 - 0.3 * shoeWet);
      s.mat.roughness = s.roughness * (1 - 0.35 * shoeWet);
    }
  }

  // How far each joint is bent, and towards which side, from the pose the avatar has this frame.
  updateCreases() {
    const av = this.avatar;
    av.group.getWorldQuaternion(_qInv).invert();
    const seg = (b0, b1, out) => {
      b0.getWorldPosition(_a); b1.getWorldPosition(_b);
      return out.subVectors(_b, _a).normalize().applyQuaternion(_qInv);
    };
    const bends = this.uniforms.lcJointBend.value;
    for (let i = 0; i < NJ; i++) {
      const j = this.joints[i];
      if (!j.bone || !j.childBones[0] || !j.childBones[1]) continue;
      if (j.parentBones) seg(j.parentBones[0], j.parentBones[1], _P);
      else { j.downBone.getWorldQuaternion(_q); _P.copy(DOWN).applyQuaternion(_q).applyQuaternion(_qInv); }
      seg(j.childBones[0], j.childBones[1], _C);
      const bend = Math.acos(clamp(_P.dot(_C), -1, 1));
      // the child segment seen from the parent's frame (the parent turned back onto the rest axis): its sideways
      // part is the inside of the bend
      _q.setFromUnitVectors(_P, DOWN);
      _C.applyQuaternion(_q);
      const l = Math.hypot(_C.x, _C.z);
      const w = smoothstep(j.b0, j.b1, bend);
      if (l > 1e-4) bends[i].set(_C.x / l, 0, _C.z / l, w);
      else bends[i].w = w;
    }
  }

  dispose() { /* materials belong to the avatar */ }
}

// Rain soaks in (faster the harder it rains, not under a roof), walking on wet ground wets the hems, and both dry
// slowly. `state` is { level, splash }.
export function stepWetness(state, dt, { rain = 0, sheltered = false, speed = 0, groundWet = rain } = {}) {
  const falling = sheltered ? 0 : clamp(rain, 0, 1);
  if (falling > 0.02) state.level = Math.min(1, state.level + dt * falling / SOAK_S);
  else state.level = Math.max(0, state.level - dt / DRY_S);
  if (groundWet > 0.05 && speed > 0.2) state.splash = Math.min(1, state.splash + dt * clamp(groundWet, 0, 1) * clamp(speed / 1.5, 0.3, 1.6) / SPLASH_S);
  else if (groundWet <= 0.05) state.splash = Math.max(0, state.splash - dt / DRY_S);
  return state;
}
