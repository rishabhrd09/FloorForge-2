// Silk, zari and the sheer odhani: what Shri Radha and Kishor Krishna wear. Two variants of the figures' own shader
// (./cast.js with ./vrindavan-heads.js), so the skin, eyes and hair on them stay exactly everyone else's:
//   - silkFragment: woven butis on the blouse and the dhoti, a lehenga whose border is woven from its hem upwards
//     (piping, a band of enamelled flowers, a row of arches), shot silk that turns colour at a glancing angle;
//   - veilFragment: a gauze one looks through, denser where it folds and where it is seen edge-on, with a scalloped
//     border of gold and small flowers scattered over it.
// Everything is drawn from the cloth's own metres and fades to its mean where a motif would be smaller than a pixel.
import * as THREE from 'three';

const PARS = /* glsl */`
uniform vec3 uMeena;
uniform vec4 uSilk;      // gores round the skirt, height of the skirt (m), pitch of the butis (m), how much of them shows
float skFill(float d) { float w = max(cFoot * 1.3, 0.00025); return clamp(0.5 - d / w, 0.0, 1.0); }
float skLine(float d, float h) { return skFill(abs(d) - h); }
float skSeen(float size) { return 1.0 - smoothstep(size * 0.28, size * 0.75, cFoot); }
// signed distances in metres, r: the motif's radius
float skFlower(vec2 p, float r, float n) { float a = atan(p.y, p.x); return length(p) - r * (0.68 + 0.32 * abs(cos(a * n * 0.5))); }
float skLeaf(vec2 p, float r) { p.x = abs(p.x) + r * 0.62; return length(p) - r * 1.18; }
vec2 skTurn(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
/** A sprig: a flower on its stem between two leaves. x: gold, y: enamel. */
vec2 skSprig(vec2 p, float r) {
  float f = skFlower(p - vec2(0.0, r * 0.55), r * 0.62, 5.0), l = min(skLeaf(skTurn(p - vec2(r * 0.42, -r * 0.42), -0.75), r * 0.46), skLeaf(skTurn(p - vec2(-r * 0.42, -r * 0.42), 0.75), r * 0.46));
  float stem = max(abs(p.x) - r * 0.05, abs(p.y + r * 0.35) - r * 0.55);
  return vec2(max(skFill(f), max(skFill(l), skFill(stem))), skFill(length(p - vec2(0.0, r * 0.55)) - r * 0.2));
}
`;

