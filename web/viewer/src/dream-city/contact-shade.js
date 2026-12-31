// Dream Lake City — the soft darkness where street furniture meets the ground. The city's lamps cast no shadows and the
// screen-space occlusion is half-size, so at dusk a bench or a planter used to float on its paving. Here every footprint
// lays a thin quad on the ground that multiplies what is under it: darkest at the contact, gone a hand's width away.
//
// One draw for all of them, four vertices each, no texture; nothing is computed per frame. It darkens in every light
// (it stands for light that cannot get in under the object), fades out with distance and vanishes under snow.
import * as THREE from 'three';

const REACH = 0.3;   // metres from the footprint's edge to full light
const LIFT = 0.012;  // above the paving (the material adds a depth offset for grazing views)

const VERT = /* glsl */`
attribute vec4 aFoot;   // position in the footprint's own frame (m), strength, corner radius
attribute vec2 aHalf;   // half size (m)
varying vec4 vFoot; varying vec2 vHalf; varying float vAway;
void main() {
  vFoot = aFoot; vHalf = aHalf;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vAway = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform float uSnow;
varying vec4 vFoot; varying vec2 vHalf; varying float vAway;
void main() {
  vec2 q = abs(vFoot.xy) - vHalf + vFoot.w;
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vFoot.w;   // distance outside the footprint
  float s = clamp(1.0 - max(d, 0.0) / ${REACH.toFixed(2)}, 0.0, 1.0);
  float shade = vFoot.z * s * s * (3.0 - 2.0 * s) * (1.0 - smoothstep(38.0, 60.0, vAway)) * (1.0 - 0.8 * clamp(uSnow, 0.0, 1.0));
  gl_FragColor = vec4(vec3(1.0 - shade), 1.0);
}`;

/**
 * feet: [{ x, y, z, hx, hy, yaw, k, round }] in plan metres: centre, ground height, half size, turn, strength 0..1 and
 * whether it is a round thing. Returns a mesh (add it to the scene) or null when there is nothing to shade.
 */
export function buildContactShade(feet, { snow = null } = {}) {
  const list = feet.filter((f) => [f.x, f.y, f.z, f.hx, f.hy, f.yaw, f.k].every(Number.isFinite) && f.hx > 0.02 && f.hy > 0.02 && f.k > 0);
  if (!list.length) return null;
  const n = list.length, pos = new Float32Array(n * 12), foot = new Float32Array(n * 16), half = new Float32Array(n * 8), idx = new Uint16Array(n * 6);
  list.forEach((f, i) => {
    const c = Math.cos(f.yaw), s = Math.sin(f.yaw), ex = f.hx + REACH, ey = f.hy + REACH, r = f.round ? Math.min(f.hx, f.hy) : 0.04;
    [[-ex, -ey], [ex, -ey], [ex, ey], [-ex, ey]].forEach(([u, v], j) => {
      const a = i * 4 + j;
      pos.set([f.x + u * c - v * s, f.z + LIFT, -(f.y + u * s + v * c)], a * 3);
      foot.set([u, v, f.k, r], a * 4);
      half.set([f.hx, f.hy], a * 2);
    });
    idx.set([0, 1, 2, 0, 2, 3].map((q) => i * 4 + q), i * 6);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aFoot', new THREE.BufferAttribute(foot, 4));
  geo.setAttribute('aHalf', new THREE.BufferAttribute(half, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  const mat = new THREE.ShaderMaterial({
    name: 'dream-contact-shade', vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSnow: snow || { value: 0 } },
    blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'dream-contact-shade';
  mesh.renderOrder = -4;   // first of the see-through things: glass, water and glows come over it
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.raycast = () => {};
  return mesh;
}
