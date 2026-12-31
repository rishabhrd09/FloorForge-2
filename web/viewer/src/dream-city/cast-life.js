// The residents in the weather and in the light: cloth and hair carried by the city's own gusts, clothes that darken in the
// rain, umbrellas, and the finer points of a face near the camera (moist lid rims, a catch-light in the eye, a hairline of
// single strands, black hair that takes the sky). Everything goes through uniforms of the one figure shader: no variant is
// compiled later. The classically dressed figures of Vrindavan have their own shading and are not touched.
import * as THREE from 'three';
import { sampleWindGust } from '../lake-city/physics.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const put = (s, at, add) => { if (!s.includes(at)) throw new Error(`cast-life: shader anchor missing: ${at.slice(0, 60)}`); return s.replace(at, () => add); };

/** uAir: lean of loose cloth in the body's frame (x, z in metres), wetness 0..1, ripple amplitude (metres). */
/** uHairLong: 1 when the lengths hang free of the skin (their ends must not be blended into it). */
export const airUniforms = () => ({ uAir: { value: new THREE.Vector4() }, uHairLong: { value: 0 } });

export function airVertex(src) {
  const sway = '  transformed.z += (cos(cPh) * uSway.y + uSway.z) * cSw;\n';
  let s = put(src, 'uniform vec4 uSway;', 'uniform vec4 uSway;\nuniform vec4 uAir;');
  s = put(s, sway, `${sway}  // the side facing the wind is pressed to the body, the lee side stands off: cloth never blows through the legs
  float cAl = length( uAir.xy );
  float cLee = smoothstep( -0.5, 0.6, dot( normal.xz, uAir.xy / max( cAl, 1e-4 ) ) );
  transformed.xz += uAir.xy * cSw * mix( 0.1, 1.0, cLee );
  transformed.y += cAl * cAl * cSw * 1.3;
  transformed.z -= uSway.z * cSw * 0.8 * smoothstep( 0.2, -0.5, normal.z );
  transformed += normal * sin( position.y * 21.0 + uSway.x * 6.5 + position.x * 13.0 + uSway.w ) * uAir.w * cSw;
`);
  return s;
}