const SILK = /* glsl */`
    if (uSilk.w > 0.0 && wW < 0.5) {
      float g = 0.0, e = 0.0;      // gold thread, enamel (meena) thread
      float rough = length(vCPos.xz + vec2(0.0, 0.01));
      if (vCUv.y > 0.002) {
        // ---- the lehenga: h metres above its hem, so many cells round it
        float h = (1.0 - vCUv.y) * uSilk.y, cw = 6.2831853 * rough / uSilk.x, cx = vCUv.x * uSilk.x;
        float row = floor((h - 0.165) / 0.074), k = min(1.0, cw / 0.05);
        vec2 q = vec2((fract(cx + 0.5 * mod(row, 2.0)) - 0.5) * cw, (fract((h - 0.165) / 0.074) - 0.5) * 0.074);
        vec2 b = skSprig(q, 0.0165 * k) * smoothstep(0.15, 0.17, h) * skSeen(0.014 * k);
        g = b.x; e = b.y;
        vec2 q2 = vec2((fract(cx + 0.5 + 0.5 * mod(row, 2.0)) - 0.5) * cw, q.y);
        g = max(g, skFill(length(q2) - 0.0022 * k) * smoothstep(0.15, 0.17, h) * skSeen(0.004));
        // a fine gold seam down every fourth gore
        float seam = (fract(cx / 4.0 + 0.5) - 0.5) * 4.0 * cw;
        g = max(g, skLine(seam, 0.0011) * skSeen(0.003) * 0.8);
        // the border, from the hem upwards
        float c2 = cw * 0.5, bx = (fract(cx * 2.0) - 0.5) * c2, bx2 = (fract(cx * 2.0 + 0.5) - 0.5) * c2;
        if (h < 0.168) {
          float band = smoothstep(0.0, 1.0, skFill(h - 0.088)) * skFill(0.010 - h);
          float fl = skFill(skFlower(vec2(bx, h - 0.049), 0.0185, 6.0)), ey = skFill(length(vec2(bx, h - 0.049)) - 0.0056);
          float vine = skLine(h - 0.049 - 0.021 * sin(cx * 2.0 * 6.2831853), 0.0013) * (1.0 - fl);
          float bud = skFill(skLeaf(skTurn(vec2(bx2, h - 0.049), 0.0), 0.0105));
          float s = skSeen(0.012);
          e = max(e * (1.0 - band), band * mix(0.36, max(max(fl - ey, bud), vine), s));
          g = max(g * (1.0 - band), band);
          e = max(e, max(skFill(h - 0.0085) * 1.0, skLine(h - 0.0935, 0.0024)));
          g = max(g, skLine(h - 0.0995, 0.0016));
          // arches standing on it, a pearl in each and one above
          float ar = abs(length(vec2(bx, max(0.0, h - 0.104))) - c2 * 0.43) - 0.0016;
          g = max(g, skFill(max(ar, 0.101 - h)) * skSeen(0.004));
          g = max(g, max(skFill(length(vec2(bx, h - 0.1115)) - 0.0042), skFill(length(vec2(bx, h - 0.104 - c2 * 0.43 - 0.0085)) - 0.0026)) * skSeen(0.005));
        }
      } else if (wB < 0.5) {
        // ---- blouse, dhoti, stole: small sprigs in quincunx, measured round the limb they lie on
        float ax = abs(vCPos.x), sx = sign(vCPos.x); vec2 c = vec2(0.0, -0.01); float R = 0.15;
        if (wR > 0.5 && vCPos.y < 0.86) { c = vec2(sx * 0.1, 0.0); R = 0.095; } else if (wG > 0.5 && ax > 0.168) { c = vec2(sx * 0.205, -0.012); R = 0.05; }
        float s = atan(vCPos.x - c.x, -(vCPos.z - c.y)) * R, pt = uSilk.z, ry = vCPos.y / (pt * 0.8), rw = floor(ry);
        vec2 q = vec2((fract(s / pt + 0.5 * mod(rw, 2.0)) - 0.5) * pt, (fract(ry) - 0.5) * pt * 0.8);
        vec2 b = skSprig(q, pt * 0.24) * skSeen(pt * 0.22);
        g = b.x * uSilk.w; e = b.y * uSilk.w * 0.8;
      }
      else if (vCPos.y < 0.3) {      // the dhoti's border: enamelled flowers on gold
        float sx = sign(vCPos.x), s = atan(vCPos.x - sx * 0.1, -vCPos.z) * 0.1, pt = 0.026; vec2 q = vec2((fract(s / pt) - 0.5) * pt, (fract((vCPos.y - 0.004) / 0.021) - 0.5) * 0.021);
        e = mix(0.45, skFill(skFlower(q, 0.0082, 6.0)), skSeen(0.007));
      }
      vec3 V = normalize(vViewPosition), N0 = normalize(vNormal);
      float gl = pow(max(0.0, 1.0 - abs(dot(V, N0))), 2.2);
      cCol = mix(cCol, cCol * 0.72 + uMeena * 0.34, 0.34 * gl);      // (shot silk: the weft shows at a glancing angle)
      float thread = 0.9 + 0.2 * sin(vCPos.y * 2600.0) * skSeen(0.0016);
      cCol = mix(cCol, uZari * thread, clamp(g, 0.0, 1.0) * 0.94);
      cCol = mix(cCol, uMeena, clamp(e, 0.0, 1.0) * 0.9);
      if (!gl_FrontFacing) cCol *= 0.6;
      float gm = clamp(g - e, 0.0, 1.0);
      zm = max(zm, gm * 0.62); cRough = mix(cRough, 0.36, gm);
    }`;

