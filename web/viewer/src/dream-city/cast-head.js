// Dream Lake City — the residents' faces (used by ./cast.js on top of the people kit's head).
//
// The kit's head (a MakeHuman-derived mesh: real skull, ears, nostrils, lids) stays; what made the residents read as
// mannequins was everything around it, and that is what this module replaces:
//   - proportions: per resident, a smooth rest-space warp of the face by age (children: short lower face, round full
//     cheeks, small jaw and chin; elders: a softer, fuller lower face, a little jowl), sex and build (fuller cheeks with
//     a heavier body) and a seeded per-person draw (face width and length, jaw, cheeks, chin). Eyes and lashes ride
//     rigidly with the warp at the eye's centre (no smeared eyeballs);
//   - brows: shaped hair drawn on the skin in the shader (a tapered brow with strands combed up at the head and along
//     the brow towards the tail, soft feathered edges) instead of the old tube of geometry;
//   - lashes: the kit's lash ring was one black band round the whole eye (the "drawn outline" look). Only the upper
//     edge is lash now; the lower edge becomes the lid's moist pink margin;
//   - eyes: no self-glow (the iris read as lit from inside); a soft shadow cast by the upper lid on the eyeball;
//     a glossy cornea (the scene's sun and sky give the catch-light).
// Everything is per-resident uniforms on the one shared cast program (no texture per person, no new programs) and
// rest-space geometry edits made once at build time (no per-frame work).
import * as THREE from 'three';
import { CAST_EYE_ATLAS } from './cast-eyes.generated.js';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const G = (d, s) => Math.exp(-((d / s) ** 2));

// kit landmarks (rest pose, metres; face towards -z)
export const HEAD_EYE = { x: 0.029, y: 1.667, z: -0.135 };

// ---------------------------------------------------------------------------------------------------------------------
// Per-resident face parameters. `rnd` is a seeded generator (mulberry32); `mass` the body build (0.3 slim .. 1 heavy).
// ---------------------------------------------------------------------------------------------------------------------
export function headLook(lk, female, child, rnd, mass = 0.5) {
  const r = () => rnd() * 2 - 1;
  const elder = lk.senior ? 1 : 0;
  const full = clamp01((mass - 0.3) / 0.7);
  return {
    female, child, elder, beard: lk.beard === 'beard' ? 2 : lk.beard ? 1 : 0,
    // lower face (nose to chin) height: shorter in children, a little shorter in women; per person +-
    lower: child ? 0.2 : (female ? 0.065 : 0.04) + r() * 0.02,
    // the mouth set back (the kit's lips stand out in a muzzle), the groove between the mouth and the cheek filled;
    // nose scaled about its root (children's noses short and small)
    muzzle: child ? 0.0026 : 0.0016 + r() * 0.0004,
    nose: child ? 0.22 : r() * 0.05,
    mouthW: child ? 0.04 : 0,
    // width across the cheeks; jaw width; fullness forward over the cheeks (more with a heavier build)
    width: (child ? 0.055 : 0.03) + full * 0.03 + r() * 0.012,
    jaw: child ? -0.07 : (female ? -0.035 : 0.0) + r() * 0.02 + elder * 0.02,
    cheek: (child ? 0.004 : female ? 0.0022 : 0.0016) + full * 0.0016 + r() * 0.0004,
    chin: child ? -0.0032 : (female ? -0.0008 : 0.0006) + r() * 0.0008,
    jowl: elder * (0.025 + full * 0.02),
    // brows: half-thickness at the head (m), arch height (m), height of the brow line (m), density 0..1
    browTh: (female ? 0.0046 : 0.0058) * (child ? 0.85 : 1) * (1 + r() * 0.1),
    browArch: (female ? 0.0040 : 0.0022) + r() * 0.0005,
    browY: 1.6858 - elder * 0.0012 + (female ? 0.0006 : 0) + r() * 0.0005,
    browDen: (child ? 0.62 : female ? 0.82 : 0.9) - elder * 0.12,
  };
}