export function airFragment(src) {
  let s = put(src, 'uniform vec2 uFaceFx;', 'uniform vec2 uFaceFx;\nuniform vec4 uAir;\nuniform float uHairLong;\nfloat cSkinK = 0.0;');
  // the lid's rim: a narrow moist shelf against the eye, plain skin below it (it was one pale band all round)
  s = put(s, 'vec3 margin = uBodyBase * uSkinTint * vec3(0.84, 0.6, 0.58);', `float shelf = smoothstep(0.25, 0.7, vCNrm.y);
      vec3 margin = uBodyBase * uSkinTint * mix(vec3(0.72, 0.52, 0.47), vec3(0.46, 0.25, 0.23), shelf);`);
  s = put(s, 'cRough = mix(0.3, 0.76, up);', 'cRough = mix(mix(0.58, 0.2, shelf), 0.76, up);');
  // the photographed socket shadow, on top of the scene's own, read as painted eye shadow
  s = put(s, 'skinL = ps.a; photo = fMask;', `skinL = ps.a; photo = fMask;
          float socket = smoothstep(1.15, 0.35, length(vec2((abs(hp.x) - 0.031) / 0.032, (hp.y - 1.677) / 0.018)));
          face = mix(face, max(face, uBodyBase * vec3(0.80, 0.69, 0.64)), socket * 0.85);`);
  // mouth: these marks belong to the kit's face; the shaped face has its mouth a few millimetres higher
  s = put(s, 'vec3 fp = vec3(abs(vCPos.x), vCPos.y, vCPos.z);', 'vec3 fp = vec3(abs(hp.x), hp.y < 1.664 ? 1.664 - (1.664 - hp.y) / (1.0 - uHeadBeard.y) : hp.y, hp.z);');
  s = put(s, 'body *= 1.0 - (0.34 * mouth + 0.16 * corners) * (1.0 - 0.6 * photo);', 'body *= 1.0 - (0.5 * mouth + 0.2 * corners) * (1.0 - 0.25 * photo);');
  s = put(s, 'cSq((fp.y - 1.6085) / 0.0011)', 'cSq((fp.y - 1.6085) / 0.0017)');
  s = put(s, 'float scalp = smoothstep(1.728, 1.758, hp.y + 0.35 * max(hp.z + 0.03, 0.0)) * smoothstep(-0.11, -0.07, hp.z + (hp.y - 1.75)) * uHeadCards;',
    `float scalp = max(max(smoothstep(1.744, 1.758, hp.y), smoothstep(1.728, 1.758, hp.y + 0.35 * max(hp.z + 0.03, 0.0)) * smoothstep(-0.11, -0.07, hp.z + (hp.y - 1.75))), max(smoothstep(0.012, 0.035, hp.z) * smoothstep(1.615, 1.64, hp.y), smoothstep(-0.034, -0.026, vCPos.y - uHatPlane + 0.141 * (vCPos.z + 0.035)))) * uHeadCards;`);
  // long hair's cards leave a square notch over the forehead: roots painted on the skin round it off into a hairline
  s = put(s, 'cCol = mix(cCol, uHairCol * 0.7, scalp * 0.85);', `float roots = uHairLong * smoothstep(-0.003, 0.004, hp.y - 1.731 + 18.0 * hp.x * hp.x + (textureGrad(uDrDetail, vec2(hp.x * 36.0, hp.y * 5.0), vec2(cFoot * 36.0, 0.0), vec2(0.0, cFoot * 5.0)).r - 0.5) * 0.012) * smoothstep(-0.06, -0.09, hp.z);
      cCol = mix(mix(cCol, uHairCol * 0.75, roots * 0.9), mix(uHairCol * 0.4, mix(uHairCol, uHairGrey.rgb * vec3(1.02, 0.97, 0.9), uHairGrey.a) * 1.1, uHairLong), scalp * 0.96);`);   // (between long locks one looks in on it, unlit: black lines)
  // skin at a grazing angle: a breath of down, not a red neon edge
  s = put(s, 'cSheen = vec3(0.24, 0.10, 0.07);\n      cGlow', 'cSheen = vec3(0.085, 0.062, 0.05); cSkinK = 1.0;\n      cGlow');
  s = put(s, 'vec3 cW = cWrap * vec3( 1.0, 0.56, 0.42 );', 'vec3 cW = cWrap * vec3( 0.74, 0.5, 0.41 );');
  // hair cards: at the hairline the roots start one by one, blended into the skin they grow from; brows likewise (both were
  // dotted by the dither, the hairline a cut edge)
  s = put(s, 'if (cov <= headIgn(gl_FragCoord.xy) || vCPos.y > uHatPlane', `hl = clamp(hl, 0.0, 1.0) * (1.0 - uHairLong);
      // long locks close up behind the temples (occlusion drew every slot between two of them as a black line) and thin out under the jaw
      cov = max(cov, uHairLong * smoothstep(-0.075, -0.05, hq.z) * smoothstep(0.85, 0.65, tip) * smoothstep(0.03, 0.12, facing)) * (1.0 - uHairLong * smoothstep(1.612, 1.58, hq.y + (cs.g - 0.5) * 0.03) * smoothstep(-0.015, -0.035, hq.z));
      // (tip is how high the lock arches over the skin: near zero at both of its ends, where it lies on the skin)
      float rootK = cardK > 0.5 ? 1.0 : mix(1.0, smoothstep(-0.01, 0.06, tip + (cs.g - 0.5) * 0.05), hl * smoothstep(1.762, 1.738, hq.y));   // (not at the parting)
      float lies = cardK > 0.5 ? step(cardK, 1.5) : step(0.5, hl) * step(rootK, 0.985) * step(hq.y, 1.75);      // on the skin: blended, not dithered
      cov *= rootK;
      cardSkin = lies * (1.0 - smoothstep(0.08, 0.7, cov));
      if (cov <= mix(headIgn(gl_FragCoord.xy), 0.09, lies) || vCPos.y > uHatPlane`);
  s = put(s, 'float cardK = 0.0;', 'float cardK = 0.0, cardSkin = 0.0;');
  s = put(s, '    cCol = mix(hair, vCMask, accent);\n', '    hair = mix(hair, uBodyBase * uSkinTint * 0.9, cardSkin);\n    cCol = mix(hair, vCMask, accent);\n');
  s = put(s, '    cHairTint = clamp(hair * 2.2 + 0.05, 0.0, 1.0);', '    cHairTint = clamp(hair * 2.2 + 0.05, 0.0, 1.0); cHair *= 1.0 - cardSkin; cWrap = 0.5 * cardSkin; cDN *= 1.0 - cardSkin;');
  // a lock seen from beneath is lit through like the rest of the hair, not a black speck on the outline
  s = put(s, 'normal = normalize( normal + dv * faceDirection );', 'normal = normalize( normal + dv * faceDirection );\n  if (vCLayer > 1.5 && vCLayer < 2.5) normal *= faceDirection;');
  // facial hair: an uneven growth with skin between the hairs, not a painted bar
  s = put(s, '(b2.g - 0.5) * 0.005 + (b1.g - 0.5) * 0.003', '(b2.g - 0.5) * 0.011 + (b1.g - 0.5) * 0.007');
  // and it has no edge: thick on the chin and lip, along the jaw to the ear and up into the sideburn, thinning all round it
  // to single hairs and stubble
  s = put(s, '// the built rest position in the adult head frame', `float airBeard(vec3 p) {
  float ax = abs(p.x), y = p.y < 1.664 ? 1.664 - (1.664 - p.y) / (1.0 - uHeadBeard.y) : p.y;
  float lo = 1.6088 - 0.004 * hSm(0.016, 0.034, ax), hi = 1.6214 - 0.0025 * exp(-pow(ax / 0.005, 2.0)) - 0.003 * hSm(0.02, 0.036, ax);
  float must = hSm(0.043, 0.027, ax) * hSm(lo - 0.0012, lo + 0.0028, y) * hSm(hi + 0.0015, hi - 0.005, y) * hSm(-0.1, -0.125, p.z);
  if (uHeadBeard.x < 1.5) return must;
  float jl = 1.553 + max(0.0, ax - 0.02) * 0.75, gap = 1.0 - hSm(0.027, 0.016, ax) * hSm(1.5935, 1.599, y) * hSm(1.6125, 1.608, y);
  float jaw = hSm(jl - 0.014, jl + 0.006, y) * hSm(jl + 0.044, jl + 0.01, y) * gap * hSm(-0.05, -0.078, p.z);
  float burn = hSm(0.05, 0.064, ax) * hSm(-0.1, -0.082, p.z) * hSm(-0.06, -0.072, p.z) * hSm(1.58, 1.605, y) * hSm(1.722, 1.7, y);
  return max(must, max(jaw, burn * 0.8));
}
// the built rest position in the adult head frame`);
  s = put(s, 'float reg = headBeard(', 'float reg = airBeard(');
  s = put(s, 'vec2 buv = vec2(vCPos.x * 140.0, vCPos.y * 22.0', 'vec2 buv = vec2((abs(vCPos.x) - vCPos.z * 0.9) * 150.0, vCPos.y * 24.0');
  // hairs as wide as one sees from a step away (the finest melt into a grey wash there), with skin between them
  s = put(s, 'buv * vec2(2.3, 0.6) + 0.41, bgu * 2.3, bgv * 0.6)', 'buv * vec2(0.66, 0.6) + 0.41, bgu * 0.66, bgv * 0.6)');
  s = put(s, 'float bcov = clamp((reg - 0.62) * 2.0 + 0.42 + (b1.b - 0.5) * 1.9 + (b2.b - 0.5) * 1.0, 0.0, 1.0) * smoothstep(0.0, 0.35, reg);',
    'float bs = clamp(0.5 + (b1.b - 0.5) * 1.2 + (b2.b - 0.5) * 2.8, 0.0, 1.0), bcov = smoothstep(0.0, 0.5, reg * 1.2 - 0.74 * (1.0 - bs)) * (0.45 + 0.55 * bs);');
  s = put(s, 'cCol = mix(cCol, bcol, bcov * 0.78);', 'cCol = mix(cCol, bcol * (0.55 + 0.7 * bs), bcov * 0.82);');
  // long hair is one head of hair: streaks run round it across the locks (each lock's own light and dark showed as a block)
  s = put(s, 'hair = hc * (0.5 + 0.62 * cs.g) *', 'hair = hc * mix(0.5 + 0.62 * cs.g, (0.72 + 0.26 * cs.g) * (1.0 + strand * 0.55), uHairLong) *');
  s = put(s, 'cardSd = cs.g;', 'cardSd = mix(cs.g, 0.3 + 0.2 * cs.g + strand * 0.5, uHairLong);');
  s = put(s, 'vec3 hc = mix(uHairCol, uHairGrey.rgb,', 'vec3 hc = mix(uHairCol, uHairGrey.rgb * vec3(1.02, 0.97, 0.9),');
  // the open jacket: its edge is one clean line where dressJacket marked the front, with the lapel's fold beside it
  s = put(s, 'float wR = vCMask.r, wG = vCMask.g, wB = vCMask.b;', `float wR = vCMask.r, wG = vCMask.g, wB = vCMask.b, lapel = 0.0;
    if (wB > 0.012 && wB < 0.06 && wG < 0.02) {
      wR = clamp(0.5 + (abs(vCPos.x) - 0.066 * (vCPos.y - 1.13) / 0.34) / 0.06, 0.0, 1.0);
      float jw = max(fwidth(wR), 0.02);
      lapel = smoothstep(0.5 - jw, 0.5 + jw, wR) * (1.0 - smoothstep(0.5, 0.78, wR)) + smoothstep(0.3, 0.5, wR) * step(wR, 0.5) * 0.7;
      wR = smoothstep(0.5 - jw, 0.5 + jw, wR); wB = 0.0;
    }`);
  s = put(s, 'if (!gl_FrontFacing) cCol *= 0.42;', 'cCol *= 1.0 - 0.32 * lapel;\n    if (!gl_FrontFacing) cCol *= 0.42;');
  // rain: shoulders, crown and hems first; wet cloth is darker and smoother, wet hair darker and glossier, wet skin shines
  s = put(s, '  diffuseColor.rgb = clamp(cCol, vec3(0.03), vec3(0.84));', `  if (uAir.z > 0.001) {
    float open = clamp((0.5 + 0.5 * vCNrm.y) * 0.7 + 0.45 * smoothstep(1.1, 1.5, vCPos.y) + 0.35 * smoothstep(0.4, 0.05, vCPos.y), 0.0, 1.0);
    float wet = smoothstep(0.0, 1.0, uAir.z * 1.7 - (1.0 - open) * 0.7);
    if (cL < 0.5) cRough = mix(cRough, min(cRough, 0.3), wet * cSkinK);
    else if (cL < 1.5 || (cL > 2.5 && cL < 3.5)) { cCol *= 1.0 - 0.4 * wet; cRough = mix(cRough, 0.44, wet * 0.8); cSheen *= 1.0 - 0.9 * wet; }
    else if (cL < 2.5) { cCol *= 1.0 - 0.35 * wet; cRough = mix(cRough, 0.4, wet); cHair *= 1.0 + 0.9 * wet; }
  }
  diffuseColor.rgb = clamp(cCol, vec3(0.03), vec3(0.84));`);
  s = put(s, '#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  // what the shade gives: hair takes a soft band of sky across its strands, an eye the bright spot of it
  vec3 cAmb = reflectedLight.indirectDiffuse / max( diffuseColor.rgb, vec3( 0.03 ) );
  vec3 cUp = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), cV = normalize( vViewPosition );
  if ( cHair > 0.0 ) {
    float cD = dot( cHairT, normalize( cUp * 0.9 + cV ) );
    reflectedLight.indirectSpecular += cAmb * cHair * ( 0.016 + 0.034 * pow( max( 1.0 - cD * cD, 0.0 ), 6.0 ) ) * mix( vec3( 1.0 ), cHairTint, 0.45 );
  }
  if ( vCLayer < 0.5 && vCMask.g > 0.5 ) {
    vec3 cR = reflect( -cV, normal );
    float cSpot = smoothstep( 0.972, 0.99, dot( cR, normalize( cUp * 0.38 + cV * 0.9 - vec3( 0.24, 0.0, 0.0 ) ) ) );
    reflectedLight.indirectSpecular += cAmb * ( cSpot * 2.2 + 0.05 * smoothstep( 0.2, 0.9, dot( cR, cUp ) ) );
  }
}`);
  return s;
}

/**
 * Arms inside sleeves: the skin is drawn in towards the bone where cloth covers it, so a bent elbow does not come through.
 * Bare arms (below the sleeve's own hem) keep their shape.
 */
export function tuckArms(m, skin, cloth, B) {
  const P = m.pos, arm = (i) => { let w = 0; for (let k = 0; k < 4; k++) { const b = m.si[i * 4 + k]; if (b === B.UARM_L || b === B.FARM_L || b === B.UARM_R || b === B.FARM_R) w += m.sw[i * 4 + k]; } return w / 255; };
  let hem = 9;
  for (let i = cloth.v0; i < cloth.v1; i++) if (P[i * 3 + 1] < hem && P[i * 3 + 1] > 0.9 && Math.abs(P[i * 3]) > 0.15 && arm(i) > 0.9) hem = P[i * 3 + 1];
  if (hem > 1.4) return 0;
  // (the limb's middle at each height, over 6 cm: the kit's rings are 3 to 4 cm apart)
  const N = 60, acc = new Float64Array(2 * N * 3), at = (x, y, d = 0) => ((x < 0 ? N : 0) + Math.min(N - 1, Math.max(0, Math.floor((y - 0.9) / 0.01) + d))) * 3;
  for (let i = skin.v0; i < skin.v1; i++) { const x = P[i * 3], y = P[i * 3 + 1]; if (y < 0.9 || y > 1.46 || arm(i) < 0.8) continue; for (let d = -3; d <= 3; d++) { const o = at(x, y, d); acc[o] += x; acc[o + 1] += P[i * 3 + 2]; acc[o + 2]++; } }
  let n = 0;
  for (let i = skin.v0; i < skin.v1; i++) {
    const x = P[i * 3], y = P[i * 3 + 1];
    if (y < 0.9 || y > 1.46) continue;
    const w = smooth(0.5, 0.9, arm(i)) * smooth(hem + 0.004, hem + 0.045, y), o = at(x, y);
    if (w <= 0 || acc[o + 2] < 4) continue;
    const cx = acc[o] / acc[o + 2], cz = acc[o + 1] / acc[o + 2], k = 1 - 0.52 * w;
    P[i * 3] = cx + (x - cx) * k; P[i * 3 + 2] = cz + (P[i * 3 + 2] - cz) * k; n++;
  }
  return n;
}

/**
 * Skin that something lies on is drawn in a little: the scalp under the hair, the shoulders under a sleeve head. Both came
 * through in spots.
 */
export function sinkSkin(m, skin, hair, sleeved) {
  for (let i = skin.v0; i < skin.v1; i++) {
    const x = Math.abs(m.pos[i * 3]), y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
    if (m.mask[i * 4] < 128) continue;       // (eyes and lids)
    const d = (hair ? 0.006 * Math.max(smooth(1.75, 1.765, y), smooth(0.02, 0.04, z) * smooth(1.65, 1.68, y)) : 0) + (sleeved ? 0.011 * smooth(0.1, 0.125, x) * smooth(1.2, 1.24, y) * smooth(1.5, 1.475, y) : 0);
    if (d > 0) for (let c = 0; c < 3; c++) m.pos[i * 3 + c] -= (m.nrm[i * 3 + c] / 127) * d;
  }
}

/**
 * The kit binds a few vertices on the inside of a sleeve to the ribs, and some at the garment's side to the hanging hand:
 * webs of cloth stretched between arm and body, with slits beside them. Each goes back to the part it is sewn to.
 */
export function mendSleeves(m, g, armOf) {
  const near = new Map(), P = m.pos, a = (i) => armOf(i), fix = [];
  for (let t = g.i0; t < g.i1; t += 3) for (let k = 0; k < 3; k++) { const i = m.idx[t + k]; if (P[i * 3 + 1] > 1.27 || P[i * 3 + 1] < 0.88) continue; let s = near.get(i); if (!s) near.set(i, s = new Set()); s.add(m.idx[t + (k + 1) % 3]); s.add(m.idx[t + (k + 2) % 3]); }
  for (const [i, s] of near) {
    const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], w = a(i); let on = 0, off = 0, arm = -1, body = -1;
    for (const j of s) { const q = a(j); if (q > 0.75) { on++; if (q > 0.95 || arm < 0) arm = j; } else if (q < 0.3) { off++; body = j; } }
    if (w < 0.3 && x > 0.14 && y > 1.02 && arm >= 0 && on >= off) fix.push([i, arm]);
    else if (w > 0.3 && x < 0.16 && y < 1.02 && body >= 0) fix.push([i, body]);
  }
  for (const [i, j] of fix) m.copySkin(i, j);
  return fix.length;
}

/**
 * Sleeve heads: the kit's puffed caps, with a crease where the cloth is pressed between body and arm once the arm hangs
 * `inward` metres closer. Smoothed as it will hang, then put back, so the shoulder runs on into the sleeve in one line.
 */
export function smoothCaps(m, g, inward, armOf) {
  const P = m.pos, ids = new Map(), at = new Int32Array(g.v1 - g.v0), w = [], q = [];
  for (let i = g.v0; i < g.v1; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], k = `${Math.round(x * 5000)},${Math.round(y * 5000)},${Math.round(z * 5000)}`;
    let id = ids.get(k);
    if (id === undefined) { ids.set(k, id = w.length); w.push(smooth(1.25, 1.32, y) * smooth(1.53, 1.5, y) * smooth(0.1, 0.138, Math.abs(x)) * smooth(0.3, 0.26, Math.abs(x))); q.push(x - Math.sign(x) * inward * armOf(i), y, z); }
    at[i - g.v0] = id;
  }
  const near = w.map(() => new Set()), sides = new Map();
  for (let t = g.i0; t < g.i1; t += 3) for (let k = 0; k < 3; k++) { const a = at[m.idx[t + k] - g.v0], b = at[m.idx[t + (k + 1) % 3] - g.v0]; if (a !== b) { near[a].add(b); near[b].add(a); const e = a < b ? a * 65536 + b : b * 65536 + a; sides.set(e, (sides.get(e) || 0) + 1); } }
  // (an open edge stays where it is: the next piece of the garment begins there)
  for (const [e, n] of sides) if (n === 1) { const a = Math.floor(e / 65536), b = e % 65536; w[a] = w[b] = 0; }
  const q0 = q.slice();
  for (let it = 0; it < 12; it++) {
    const r = q.slice();
    for (let a = 0; a < w.length; a++) if (w[a] > 0 && near[a].size > 2) for (let c = 0; c < 3; c++) { let s = 0; for (const b of near[a]) s += r[b * 3 + c]; q[a * 3 + c] = r[a * 3 + c] + (s / near[a].size - r[a * 3 + c]) * 0.55 * w[a]; }
  }
  for (let i = g.v0; i < g.v1; i++) { const a = at[i - g.v0]; if (w[a] > 0) for (let c = 0; c < 3; c++) P[i * 3 + c] += q[a * 3 + c] - q0[a * 3 + c]; }
}

/** Vertices on the open edges of a piece (its triangles meet by place, not by index). */
function rimOf(m, g) {
  const P = m.pos, ids = new Map(), at = new Int32Array(g.v1 - g.v0), sides = new Map(), open = new Set(), out = [];
  for (let i = g.v0; i < g.v1; i++) { const k = `${Math.round(P[i * 3] * 5000)},${Math.round(P[i * 3 + 1] * 5000)},${Math.round(P[i * 3 + 2] * 5000)}`; if (!ids.has(k)) ids.set(k, ids.size); at[i - g.v0] = ids.get(k); }
  for (let t = g.i0; t < g.i1; t += 3) for (let k = 0; k < 3; k++) { const a = at[m.idx[t + k] - g.v0], b = at[m.idx[t + (k + 1) % 3] - g.v0], e = a < b ? a * 65536 + b : b * 65536 + a; if (a !== b) sides.set(e, (sides.get(e) || 0) + 1); }
  for (const [e, n] of sides) if (n === 1) { open.add(Math.floor(e / 65536)); open.add(e % 65536); }
  for (let i = g.v0; i < g.v1; i++) if (open.has(at[i - g.v0])) out.push(i);
  return out;
}

/**
 * Edges that must lie under the cloth: the skin ends at the root of the neck, above a wide neckline (one looked past it into
 * the dress), and the kit's sleeve is a tube whose open end came through the smoothed shoulder.
 */
export function tuckRims(m, skin, cloth) {
  const P = m.pos;
  for (const i of rimOf(m, skin)) if (Math.abs(P[i * 3]) < 0.12 && P[i * 3 + 1] > 1.46 && P[i * 3 + 1] < 1.54 && P[i * 3 + 2] > -0.1) P[i * 3 + 1] -= 0.034;
  for (const i of rimOf(m, cloth)) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; if (Math.abs(x) < 0.15 || y < 1.383 || y > 1.41 || z > 0.012) continue; const c = Math.sign(x) * 0.205; P[i * 3] = c + (x - c) * 0.4; P[i * 3 + 1] = y - 0.03; P[i * 3 + 2] = -0.026 + (z + 0.026) * 0.4; }
}

/** The kit hands the arm over to the hand within a centimetre: every turn of the wrist folded the skin there. Over seven, it twists. */
export function softWrists(m, { v0, v1 }, B) {
  for (let i = v0; i < v1; i++) {
    const y = m.pos[i * 3 + 1], x = m.pos[i * 3]; if (y < 0.885 || y > 0.97 || Math.abs(x) < 0.16) continue;
    const fa = x < 0 ? B.FARM_L : B.FARM_R, ha = x < 0 ? B.HAND_L : B.HAND_R; let f = -1, h = -1, e = -1, sum = 0;
    for (let j = i * 4; j < i * 4 + 4; j++) { if (!m.sw[j]) e = j; else if (m.si[j] === fa) { f = j; sum += m.sw[j]; } else if (m.si[j] === ha) { h = j; sum += m.sw[j]; } }
    if (f < 0) { f = e; e = -1; for (let j = i * 4; j < i * 4 + 4; j++) if (!m.sw[j] && j !== f) e = j; } if (h < 0) h = e; if (!sum || f < 0 || h < 0) continue;
    const w = Math.round(sum * smooth(0.965, 0.892, y)); m.si[f] = fa; m.si[h] = ha; m.sw[h] = w; m.sw[f] = sum - w;
  }
}

/**
 * A jacket worn open over a shirt. The kit marks jacket and shirt per vertex, on a mesh too coarse for a collar line: the
 * two ran into each other in a metallic smear. The front is marked instead (the small blue value) and the shader draws the V
 * of the opening on it, a straight line however large the triangles are.
 */
export function dressJacket(m, { v0, v1 }, armOf, B) {
  // its skirt flared out over the hips like a bell, and each half went with its own leg: it hangs straight, from the hips
  for (let i = v0; i < v1; i++) {
    const y = m.pos[i * 3 + 1], k = smooth(1.0, 0.86, y); if (!(k > 0) || m.mask[i * 4] < 128 || armOf(i) > 0.05) continue;
    m.pos[i * 3] *= 1 - 0.07 * k; m.pos[i * 3 + 2] *= 1 - (m.pos[i * 3 + 2] > 0 ? 0.2 : 0.05) * k;
    for (let j = i * 4; j < i * 4 + 4; j++) if ((m.si[j] === B.THIGH_L || m.si[j] === B.THIGH_R) && m.sw[j]) { let h = i * 4; while (h < i * 4 + 4 && m.si[h] !== B.HIPS) h++; if (h < i * 4 + 4) { const w = Math.round(m.sw[j] * 0.55); m.sw[j] -= w; m.sw[h] += w; } }
  }
  for (let i = v0; i < v1; i++) {
    const x = Math.abs(m.pos[i * 3]), y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], o = i * 4;
    if (y < 0.98 || y > 1.515 || z > -0.01 || x > 0.15 || armOf(i) > 0.4 || (m.mask[o + 1] > 127 && y < 1.06)) continue;
    const half = 0.066 * (y - 1.13) / 0.34;
    m.mask[o] = Math.round(255 * Math.min(1, Math.max(0, 0.5 + (x - half) / 0.06))); m.mask[o + 1] = 0; m.mask[o + 2] = 8;
  }
}

/**
 * The air round each resident. One gust is sampled per frame, in turn (the fronts cross the city in tens of seconds);
 * each person's cloth answers it as a damped pendulum, so it swings on after a turn, a stop or a gust.
 */
export class CastAir {
  constructor() { this.turn = 0; this.opt = { rain: 0, windStrength: 1 }; this.rain = 0; }

  begin(R, dt, time, rain, strength) {
    this.rain = rain;
    if (!R.length || !(dt > 0)) return;
    const r = R[this.turn = (this.turn + 1) % R.length];
    this.opt.rain = rain; this.opt.windStrength = Number.isFinite(strength) ? strength : 1;
    const g = sampleWindGust(r.x, -r.y, time, this.opt), a = r.air || (r.air = this.make());
    a.gust = g.gust; a.dx = g.dirX; a.dz = g.dirZ;
  }

  make() { return { gust: 0.14, dx: 0.84, dz: 0.54, g: 0.14, x: 0, z: 0, vx: 0, vz: 0, wet: 0, umb: 0, right: true, px: NaN, py: 0, ux: 0, uz: 0 }; }

  /** `inside` shelters from wind and rain; res.v is the walking speed. */
  step(res, dt, inside) {
    const a = res.air || (res.air = this.make()), rain = this.rain;
    if (!(dt > 0)) return a;
    a.g += (a.gust * (inside ? 0.25 : 1) - a.g) * (1 - Math.exp(-dt * 1.6));
    // the body's own motion through the air, from where it really went
    if (Number.isFinite(a.px) && Math.abs(res.x - a.px) + Math.abs(res.y - a.py) < 1) { const k = 1 - Math.exp(-dt * 6); a.ux += ((res.x - a.px) / dt - a.ux) * k; a.uz += (-(res.y - a.py) / dt - a.uz) * k; } else a.ux = a.uz = 0;
    a.px = res.x; a.py = res.y;
    const lean = Math.min(0.1, 0.004 + 0.055 * a.g), wx = a.dx * lean - a.ux * 0.012, wz = a.dz * lean - a.uz * 0.012;
    const c = Math.cos(res.yaw), s = Math.sin(res.yaw), tx = wx * c - wz * s, tz = wx * s + wz * c;
    const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) { a.vx += ((tx - a.x) * 30 - a.vx * 3.6) * h; a.vz += ((tz - a.z) * 30 - a.vz * 3.6) * h; a.x += a.vx * h; a.z += a.vz * h; }
    const l = Math.hypot(a.x, a.z); if (l > 0.12) { a.x *= 0.12 / l; a.z *= 0.12 / l; }
    // rain soaks in over some twenty seconds and dries over a minute or two; an umbrella keeps nearly all of it off
    const goal = inside ? 0 : rain * (1 - 0.88 * a.umb);
    a.wet += (goal - a.wet) * (1 - Math.exp(-dt * (goal > a.wet ? 0.09 : 0.018)));
    res.u.uAir.value.set(a.x, a.z, a.wet, Math.min(0.006, 0.0008 + 0.0042 * a.g));
    return a;
  }
}