const VEIL = /* glsl */`
  float vAlpha = 1.0;
  {
    float d = vCUv.x * 0.42, al = vCUv.y * 4.0;                      // metres from the nearest edge, and along it
    vec2 st = vCMask.rg * 1.7;                                        // metres over the cloth
    float per = 0.030, lobe = 0.0062 * (1.0 - abs(sin(3.14159265 * al / per)));
    float inside = skFill(lobe - d);
    float px = (fract(al / per) - 0.5) * per;
    float gold = skFill(d - 0.0165) * inside, hole = skFill(length(vec2(px, d - 0.0088)) - 0.0034) * skSeen(0.005);
    float enam = skFill(length(vec2(px, d - 0.0088)) - 0.0024) * skSeen(0.004);
    gold = max(gold, skLine(d - 0.0205, 0.0011)); gold = max(gold, skFill(length(vec2(px, d - 0.0252)) - 0.0021) * skSeen(0.004));
    // small flowers scattered over the gauze, sequins between them
    float pt = 0.066, rw = floor(st.y / pt); vec2 q = vec2((fract(st.x / pt + 0.5 * mod(rw, 2.0)) - 0.5) * pt, (fract(st.y / pt) - 0.5) * pt), q2 = vec2((fract(st.x / pt + 0.5 + 0.5 * mod(rw, 2.0)) - 0.5) * pt, q.y);
    float field = smoothstep(0.03, 0.045, d), fl = skFill(skFlower(q, 0.0074, 5.0)) * field * skSeen(0.007), ey = skFill(length(q) - 0.0022) * field * skSeen(0.004), sq = skFill(length(q2) - 0.0017) * field * skSeen(0.003);
    vec3 V = normalize(vViewPosition), N0 = normalize(vNormal);
    float edge = pow(max(0.0, 1.0 - abs(dot(V, N0))), 1.6);
    float weave = 0.5 + 0.5 * sin(st.x * 5200.0) * sin(st.y * 5200.0) * skSeen(0.0009);
    vec3 body = uAccent * (0.92 + 0.16 * weave);
    cCol = mix(body, uZari, max(gold, sq)); cCol = mix(cCol, uMeena, max(enam, hole * 0.4)); cCol = mix(cCol, mix(uZari, uAccent * 1.15, 0.25), fl); cCol = mix(cCol, uMeena, ey);
    float solid = max(max(gold, fl), max(ey, sq));
    vAlpha = mix(clamp(uSilk.w * (0.72 + 0.28 * weave) + 0.34 * edge + 0.26 * vCMask.b, 0.0, 0.92), 0.96, solid) * inside;
    cMetal = solid * (1.0 - max(enam, ey)) * 0.62; cRough = mix(0.5, 0.36, solid); cWrap = 0.85 * (1.0 - solid);
    cSheen = mix(uAccent, vec3(1.0, 0.92, 0.84), 0.5) * 0.7 * (1.0 - solid);
    cGlow = uAccent * 0.05 * (1.0 - solid);      // (the light that comes through it)
    cDN = vec3(0.0);
  }`;

const put = (s, at, add) => { if (!s.includes(at)) throw new Error(`silk: shader anchor missing: ${at.slice(0, 60)}`); return s.replace(at, add); };
/** The figures' shader with woven silk. `base` is the sculpted heads' own transform. */
export const silkFragment = (base) => (src) => {
  let s = put(base(src), 'float cClothDetail(float foldAmt) {', `${PARS}float cClothDetail(float foldAmt) {`);
  s = put(s, '    float zm = clamp(wB * uCloth.z, 0.0, 0.72);', `    float zm = clamp(wB * uCloth.z, 0.0, 0.72);${SILK}`);
  return s;
};
/** The same shader as gauze: every fragment of the mesh is veil. */
export const veilFragment = (base) => (src) => {
  let s = put(base(src), 'float cClothDetail(float foldAmt) {', `${PARS}float cClothDetail(float foldAmt) {`);
  s = put(s, '  diffuseColor.rgb = clamp(cCol, vec3(0.03), vec3(0.84));', `${VEIL}\n  diffuseColor.rgb = clamp(cCol, vec3(0.03), vec3(0.84)); diffuseColor.a = vAlpha; if (vAlpha < 0.004) discard;`);
  return s;
};

/** What the two variants read: the enamel's colour and the scale of the weave. */
export const silkUniforms = ({ meena = '#c2355a', gores = 28, length = 1.02, pitch = 0.05, show = 1 } = {}) => ({ uMeena: { value: new THREE.Color(meena) }, uSilk: { value: new THREE.Vector4(gores, length, pitch, show) } });

/** Turns a cast material into gauze: seen through, lit from both sides, drawn after the world behind it. */
export function asGauze(mat) {
  mat.transparent = true; mat.depthWrite = false; mat.side = THREE.DoubleSide; mat.customProgramCacheKey = () => 'vrindavan-veil-v1';
  return mat;
}
export function asSilk(mat) { mat.customProgramCacheKey = () => 'vrindavan-silk-v1'; return mat; }