// The rest-space warp of the face (FigureMesh.warp field: (x, y, z, i, out) -> moved?). Applied to the skin range after
// the body and the kit face sculpt; `mask` the figure's zone mask (eyes and lashes move rigidly with the eye's centre).
export function headWarp(h, mask) {
  const disp = (x, y, z, out) => {
    const ax = Math.abs(x), sx = x < 0 ? -1 : 1;
    let dx = 0, dy = 0, dz = 0;
    // the face only (front and sides of the face; the back of the skull, which the hair sits on, stays)
    // (a broad blend front to back: a short one sheared the side of the face into a crease; not the ears)
    const face = smooth(0.05, -0.07, z) * smooth(1.512, 1.548, y) * (1 - smooth(-0.095, -0.075, z) * smooth(0.054, 0.068, ax));
    if (face > 0 && y < 1.745) {
      // lower face height: points below the eyes drawn up towards the eye line
      if (y < 1.664) dy += (1.664 - y) * h.lower;
      // width through the cheeks, the jaw narrower or wider below them, a little jowl in elders
      const cw = G(y - 1.628, 0.03) * smooth(0.012, 0.04, ax);
      const jw = G(y - 1.578, 0.016) * smooth(0.02, 0.05, ax);
      dx += ax * (h.width * cw + h.jaw * jw + h.jowl * G(y - 1.588, 0.012) * smooth(0.03, 0.05, ax));
      // cheek pads: round and forward under the cheekbones (no hollow under them)
      dz -= h.cheek * G(ax - 0.042, 0.022) * G(y - 1.62, 0.02);
      // chin forward (men) or back and small (children)
      dz -= h.chin * G(ax, 0.016) * G(y - 1.571, 0.011);
      // mouth set back, the groove beside it filled, the mouth a little narrower
      const mz = smooth(0.05, 0.026, ax) * G(y - 1.606, 0.017);   // (flat across the mouth: corners go back with it)
      dz += h.muzzle * mz;
      dx -= ax * h.mouthW * G(y - 1.608, 0.008) * smooth(0.032, 0.02, ax);
      // nose scaled about its root (the bridge between the eyes)
      const nw = G(ax, 0.017) * smooth(1.6, 1.612, y) * smooth(1.672, 1.655, y) * smooth(-0.13, -0.15, z);
      if (nw > 0 && h.nose) {
        const k = h.nose * nw;
        dx -= ax * k * 0.4; dy += (1.662 - y) * k * 0.55; dz += (-0.142 - z) * k;
      }
      dx *= face; dy *= face; dz *= face;
    }
    out[0] = sx * dx; out[1] = dy; out[2] = dz;
  };
  const d = [0, 0, 0];
  return (x, y, z, i, out) => {
    const o = i * 4;
    const rigid = mask && mask[o] < 128 && (mask[o + 1] > 128 || mask[o + 2] > 128) && y > 1.64 && y < 1.7 && z < -0.1;
    if (rigid) disp(x < 0 ? -HEAD_EYE.x : HEAD_EYE.x, HEAD_EYE.y, HEAD_EYE.z, d);
    else disp(x, y, z, d);
    if (d[0] === 0 && d[1] === 0 && d[2] === 0) { out[0] = x; out[1] = y; out[2] = z; return false; }
    out[0] = x + d[0]; out[1] = y + d[1]; out[2] = z + d[2];
    return true;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Uniforms (one set per resident; the shared program reads them).
//   uHeadMap   maps the built rest position back to the adult head frame (children's heads are scaled about the neck):
//              x: built neck-base y, y: adult neck-base y, z: 1 / head scale, w: z centre of the scale
//   uHeadBrow  x: half-thickness at the brow's head, y: arch, z: brow-line height, w: density
//   uBrowCol   brow hair colour (linear)
// ---------------------------------------------------------------------------------------------------------------------
export function headUniforms(h, browCol, map = null) {
  return {
    uHeadMap: { value: map ? new THREE.Vector4(...map) : new THREE.Vector4(1.533, 1.533, 1, 0) },
    uHeadBrow: { value: new THREE.Vector4(h.browTh, h.browArch, h.browY, h.browDen) },
    uBrowCol: { value: browCol },
    uHeadBeard: { value: new THREE.Vector2(h.beard, h.lower) },
  };
}

// Eyes: one shared atlas of photographed irises (MakeHuman's CC0 eye texture, recoloured by
// scripts/build_dream_cast_eyes.py), five tiles side by side in the kit's eye UV layout. Null where the page cannot
// decode images (tests in node): the caller keeps its own eye maps.
export function loadEyeAtlas() {
  if (typeof document === 'undefined') return null;
  const t = new THREE.TextureLoader().load(CAST_EYE_ATLAS.uri);
  t.name = 'dream-cast-eyes';
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  return t;
}
// The atlas tile for a look's eye colour ('brown' looks get brown or dark brown by the seed): [index, tile count]
export function eyeTile(eye, rnd) {
  const name = (eye || 'brown') === 'brown' && rnd() < 0.5 ? 'darkbrown' : (eye || 'brown');
  const i = CAST_EYE_ATLAS.tiles.indexOf(name);
  return [Math.max(0, i), CAST_EYE_ATLAS.tiles.length];
}

// The brow colour from the hair colour: brows a little darker than the scalp hair; grey hair, greyer brows.
export function browColour(hairCol, grey) {
  const c = hairCol.clone().multiplyScalar(0.6);
  return c.lerp(new THREE.Color(0.16, 0.155, 0.15), Math.min(1, grey) * 0.55);
}

// ---------------------------------------------------------------------------------------------------------------------
// GLSL (fragment, after the cast material's own declarations: vCPos, uDrDetail, cFoot).
// ---------------------------------------------------------------------------------------------------------------------
export const HEAD_GLSL = /* glsl */`
uniform vec4 uHeadMap;
uniform vec4 uHeadBrow;
uniform vec3 uBrowCol;
uniform vec2 uHeadBeard;
float hSm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
// facial hair coverage (the same regions ./cast.js grows the shell over, evaluated per pixel so the edge follows the
// region, not the shell's triangles): 1 moustache, 2 moustache and a short beard
float headBeard(vec3 p) {
  // (the region is drawn in the kit's face; the lower face has since been drawn up towards the eyes: undo that)
  float ax = abs(p.x), y = p.y < 1.664 ? 1.664 - (1.664 - p.y) / (1.0 - uHeadBeard.y) : p.y;
  float lo = 1.6095 - 0.004 * hSm(0.016, 0.034, ax), hi = 1.6205 - 0.0025 * exp(-pow(ax / 0.005, 2.0)) - 0.003 * hSm(0.02, 0.036, ax);
  float must = hSm(0.039, 0.033, ax) * hSm(lo, lo + 0.002, y) * hSm(hi, hi - 0.003, y);
  if (uHeadBeard.x < 1.5) return must * hSm(-0.1, -0.13, p.z);
  float jl = 1.553 + max(0.0, ax - 0.02) * 0.75;
  float gap = 1.0 - hSm(0.024, 0.019, ax) * hSm(1.5955, 1.598, y) * hSm(1.6118, 1.609, y);
  float beard = hSm(jl - 0.004, jl + 0.002, y) * hSm(jl + 0.03, jl + 0.022, y) * hSm(0.074, 0.064, ax) * gap * hSm(-0.07 + ax * 0.2, -0.09 + ax * 0.2, p.z);
  return max(must, beard);
}
// the built rest position in the adult head frame
vec3 headPos() {
  vec3 p = vCPos;
  return vec3(p.x * uHeadMap.z, uHeadMap.y + (p.y - uHeadMap.x) * uHeadMap.z, uHeadMap.w + (p.z - uHeadMap.w) * uHeadMap.z);
}
// brow coverage (0..1) at an adult-frame point; strands combed up at the brow's head, along it towards the tail
float headBrow(vec3 p) {
  float ax = abs(p.x);
  float t = (ax - 0.0112) / 0.0415;
  if (t < -0.2 || t > 1.2 || p.z > -0.08 || abs(p.y - uHeadBrow.z) > 0.016) return 0.0;
  float tc = clamp(t, 0.0, 1.0);
  float arch = uHeadBrow.y;
  float yc = uHeadBrow.z + arch * sin(min(1.0, tc / 0.66) * 1.5708) - arch * 9.0 * pow(max(0.0, tc - 0.66), 2.0);
  // thickest a little in from the head, tapering to a fine tail
  float th = uHeadBrow.x * (1.0 - 0.66 * smoothstep(0.15, 1.0, tc)) * (0.72 + 0.28 * smoothstep(-0.05, 0.16, t));
  float dy = p.y - (yc - th * 0.1);
  float band = smoothstep(th * 1.05, th * 0.2, abs(dy)) * smoothstep(-0.14, 0.06, t) * smoothstep(1.12, 0.86, t);
  if (band <= 0.0) return 0.0;
  // strand direction: ~60 deg up-and-out at the head, ~12 deg along the brow from a third of the way out
  float ang = mix(1.05, 0.2, smoothstep(0.0, 0.36, t)) - dy / max(th, 1e-4) * 0.18;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 q = vec2(ax, p.y);
  vec2 suv = vec2(dot(q, vec2(-dir.y, dir.x)) * 24.0, dot(q, dir) * 1.6);
  vec2 gu = vec2(cFoot * 24.0, 0.0), gv = vec2(0.0, cFoot * 1.6);
  float s1 = textureGrad(uDrDetail, suv, gu, gv).r;
  float s2 = textureGrad(uDrDetail, suv * vec2(0.55, 1.7) + 0.31, gu * 0.55, gv * 1.7).b;
  // strands: thin dark lines with skin between them close up, an even tone further away
  // (hairs: parallel lines across the flow, each one's phase and weight jittered by the detail noise)
  float across = dot(q, vec2(-dir.y, dir.x)) / 0.00042 + (s2 - 0.5) * 5.0;
  float lines = smoothstep(0.35, 0.9, 0.5 + 0.5 * sin(across * 6.2832)) * smoothstep(0.3, 0.55, s1 + (s2 - 0.5) * 0.4);
  float res = 1.0 - smoothstep(0.00025, 0.0007, cFoot);
  float strands = mix(0.78, 0.25 + 0.75 * lines, res);
  // feathered: denser in the body of the brow, sparse at its edges and its head
  float body = smoothstep(0.0, 0.6, band);
  return clamp(uHeadBrow.w * strands * (0.4 + 0.6 * body) * band * 1.5, 0.0, 0.94);
}
`;
