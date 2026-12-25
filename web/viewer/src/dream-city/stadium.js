// Dream Lake City — Himshikhar Cricket Ground (spec: dream.stadium; see ./index.js for the module contract).
//
// An open hill-country ground in the snow-field north of the Sakura tramway: a level oval cut into the foot of the
// northern slope (the hillside becomes the grass bank), opening south over the tram, the city and Lago Sereno to the
// snow peaks. Basin Reserve cues (white picket fence, mown grass embankment, gabled heritage pavilion with verandah,
// balcony and clock, manual scoreboard on the bank, rim trees) meet HPCA Dharamshala cues (snow range behind, open
// tiered stands with bright seats under pitched red hill roofs, four slim floodlight masts, plain pennants).
// No players, spectators, umpires or game: architecture, turf and fixed equipment only. Gables, pitched roofs and
// straight lintels only.
//
// Turf: one draw. A procedural shader on a flat ellipse disc (+ the grass embankment ring) gives cross-cut mown stripes
// whose light/dark sense follows the viewing direction (blades leaning away read light), clump and grain noise, the
// pitch square of seven strips with the straw-coloured rolled match strip and bowlers' foot-marks, the creases (stump
// lines 20.12 m apart, popping 1.22 m in front, return creases 1.32 m either side) and the dashed 30-yard circle, all
// antialiased with screen-space derivatives (no texture, no decal z-fighting).
//
// Budget: massing that reads from afar (pavilion walls and roofs, stand tiers and roofs, scoreboard, sight-screen
// boards, mast poles) is folded into the districts' / villas' own static draws (whitewash, limestone, teak, clay tile),
// so it costs no draw call. Everything else lives in one detail group shown only within ~140 m of the ground (with
// hysteresis); hidden, its geometry, instance buffers and sign texture go back to the driver at once.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Frame2D, addBeam, addCyl, addRotBox, buildBucketGeo, faceNormal, makeBucket, s2t } from '../lake-city/geo.js';
import { calibratedRgb, chainCompile, getNeutralTex, patchWindCloth } from '../lake-city/pbr.js';
import { mulberry32 } from '../util.js';
import { matchBatch, swayMaterial } from './botanical.js';
import { buildDreamSpecies } from './veg-species.js';

const cr = (h, k = 1) => calibratedRgb(h, k);
const C = {
  white: cr('#f4f1ea'), whiteShade: cr('#e3ddd1'), cream: cr('#efe6d2'), stone: cr('#d9cfbd'), stoneDark: cr('#a69a86'), concrete: cr('#c9c4ba'),
  tile: cr('#b0472f'), tileDark: cr('#8c3523'), teak: cr('#9b6940'), teakDark: cr('#5e3d24'), green: cr('#2f4a3a'), greenDeep: cr('#1f3328'),
  iron: cr('#2b2e30'), steel: cr('#9aa1a5'), galv: cr('#b9bec0'), glass: cr('#2b3a42'), ash: cr('#e6d3ad'), ashDark: cr('#c9ad7e'),
  turf: cr('#4a8230'), bank: cr('#5a8f3a'), mat: cr('#3f7d3c'), tarp: cr('#e9ecef'), tarpBlue: cr('#2e5f8a'), roller: cr('#2f5a3c'),
  bark: cr('#4a3a2c'), deodar: cr('#2f4d3b'), deodarDark: cr('#223a2e'), oak: cr('#4c6e2f'), oakLight: cr('#62843a'), brass: cr('#c49a3e'),
  rope: cr('#f0ece2'), wedge: cr('#f6f5f1'), wedgeShade: cr('#e6e4de'), net: cr('#26292b'),
  lamp: [1.0, 0.96, 0.86], win: [1.0, 0.74, 0.42],
};
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const DETAIL_NEAR = 118, DETAIL_FAR = 132;   // detail shown inside NEAR, hidden beyond FAR (metres from the ground)
const DEG = Math.PI / 180;
const UP = [0, 0, 1];

// ---- small geometry helpers (plan coordinates in, scene coordinates into the bucket) --------------------------------
const pushV = (out, p, n, c, u = 0, v = 0) => {
  out.pos.push(p[0], p[2], -p[1]); out.nor.push(n[0], n[2], -n[1]); out.uv.push(u, v); out.col.push(c[0], c[1], c[2]);
};
/** Quad a-b-c-d, wound so its normal points along `hint` (plan vector) when given. */
function quad(out, a, b, c, d, col, hint = null, uv = null) {
  let n = faceNormal(a, b, c);
  let t = uv || [[0, 0], [1, 0], [1, 1], [0, 1]];
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { [b, d] = [d, b]; n = [-n[0], -n[1], -n[2]]; t = [t[0], t[3], t[2], t[1]]; }
  pushV(out, a, n, col, t[0][0], t[0][1]); pushV(out, b, n, col, t[1][0], t[1][1]); pushV(out, c, n, col, t[2][0], t[2][1]);
  pushV(out, a, n, col, t[0][0], t[0][1]); pushV(out, c, n, col, t[2][0], t[2][1]); pushV(out, d, n, col, t[3][0], t[3][1]);
}
function tri(out, a, b, c, col, hint = null) {
  let n = faceNormal(a, b, c);
  if (hint && n[0] * hint[0] + n[1] * hint[1] + n[2] * hint[2] < 0) { [b, c] = [c, b]; n = [-n[0], -n[1], -n[2]]; }
  pushV(out, a, n, col); pushV(out, b, n, col); pushV(out, c, n, col);
}
// rotated box between z0 and z1 (plan centre, half sizes along the yaw frame)
const box = (out, x, y, z0, z1, hx, hy, yaw, col) => addRotBox(out, x, y, (z0 + z1) / 2, hx * 2, hy * 2, z1 - z0, yaw, col);
// round tube along plan points
function tube(out, pts, radius, sides, col) {
  const rings = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
    const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
    const up = Math.abs(tz) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    let bx = ty * up[2] - tz * up[1], by = tz * up[0] - tx * up[2], bz = tx * up[1] - ty * up[0];
    const bl = Math.hypot(bx, by, bz) || 1; bx /= bl; by /= bl; bz /= bl;
    const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
    const ring = [];
    for (let k = 0; k < sides; k++) {
      const ang = (k / sides) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const d = [bx * ca + nx * sa, by * ca + ny * sa, bz * ca + nz * sa];
      ring.push([[pts[i][0] + d[0] * radius, pts[i][1] + d[1] * radius, pts[i][2] + d[2] * radius], d]);
    }
    rings.push(ring);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = rings[i][k], b = rings[i][(k + 1) % sides], d = rings[i + 1][(k + 1) % sides], e = rings[i + 1][k];
      pushV(out, a[0], a[1], col); pushV(out, b[0], b[1], col); pushV(out, d[0], d[1], col);
      pushV(out, a[0], a[1], col); pushV(out, d[0], d[1], col); pushV(out, e[0], e[1], col);
    }
  }
}

// ---- sign atlas: the name board (top band) and the manual scoreboard face (below) -------------------------------------
const ATLAS_W = 512, ATLAS_H = 384, NAME_H = 80;
function makeSignAtlas(name) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = ATLAS_W; cv.height = ATLAS_H;
  const g = cv.getContext('2d');
  if (!g) return null;
  // name board: cream lettering on heritage green, a fine brass rule
  g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, ATLAS_W, NAME_H);
  g.strokeStyle = '#c9a24a'; g.lineWidth = 3; g.strokeRect(6, 6, ATLAS_W - 12, NAME_H - 12);
  g.fillStyle = '#f3ecd8'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 34px Georgia, "Times New Roman", serif';
  g.fillText(String(name || 'Cricket Ground').toUpperCase(), ATLAS_W / 2, NAME_H / 2 + 2, ATLAS_W - 40);
  // scoreboard face: painted timber, white sign-writing, empty black number plates (no game is being played)
  const y0 = NAME_H;
  g.fillStyle = '#20382b'; g.fillRect(0, y0, ATLAS_W, ATLAS_H - y0);
  g.strokeStyle = '#efe8d4'; g.lineWidth = 4; g.strokeRect(8, y0 + 8, ATLAS_W - 16, ATLAS_H - y0 - 16);
  g.fillStyle = '#efe8d4';
  g.font = 'bold 30px Georgia, "Times New Roman", serif';
  g.fillText('HIMSHIKHAR', ATLAS_W / 2, y0 + 36);
  g.font = 'bold 20px Georgia, "Times New Roman", serif';
  const rows = [['TOTAL', 3], ['WICKETS', 2], ['OVERS', 3]];
  rows.forEach(([label, plates], i) => {
    const yy = y0 + 92 + i * 62;
    g.textAlign = 'left'; g.fillStyle = '#efe8d4';
    g.fillText(label, 40, yy);
    for (let k = 0; k < plates; k++) {
      g.fillStyle = '#0d1712'; g.fillRect(250 + k * 66, yy - 24, 56, 48);
      g.strokeStyle = '#3e5a49'; g.lineWidth = 2; g.strokeRect(250 + k * 66, yy - 24, 56, 48);
    }
  });
  g.textAlign = 'center'; g.fillStyle = '#efe8d4'; g.font = 'italic 16px Georgia, "Times New Roman", serif';
  g.fillText('BATTER      BOWLER      LAST WKT', ATLAS_W / 2, ATLAS_H - 34);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---- turf shader (chained onto a plain vertex-colour PBR material, so CSM / winter patches compose) ---------------------
const TURF_GLSL = /* glsl */`
uniform vec2 uTurfC;
uniform vec4 uTurfP;      // stump half-gap, popping offset, pitch half-width, strip count
uniform vec4 uTurfQ;      // square half-length, 30-yard radius, stripe width, return-crease back length
uniform vec4 uTurfE;      // fence semi-axes, rope semi-axes
uniform vec4 uMastA;
uniform vec4 uMastB;
uniform float uFlood;
uniform float uTurfSnow;
varying vec3 vTurfW;
varying vec2 vTurfF;
float tHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(tHash(i), tHash(i + vec2(1.0, 0.0)), u.x), mix(tHash(i + vec2(0.0, 1.0)), tHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// antialiased square wave in [-1, 1] (period 1)
float tSquare(float x, float aa) { return clamp((abs(fract(x) - 0.5) - 0.25) / max(aa * 2.0, 1e-4), -1.0, 1.0); }
// antialiased line of half-width w at distance d
float tLine(float d, float w) { float aa = max(fwidth(d), 0.002); return 1.0 - smoothstep(w - aa, w + aa, d); }
`;
function makeTurfMaterial(st, shared) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.55 });
  m.name = 'dream-stadium-turf';
  const p = st.pitch || {};
  const [cx, cy] = st.center;
  const uTurfC = { value: new THREE.Vector2(cx, cy) };
  const uTurfP = { value: new THREE.Vector4((p.length ?? 20.12) / 2, p.popping ?? 1.22, (p.width ?? 3.05) / 2, p.strips ?? 7) };
  const uTurfQ = { value: new THREE.Vector4((p.squareLength ?? 30) / 2, st.innerCircle?.radius ?? 27.43, st.mowing?.stripe ?? 6.4, p.returnBack ?? 2.44) };
  // floodlight pools: each mast throws a broad soft pool onto the far half of the ground (centre-relative plan metres)
  const ms = (st.masts || []).slice(0, 4).map((k) => [k.pos[0] - cx, k.pos[1] - cy]);
  while (ms.length < 4) ms.push([0, 0]);
  const uMastA = { value: new THREE.Vector4(ms[0][0], ms[0][1], ms[1][0], ms[1][1]) };
  const uMastB = { value: new THREE.Vector4(ms[2][0], ms[2][1], ms[3][0], ms[3][1]) };
  const uFlood = { value: 0 };
  const bd = st.boundary || {}, fo = bd.fenceOffset ?? 3.3;
  const uTurfE = { value: new THREE.Vector4((bd.rx ?? 64) + fo, (bd.ry ?? 48) + fo, bd.rx ?? 64, bd.ry ?? 48) };
  const uTurfSnow = shared?.uCitySnow || { value: 0 };
  m.userData.turfUniforms = { uFlood };
  // the turf draws its own winter powder (bank only): opt out of the city-wide snow-roof patch so the playing oval stays green
  m.userData.__vlcSnowRoofPatched = true;
  chainCompile(m, 'dream-stadium-turf-v2', (shader) => {
    Object.assign(shader.uniforms, { uTurfC, uTurfP, uTurfQ, uTurfE, uMastA, uMastB, uFlood, uTurfSnow });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTurfW;\nvarying vec2 vTurfF;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTurfW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vTurfF = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${TURF_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  float tRough = 0.0;
  float tPool = 0.0;
  {
    vec2 tp = vec2(vTurfW.x, -vTurfW.z) - uTurfC;
    vec2 fw = fwidth(tp);
    float mpp = max(fw.x, fw.y);                                   // metres per pixel
    float near1 = clamp(1.0 - mpp * 1.4, 0.0, 1.0);                // clump scale (decimetres) resolves
    float near2 = clamp(1.0 - mpp * 22.0, 0.0, 1.0);               // blade scale (centimetres) resolves
    float n1 = tNoise(tp * 0.07 + 3.1), n2 = tNoise(tp * 0.53 - 7.7), n3 = tNoise(tp * 5.3 + 1.7);
    // living turf: blue-green clumps, yellow-green tips, darker thatch in the gaps
    vec3 col = diffuseColor.rgb * (0.9 + 0.18 * n1);
    col = mix(col * vec3(0.86, 0.96, 0.92), col * vec3(1.1, 1.08, 0.78), smoothstep(0.25, 0.8, n2));
    col *= mix(1.0, 0.84 + 0.3 * n3, near1 * 0.75);
    if (near2 > 0.0) {
      // individual blades: streaks along the mowing line, a few pale tips, dark gaps between them
      float bl = tNoise(vec2(tp.x * 14.0, tp.y * 52.0)) * 0.6 + tNoise(vec2(tp.x * 31.0 + 4.0, tp.y * 97.0)) * 0.4;
      float tipK = smoothstep(0.78, 0.95, tNoise(tp * 63.0 + 9.0));
      col *= mix(1.0, 0.72 + 0.5 * bl, near2 * 0.8);
      col = mix(col, col * vec3(1.22, 1.2, 0.78), tipK * near2 * 0.45);
    }
    float mow = vTurfF.x;
    float ax = abs(tp.x), ay = abs(tp.y);
    if (mow < 0.5) {
      // embankment: longer, patchier grass with a hint of straw and clover
      float dry = smoothstep(0.55, 0.85, tNoise(tp * 0.19 + 11.0));
      col = mix(col, col * vec3(1.18, 1.08, 0.72), dry * 0.45);
      col *= 0.94 + 0.12 * tNoise(tp * 1.7 + 2.0);
      tRough = 0.06;
    } else {
      vec3 vd3 = normalize(vTurfW - cameraPosition);
      vec2 vd = normalize(vec2(vd3.x, -vd3.z) + vec2(1e-5));
      float W = uTurfQ.z;
      float sA = tSquare(tp.x / (2.0 * W), fw.x / (2.0 * W));
      float sB = tSquare(tp.y / (2.0 * W), fw.y / (2.0 * W));
      float graze = clamp(1.0 - abs(vd3.y) * 1.15, 0.0, 1.0);
      // straight stripes mown up and down the line of the pitch (bands across y, blades leaning +/-x) with a faint
      // cross-cut; blades leaning away from the eye read light, so the sense of the stripes follows the camera and
      // the contrast grows towards grazing views
      float lean = 0.85 * sB * vd.x + 0.24 * sA * vd.y;
      col *= 1.0 + (0.075 + 0.17 * graze) * lean + 0.05 * sB;
      col = mix(col, col * vec3(0.94, 1.02, 1.04), max(lean, 0.0) * graze * 0.35);   // light stripes catch the sky
      tRough = -0.1 * lean * graze;
      // wear: bowlers' run-ups and the keeper's patch behind each set of stumps, a paler square margin
      float runW = (1.0 - smoothstep(0.55, 1.35, ay + (n2 - 0.5) * 0.5)) * smoothstep(uTurfP.x + 2.4, uTurfP.x + 3.4, ax) * (1.0 - smoothstep(uTurfP.x + 13.0, uTurfP.x + 21.0, ax + (n1 - 0.5) * 4.0));
      float kx = (ax - uTurfP.x - 4.6) / 1.6, ky = ay / 1.3;
      float keep = exp(-(kx * kx) - (ky * ky));
      float wear = clamp(runW * (0.55 + 0.45 * n3) + keep * 0.6, 0.0, 1.0) * (0.65 + 0.35 * n2);
      col = mix(col, col * vec3(1.22, 1.06, 0.62) * 0.92, wear * 0.55);
      tRough += wear * 0.05;
      float sqH = uTurfP.w * uTurfP.z;                             // half-width of the square (7 strips)
      float inSq = (1.0 - smoothstep(uTurfQ.x - 0.2, uTurfQ.x + 0.2, ax)) * (1.0 - smoothstep(sqH - 0.15, sqH + 0.15, ay));
      float sqHalo = (1.0 - smoothstep(uTurfQ.x, uTurfQ.x + 3.0, ax)) * (1.0 - smoothstep(sqH, sqH + 2.5, ay));
      col *= 1.0 + 0.04 * sqHalo;
      if (inSq > 0.0) {
        // the square is cut closer: paler, finer, faint strip-by-strip tone and fine edges between the strips
        float sy = (tp.y + sqH) / (2.0 * uTurfP.z);
        float k = floor(sy);
        float tone = 0.93 + 0.08 * tHash(vec2(k, 3.0));
        vec3 sq = col * vec3(1.1, 1.12, 0.86) * tone;
        float edge = tLine(abs(fract(sy + 0.5) - 0.5) * 2.0 * uTurfP.z, 0.03);
        sq *= 1.0 - edge * 0.16;
        // used strips beside the match strip: worn, yellowing ends
        float used = step(abs(k - floor(uTurfP.w * 0.5)), 1.5);
        float endWear = smoothstep(6.0, 10.5, ax) * (1.0 - smoothstep(12.5, 14.0, ax));
        sq = mix(sq, sq * vec3(1.3, 1.1, 0.58), used * endWear * 0.4 * (0.6 + 0.4 * n2));
        col = mix(col, sq, inSq);
        // the match strip: rolled clay with a thin straw-coloured grass cover, hard and faintly glossy
        float inP = (1.0 - smoothstep(uTurfP.z - 0.03, uTurfP.z + 0.03, ay)) * (1.0 - smoothstep(uTurfP.x + 2.6, uTurfP.x + 2.9, ax));
        float grain = tNoise(tp * vec2(3.0, 9.0) + 2.0) * 0.5 + tNoise(tp * 23.0) * 0.5 * near1;
        vec3 clay = mix(vec3(0.47, 0.32, 0.15), vec3(0.57, 0.41, 0.21), grain);
        clay *= 0.94 + 0.08 * n2;
        float cover = smoothstep(0.45, 0.8, tNoise(tp * vec2(1.2, 4.0) + 7.0)) * 0.35;   // patchy dry grass
        clay = mix(clay, vec3(0.42, 0.40, 0.2), cover);
        clay = mix(clay, clay * vec3(0.8, 0.92, 0.6), (1.0 - smoothstep(0.0, 0.45, abs(ay - uTurfP.z))) * 0.4);   // greener edges
        // rolled cracks (only close up)
        float crk = (1.0 - smoothstep(0.0, 0.025, abs(tNoise(tp * 9.0 + 5.0) - 0.5))) * smoothstep(0.4, 0.7, tNoise(tp * 1.3 + 2.0));
        clay *= 1.0 - crk * 0.12 * near2;
        float foot = smoothstep(0.5, 0.8, tNoise(tp * 2.2)) * smoothstep(7.2, 8.6, ax) * (1.0 - smoothstep(11.2, 12.4, ax)) * (1.0 - smoothstep(0.2, 0.9, ay));
        clay = mix(clay, vec3(0.33, 0.24, 0.13), foot * 0.65);         // bowlers' foot-marks
        col = mix(col, clay, inP);
        tRough -= inP * (0.36 + 0.06 * sin(tp.y * 9.0) - foot * 0.2);   // rolled sheen
        // creases: bowling (stump line), popping, return
        float L = 0.0, w = 0.025;
        L = max(L, tLine(abs(ax - uTurfP.x), w) * step(ay, 1.32));
        L = max(L, tLine(abs(ax - (uTurfP.x - uTurfP.y)), w) * step(ay, 1.83));
        L = max(L, tLine(abs(ay - 1.32), w) * step(uTurfP.x - uTurfP.y - 0.02, ax) * step(ax, uTurfP.x + uTurfQ.w - uTurfP.y));
        col = mix(col, vec3(0.88, 0.88, 0.84), L * 0.95);
        tRough += L * 0.3;
      }
      // 30-yard circle: two arcs about the middle stumps joined by straight lines, painted in dashes
      float R = uTurfQ.y;
      float onLine = ax <= uTurfP.x ? 1.0 : 0.0;
      float d30 = onLine > 0.5 ? abs(ay - R) : abs(length(vec2(ax - uTurfP.x, ay)) - R);
      float s30 = onLine > 0.5 ? tp.x : sign(tp.x) * (uTurfP.x + R * atan(ax - uTurfP.x, ay));
      float dash = 1.0 - smoothstep(0.7, 0.78, fract(s30 / 2.2) * 2.2);
      col = mix(col, vec3(0.84, 0.85, 0.8), tLine(d30, 0.045) * dash * 0.9);
      // outfield edge: a worn margin inside the rope and a concrete drainage channel with slotted grates at the fence
      float rAvg = 0.5 * (uTurfE.x + uTurfE.y);
      float dFence = (1.0 - length(tp / uTurfE.xy)) * rAvg;
      float dRope = (length(tp / uTurfE.zw) - 1.0) * 0.5 * (uTurfE.z + uTurfE.w);
      col = mix(col, col * vec3(1.08, 1.02, 0.8), (1.0 - smoothstep(0.0, 1.6, abs(dRope + 0.9))) * 0.25 * (0.6 + 0.4 * n2));
      float drain = 1.0 - smoothstep(0.44, 0.44 + max(mpp, 0.01), dFence);
      if (drain > 0.0) {
        float slot = step(0.5, fract(atan(tp.y, tp.x) * 230.0)) * (1.0 - smoothstep(0.08, 0.1, abs(dFence - 0.24)));
        vec3 conc = vec3(0.36, 0.35, 0.33) * (0.9 + 0.15 * n3);
        conc = mix(conc, vec3(0.06, 0.06, 0.06), (1.0 - smoothstep(0.12, 0.16, abs(dFence - 0.24))) * mix(0.55, 1.0, slot * near1));
        col = mix(col, conc, drain);
        tRough += drain * 0.05;
      }
    }
    // floodlights: four overlapping soft pools (brightest over the square), dimmer on the bank
    if (uFlood > 0.001) {
      vec2 d0 = tp - uMastA.xy * -0.35, d1 = tp - uMastA.zw * -0.35, d2 = tp - uMastB.xy * -0.35, d3 = tp - uMastB.zw * -0.35;
      float k2 = 1.0 / (2.0 * 46.0 * 46.0);
      tPool = exp(-dot(d0, d0) * k2) + exp(-dot(d1, d1) * k2) + exp(-dot(d2, d2) * k2) + exp(-dot(d3, d3) * k2);
      tPool = (0.3 + 0.7 * tPool / 2.6) * (mow < 0.5 ? 0.45 : 1.0);
    }
    // Glacier Winter: the bank lies under the same powder snow as the city; the outfield is kept clear and green
    if (uTurfSnow > 0.01 && mow < 0.5) {   // snow-free playing oval: only the bank takes the powder
      float drift = tNoise(tp * 0.11 + 4.0) * 0.6 + n2 * 0.4;
      float sn = clamp(uTurfSnow * (0.9 + 0.1 * drift), 0.0, 0.97);
      col = mix(col, vec3(0.78, 0.81, 0.86) * (0.95 + 0.07 * drift), sn);
      tRough = mix(tRough, 0.0, sn);
    }
    diffuseColor.rgb = col;
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor + tRough, 0.42, 1.0);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.97, 0.9) * uFlood * tPool;');
  });
  return m;
}

export function buildStadium(ctx) {
  const { lc, viewer, sampler } = ctx;
  const st = ctx.dream?.stadium;
  if (!st?.center || !sampler) return null;
  const shared = ctx.shared || lc?.sharedUniforms || null;
  const group = new THREE.Group();
  group.name = 'dream-stadium';
  const detail = new THREE.Group();
  detail.name = 'dream-stadium-detail';
  group.add(detail);

  const [cx, cy] = st.center;
  const Z = st.fieldZ ?? 1.6;
  const B = st.boundary || {};
  const RX = B.rx ?? 64, RY = B.ry ?? 48, FO = B.fenceOffset ?? 3.3;
  const FX = RX + FO, FY = RY + FO;
  const BERM_W = B.bermWidth ?? 10, BERM_H = B.bermHeight ?? 1.35;
  const pitch = st.pitch || {};
  const HALF = (pitch.length ?? 20.12) / 2;
  const meshH = (x, y) => (sampler.terrainMeshHeight ? sampler.terrainMeshHeight(x, y) : sampler.landHeight(x, y));
  const landH = (x, y) => sampler.landHeight(x, y);
  // points on the fence ellipse family (o metres outside the fence) and its outward normal
  const E = (a, o = 0) => [cx + (FX + o) * Math.cos(a), cy + (FY + o) * Math.sin(a)];
  const En = (a, o = 0) => { const nx = Math.cos(a) / (FX + o), ny = Math.sin(a) / (FY + o), l = Math.hypot(nx, ny) || 1; return [nx / l, ny / l]; };
  const Er = (a, rx, ry) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  const angNorm = (d) => ((d % 360) + 360) % 360;
  const inRange = (deg, c, h) => Math.abs(((deg - c + 540) % 360) - 180) <= h;

  // buckets: shell (folded into the city's static draws) and detail
  const S = { ww: makeBucket(), stone: makeBucket(), teak: makeBucket(), roof: makeBucket() };
  const D = { plain: makeBucket(), glow: makeBucket(), skin: makeBucket(), sign: makeBucket(), cloth: makeBucket(), net: makeBucket() };
  const walk = [], obst = [];
  const addTri = (arr, a, b, c) => { for (const p of [a, b, c]) arr.push(p[0], p[2], -p[1]); };
  const walkQuad = (a, b, c, d) => { addTri(walk, a, b, c); addTri(walk, a, c, d); };
  const obstBox = (x, y, z0, z1, hx, hy, yaw) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const P = (u, v, w) => [x + u * c - v * s, y + u * s + v * c, w];
    const q = [P(-hx, -hy, 0), P(hx, -hy, 0), P(hx, hy, 0), P(-hx, hy, 0)];
    for (let i = 0; i < 4; i++) {
      const a = q[i], b = q[(i + 1) % 4];
      const a0 = [a[0], a[1], z0], b0 = [b[0], b[1], z0], b1 = [b[0], b[1], z1], a1 = [a[0], a[1], z1];
      addTri(obst, a0, b0, b1); addTri(obst, a0, b1, a1);
    }
  };

  // =====================================================================================================================
  // 1. TURF: outfield disc to the fence + grass embankment ring (one indexed mesh, one draw)
  // =====================================================================================================================
  const turfPos = [], turfCol = [], turfUv = [], turfIdx = [];
  const tv = (x, y, z, mow, col) => { turfPos.push(x, z, -y); turfCol.push(col[0], col[1], col[2]); turfUv.push(mow, 0); return turfPos.length / 3 - 1; };
  const TZ = Z + 0.045;
  {
    const M = 128, rings = [0.18, 0.36, 0.52, 0.66, 0.78, 0.88, 0.95, 1.0];
    const c0 = tv(cx, cy, TZ, 1, C.turf);
    let prev = null;
    for (const k of rings) {
      const ring = [];
      for (let i = 0; i < M; i++) { const a = (i / M) * Math.PI * 2; ring.push(tv(cx + FX * k * Math.cos(a), cy + FY * k * Math.sin(a), TZ, 1, C.turf)); }
      for (let i = 0; i < M; i++) {
        const j = (i + 1) % M;
        if (!prev) turfIdx.push(c0, ring[i], ring[j]);
        else turfIdx.push(prev[i], ring[i], ring[j], prev[i], ring[j], prev[j]);
      }
      prev = ring;
    }
  }
  // embankment: a low mown berm behind the fence (a sitting bank), skipped behind the stands, the pavilion and the
  // scoreboard, tapering at each end; on the north it hugs the natural hill bank and tucks under the terrain at its edge
  const skips = [...(st.stands || []).map((s) => [s.deg, s.halfDeg + 1.5]), [270, 17.5], [74, 6]];
  const taperOf = (deg) => {
    let t = 1;
    for (const [c, h] of skips) {
      const d = Math.abs(((deg - c + 540) % 360) - 180) - h;
      t = Math.min(t, THREE.MathUtils.smoothstep(d, 0, 9));
    }
    return t;
  };
  const bermProfile = [[0.3, 0.0], [1.6, 0.22], [3.0, 0.7], [4.6, 1.0], [6.4, 0.92], [8.2, 0.5], [9.4, 0.14], [BERM_W, -1]];
  {
    const M = 240;
    const grid = [];
    for (let i = 0; i <= M; i++) {
      const a = (i / M) * Math.PI * 2, deg = angNorm(a / DEG);
      const taper = taperOf(deg);
      const row = [];
      for (const [o, h] of bermProfile) {
        const [x, y] = E(a, o);
        const ground = meshH(x, y);
        let z;
        if (h < 0) z = ground - 0.06;
        else z = Math.max(TZ + h * BERM_H * taper, ground + 0.07 + 0.05 * (1 - taper));
        row.push(taper > 0.001 || h < 0 ? tv(x, y, z, 0, C.bank) : tv(x, y, Math.max(TZ, ground + 0.07), 0, C.bank));
      }
      grid.push({ row, taper });
    }
    for (let i = 0; i < M; i++) {
      if (grid[i].taper < 0.001 && grid[i + 1].taper < 0.001) continue;
      const r0 = grid[i].row, r1 = grid[i + 1].row;
      for (let k = 0; k < r0.length - 1; k++) turfIdx.push(r0[k], r0[k + 1], r1[k + 1], r0[k], r1[k + 1], r1[k]);
    }
  }
  // fine grass tufts on the bank (the city's instanced meadow scatters them; the mown outfield stays a turf shader):
  // the berm's own height, interpolated like the mesh, so they stand on it
  const grassPoints = [];
  {
    const gr = mulberry32(0x5ba4c);
    for (let n = 0; n < 6000; n++) {
      const a = gr() * Math.PI * 2, deg = angNorm(a / DEG), taper = taperOf(deg);
      const o = 0.6 + gr() * 8.4;
      if (taper < 0.6) continue;
      let k = 0;
      while (k < bermProfile.length - 2 && bermProfile[k + 1][0] < o) k++;
      const [o0, h0] = bermProfile[k], [o1, h1] = bermProfile[k + 1], t = Math.max(0, Math.min(1, (o - o0) / (o1 - o0)));
      const h = h0 + (h1 - h0) * t;
      if (h < 0) continue;
      const [x, y] = E(a, o), ground = meshH(x, y);
      grassPoints.push([x, y, Math.max(TZ + h * BERM_H * taper, ground + 0.07 + 0.05 * (1 - taper)), 1.15]);
    }
  }
  const turfGeo = new THREE.BufferGeometry();
  turfGeo.setAttribute('position', new THREE.Float32BufferAttribute(turfPos, 3));
  turfGeo.setAttribute('color', new THREE.Float32BufferAttribute(turfCol, 3));
  turfGeo.setAttribute('uv', new THREE.Float32BufferAttribute(turfUv, 2));
  turfGeo.setIndex(turfIdx);
  turfGeo.computeVertexNormals();
  turfGeo.computeBoundingSphere();
  // the turf and the embankment are walk surfaces (the levelled terrain sits a few centimetres below)
  for (let i = 0; i < turfIdx.length; i++) { const k = turfIdx[i] * 3; walk.push(turfPos[k], turfPos[k + 1], turfPos[k + 2]); }

  // =====================================================================================================================
  // 2. BOUNDARY: rope, white foam wedges, picket fence with gates
  // =====================================================================================================================
  {
    const M = 300;
    const rope = [];
    for (let i = 0; i <= M; i++) { const a = (i / M) * Math.PI * 2; const p = Er(a, RX, RY); rope.push([p[0], p[1], TZ + 0.035]); }
    tube(D.plain, rope, 0.035, 5, C.rope);
    // triangular foam wedges just outside the rope (sloped face towards the field), panel seams every ~2 m
    for (let i = 0; i < M; i++) {
      const a0 = (i / M) * Math.PI * 2, a1 = ((i + 1) / M) * Math.PI * 2;
      const n0 = En(a0, -FO), n1 = En(a1, -FO);
      const p0 = Er(a0, RX, RY), p1 = Er(a1, RX, RY);
      const o0 = 0.07, o1 = 0.62, h = 0.36;
      const f0 = [p0[0] + n0[0] * o0, p0[1] + n0[1] * o0, TZ], f1 = [p1[0] + n1[0] * o0, p1[1] + n1[1] * o0, TZ];
      const t0 = [p0[0] + n0[0] * o1, p0[1] + n0[1] * o1, TZ + h], t1 = [p1[0] + n1[0] * o1, p1[1] + n1[1] * o1, TZ + h];
      const b0 = [p0[0] + n0[0] * o1, p0[1] + n0[1] * o1, TZ], b1 = [p1[0] + n1[0] * o1, p1[1] + n1[1] * o1, TZ];
      const c = i % 3 === 0 ? C.wedgeShade : C.wedge;
      quad(D.plain, f0, f1, t1, t0, c, [-n0[0], -n0[1], 0.8]);
      quad(D.plain, b0, t0, t1, b1, mul(c, 0.92), [n0[0], n0[1], 0]);
      if (i % 3 === 0) tri(D.plain, f0, t0, b0, mul(c, 0.9), [-(p1[0] - p0[0]), -(p1[1] - p0[1]), 0]);
    }
  }
  const gates = (B.gates || [90, 252, 270, 288, 160, 20]).map((g) => [g, 1.15]);
  const inGate = (deg) => gates.some(([g, h]) => Math.abs(((deg - g + 540) % 360) - 180) * DEG * ((FX + FY) / 2) < h * 1.9);
  // plain white boundary boards (no advertising) between the rope and the fence: 2.4 m panels on short feet, open at
  // the gates; folded into the city's whitewash draw so the white ring reads from across the valley
  {
    const BO = 1.55, BH = 0.62, BT = 0.05;
    const rxB = RX + BO, ryB = RY + BO, per = Math.PI * Math.sqrt((rxB * rxB + ryB * ryB) / 2) * 2;
    const N = Math.round(per / 2.45);
    for (let i = 0; i < N; i++) {
      const a0 = ((i + 0.03) / N) * Math.PI * 2, a1 = ((i + 0.97) / N) * Math.PI * 2;
      if (inGate(angNorm(a0 / DEG)) || inGate(angNorm(a1 / DEG))) continue;
      const p0 = Er(a0, rxB, ryB), p1 = Er(a1, rxB, ryB), n = En((a0 + a1) / 2, -FO + BO);
      const f0 = [p0[0] - n[0] * BT, p0[1] - n[1] * BT], f1 = [p1[0] - n[0] * BT, p1[1] - n[1] * BT];
      const b0 = [p0[0] + n[0] * BT, p0[1] + n[1] * BT], b1 = [p1[0] + n[0] * BT, p1[1] + n[1] * BT];
      const z0 = TZ + 0.06, z1 = TZ + 0.06 + BH;
      quad(S.ww, [...f0, z0], [...f1, z0], [...f1, z1], [...f0, z1], C.white, [-n[0], -n[1], 0]);
      quad(S.ww, [...b0, z0], [...b1, z0], [...b1, z1], [...b0, z1], C.whiteShade, [n[0], n[1], 0]);
      quad(S.ww, [...f0, z1], [...f1, z1], [...b1, z1], [...b0, z1], C.white, UP);
      // feet and a back stay (detail)
      for (const p of [p0, p1]) addBeam(D.plain, [p[0] + n[0] * 0.06, p[1] + n[1] * 0.06, TZ + 0.5], [p[0] + n[0] * 0.42, p[1] + n[1] * 0.42, TZ], 0.022, C.steel, 4);
      obstBox((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, TZ, z1, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 2, 0.08, Math.atan2(p1[1] - p0[1], p1[0] - p0[0]));
    }
  }
  const pickets = [];
  {
    const FH = B.fenceHeight ?? 0.95;
    // walk the fence ellipse at an even spacing
    const N = 3600, pts = [];
    let acc = 0, last = E(0), lastA = 0;
    pts.push([last, 0]);
    for (let i = 1; i <= N; i++) {
      const a = (i / N) * Math.PI * 2, p = E(a);
      acc += Math.hypot(p[0] - last[0], p[1] - last[1]); last = p;
      if (acc >= 0.135) { pts.push([p, a]); acc = 0; lastA = a; }
    }
    void lastA;
    let k = 0;
    const railSeg = [];
    for (const [p, a] of pts) {
      const deg = angNorm(a / DEG);
      if (inGate(deg)) { railSeg.push(null); continue; }
      const n = En(a);
      pickets.push([[p[0], p[1], TZ - 0.04], Math.atan2(n[1], n[0])]);
      railSeg.push([p, n]);
      // posts every ~2.4 m
      if (k++ % 18 === 0) box(D.plain, p[0] + n[0] * 0.07, p[1] + n[1] * 0.07, TZ - 0.05, TZ + FH + 0.06, 0.05, 0.05, Math.atan2(n[1], n[0]), C.white);
    }
    // two rails behind the pickets
    for (let i = 0; i < railSeg.length; i++) {
      const s0 = railSeg[i], s1 = railSeg[(i + 1) % railSeg.length];
      if (!s0 || !s1 || i % 4) continue;
      const s4 = railSeg[(i + 4) % railSeg.length];
      if (!s4) continue;
      for (const h of [0.28, FH - 0.2]) {
        const a = [s0[0][0] + s0[1][0] * 0.045, s0[0][1] + s0[1][1] * 0.045, TZ + h];
        const b = [s4[0][0] + s4[1][0] * 0.045, s4[0][1] + s4[1][1] * 0.045, TZ + h];
        addBeam(D.plain, a, b, 0.026, C.whiteShade, 4);
      }
    }
    // gate posts
    for (const [g] of gates) {
      for (const sgn of [-1, 1]) {
        const a = (g * DEG) + sgn * (1.2 / ((FX + FY) / 2));
        const p = E(a), n = En(a);
        box(D.plain, p[0], p[1], TZ - 0.05, TZ + FH + 0.25, 0.07, 0.07, Math.atan2(n[1], n[0]), C.white);
        addCyl(D.plain, p[0], p[1], TZ + FH + 0.25, TZ + FH + 0.33, 0.09, 0.02, 6, C.white);
      }
    }
  }
  const picketB = makeBucket();
  {
    // a flat picket with a pointed top: local x = outward normal (thickness), y = along the fence (width)
    const t = 0.011, w = 0.036, h = (B.fenceHeight ?? 0.95), tip = 0.09;
    const P = [[-t, -w, 0], [-t, w, 0], [-t, w, h - tip], [-t, 0, h], [-t, -w, h - tip]];
    const Q = P.map((p) => [t, p[1], p[2]]);
    quad(picketB, P[0], P[1], P[2], P[4], C.white, [-1, 0, 0]); tri(picketB, P[4], P[2], P[3], C.white, [-1, 0, 0]);
    quad(picketB, Q[0], Q[1], Q[2], Q[4], C.white, [1, 0, 0]); tri(picketB, Q[4], Q[2], Q[3], C.white, [1, 0, 0]);
    quad(picketB, P[1], Q[1], Q[2], P[2], C.whiteShade, [0, 1, 0]); quad(picketB, P[0], Q[0], Q[4], P[4], C.whiteShade, [0, -1, 0]);
    quad(picketB, P[2], Q[2], Q[3], P[3], C.white, [0, 0.7, 0.7]); quad(picketB, P[4], Q[4], Q[3], P[3], C.white, [0, -0.7, 0.7]);
  }

  // =====================================================================================================================
  // 3. PITCH: stumps and bails at both ends; sight screens on wheels
  // =====================================================================================================================
  {
    const sh = pitch.stumpH ?? 0.711, sw = (pitch.stumpsWidth ?? 0.2286);
    const r = 0.017, off = sw / 2 - r;
    for (const end of [-1, 1]) {
      const x = cx + end * HALF;
      for (const dy of [-off, 0, off]) {
        addCyl(D.plain, x, cy + dy, TZ - 0.12, TZ + sh, r, r, 8, C.ash, 1, true);
        addCyl(D.plain, x, cy + dy, TZ + sh - 0.02, TZ + sh + 0.001, r * 1.02, r * 0.9, 8, C.ashDark, 1, true);
      }
      // two bails resting in the grooves
      for (const sgn of [-1, 1]) addBeam(D.plain, [x, cy + sgn * 0.004, TZ + sh + 0.008], [x, cy + sgn * off * 1.02, TZ + sh + 0.008], 0.007, C.ashDark, 6);
    }
  }
  for (const s of st.sightScreens || []) {
    const [x, y] = s.pos, hw = (s.width ?? 15) / 2, hh = s.height ?? 5.4;
    // board (shell, whitewash) facing along the pitch; steel frame and wheels (detail)
    box(S.ww, x, y, TZ + 0.55, TZ + 0.55 + hh, 0.09, hw, 0, C.white);
    const back = x > cx ? 1 : -1;
    for (let k = -3; k <= 3; k++) {
      const yy = y + (k / 3) * (hw - 0.3);
      addBeam(D.plain, [x + back * 0.1, yy, TZ + 0.55], [x + back * 0.1, yy, TZ + 0.55 + hh], 0.045, C.steel, 4);
      addBeam(D.plain, [x + back * 0.1, yy, TZ + 0.55 + hh * 0.7], [x + back * 1.3, yy, TZ + 0.45], 0.04, C.steel, 4);
      addCyl(D.plain, x + back * 0.8, yy - 0.12, TZ + 0.02, TZ + 0.02, 0.2, 0.2, 10, C.iron);
      for (const wy of [-0.12, 0.12]) addRotBox(D.plain, x + back * 0.8, yy + wy, TZ + 0.2, 0.36, 0.08, 0.36, 0, C.iron);
    }
    addBeam(D.plain, [x + back * 0.8, y - hw + 0.3, TZ + 0.3], [x + back * 0.8, y + hw - 0.3, TZ + 0.3], 0.05, C.steel, 4);
    obstBox(x + back * 0.5, y, TZ, TZ + 0.55 + hh, 0.7, hw, 0);
  }

  // =====================================================================================================================
  // 4. PAVILION: two storeys, verandah and balcony, main gable roof with a central cross-gable, clock and name board
  // =====================================================================================================================
  const pv = st.pavilion || {};
  const signs = [];   // [plan corner points, atlas v0, v1]
  {
    const [pcx, pcy] = pv.center || [cx, cy - FY - 7];
    const [PW, PD] = pv.size || [28, 11.4];
    const yaw = pv.yaw ?? Math.PI;
    const F = new Frame2D(pcx, pcy, 0, yaw);
    const hw = PW / 2, hd = PD / 2;
    const fz = pv.floorZ ?? Z + 0.72, sH = pv.storeyH ?? 3.9, vd = pv.verandahDepth ?? 3.2;
    const vFront = -hd, vWall = -hd + vd, vUpper = vWall + 1.2;
    const z1 = fz + sH, z2 = z1 + 3.4;                 // first floor level, eaves
    const ridge = z2 + 3.3;
    const ground = Math.min(landH(pcx - hw, pcy), landH(pcx + hw, pcy), Z) - 0.35;
    // plinth and front steps (shell, limestone)
    F.box(S.stone, -hw - 0.2, -hd - 0.15, ground, hw + 0.2, hd + 0.2, fz, C.stone);
    for (let k = 0; k < 3; k++) {
      const vv = -hd - 0.15 - (k + 1) * 0.34;
      F.box(S.stone, -6.5, vv, ground, 6.5, vv + 0.34, fz - (k + 1) * ((fz - Z) / 3) + 0.0001, C.stone);
    }
    // ground-floor walls (shell, whitewash), first-floor walls set back
    F.box(S.ww, -hw, vWall, fz, hw, hd, z1, C.white);
    F.box(S.ww, -hw + 0.3, vUpper, z1, hw - 0.3, hd - 0.2, z2, C.white);
    // balcony slab over the verandah, its fascia
    F.box(S.teak, -hw - 0.1, vFront - 0.1, z1 - 0.22, hw + 0.1, vWall, z1, C.teak);
    // main roof (gable along u) over the first floor, gable end walls
    F.gableRoof(S.roof, -hw - 0.6, hw + 0.6, vUpper - 1.0, hd + 0.8, z2 - 0.25, ridge, C.tile, 1.8);
    F.gableWall(S.ww, -hw + 0.3, vUpper, hd - 0.2, z2, ridge - 0.35, false, C.white);
    F.gableWall(S.ww, hw - 0.3, vUpper, hd - 0.2, z2, ridge - 0.35, true, C.white);
    // lean-to roof over the balcony (from the upper wall down to the front)
    {
      const a = F.pt(-hw - 0.4, vUpper, z2 - 0.5), b = F.pt(hw + 0.4, vUpper, z2 - 0.5), c = F.pt(hw + 0.4, vFront - 0.55, z1 + 2.55), d = F.pt(-hw - 0.4, vFront - 0.55, z1 + 2.55);
      quad(S.roof, a, b, c, d, C.tile, UP);
      quad(S.roof, a, b, c, d, mul(C.tile, 0.6), [0, 0, -1]);
    }
    // central cross-gable over the balcony roof, facing the field: ridge along v
    {
      const G = new Frame2D(pcx, pcy, 0, yaw - Math.PI / 2);   // u' along the old -v, so the gable faces the field
      const gw = (pv.gable?.width ?? 9) / 2;
      const gz = z2 + 0.2, gr = ridge + 1.0;
      // in G: u' = -v (front at u' = +hd + 0.9), v' = u
      G.gableRoof(S.roof, -(vUpper + 1.5), hd + 1.0, -gw - 0.4, gw + 0.4, gz - 0.25, gr, C.tile, 1.8);
      G.gableWall(S.ww, hd + 0.75, -gw, gw, gz, gr - 0.3, true, C.white);
      G.box(S.ww, hd + 0.5, -gw, z1 + 2.4, hd + 0.75, gw, gz, C.white);
      // the clock: a round white face in a timber surround, under the gable apex
      const cc = G.pt(hd + 0.8, 0, (gz + gr) / 2 - 0.25);
      const nrm = [Math.sin(yaw), -Math.cos(yaw), 0];
      const ring = (r, col, lift, out) => {
        const segs = 24;
        for (let i = 0; i < segs; i++) {
          const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2;
          const P = (a) => [cc[0] + nrm[0] * lift - nrm[1] * Math.cos(a) * r, cc[1] + nrm[1] * lift + nrm[0] * Math.cos(a) * r, cc[2] + Math.sin(a) * r];
          tri(out, [cc[0] + nrm[0] * lift, cc[1] + nrm[1] * lift, cc[2]], P(a0), P(a1), col, nrm);
        }
      };
      ring(0.78, C.teakDark, 0.03, D.plain);
      ring(0.66, C.cream, 0.05, D.plain);
      // hands at ten past ten, hour ticks
      const hand = (ang, len, wdt) => {
        const dx = -nrm[1], dy = nrm[0];
        const tip = [cc[0] + nrm[0] * 0.07 + dx * Math.cos(ang) * len, cc[1] + nrm[1] * 0.07 + dy * Math.cos(ang) * len, cc[2] + Math.sin(ang) * len];
        addBeam(D.plain, [cc[0] + nrm[0] * 0.07, cc[1] + nrm[1] * 0.07, cc[2]], tip, wdt, C.iron, 4);
      };
      hand(Math.PI / 2 + 1.05, 0.36, 0.022); hand(Math.PI / 2 - 1.05, 0.52, 0.016);
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2, dx = -nrm[1], dy = nrm[0];
        const p0 = [cc[0] + nrm[0] * 0.06 + dx * Math.cos(ang) * 0.56, cc[1] + nrm[1] * 0.06 + dy * Math.cos(ang) * 0.56, cc[2] + Math.sin(ang) * 0.56];
        const p1 = [cc[0] + nrm[0] * 0.06 + dx * Math.cos(ang) * 0.63, cc[1] + nrm[1] * 0.06 + dy * Math.cos(ang) * 0.63, cc[2] + Math.sin(ang) * 0.63];
        addBeam(D.plain, p0, p1, 0.014, C.iron, 4);
      }
      // name board across the cross-gable, under the clock
      const nb = [G.pt(hd + 0.79, -gw + 0.5, z1 + 2.55), G.pt(hd + 0.79, gw - 0.5, z1 + 2.55), G.pt(hd + 0.79, gw - 0.5, z1 + 3.75), G.pt(hd + 0.79, -gw + 0.5, z1 + 3.75)];
      signs.push([nb, 0, NAME_H / ATLAS_H, nrm]);
      // the same board on the back, facing the tram stop
      const bb = [F.pt(-4.5, hd + 0.03, fz + 2.4), F.pt(4.5, hd + 0.03, fz + 2.4), F.pt(4.5, hd + 0.03, fz + 3.5), F.pt(-4.5, hd + 0.03, fz + 3.5)];
      signs.push([bb, 0, NAME_H / ATLAS_H, [-nrm[0], -nrm[1], 0]]);
    }
    // verandah deck (shell teak), white posts carrying the balcony, balcony posts and rails (detail)
    F.box(S.teak, -hw, vFront, fz - 0.06, hw, vWall, fz, C.teak);
    for (let k = 0; k <= 8; k++) {
      const u = -hw + 0.25 + (k / 8) * (PW - 0.5);
      F.box(D.plain, u - 0.11, vFront + 0.12, fz, u + 0.11, vFront + 0.34, z1 - 0.22, C.white);
      F.box(D.plain, u - 0.07, vFront + 0.16, z1, u + 0.07, vFront + 0.3, z1 + 2.5, C.white);
      const pp = F.pt(u, vFront + 0.23, 0);
      obstBox(pp[0], pp[1], fz, z1, 0.12, 0.12, yaw);
    }
    // balcony balustrade: top rail, bottom rail, close balusters
    for (const zr of [z1 + 0.12, z1 + 1.02]) F.box(D.plain, -hw + 0.1, vFront + 0.18, zr - 0.04, hw - 0.1, vFront + 0.28, zr + 0.04, C.white);
    for (let u = -hw + 0.3; u < hw - 0.2; u += 0.24) F.box(D.plain, u - 0.025, vFront + 0.21, z1 + 0.12, u + 0.025, vFront + 0.25, z1 + 1.0, C.whiteShade);
    // verandah fretwork brackets between the posts (straight timber, no arches)
    for (let k = 0; k < 8; k++) {
      const u0 = -hw + 0.25 + (k / 8) * (PW - 0.5), u1 = -hw + 0.25 + ((k + 1) / 8) * (PW - 0.5);
      F.box(D.plain, u0, vFront + 0.17, z1 - 0.62, u1, vFront + 0.29, z1 - 0.5, C.white);
      for (const s of [0, 1]) {
        const a = F.pt(s ? u1 - 0.12 : u0 + 0.12, vFront + 0.23, z1 - 0.95), b = F.pt(s ? u1 - 0.7 : u0 + 0.7, vFront + 0.23, z1 - 0.55);
        addBeam(D.plain, a, b, 0.035, C.white, 4);
      }
    }
    // doors and windows: ground floor (double doors to the dressing rooms, sash windows), first-floor french windows
    const openings = [];
    for (let k = -3; k <= 3; k++) {
      const u = k * 3.6;
      const door = k === 0 || Math.abs(k) === 2;
      openings.push([u, door ? 1.7 : 1.3, fz + (door ? 0.0 : 0.85), fz + (door ? 2.6 : 2.6), vWall, 1]);
      openings.push([u, 1.2, z1 + 0.15, z1 + 2.4, vUpper, 2]);
    }
    for (const [u, w, za, zb, v, fl] of openings) {
      const door = fl === 1 && za <= fz + 0.001;
      // deep reveal: jambs and head stand 0.24 m proud of the wall so the glass sits back in shadow; a moulded
      // architrave round it, a projecting sill under the windows and a straight hood-moulded lintel over everything
      const R = 0.24;
      for (const sx of [-1, 1]) F.box(D.plain, u + sx * (w / 2) - (sx > 0 ? 0 : 0.09), v - R, za, u + sx * (w / 2) + (sx > 0 ? 0.09 : 0), v - 0.01, zb + 0.09, C.whiteShade);
      F.box(D.plain, u - w / 2 - 0.09, v - R, zb, u + w / 2 + 0.09, v - 0.01, zb + 0.09, C.whiteShade);
      F.box(D.plain, u - w / 2 - 0.19, v - R - 0.03, za - (door ? 0 : 0.02), u - w / 2 - 0.09, v - 0.01, zb + 0.19, C.white);
      F.box(D.plain, u + w / 2 + 0.09, v - R - 0.03, za - (door ? 0 : 0.02), u + w / 2 + 0.19, v - 0.01, zb + 0.19, C.white);
      F.box(D.plain, u - w / 2 - 0.3, v - R - 0.12, zb + 0.19, u + w / 2 + 0.3, v - 0.01, zb + 0.34, C.white);
      if (!door) F.box(D.plain, u - w / 2 - 0.22, v - R - 0.16, za - 0.1, u + w / 2 + 0.22, v - 0.01, za + 0.02, C.stone);
      // glass (glow skin: dark glass by day, lamplight at dusk), sash / door rails and glazing bars
      const g0 = F.pt(u - w / 2, v - 0.07, za), g1 = F.pt(u + w / 2, v - 0.07, za), g2 = F.pt(u + w / 2, v - 0.07, zb), g3 = F.pt(u - w / 2, v - 0.07, zb);
      quad(D.skin, g0, g1, g2, g3, C.win, [Math.sin(yaw), -Math.cos(yaw), 0]);
      F.box(D.plain, u - 0.025, v - 0.1, za, u + 0.025, v - 0.07, zb, door ? C.teakDark : C.white);
      F.box(D.plain, u - w / 2, v - 0.11, (za + zb) / 2 - 0.035, u + w / 2, v - 0.07, (za + zb) / 2 + 0.035, door ? C.teakDark : C.white);
      for (const t of [0.25, 0.75]) F.box(D.plain, u - w / 2, v - 0.1, za + (zb - za) * t - 0.015, u + w / 2, v - 0.07, za + (zb - za) * t + 0.015, C.white);
      if (door) F.box(D.plain, u - w / 2, v - 0.11, za, u + w / 2, v - 0.07, za + 0.9, C.teak);   // panelled lower leaves
      // louvred shutters either side of the upstairs windows
      if (fl === 2) {
        for (const s of [-1, 1]) {
          F.box(D.plain, u + s * (w / 2 + 0.2), v - 0.12, za, u + s * (w / 2 + 0.7), v - 0.08, zb, C.green);
          for (let z = za + 0.12; z < zb - 0.05; z += 0.14) F.box(D.plain, u + s * (w / 2 + 0.23), v - 0.15, z - 0.02, u + s * (w / 2 + 0.67), v - 0.12, z + 0.02, C.greenDeep);
        }
      }
    }
    // storey band, plinth course and corner pilasters (the walls read as built, not extruded)
    F.box(D.plain, -hw + 0.2, vUpper - 0.12, z1 - 0.05, hw - 0.2, vUpper, z1 + 0.18, C.whiteShade);
    F.box(D.plain, -hw - 0.05, vWall - 0.1, fz, hw + 0.05, vWall, fz + 0.32, C.stone);
    for (const su of [-1, 1]) {
      F.box(D.plain, su * hw - (su > 0 ? 0.45 : -0.0), vWall - 0.12, fz, su * hw + (su > 0 ? 0 : 0.45), vWall, z1, C.whiteShade);
      F.box(D.plain, su * (hw - 0.3) - (su > 0 ? 0.42 : 0.0), vUpper - 0.1, z1, su * (hw - 0.3) + (su > 0 ? 0 : 0.42), vUpper, z2, C.whiteShade);
    }
    // timber eaves brackets under the main roof's front eave
    for (let u = -hw + 0.8; u <= hw - 0.7; u += 1.6) F.box(D.plain, u - 0.06, vUpper - 0.95, z2 - 0.55, u + 0.06, vUpper, z2 - 0.32, C.teakDark);
    // two chimney stacks on the main roof (shell: they belong to the silhouette) and a louvred ridge vent
    for (const su of [-1, 1]) {
      const cu = su * (hw - 5.2), cv = (vUpper - 1.0 + hd + 0.8) / 2 + 1.6;
      F.box(S.stone, cu - 0.55, cv - 0.4, z2 + 0.8, cu + 0.55, cv + 0.4, ridge + 1.3, C.stone);
      F.box(S.stone, cu - 0.68, cv - 0.52, ridge + 1.3, cu + 0.68, cv + 0.52, ridge + 1.5, C.stoneDark);
      for (const dx of [-0.25, 0.25]) F.cyl(D.plain, cu + dx, cv, ridge + 1.5, ridge + 1.85, 0.12, 0.1, 8, C.tileDark);
    }
    {
      const rv = (vUpper - 1.0 + hd + 0.8) / 2;
      F.box(D.plain, -1.1, rv - 0.55, ridge - 0.3, 1.1, rv + 0.55, ridge + 0.55, C.white);
      for (let z = ridge - 0.15; z < ridge + 0.45; z += 0.13) for (const sv of [-1, 1]) F.box(D.plain, -1.0, rv + sv * 0.56 - 0.02, z, 1.0, rv + sv * 0.56 + 0.02, z + 0.05, C.whiteShade);
      F.gableRoof(D.plain, -1.35, 1.35, rv - 0.8, rv + 0.8, ridge + 0.5, ridge + 1.05, C.tile, 1.8);
    }
    // balcony: a row of slatted teak chairs for the players (no tables, nothing on them)
    for (let k = 0; k < 14; k++) {
      const u = -hw + 1.4 + k * ((PW - 2.8) / 13);
      if (Math.abs(u) < 0.9) continue;
      const v0 = vFront + 0.95, zz = z1;
      F.box(D.plain, u - 0.24, v0 - 0.22, zz + 0.42, u + 0.24, v0 + 0.22, zz + 0.47, C.teak);
      F.box(D.plain, u - 0.24, v0 + 0.2, zz + 0.47, u + 0.24, v0 + 0.25, zz + 0.95, C.teak);
      for (const du of [-0.2, 0.2]) for (const dv of [-0.18, 0.2]) F.box(D.plain, u + du - 0.02, v0 + dv - 0.02, zz, u + du + 0.02, v0 + dv + 0.02, zz + 0.42, C.teakDark);
    }
    // verandah: long slatted benches against the wall, either side of the doors
    for (const u of [-9.0, -5.4, 5.4, 9.0]) {
      const v0 = vWall - 0.45;
      for (let sl = 0; sl < 3; sl++) F.box(D.plain, u - 1.3, v0 - 0.2 + sl * 0.14, fz + 0.44, u + 1.3, v0 - 0.1 + sl * 0.14, fz + 0.48, C.teak);
      F.box(D.plain, u - 1.3, v0 + 0.22, fz + 0.55, u + 1.3, v0 + 0.27, fz + 0.9, C.teak);
      for (const du of [-1.15, 1.15]) F.box(D.plain, u + du - 0.03, v0 - 0.2, fz, u + du + 0.03, v0 + 0.26, fz + 0.46, C.iron);
    }
    // roof ridge cresting and three flagpoles with pennants
    F.box(D.plain, -hw - 0.6, -0.1 + (vUpper - 1.0 + hd + 0.8) / 2, ridge - 0.02, hw + 0.6, 0.1 + (vUpper - 1.0 + hd + 0.8) / 2, ridge + 0.12, C.tileDark);
    const flagPole = (base, h, colour) => {
      addCyl(D.plain, base[0], base[1], base[2], base[2] + h, 0.045, 0.03, 6, C.white);
      addCyl(D.plain, base[0], base[1], base[2] + h, base[2] + h + 0.08, 0.07, 0.07, 6, C.brass);
      const top = base[2] + h - 0.08, len = 1.9, ht = 0.75;
      const a = [base[0], base[1], top], b = [base[0] + len, base[1] + 0.05, top - ht / 2], c = [base[0], base[1], top - ht];
      pushV(D.cloth, a, [0, -1, 0], colour, 0, 1); pushV(D.cloth, b, [0, -1, 0], colour, 1, 0.5); pushV(D.cloth, c, [0, -1, 0], colour, 0, 0);
    };
    const flagCols = (st.flags || ['#c8312b', '#f2f1ec', '#1f6fb2']).map((h) => cr(h));
    const rv = (vUpper - 1.0 + hd + 0.8) / 2;
    [-hw + 2.0, hw - 2.0].forEach((u, i) => flagPole(F.pt(u, rv, ridge), 3.2, flagCols[(i * 2) % flagCols.length]));
    flagPole(F.pt(0, -(hd + 0.6), ridge + 1.0), 3.4, flagCols[1 % flagCols.length]);
    // collision: walls, plinth, steps are walkable; verandah floor and steps
    const W = (u0, v0, u1, v1, zz) => walkQuad(F.pt(u0, v0, zz), F.pt(u1, v0, zz), F.pt(u1, v1, zz), F.pt(u0, v1, zz));
    W(-hw, vFront - 0.15, hw, vWall, fz);
    for (let k = 0; k < 3; k++) { const vv = -hd - 0.15 - (k + 1) * 0.34; W(-6.5, vv, 6.5, vv + 0.34, fz - (k + 1) * ((fz - Z) / 3)); }
    const wc = F.pt(0, (vWall + hd) / 2, 0);
    obstBox(wc[0], wc[1], fz, z1, hw, (hd - vWall) / 2, yaw);
    // plinth sides beside the steps
    for (const s of [-1, 1]) { const q = F.pt(s * (hw + 6.5) / 2 + s * 0.0, -hd + 0.1, 0); obstBox(q[0], q[1], ground, fz, (hw - 6.5) / 2, 0.3, yaw); }
  }

  // =====================================================================================================================
  // 5. STANDS: tiered terraces following the fence, bright seats; roofed stands carry a pitched red hill roof
  // =====================================================================================================================
  const seats = [];   // [pos, yaw, colour]
  for (const s of st.stands || []) {
    const a0 = (s.deg - s.halfDeg) * DEG, a1 = (s.deg + s.halfDeg) * DEG;
    const rows = s.rows ?? 8, rd = s.rowDepth ?? 0.82, rr = s.rowRise ?? 0.4, front = s.front ?? 1.4;
    const arc = (a1 - a0) * (FX + FY) / 2;
    const nb = Math.max(3, Math.round(arc / 4.2));
    const colours = (s.seatColours || ['#c8312b', '#e7b81f']).map((h) => cr(h));
    const back = front + rows * rd;
    const base = Z + 0.05;
    const topZ = base + rows * rr;
    const aisle = (i) => i > 0 && i % 3 === 0;   // an aisle of half-steps at every third bay edge
    for (let i = 0; i < nb; i++) {
      const b0 = a0 + (a1 - a0) * (i / nb), b1 = a0 + (a1 - a0) * ((i + 1) / nb);
      const nIn = En((b0 + b1) / 2);
      const inward = [-nIn[0], -nIn[1], 0];
      for (let r = 0; r < rows; r++) {
        const o0 = front + r * rd, o1 = o0 + rd, zt = base + (r + 1) * rr, zb = base + r * rr;
        const p00 = [...E(b0, o0), zt], p10 = [...E(b1, o0), zt], p11 = [...E(b1, o1), zt], p01 = [...E(b0, o1), zt];
        quad(D.plain, p00, p10, p11, p01, r % 2 ? C.concrete : mul(C.concrete, 0.97), UP);
        quad(D.plain, [...E(b0, o0), zb - (r ? 0 : 0.1)], [...E(b1, o0), zb - (r ? 0 : 0.1)], p10, p00, mul(C.concrete, 0.86), inward);
        walkQuad(p00, p10, p11, p01);
        // seats along the row (two per metre), leaving aisles clear
        const segLen = Math.hypot(p10[0] - p00[0], p10[1] - p00[1]);
        const n = Math.floor((segLen - 0.4) / 0.5);
        for (let k = 0; k < n; k++) {
          if (aisle(i) && k < 2) continue;
          if (aisle(i + 1) && k >= n - 1) continue;
          const t = (k + 0.5) / n, a = b0 + (b1 - b0) * t;
          const p = E(a, o0 + 0.5), nn = En(a);
          seats.push([[p[0], p[1], zt], Math.atan2(-nn[1], -nn[0]), colours[Math.floor((i + (r > rows / 2 ? 1 : 0)) / 1) % colours.length]]);
        }
      }
      // far massing (shell): one raked slab per bay under the steps; it touches each tread only at its back edge, so the
      // detail layer's treads and risers cover it near by, and from afar it reads as the terrace
      quad(S.stone, [...E(b0, front), base - 0.02], [...E(b1, front), base - 0.02], [...E(b1, back), topZ - 0.02], [...E(b0, back), topZ - 0.02], mul(C.concrete, 0.95), UP);
      // back wall and its cap (shell, whitewash)
      const w0 = E(b0, back), w1 = E(b1, back), w0b = E(b0, back + 0.3), w1b = E(b1, back + 0.3);
      const wallTop = topZ + (s.roof ? 0.6 : 1.05);
      quad(S.ww, [...w0, base - 0.1], [...w1, base - 0.1], [...w1, wallTop], [...w0, wallTop], C.white, inward);
      quad(S.ww, [...w0b, base - 0.1], [...w1b, base - 0.1], [...w1b, wallTop], [...w0b, wallTop], C.whiteShade, [nIn[0], nIn[1], 0]);
      quad(S.ww, [...w0, wallTop], [...w1, wallTop], [...w1b, wallTop], [...w0b, wallTop], C.white, UP);
      obstBox((w0[0] + w1[0]) / 2, (w0[1] + w1[1]) / 2, base, wallTop, Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) / 2, 0.2, Math.atan2(w1[1] - w0[1], w1[0] - w0[0]));
      // the underside of the raked tiers behind the wall is closed by the wall itself; aisle half-steps
      if (aisle(i)) {
        for (let r = 0; r < rows * 2; r++) {
          const o0 = front + r * rd / 2, o1 = o0 + rd / 2, zt = base + (r + 1) * rr / 2;
          const da = 0.55 / ((FX + FY) / 2);
          const q0 = [...E(b0, o0), zt], q1 = [...E(b0 + da * 2, o0), zt], q2 = [...E(b0 + da * 2, o1), zt], q3 = [...E(b0, o1), zt];
          quad(D.plain, q0, q1, q2, q3, mul(C.concrete, 0.93), UP);
          quad(D.plain, [...E(b0, o0), zt - rr / 2], [...E(b0 + da * 2, o0), zt - rr / 2], q1, q0, mul(C.concrete, 0.82), inward);
          walkQuad(q0, q1, q2, q3);
        }
        // handrail up the aisle
        const ha = b0 + 0.6 / ((FX + FY) / 2);
        addBeam(D.plain, [...E(ha, front), base + 0.95], [...E(ha, back - 0.3), topZ + 0.9], 0.028, C.galv, 6);
        addBeam(D.plain, [...E(ha, front), base + 0.5], [...E(ha, back - 0.3), topZ + 0.45], 0.016, C.galv, 4);
        for (let r = 0; r <= rows; r += 2) {
          const o = front + Math.min(r * rd, rows * rd - 0.3), zz = base + Math.min(r, rows) * rr;
          const p = E(ha, o), zr = base + 0.95 + ((o - front) / (back - 0.3 - front)) * (topZ + 0.9 - base - 0.95);
          addCyl(D.plain, p[0], p[1], zz, zr, 0.024, 0.024, 5, C.galv);
        }
      }
      // roof: a pitched (gable) hill roof per bay on slim columns, ridge parallel to the fence
      if (s.roof) {
        const eF = front + rd * 1.2, eB = back + 0.6;
        const zEaveF = topZ + 2.3, zEaveB = topZ + 2.6, zRidge = topZ + 4.3;
        const oM = (eF + eB) / 2;
        const ext = 0.012;
        const A = (a, o, z) => [...E(a, o), z];
        const c0 = b0 - ext, c1 = b1 + ext;
        quad(S.roof, A(c0, eF - 0.8, zEaveF), A(c1, eF - 0.8, zEaveF), A(c1, oM, zRidge), A(c0, oM, zRidge), C.tile, [inward[0], inward[1], 1.2]);
        quad(S.roof, A(c0, oM, zRidge), A(c1, oM, zRidge), A(c1, eB, zEaveB), A(c0, eB, zEaveB), C.tile, [-inward[0], -inward[1], 1.2]);
        quad(S.roof, A(c0, eF - 0.8, zEaveF), A(c1, eF - 0.8, zEaveF), A(c1, oM, zRidge), A(c0, oM, zRidge), mul(C.tile, 0.55), [-inward[0], -inward[1], -1]);
        quad(S.roof, A(c0, oM, zRidge), A(c1, oM, zRidge), A(c1, eB, zEaveB), A(c0, eB, zEaveB), mul(C.tile, 0.55), [inward[0], inward[1], -1]);
        // gable ends of the whole stand (whitewash triangles under the roof)
        if (i === 0 || i === nb - 1) {
          const a = i === 0 ? c0 : c1;
          const side = i === 0 ? [-(E(a, oM)[1] - cy), E(a, oM)[0] - cx, 0] : [E(a, oM)[1] - cy, -(E(a, oM)[0] - cx), 0];
          tri(S.ww, A(a, eF - 0.5, zEaveF), A(a, eB - 0.1, zEaveB), A(a, oM, zRidge - 0.15), C.white, side);
        }
        // ridge capping (detail) and columns at the front edge (detail), rear posts hidden in the wall
        addBeam(D.plain, A(c0, oM, zRidge + 0.04), A(c1, oM, zRidge + 0.04), 0.09, C.tileDark, 4);
        for (const a of i === nb - 1 ? [b0, b1] : [b0]) {
          const p = E(a, eF);
          addCyl(D.plain, p[0], p[1], base + rows * 0 + (zt0(front, rd, rr, base, eF)), zEaveF + 0.05, 0.09, 0.08, 8, C.white);
          obstBox(p[0], p[1], base, zEaveF, 0.12, 0.12, 0);
          addBeam(D.plain, [p[0], p[1], zEaveF - 0.35], [...E(a, oM), zRidge - 0.3], 0.06, C.white, 4);
        }
        addBeam(D.plain, A(b0, eF, zEaveF - 0.12), A(b1, eF, zEaveF - 0.12), 0.08, C.white, 4);
        // roof form: white fascia boards (shell, reads from afar), half-round gutters, a steel truss under every bay
        // line (bottom chord, rafters and a W of web members) and purlins carrying the sheeting
        const fF = eF - 0.8, zfF = zEaveF;
        quad(S.ww, A(c0, fF - 0.03, zfF + 0.06), A(c1, fF - 0.03, zfF + 0.06), A(c1, fF - 0.03, zfF - 0.3), A(c0, fF - 0.03, zfF - 0.3), C.white, [inward[0], inward[1], 0]);
        quad(S.ww, A(c0, eB + 0.03, zEaveB + 0.06), A(c1, eB + 0.03, zEaveB + 0.06), A(c1, eB + 0.03, zEaveB - 0.3), A(c0, eB + 0.03, zEaveB - 0.3), C.whiteShade, [-inward[0], -inward[1], 0]);
        tube(D.plain, [A(c0, fF - 0.14, zfF - 0.2), A(c1, fF - 0.14, zfF - 0.2)], 0.075, 6, C.galv);
        tube(D.plain, [A(c0, eB + 0.14, zEaveB - 0.2), A(c1, eB + 0.14, zEaveB - 0.2)], 0.075, 6, C.galv);
        const trussAt = (a) => {
          const pF = A(a, eF, zEaveF - 0.3), pB = A(a, back + 0.1, zEaveB - 0.3), pR = A(a, oM, zRidge - 0.22);
          addBeam(D.plain, pF, pB, 0.05, C.white, 4);
          addBeam(D.plain, A(a, eF - 0.6, zEaveF - 0.08), pR, 0.06, C.white, 4);
          addBeam(D.plain, pR, A(a, eB - 0.1, zEaveB - 0.08), 0.06, C.white, 4);
          addBeam(D.plain, pR, A(a, oM, zEaveF - 0.3 + (zEaveB - zEaveF) * 0.5), 0.035, C.white, 4);
          for (const t of [0.28, 0.72]) {
            const o = eF + (back + 0.1 - eF) * t, zr = t < 0.5 ? zEaveF + (zRidge - zEaveF) * (t / 0.5) - 0.3 : zRidge + (zEaveB - zRidge) * ((t - 0.5) / 0.5) - 0.3;
            addBeam(D.plain, A(a, o, zEaveF - 0.3 + (zEaveB - zEaveF) * t), A(a, t < 0.5 ? o + 1.1 : o - 1.1, zr + (t < 0.5 ? 0.25 : 0.25)), 0.03, C.white, 4);
          }
        };
        trussAt(b0);
        if (i === nb - 1) trussAt(b1);
        for (const t of [0.22, 0.5, 0.78]) {
          const o = eF + (eB - eF) * t, zp = (t < 0.5 ? zEaveF + (zRidge - zEaveF) * (t / 0.5) : zRidge + (zEaveB - zRidge) * ((t - 0.5) / 0.5)) - 0.2;
          addBeam(D.plain, A(b0, o, zp), A(b1, o, zp), 0.045, C.galv, 4);
        }
        // a downpipe at each end of the stand
        if (i === 0 || i === nb - 1) {
          const a = i === 0 ? c0 + 0.004 : c1 - 0.004, p = E(a, back + 0.45);
          addCyl(D.plain, p[0], p[1], base - 0.1, zEaveB - 0.2, 0.05, 0.05, 6, C.galv);
        }
      }
      // front parapet rail
      addBeam(D.plain, [...E(b0, front - 0.1), base + 0.95], [...E(b1, front - 0.1), base + 0.95], 0.03, C.galv, 6);
      if (!aisle(i)) for (const a of [b0]) { const p = E(a, front - 0.1); addCyl(D.plain, p[0], p[1], base, base + 0.95, 0.03, 0.03, 6, C.galv); }
    }
    // side walls of the stand (raked)
    for (const a of [a0, a1]) {
      const pF = E(a, front), pB = E(a, back);
      const n = a === a0 ? [-(pF[1] - cy), pF[0] - cx, 0] : [pF[1] - cy, -(pF[0] - cx), 0];
      quad(S.ww, [...pF, base - 0.1], [...pB, base - 0.1], [...pB, topZ + 0.6], [...pF, base + rr], C.white, n);
      quad(S.ww, [...pF, base - 0.1], [...pB, base - 0.1], [...pB, topZ + 0.6], [...pF, base + rr], C.whiteShade, [-n[0], -n[1], 0]);
    }
    // a flag on the roofed stands
    if (s.roof) {
      const p = E((a0 + a1) / 2, (front + rd * 1.2 + back + 0.6) / 2);
      const zz = topZ + 4.35;
      addCyl(D.plain, p[0], p[1], zz, zz + 2.6, 0.04, 0.03, 6, C.white);
      const fc = colours[0];
      pushV(D.cloth, [p[0], p[1], zz + 2.55], [0, -1, 0], fc, 0, 1); pushV(D.cloth, [p[0] + 1.5, p[1], zz + 2.25], [0, -1, 0], fc, 1, 0.5); pushV(D.cloth, [p[0], p[1], zz + 1.95], [0, -1, 0], fc, 0, 0);
    }
  }
  function zt0(front, rd, rr, base, o) { return Math.max(0, Math.ceil((o - front) / rd)) * rr; }
  const seatB = makeBucket();
  {
    // moulded tip-up stadium seat facing local +x (plan): a dished pan with a rolled front lip, a contoured back that
    // curves round at the sides and leans back, on a galvanised riser bracket
    const sc = C.white, sd = mul(C.white, 0.82);
    const S3 = (u, v, w) => [u, v, w];
    const panZ = 0.42, w2 = 0.22;
    // pan: two facets (dish) and the lip
    quad(seatB, S3(-0.16, -w2, panZ + 0.01), S3(0.02, -w2, panZ - 0.01), S3(0.02, w2, panZ - 0.01), S3(-0.16, w2, panZ + 0.01), sc, UP);
    quad(seatB, S3(0.02, -w2, panZ - 0.01), S3(0.17, -w2, panZ + 0.02), S3(0.17, w2, panZ + 0.02), S3(0.02, w2, panZ - 0.01), sc, UP);
    quad(seatB, S3(0.17, -w2, panZ + 0.02), S3(0.2, -w2, panZ - 0.04), S3(0.2, w2, panZ - 0.04), S3(0.17, w2, panZ + 0.02), sd, [1, 0, 0.3]);
    quad(seatB, S3(-0.16, -w2, panZ - 0.03), S3(0.2, -w2, panZ - 0.04), S3(0.2, w2, panZ - 0.04), S3(-0.16, w2, panZ - 0.03), sd, [0, 0, -1]);
    // back: lower and upper panels leaning back, side wings wrapping forward
    const bk = [[-0.17, panZ + 0.02], [-0.21, panZ + 0.22], [-0.27, panZ + 0.44]];
    for (let k = 0; k < 2; k++) {
      const [u0, z0] = bk[k], [u1, z1] = bk[k + 1];
      quad(seatB, S3(u0, -w2 + 0.03, z0), S3(u0, w2 - 0.03, z0), S3(u1, w2 - 0.03, z1), S3(u1, -w2 + 0.03, z1), sc, [1, 0, 0.2]);
      quad(seatB, S3(u0 - 0.035, -w2 + 0.03, z0), S3(u0 - 0.035, w2 - 0.03, z0), S3(u1 - 0.035, w2 - 0.03, z1), S3(u1 - 0.035, -w2 + 0.03, z1), sd, [-1, 0, -0.2]);
      for (const s of [-1, 1]) {
        quad(seatB, S3(u0, s * (w2 - 0.03), z0), S3(u0 + 0.06, s * w2, z0), S3(u1 + 0.05, s * w2, z1), S3(u1, s * (w2 - 0.03), z1), sc, [0.6, -s, 0]);
        quad(seatB, S3(u0 - 0.035, s * (w2 - 0.03), z0), S3(u0 + 0.025, s * w2, z0), S3(u1 + 0.015, s * w2, z1), S3(u1 - 0.035, s * (w2 - 0.03), z1), sd, [-0.6, s, 0]);
      }
    }
    quad(seatB, S3(-0.305, -w2 + 0.03, panZ + 0.44), S3(-0.305, w2 - 0.03, panZ + 0.44), S3(-0.27, w2 - 0.03, panZ + 0.44), S3(-0.27, -w2 + 0.03, panZ + 0.44), sc, UP);
    // bracket: a pedestal and a foot plate (the hinge arms sit under the pan)
    addRotBox(seatB, -0.06, 0, 0.21, 0.07, 0.07, 0.4, 0, mul(C.galv, 0.9));
    addRotBox(seatB, -0.06, 0, 0.012, 0.16, 0.12, 0.024, 0, mul(C.galv, 0.8));
    for (const s of [-1, 1]) addRotBox(seatB, 0.0, s * 0.19, 0.38, 0.26, 0.025, 0.05, 0, mul(C.galv, 0.85));
  }

  // =====================================================================================================================
  // 6. SCOREBOARD, FLOODLIGHT MASTS, NETS, SHED, ROLLER, COVERS
  // =====================================================================================================================
  {
    const sb = st.scoreboard;
    if (sb?.pos) {
      const [x, y] = sb.pos, w = sb.width ?? 9.6, h = sb.height ?? 5.2;
      const yaw = sb.yaw ?? 0;
      const F = new Frame2D(x, y, 0, yaw);
      const g = Math.min(meshH(x - w / 2, y), meshH(x + w / 2, y), meshH(x, y + 1.2)) - 0.2;
      const zb = Math.max(g + 0.2, Z) + 1.7, zt = zb + h;
      F.box(S.ww, -w / 2 - 0.3, -0.6, zb - 0.3, w / 2 + 0.3, 1.6, zt + 0.3, C.white);
      F.gableRoof(S.roof, -w / 2 - 0.8, w / 2 + 0.8, -1.2, 2.2, zt + 0.25, zt + 1.7, C.tile, 1.8);
      F.gableWall(S.ww, -w / 2 - 0.3, -0.6, 1.6, zt + 0.3, zt + 1.6, false, C.white);
      F.gableWall(S.ww, w / 2 + 0.3, -0.6, 1.6, zt + 0.3, zt + 1.6, true, C.white);
      for (const u of [-w / 2, -w / 6, w / 6, w / 2]) F.box(D.plain, u - 0.14, -0.2, g, u + 0.14, 0.08, zb - 0.3, C.white);
      // face (sign atlas) and a little railed gantry for the scorers
      const n = [Math.sin(yaw), -Math.cos(yaw), 0];
      signs.push([[F.pt(-w / 2, -0.62, zb), F.pt(w / 2, -0.62, zb), F.pt(w / 2, -0.62, zt), F.pt(-w / 2, -0.62, zt)], NAME_H / ATLAS_H, 1, n]);
      F.box(D.plain, -w / 2 - 0.3, -1.4, zb - 0.42, w / 2 + 0.3, -0.6, zb - 0.3, C.teak);
      F.box(D.plain, -w / 2 - 0.3, -1.42, zb + 0.6, w / 2 + 0.3, -1.36, zb + 0.66, C.white);
      // painted timber surround and mullions framing the face, a drip board, gantry posts, a steel stair at the side
      // and a louvred gable vent: a working manual board, not a slab
      F.box(D.plain, -w / 2 - 0.22, -0.72, zb - 0.22, w / 2 + 0.22, -0.6, zb, C.greenDeep);
      F.box(D.plain, -w / 2 - 0.22, -0.72, zt, w / 2 + 0.22, -0.6, zt + 0.22, C.greenDeep);
      for (const u of [-w / 2 - 0.22, w / 2]) F.box(D.plain, u, -0.72, zb - 0.22, u + 0.22, -0.6, zt + 0.22, C.greenDeep);
      F.box(D.plain, -w / 2 - 0.35, -0.95, zt + 0.22, w / 2 + 0.35, -0.6, zt + 0.3, C.white);
      for (let k = -3; k <= 3; k++) F.box(D.plain, k * (w / 8) - 0.025, -1.42, zb - 0.3, k * (w / 8) + 0.025, -1.36, zb + 0.62, C.white);
      {
        const nS = Math.max(4, Math.round((zb - 0.42 - g) / 0.2)), us = w / 2 + 0.45, ue = w / 2 + 1.2, vTop = -1.0, vBot = vTop + nS * 0.24;
        for (let k = 0; k < nS; k++) {
          const zs = g + (k + 1) * ((zb - 0.42 - g) / nS), vs = vBot - (k + 1) * 0.24;
          F.box(D.plain, us, vs, zs - 0.04, ue, vs + 0.26, zs, C.steel);
        }
        for (const u of [us, ue]) addBeam(D.plain, F.pt(u, vBot, g), F.pt(u, vTop, zb - 0.42), 0.03, C.galv, 4);
        addBeam(D.plain, F.pt(ue + 0.04, vBot, g + 0.95), F.pt(ue + 0.04, vTop, zb + 0.5), 0.022, C.galv, 4);
        addBeam(D.plain, F.pt(ue + 0.04, vBot, g), F.pt(ue + 0.04, vBot, g + 0.95), 0.022, C.galv, 4);
      }
      for (const s of [-1, 1]) {
        const ug = s * (w / 2 + 0.31);
        for (let z = zt + 0.45; z < zt + 1.2; z += 0.14) F.box(D.plain, ug - s * 0.02, -0.35, z, ug + s * 0.02, 1.35, z + 0.05, C.whiteShade);
      }
      const pc = F.pt(0, 0.5, 0);
      obstBox(pc[0], pc[1], g, zt, w / 2 + 0.4, 1.2, yaw);
    }
  }
  const lampFaces = [];
  for (const m of st.masts || []) {
    const [x, y] = m.pos, H = m.height ?? 34;
    const g = Math.min(meshH(x, y), meshH(x + 1, y + 1), meshH(x - 1, y - 1)) - 0.3;
    // plinth and tapered pole (shell), the head frame (shell) facing the middle of the ground
    addRotBox(S.stone, x, y, g + 0.6, 2.2, 2.2, 1.2, 0, C.stone);
    addCyl(S.stone, x, y, g + 1.2, g + H, 0.48, 0.26, 10, C.galv, 3, false);
    const toC = Math.atan2(cy - y, cx - x);
    const hz = g + H;
    const F = new Frame2D(x, y, 0, toC - Math.PI / 2);   // local v points to the ground's middle
    const tilt = 0.42;
    const rowsL = 4, colsL = 6, lw = 0.78, lh = 0.62;
    const Wd = colsL * lw, Ht = rowsL * lh;
    const P = (u, w) => F.pt(u, 0.4 + Math.sin(tilt) * (w - Ht / 2), hz + 1.6 + Math.cos(tilt) * (w - Ht / 2));
    // frame (shell)
    for (const w of [0, Ht]) addBeam(S.stone, P(-Wd / 2 - 0.2, w), P(Wd / 2 + 0.2, w), 0.09, mul(C.galv, 0.85), 4);
    for (const u of [-Wd / 2 - 0.2, Wd / 2 + 0.2]) addBeam(S.stone, P(u, -0.1), P(u, Ht + 0.1), 0.09, mul(C.galv, 0.85), 4);
    addBeam(S.stone, [x, y, hz - 0.2], P(0, Ht / 2), 0.16, C.galv, 6);
    // lamp housings (detail) and their faces (glow)
    const nF = [Math.cos(toC), Math.sin(toC), -Math.sin(tilt)];
    for (let r = 0; r < rowsL; r++) {
      for (let c = 0; c < colsL; c++) {
        const u0 = -Wd / 2 + c * lw + 0.06, u1 = u0 + lw - 0.12, w0 = r * lh + 0.06, w1 = w0 + lh - 0.12;
        const q = [P(u0, w0), P(u1, w0), P(u1, w1), P(u0, w1)];
        const off = (p, k) => [p[0] + nF[0] * k, p[1] + nF[1] * k, p[2] + nF[2] * k];
        quad(D.plain, off(q[0], -0.22), off(q[1], -0.22), off(q[2], -0.22), off(q[3], -0.22), C.iron, [-nF[0], -nF[1], -nF[2]]);
        for (let e = 0; e < 4; e++) quad(D.plain, off(q[e], -0.22), off(q[(e + 1) % 4], -0.22), off(q[(e + 1) % 4], 0.02), off(q[e], 0.02), mul(C.iron, 1.3));
        quad(D.glow, off(q[0], 0.03), off(q[1], 0.03), off(q[2], 0.03), off(q[3], 0.03), C.lamp, nF);
      }
    }
    lampFaces.push(P(0, Ht / 2));
    obstBox(x, y, g, g + 6, 1.1, 1.1, 0);
    // service ladder up the pole
    addBeam(D.plain, [x + 0.42, y, g + 1.2], [x + 0.3, y, g + H - 1], 0.025, C.steel, 4);
  }
  {
    // practice nets: green mats with creases, a steel cage with netting walls and roof
    const n = st.nets;
    if (n?.center) {
      const [x, y] = n.center, L = n.length ?? 22, lanes = n.lanes ?? 3, lw = n.laneW ?? 3.6, H = n.height ?? 3.6;
      const W = lanes * lw, g = Z + 0.03;
      box(D.plain, x, y, g - 0.05, g + 0.02, L / 2 + 0.6, W / 2 + 0.3, 0, mul(C.mat, 0.8));
      for (let k = 0; k < lanes; k++) {
        const yy = y - W / 2 + lw * (k + 0.5);
        box(D.plain, x, yy, g, g + 0.025, L / 2, 1.3, 0, C.mat);
        for (const xx of [x - L / 2 + 2.2, x - L / 2 + 2.2 + 1.22, x + L / 2 - 2.2]) box(D.plain, xx, yy, g + 0.025, g + 0.03, 0.025, 1.3, 0, C.white);
        // a set of stumps at the batting end
        for (const dy of [-0.096, 0, 0.096]) addCyl(D.plain, x - L / 2 + 2.2, yy + dy, g, g + 0.71, 0.017, 0.017, 6, C.ash);
        walkQuad([x - L / 2, yy - lw / 2, g + 0.03], [x + L / 2, yy - lw / 2, g + 0.03], [x + L / 2, yy + lw / 2, g + 0.03], [x - L / 2, yy + lw / 2, g + 0.03]);
      }
      // cage: posts and top rails
      for (let k = 0; k <= lanes; k++) {
        const yy = y - W / 2 + lw * k;
        for (const xx of [x - L / 2, x - L / 2 + L * 0.5, x + L / 2 - 6]) addCyl(D.plain, xx, yy, g, g + H, 0.045, 0.045, 6, C.steel);
        addBeam(D.plain, [x - L / 2, yy, g + H], [x + L / 2 - 6, yy, g + H], 0.03, C.steel, 4);
        // side netting (walls between lanes), back netting and roof
        quad(D.net, [x - L / 2, yy, g], [x + L / 2 - 6, yy, g], [x + L / 2 - 6, yy, g + H], [x - L / 2, yy, g + H], C.net, [0, 1, 0], [[0, 0], [(L - 6) / 0.1, 0], [(L - 6) / 0.1, H / 0.1], [0, H / 0.1]]);
        obstBox(x - 3, yy, g, g + H, (L - 6) / 2, 0.06, 0);
      }
      quad(D.net, [x - L / 2, y - W / 2, g], [x - L / 2, y + W / 2, g], [x - L / 2, y + W / 2, g + H], [x - L / 2, y - W / 2, g + H], C.net, [1, 0, 0], [[0, 0], [W / 0.1, 0], [W / 0.1, H / 0.1], [0, H / 0.1]]);
      quad(D.net, [x - L / 2, y - W / 2, g + H], [x + L / 2 - 6, y - W / 2, g + H], [x + L / 2 - 6, y + W / 2, g + H], [x - L / 2, y + W / 2, g + H], C.net, UP, [[0, 0], [(L - 6) / 0.1, 0], [(L - 6) / 0.1, W / 0.1], [0, W / 0.1]]);
      obstBox(x - L / 2, y, g, g + H, 0.06, W / 2, 0);
    }
    // groundsman's shed: timber, pitched roof, double doors
    const sh = st.shed;
    if (sh?.center) {
      const [x, y] = sh.center, [w, d] = sh.size || [8, 5];
      const F = new Frame2D(x, y, 0, sh.yaw || 0);
      const g = Math.min(meshH(x - w / 2, y - d / 2), meshH(x + w / 2, y + d / 2), Z) - 0.2;
      F.box(D.plain, -w / 2, -d / 2, g, w / 2, d / 2, Z + 0.2, C.stone);
      F.box(D.plain, -w / 2 + 0.1, -d / 2 + 0.1, Z + 0.2, w / 2 - 0.1, d / 2 - 0.1, Z + 2.8, C.green);
      F.gableRoof(D.plain, -w / 2 - 0.4, w / 2 + 0.4, -d / 2 - 0.4, d / 2 + 0.4, Z + 2.7, Z + 4.1, C.tile, 1.8);
      F.gableWall(D.plain, -w / 2 + 0.1, -d / 2 + 0.1, d / 2 - 0.1, Z + 2.8, Z + 4.0, false, C.green);
      F.gableWall(D.plain, w / 2 - 0.1, -d / 2 + 0.1, d / 2 - 0.1, Z + 2.8, Z + 4.0, true, C.green);
      F.box(D.plain, -1.6, -d / 2 + 0.02, Z + 0.2, 1.6, -d / 2 + 0.09, Z + 2.5, C.cream);
      F.box(D.plain, -0.04, -d / 2 - 0.01, Z + 0.2, 0.04, -d / 2 + 0.02, Z + 2.5, C.teakDark);
      for (const u of [-2.9, 2.9]) F.box(D.plain, u - 0.5, -d / 2 + 0.03, Z + 1.3, u + 0.5, -d / 2 + 0.1, Z + 2.2, C.cream);
      obstBox(x, y, g, Z + 3, w / 2, d / 2, sh.yaw || 0);
    }
    // heavy roller: a big drum in a steel yoke with a long handle
    const ro = st.roller;
    if (ro?.pos) {
      const [x, y] = ro.pos, yaw = ro.yaw || 0;
      const F = new Frame2D(x, y, 0, yaw);
      const r = 0.62, len = 1.9, g = meshH(x, y) + 0.02;
      const steps = 16;
      for (let i = 0; i < steps; i++) {
        const a0 = (i / steps) * Math.PI * 2, a1 = ((i + 1) / steps) * Math.PI * 2;
        const P = (a, v) => F.pt(Math.cos(a) * r, v, g + r + Math.sin(a) * r);
        quad(D.plain, P(a0, -len / 2), P(a1, -len / 2), P(a1, len / 2), P(a0, len / 2), C.roller, F.pt(Math.cos((a0 + a1) / 2), 0, Math.sin((a0 + a1) / 2)).map((v, k) => v - [x, y, 0][k]));
        for (const s of [-1, 1]) tri(D.plain, F.pt(0, s * len / 2, g + r), P(a0, s * len / 2), P(a1, s * len / 2), mul(C.roller, 0.8), [-Math.sin(yaw) * s, Math.cos(yaw) * s, 0]);
      }
      for (const s of [-1, 1]) addBeam(D.plain, F.pt(0, s * (len / 2 + 0.06), g + r), F.pt(-2.4, s * 0.25, g + 1.0), 0.04, C.iron, 6);
      addBeam(D.plain, F.pt(-2.4, -0.45, g + 1.0), F.pt(-2.4, 0.45, g + 1.0), 0.04, C.iron, 6);
      const pc = F.pt(-0.6, 0, 0);
      obstBox(pc[0], pc[1], g, g + 1.3, 1.6, 1.1, yaw);
    }
    // rolled-up covers: long tarpaulin rolls on wheeled frames
    const cv = st.covers;
    if (cv?.pos) {
      const [x, y] = cv.pos, yaw = cv.yaw || 0, L = cv.length ?? 7;
      const F = new Frame2D(x, y, 0, yaw);
      for (let k = 0; k < (cv.rolls ?? 2); k++) {
        const v = (k - ((cv.rolls ?? 2) - 1) / 2) * 1.5;
        const g = meshH(...F.pt(0, v, 0).slice(0, 2)) + 0.02;
        const zc = g + 0.75, r = 0.42;
        const steps = 14;
        for (let i = 0; i < steps; i++) {
          const a0 = (i / steps) * Math.PI * 2, a1 = ((i + 1) / steps) * Math.PI * 2;
          const P = (a, u) => F.pt(u, v + Math.cos(a) * r, zc + Math.sin(a) * r);
          const c = i % 2 ? C.tarp : mul(C.tarpBlue, 1.0);
          const nrm = [-Math.sin(yaw) * Math.cos((a0 + a1) / 2), Math.cos(yaw) * Math.cos((a0 + a1) / 2), Math.sin((a0 + a1) / 2)];
          quad(D.plain, P(a0, -L / 2), P(a1, -L / 2), P(a1, L / 2), P(a0, L / 2), c, nrm);
        }
        for (const s of [-1, 1]) {
          const u = s * (L / 2 + 0.05);
          const P = (a) => F.pt(u, v + Math.cos(a) * r, zc + Math.sin(a) * r);
          for (let i = 0; i < steps; i++) tri(D.plain, F.pt(u, v, zc), P((i / steps) * Math.PI * 2), P(((i + 1) / steps) * Math.PI * 2), C.tarpBlue, [Math.cos(yaw) * s, Math.sin(yaw) * s, 0]);
          addBeam(D.plain, F.pt(u + s * 0.08, v, zc), F.pt(u + s * 0.08, v, g + 0.42), 0.04, C.iron, 6);
          for (const dv of [-0.32, 0.32]) addBeam(D.plain, F.pt(u + s * 0.08, v, zc - 0.1), F.pt(u + s * 0.08, v + dv, g + 0.42), 0.03, C.iron, 4);
        }
      }
      // the covers trolley: a low steel chassis on four pneumatic wheels with a towing bar, the rolls cradled on it
      {
        const nR = cv.rolls ?? 2, hv = (nR * 1.5) / 2 + 0.05, g = meshH(x, y) + 0.02, zr = g + 0.4;
        for (const sv of [-hv, hv]) addBeam(D.plain, F.pt(-L / 2 - 0.2, sv, zr), F.pt(L / 2 + 0.2, sv, zr), 0.05, C.tarpBlue, 4);
        for (const u of [-L / 2 - 0.2, -L / 4, 0, L / 4, L / 2 + 0.2]) addBeam(D.plain, F.pt(u, -hv, zr), F.pt(u, hv, zr), 0.04, C.tarpBlue, 4);
        for (const u of [-L / 2 + 0.5, L / 2 - 0.5]) {
          for (const sv of [-hv - 0.12, hv + 0.12]) {
            tube(D.plain, [F.pt(u, sv - 0.07, g + 0.22), F.pt(u, sv + 0.07, g + 0.22)], 0.22, 12, C.iron);
            for (const e of [-0.07, 0.07]) for (let i = 0; i < 12; i++) {
              const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
              tri(D.plain, F.pt(u, sv + e, g + 0.22), F.pt(u + Math.cos(a0) * 0.22, sv + e, g + 0.22 + Math.sin(a0) * 0.22), F.pt(u + Math.cos(a1) * 0.22, sv + e, g + 0.22 + Math.sin(a1) * 0.22), i % 3 ? C.iron : C.galv, [-Math.sin(yaw) * Math.sign(e), Math.cos(yaw) * Math.sign(e), 0]);
            }
            addBeam(D.plain, F.pt(u, sv, g + 0.22), F.pt(u, sv * 0.92, zr), 0.035, C.iron, 4);
          }
        }
        addBeam(D.plain, F.pt(L / 2 + 0.2, -0.4, zr), F.pt(L / 2 + 1.5, 0, g + 0.5), 0.035, C.iron, 4);
        addBeam(D.plain, F.pt(L / 2 + 0.2, 0.4, zr), F.pt(L / 2 + 1.5, 0, g + 0.5), 0.035, C.iron, 4);
        addCyl(D.plain, ...F.pt(L / 2 + 1.55, 0, 0).slice(0, 2), g + 0.42, g + 0.58, 0.07, 0.07, 6, C.iron);
      }
      const pc = F.pt(0, 0, 0);
      obstBox(pc[0], pc[1], Z, Z + 1.3, L / 2 + 0.3, ((cv.rolls ?? 2) * 1.5) / 2 + 0.2, yaw);
    }
  }
  // ---- small touches: a gravel footpath from the tram stop to the pavilion-side gate, benches on the bank, and two
  // tall flagpoles at the pavilion's entrance -----------------------------------------------------------------------
  {
    const gateDeg = (B.gates || []).includes(288) ? 288 : 270;
    const gp = E(gateDeg * DEG, 0.4), gn = En(gateDeg * DEG);
    const stn = ctx.spec?.districts?.sakuraTram?.stationPos || [cx + 2, cy - 68];
    const pts = [[stn[0] + 15.5, stn[1] + 6.0], [gp[0] + gn[0] * 12, gp[1] + gn[1] * 12 - 2], [gp[0] + gn[0] * 5, gp[1] + gn[1] * 5], [gp[0], gp[1]]];
    const zAt = (x, y) => {
      const e = Math.hypot((x - cx) / (FX + BERM_W + 1), (y - cy) / (FY + BERM_W + 1));
      return (e < 1 ? Math.max(meshH(x, y), TZ) : meshH(x, y)) + 0.045;
    };
    const gravel = cr('#b8ab92'), edgeC = cr('#8f8676');
    const W = 1.1;
    let prevL = null, prevR = null, prevE = null;
    for (let s = 0; s < pts.length - 1; s++) {
      const [ax, ay] = pts[s], [bx, by] = pts[s + 1];
      const len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / 1.2));
      for (let k = (s ? 1 : 0); k <= n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
        const tx = (bx - ax) / len, ty = (by - ay) / len;
        const L = [x - ty * W, y + tx * W], R = [x + ty * W, y - tx * W];
        const Lp = [...L, zAt(...L)], Rp = [...R, zAt(...R)];
        const Le = [L[0] - ty * 0.14, L[1] + tx * 0.14], Re = [R[0] + ty * 0.14, R[1] - tx * 0.14];
        const Lep = [...Le, zAt(...Le) + 0.03], Rep = [...Re, zAt(...Re) + 0.03];
        if (prevL) {
          quad(D.plain, prevL, prevR, Rp, Lp, gravel, UP);
          quad(D.plain, prevE[0], prevL, Lp, Lep, edgeC, UP);
          quad(D.plain, prevR, prevE[1], Rep, Rp, edgeC, UP);
        }
        prevL = Lp; prevR = Rp; prevE = [Lep, Rep];
      }
    }
    // park benches along the top of the bank, facing the middle (teak slats on cast-iron ends)
    const benchDeg = [8, 30, 50, 98, 116, 136, 164, 176, 332, 358];
    for (const d of benchDeg) {
      const a = d * DEG, taper = taperOf(d);
      if (taper < 0.6) continue;
      const p = E(a, 4.8), n = En(a), yawB = Math.atan2(-n[1], -n[0]);
      const zb = Math.max(TZ + BERM_H * taper * 0.98, meshH(p[0], p[1])) - 0.02;
      const Fb = new Frame2D(p[0], p[1], 0, yawB - Math.PI / 2);   // local v points at the middle
      for (let sl = 0; sl < 4; sl++) Fb.box(D.plain, -0.9, -0.22 + sl * 0.11 - 0.0, zb + 0.43, 0.9, -0.14 + sl * 0.11, zb + 0.47, C.teak);
      for (let sl = 0; sl < 3; sl++) Fb.box(D.plain, -0.9, -0.29, zb + 0.55 + sl * 0.12, 0.9, -0.25, zb + 0.63 + sl * 0.12, C.teak);
      for (const u of [-0.78, 0.78]) {
        Fb.box(D.plain, u - 0.03, -0.25, zb, u + 0.03, -0.2, zb + 0.9, C.iron);
        Fb.box(D.plain, u - 0.03, 0.18, zb, u + 0.03, 0.23, zb + 0.45, C.iron);
        Fb.box(D.plain, u - 0.03, -0.25, zb + 0.4, u + 0.03, 0.23, zb + 0.44, C.iron);
        Fb.box(D.plain, u - 0.035, -0.27, zb + 0.62, u + 0.035, 0.2, zb + 0.66, C.iron);
      }
      obstBox(p[0], p[1], zb, zb + 0.9, 0.9, 0.3, yawB - Math.PI / 2);
    }
    // two tall flagpoles at the pavilion's back entrance (rectangular flags in the pennant cloth draw)
    if (pv.center) {
      const Fp = new Frame2D(pv.center[0], pv.center[1], 0, pv.yaw ?? Math.PI);
      const [PW, PD] = pv.size || [28, 11.4];
      const cols = (st.flags || ['#c8312b', '#1f6fb2']).map((h) => cr(h));
      [-1, 1].forEach((su, i) => {
        const b = Fp.pt(su * (PW / 2 - 2.5), PD / 2 + 4.5, 0);
        const g = meshH(b[0], b[1]) - 0.1, Hh = 11.5;
        addRotBox(D.plain, b[0], b[1], g + 0.2, 0.7, 0.7, 0.4, 0, C.stone);
        addCyl(D.plain, b[0], b[1], g + 0.4, g + Hh, 0.08, 0.045, 8, C.white);
        addCyl(D.plain, b[0], b[1], g + Hh, g + Hh + 0.12, 0.09, 0.09, 8, C.brass);
        const c = cols[(i * 2 + 2) % cols.length], top = g + Hh - 0.15, fl = 2.7, fh = 1.6;
        const q0 = [b[0], b[1], top], q1 = [b[0] + fl, b[1] + 0.04, top - 0.08], q2 = [b[0] + fl, b[1] + 0.04, top - fh - 0.08], q3 = [b[0], b[1], top - fh];
        pushV(D.cloth, q0, [0, -1, 0], c, 0, 1); pushV(D.cloth, q1, [0, -1, 0], c, 1, 1); pushV(D.cloth, q2, [0, -1, 0], c, 1, 0);
        pushV(D.cloth, q0, [0, -1, 0], c, 0, 1); pushV(D.cloth, q2, [0, -1, 0], c, 1, 0); pushV(D.cloth, q3, [0, -1, 0], c, 0, 0);
        obstBox(b[0], b[1], g, g + 2, 0.35, 0.35, 0);
      });
    }
  }

  // =====================================================================================================================
  // 7. RIM TREES (own instancing: deodar cedars and broad oaks)
  // =====================================================================================================================
  // Full rim trees built here (not via the shared forest, which would re-batch the city): soft-shaded foliage with
  // outward/upward normals, and uv.y carrying the sway weight (0 at the root, 1 at the crown and branch tips).
  const deodarB = makeBucket(), oakB = makeBucket();
  const nrm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  // a triangle with its own per-vertex normals and sway weights
  const triN = (out, P, N, col, W) => { for (let k = 0; k < 3; k++) pushV(out, P[k], N[k], Array.isArray(col[0]) ? col[k] : col, 0, W[k]); };
  {
    const rnd = mulberry32(5150);
    // Cedrus deodara: straight trunk, whorls of long horizontal branches that droop at the tips, the tiers narrowing
    // to a soft nodding leader; each branch is a layered frond (upper sunlit face, darker under-face)
    addCyl(deodarB, 0, 0, -0.3, 15.2, 0.34, 0.08, 7, C.bark, 2, false);
    const H = 15.5, whorls = 13;
    for (let t = 0; t < whorls; t++) {
      const f = t / (whorls - 1);
      const z = 1.9 + f * (H - 2.6);
      const len = (5.0 * Math.pow(1 - f, 0.9) + 0.6) * (0.9 + 0.2 * rnd());
      const nB = t > whorls - 3 ? 5 : 8;
      const sw = 0.25 + 0.75 * f;
      for (let k = 0; k < nB; k++) {
        const ang = (k / nB) * Math.PI * 2 + t * 0.71 + rnd() * 0.35;
        const ca = Math.cos(ang), sa = Math.sin(ang), px = -sa, py = ca;
        const L = len * (0.82 + 0.3 * rnd()), droop = 0.55 + 0.6 * rnd();
        const wid = 0.55 + L * 0.2;
        // frond spine: root, middle (slightly rising), tip (drooping)
        const S = [[0, 0, z], [ca * L * 0.5, sa * L * 0.5, z + 0.25], [ca * L, sa * L, z - droop]];
        const Wd = [0.35, 1.0, 0.45];
        const top = mix3(C.deodar, [0.11, 0.17, 0.12], 0.25 + 0.35 * f), under = mul(C.deodarDark, 0.75);
        const swayW = [sw * 0.15, sw * 0.6, sw];
        const edge = (i, s) => [S[i][0] + px * wid * Wd[i] * s, S[i][1] + py * wid * Wd[i] * s, S[i][2] - 0.18 * Wd[i]];
        for (let i = 0; i < 2; i++) {
          const a0 = edge(i, -1), a1 = edge(i, 1), b0 = edge(i + 1, -1), b1 = edge(i + 1, 1);
          const mid0 = [S[i][0], S[i][1], S[i][2] + 0.12], mid1 = [S[i + 1][0], S[i + 1][1], S[i + 1][2] + 0.12];
          const nUp = nrm3([ca * 0.45, sa * 0.45, 1]);
          const nL = nrm3([ca * 0.4 - px * 0.6, sa * 0.4 - py * 0.6, 0.8]), nR = nrm3([ca * 0.4 + px * 0.6, sa * 0.4 + py * 0.6, 0.8]);
          const tc = mul(top, 0.9 + 0.2 * rnd());
          // upper face: a shallow ridge along the spine (two strips)
          triN(deodarB, [a0, b0, mid1], [nL, nL, nUp], [mul(tc, 0.9), mul(tc, 0.9), tc], [swayW[i], swayW[i + 1], swayW[i + 1]]);
          triN(deodarB, [a0, mid1, mid0], [nL, nUp, nUp], [mul(tc, 0.9), tc, tc], [swayW[i], swayW[i + 1], swayW[i]]);
          triN(deodarB, [mid0, mid1, b1], [nUp, nUp, nR], [tc, tc, mul(tc, 0.9)], [swayW[i], swayW[i + 1], swayW[i + 1]]);
          triN(deodarB, [mid0, b1, a1], [nUp, nR, nR], [tc, mul(tc, 0.9), mul(tc, 0.9)], [swayW[i], swayW[i + 1], swayW[i]]);
          // under-face
          const nDn = nrm3([ca * 0.5, sa * 0.5, -0.6]);
          triN(deodarB, [a0, a1, b1], [nDn, nDn, nDn], under, [swayW[i], swayW[i], swayW[i + 1]]);
          triN(deodarB, [a0, b1, b0], [nDn, nDn, nDn], under, [swayW[i], swayW[i + 1], swayW[i + 1]]);
        }
      }
    }
    // the nodding leader
    const lt = [0.35, 0, H + 1.1];
    for (let k = 0; k < 6; k++) {
      const a0 = (k / 6) * Math.PI * 2, a1 = ((k + 1) / 6) * Math.PI * 2;
      const r0 = 0.55;
      const p0 = [Math.cos(a0) * r0, Math.sin(a0) * r0, H - 0.6], p1 = [Math.cos(a1) * r0, Math.sin(a1) * r0, H - 0.6];
      triN(deodarB, [p0, p1, lt], [nrm3([Math.cos(a0), Math.sin(a0), 0.5]), nrm3([Math.cos(a1), Math.sin(a1), 0.5]), [0, 0, 1]], C.deodar, [0.9, 0.9, 1]);
    }
    // English oak: short trunk forking into limbs, a broad crown of lumpy leaf masses (normals blend the mass's own
    // with the whole crown's, so it shades as one soft canopy), darker inner masses
    addCyl(oakB, 0, 0, -0.3, 3.4, 0.5, 0.36, 9, C.bark, 2, false);
    const crownC = [0, 0, 7.4], cr2 = [6.4, 6.4, 4.4];
    const limbs = [];
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rnd() * 0.6, r = 2.4 + rnd() * 1.4;
      const end = [Math.cos(a) * r, Math.sin(a) * r, 5.6 + rnd() * 1.8];
      limbs.push(end);
      addBeam(oakB, [0, 0, 3.0], end, 0.2, C.bark, 6);
    }
    const masses = [[0, 0, 9.4, 3.0]];
    for (let k = 0; k < 15; k++) {
      const a = (k / 15) * Math.PI * 2 * 2.618 + rnd() * 0.4, el = -0.35 + rnd() * 1.1;
      const rr = 0.72 + rnd() * 0.25;
      masses.push([Math.cos(a) * Math.cos(el) * cr2[0] * rr * 0.62, Math.sin(a) * Math.cos(el) * cr2[1] * rr * 0.62, crownC[2] + Math.sin(el) * cr2[2] * 0.6, 1.7 + rnd() * 1.0]);
    }
    for (const [mx, my, mz, ms] of masses) {
      const su = 9, sv = 6;
      const ring = [];
      for (let j = 0; j <= sv; j++) {
        const v = (j / sv) * Math.PI - Math.PI / 2;
        const row = [];
        for (let i = 0; i < su; i++) {
          const u = (i / su) * Math.PI * 2;
          const d = [Math.cos(u) * Math.cos(v), Math.sin(u) * Math.cos(v), Math.sin(v)];
          const bump = 0.82 + 0.3 * rnd();
          const p = [mx + d[0] * ms * bump, my + d[1] * ms * bump, mz + d[2] * ms * 0.82 * bump];
          const dc = nrm3([p[0] - crownC[0], p[1] - crownC[1], (p[2] - crownC[2]) * 1.2]);
          const n = nrm3([d[0] * 0.55 + dc[0] * 0.45, d[1] * 0.55 + dc[1] * 0.45, d[2] * 0.55 + dc[2] * 0.45 + 0.15]);
          const inner = Math.hypot(mx, my) < 2.5 && mz < crownC[2] ? 0.8 : 1.0;
          const lit = 0.78 + 0.3 * Math.max(0, n[2]) + 0.08 * rnd();
          const c = mul(mix3(C.oak, C.oakLight, rnd() * 0.8), lit * inner);
          row.push([p, n, c, Math.min(1, 0.45 + Math.max(0, p[2] - 4) / 8)]);
        }
        ring.push(row);
      }
      for (let j = 0; j < sv; j++) {
        for (let i = 0; i < su; i++) {
          const q = [ring[j][i], ring[j][(i + 1) % su], ring[j + 1][(i + 1) % su], ring[j + 1][i]];
          triN(oakB, [q[0][0], q[1][0], q[2][0]], [q[0][1], q[1][1], q[2][1]], [q[0][2], q[1][2], q[2][2]], [q[0][3], q[1][3], q[2][3]]);
          triN(oakB, [q[0][0], q[2][0], q[3][0]], [q[0][1], q[2][1], q[3][1]], [q[0][2], q[2][2], q[3][2]], [q[0][3], q[2][3], q[3][3]]);
        }
      }
    }
    void limbs;
  }
  function mix3(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  const treeList = { deodar: [], oak: [] };
  {
    const rnd = mulberry32(4242);
    for (const t of st.trees || []) {
      const [x, y] = t.at;
      (treeList[t.kind] || treeList.deodar).push([[x, y, meshH(x, y) - 0.05], rnd() * Math.PI * 2, t.scale ?? 1]);
      obstBox(x, y, meshH(x, y), meshH(x, y) + 3, 0.45, 0.45, 0);
    }
  }

  // =====================================================================================================================
  // 8. MESHES
  // =====================================================================================================================
  const geometries = [], materials = [], textures = [], staticMeshes = [];
  const own = (m) => { materials.push(m); return m; };
  const plain = (params) => own(new THREE.MeshStandardMaterial({ vertexColors: true, ...params }));
  const findMesh = (grp, name) => (grp?.children || []).find((o) => o.name === name && o.isMesh && o.material?.isMeshStandardMaterial && o.visible) || null;
  const neutral = (kind, rough, ns, name) => {
    const t = getNeutralTex(viewer, kind);
    const m = plain({ map: t?.map || null, normalMap: t?.normalMap || null, roughnessMap: t?.roughnessMap || null, normalScale: new THREE.Vector2(ns, ns), roughness: rough, envMapIntensity: 0.9 });
    m.name = name;
    return m;
  };
  // shell: the city's own materials, so the static merge folds these into draws it already makes
  const shellSrc = {
    ww: [findMesh(lc?.districts?.group, 'vlc-dist-whitewash'), () => neutral('render', 0.84, 0.45, 'dream-stadium-whitewash')],
    stone: [findMesh(lc?.districts?.group, 'vlc-dist-limestone'), () => neutral('stone', 0.68, 0.65, 'dream-stadium-limestone')],
    teak: [findMesh(lc?.districts?.group, 'vlc-dist-teak'), () => neutral('wood', 0.56, 0.65, 'dream-stadium-teak')],
    roof: [findMesh(lc?.villas?.group, 'vlc-villas-roofClay'), () => neutral('tile', 0.68, 0.85, 'dream-stadium-clay')],
  };
  const sharedShell = {};
  for (const [k, bk] of Object.entries(S)) {
    if (!bk.pos.length) continue;
    const [like, mk] = shellSrc[k];
    const mat = like?.material || mk();
    const geo = buildBucketGeo(bk);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `dream-stadium-${k}`; mesh.castShadow = true; mesh.receiveShadow = true;
    matchBatch(mesh, like);
    geometries.push(geo); group.add(mesh); staticMeshes.push(mesh);
    sharedShell[k] = Boolean(like);
  }
  const lean = (geo, keepUV = false) => { if (!keepUV) geo.deleteAttribute('uv'); const m = mergeVertices(geo, 1e-5); geo.dispose(); m.computeBoundingSphere(); return m; };
  const addMesh = (bk, name, mat, { shadow = true, slim = false } = {}) => {
    if (!bk.pos.length) return null;
    const geo = slim ? lean(buildBucketGeo(bk), slim === 'uv') : buildBucketGeo(bk);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true;
    geometries.push(geo); detail.add(mesh);
    return mesh;
  };
  const turfMat = own(makeTurfMaterial(st, shared));
  const turfU = turfMat.userData.turfUniforms, FLOOD = 1.25;
  const turf = new THREE.Mesh(turfGeo, turfMat);
  turf.name = 'dream-stadium-turf'; turf.receiveShadow = true; turf.castShadow = false;
  turf.userData.noSpeckCull = true;
  geometries.push(turfGeo); detail.add(turf);

  const plainMat = plain({ roughness: 0.6 });
  plainMat.name = 'dream-stadium-detail';
  addMesh(D.plain, 'dream-stadium-detail', plainMat, { slim: true });
  const glowMat = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0 }));
  glowMat.name = 'dream-stadium-glow';
  chainCompile(glowMat, 'dream-stadium-glow', (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vStadSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vStadSkin = uv.x;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStadSkin;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = mix(diffuseColor.rgb * 0.82, vec3(0.03, 0.04, 0.05), vStadSkin);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb * mix(1.0, 0.18, vStadSkin);');
  });
  // window panes ride in the glow draw: uv.x = 1 marks them (dark glass by day, lamplight at dusk)
  for (let i = 0; i < D.glow.uv.length; i += 2) { D.glow.uv[i] = 0; D.glow.uv[i + 1] = 0; }
  for (let i = 0; i < D.skin.uv.length; i += 2) { D.skin.uv[i] = 1; D.skin.uv[i + 1] = 0; }
  for (const k of ['pos', 'nor', 'uv', 'col']) for (const x of D.skin[k]) D.glow[k].push(x);
  addMesh(D.glow, 'dream-stadium-glow', glowMat, { shadow: false, slim: 'uv' });
  // a soft halo round each floodlight head at dusk: camera-facing quads expanded in the vertex shader, additive,
  // one small draw shown only while the lamps are lit
  let halo = null;
  if (lampFaces.length) {
    const hp = [], hc = [], hi = [];
    lampFaces.forEach((p, k) => {
      const c = s2t(p[0], p[1], p[2] + 0.3);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { hp.push(c.x, c.y, c.z); hc.push(u, v); }
      hi.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    });
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(hp, 3));
    hg.setAttribute('aHalo', new THREE.Float32BufferAttribute(hc, 2));
    hg.setIndex(hi);
    const hm = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.0, 1.7), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    hm.name = 'dream-stadium-halo';
    chainCompile(hm, 'dream-stadium-halo', (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aHalo;\nvarying vec2 vHalo;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  vHalo = aHalo;
  transformed += (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * aHalo.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * aHalo.y) * 5.5;`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHalo;')
        .replace('#include <color_fragment>', `#include <color_fragment>
  { float r = length(vHalo); diffuseColor.a *= pow(max(0.0, 1.0 - r), 2.4) * 0.8 + pow(max(0.0, 1.0 - r * 2.6), 2.0) * 0.6; }`);
    });
    halo = new THREE.Mesh(hg, hm);
    halo.name = 'dream-stadium-halo'; halo.frustumCulled = false; halo.renderOrder = 4; halo.visible = false;
    geometries.push(hg); detail.add(halo);
  }
  // signs: name boards and the scoreboard face from one small canvas atlas
  const signTex = makeSignAtlas(st.name);
  if (signTex) textures.push(signTex);
  for (const [q, v0, v1, n] of signs) {
    const uv = [[0, 1 - v1], [1, 1 - v1], [1, 1 - v0], [0, 1 - v0]];
    // atlas rows run top-down: v0..v1 from the top
    const t = [[uv[0][0], 1 - v1], [uv[1][0], 1 - v1], [uv[2][0], 1 - v0], [uv[3][0], 1 - v0]];
    quad(D.sign, q[0], q[1], q[2], q[3], [1, 1, 1], n, t);
  }
  const signMat = plain({ map: signTex, roughness: 0.6 });
  signMat.name = 'dream-stadium-signs';
  addMesh(D.sign, 'dream-stadium-signs', signMat, { shadow: false, slim: 'uv' });
  // pennants (wind cloth)
  const clothMat = plain({ roughness: 0.8, side: THREE.DoubleSide });
  clothMat.name = 'dream-stadium-pennants';
  if (shared) patchWindCloth(clothMat, shared, { amp: 0.09, freq: 4.6, pinMode: 'uvx' });
  addMesh(D.cloth, 'dream-stadium-pennants', clothMat, { shadow: true, slim: 'uv' });
  // netting: a dark mesh drawn procedurally (10 cm squares) by discarding the holes
  const netMat = plain({ roughness: 0.85, side: THREE.DoubleSide });
  netMat.name = 'dream-stadium-netting';
  chainCompile(netMat, 'dream-stadium-net', (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vNetUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vNetUv = uv;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vNetUv;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  {
    vec2 g = abs(fract(vNetUv) - 0.5);
    vec2 aa = fwidth(vNetUv);
    float far = clamp(max(aa.x, aa.y) * 3.0 - 0.6, 0.0, 1.0);   // distant netting turns into a faint dither
    float line = max(1.0 - smoothstep(0.42 - aa.x, 0.42 + aa.x, 0.5 - g.x), 1.0 - smoothstep(0.42 - aa.y, 0.42 + aa.y, 0.5 - g.y));
    float keep = mix(line, step(0.72, fract(dot(gl_FragCoord.xy, vec2(0.37, 0.71)))), far);
    if (keep < 0.5) discard;
  }`);
  });
  addMesh(D.net, 'dream-stadium-netting', netMat, { shadow: false, slim: 'uv' });

  // instanced: pickets, seats (per-instance colour), trees
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v4 = new THREE.Vector3(), s4 = new THREE.Vector3(1, 1, 1), Yax = new THREE.Vector3(0, 1, 0);
  const instanced = [];
  const makeInst = (bk, list, mat, name, shadow, colourOf = null, keepUV = false) => {
    if (!list.length || !bk.pos.length) return null;
    const geo = lean(buildBucketGeo(bk), keepUV);
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    const col = new THREE.Color();
    list.forEach((it, i) => {
      const [p, a, sc = 1] = it;
      s4.setScalar(typeof sc === 'number' ? sc : 1);
      m4.compose(v4.copy(s2t(p[0], p[1], p[2])), q4.setFromAxisAngle(Yax, a), s4);
      mesh.setMatrixAt(i, m4);
      if (colourOf) { const c = colourOf(it); mesh.setColorAt(i, col.setRGB(c[0], c[1], c[2])); }
    });
    s4.setScalar(1);
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true;
    geometries.push(geo); detail.add(mesh); instanced.push(mesh);
    return mesh;
  };
  const instMat = plain({ roughness: 0.55 });
  instMat.name = 'dream-stadium-instanced';
  makeInst(picketB, pickets, instMat, 'dream-stadium-pickets', true);
  const seatMat = plain({ roughness: 0.42 });
  seatMat.name = 'dream-stadium-seats';
  makeInst(seatB, seats.map((s) => [s[0], s[1], 1, s[2]]), seatMat, 'dream-stadium-seats', true, (it) => it[3]);
  // rim trees sway with the city's wind (the villas' botanical patch: gusts, flutter, backlit translucency)
  // Real leaf-card trees (veg-species.js) drawn with the city's shared Dream leaf material when the vegetation system
  // has it: same two draws, leaf-shaped dappled shadows and the lawn grass's wind field. The faceted trees above stay
  // as the fallback.
  const leafMat = viewer?.vegetation?.dreamVeg ? viewer.vegetation.lazyMaterial('dreamLeaf') : null;
  const leafInst = (species, list, name, seed) => {
    if (!list.length) return null;
    const geo = buildDreamSpecies(species, seed, { ground: 0.05 }).parts.leaves;
    const mesh = new THREE.InstancedMesh(geo, leafMat, list.length);
    list.forEach(([p, a, sc = 1], i) => {
      s4.setScalar(sc);
      m4.compose(v4.copy(s2t(p[0], p[1], p[2])), q4.setFromAxisAngle(Yax, a), s4);
      mesh.setMatrixAt(i, m4);
    });
    s4.setScalar(1);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.name = name; mesh.castShadow = true; mesh.receiveShadow = true;
    geometries.push(geo); detail.add(mesh); instanced.push(mesh);
    return mesh;
  };
  if (leafMat) {
    leafInst('dream_deodar', treeList.deodar, 'dream-stadium-deodars', 5150);
    leafInst('dream_oak', treeList.oak, 'dream-stadium-oaks', 5151);
  } else {
    const treeMat = own(swayMaterial(lc, shared, 'dream-stadium-trees', { roughness: 0.84, translucency: 0.28, swayAmp: 0.05 }));
    delete treeMat.userData.vlcSnowRoof;
    makeInst(deodarB, treeList.deodar, treeMat, 'dream-stadium-deodars', true, null, true);
    makeInst(oakB, treeList.oak, treeMat, 'dream-stadium-oaks', true, null, true);
  }

  // ---- collision geometry ---------------------------------------------------------------------------------------------
  const geoOf = (arr) => { if (!arr.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); return g; };
  const walkGeometry = geoOf(walk), obstacleGeometry = geoOf(obst);

  // ---- lights (pooled; no light of its own): warm verandah lamps and the four floodlight heads at dusk ---------------
  const lightDefs = [], lightNight = [];
  const light = (p, color, distance, night, decay = 1.4, priority = 0.6) => { lightDefs.push({ pos: s2t(p[0], p[1], p[2]), color, distance, decay, intensity: 0, priority }); lightNight.push(night); };
  if (pv.center) {
    const F = new Frame2D(pv.center[0], pv.center[1], 0, pv.yaw ?? Math.PI);
    const hd = (pv.size?.[1] ?? 11.4) / 2, fz = pv.floorZ ?? Z + 0.72;
    for (const u of [-7, 7]) light(F.pt(u, -hd + 1.4, fz + 3.2), 0xffd9a8, 13, 6);
  }
  for (const p of lampFaces) light([p[0] + (cx - p[0]) * 0.08, p[1] + (cy - p[1]) * 0.08, p[2] - 1.0], 0xfff4e0, 90, 60, 1.0, 1.4);
  const LIGHT = { golden: 0.0, sunset: 0.35, dusk: 0.95, night: 1.0, aurora: 0.95 };
  const GLOW = { day: 0.0, overcast: 0.0, golden: 0.0, sunset: 1.6, dusk: 4.4, night: 5.0, aurora: 4.6 };

  // ---- per frame: distance cull of the detail layer (hysteresis); glow eases to the grade ------------------------------
  const lo = [cx - FX - BERM_W - 4, cy - FY - 14], hi = [cx + FX + BERM_W + 4, cy + FY + BERM_W + 4];
  let prewarm = false, near = true, glow = 0, glowTarget = 0;
  const cull = (cam) => {
    let d = 0;
    if (cam) {
      const px = cam.position.x, py = -cam.position.z, pz = cam.position.y;
      const dx = Math.max(lo[0] - px, 0, px - hi[0]), dy = Math.max(lo[1] - py, 0, py - hi[1]), dz = Math.max(0, pz - (Z + 30));
      d = Math.hypot(dx, dy, dz);
    }
    const want = d < (near ? DETAIL_FAR : DETAIL_NEAR);
    if (want !== near) near = want;
    const vis = prewarm || near;
    if (detail.visible === vis) return;
    detail.visible = vis;
    if (!vis) {
      // leaving the ground: give the GPU buffers back at once (three.js uploads them again from the CPU copies on return)
      detail.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const m of instanced) m.dispose();
      signTex?.dispose();
    }
  };
  cull(viewer?.camera);

  const trisOf = (o) => (o.geometry?.attributes?.position ? (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 : 0);
  const counts = { pickets: pickets.length, seats: seats.length, trees: treeList.deodar.length + treeList.oak.length, masts: (st.masts || []).length, walkTris: walk.length / 9, obstacleTris: obst.length / 9, lights: lightDefs.length };

  return {
    group,
    walkGeometry,
    obstacleGeometry,
    lightDefs,
    grassPoints,
    anchors: { centre: [cx, cy, Z], pavilion: pv.center || null },
    detailVisible: () => detail.visible,
    // >>> dream-cricket: the scoreboard face of the sign atlas (canvas rows below the name board), painted live by
    // cricket.js while a match is on and restored afterwards
    scoreboardFace: signTex ? { canvas: () => signTex.image, texture: () => signTex, rect: [0, NAME_H, ATLAS_W, ATLAS_H - NAME_H] } : null,
    // <<< dream-cricket
    update(dt, time, state) {
      cull(state?.camera || viewer?.camera);
      if (glow !== glowTarget) {
        glow += (glowTarget - glow) * Math.min(1, (dt || 0.016) * 2.5);
        if (Math.abs(glow - glowTarget) < 0.01) glow = glowTarget;
        glowMat.emissiveIntensity = glow;
        turfU.uFlood.value = (glow / 5) * FLOOD;
        if (halo) halo.material.opacity = Math.min(1, glow / 4.4);
      }
      if (halo) halo.visible = prewarm || glow > 0.05;
    },
    updateLighting(grade, rain, state) {
      const k = LIGHT[grade] ?? (state?.dark ? 1 : 0);
      for (let i = 0; i < lightDefs.length; i++) lightDefs[i].intensity = lightNight[i] * k;
      glowTarget = GLOW[grade] ?? (state?.dark ? 4.6 : 0);
    },
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      // compile the glow program with a lit value too (no define changes later, but keep the first frame honest)
      if (halo) halo.visible = prewarm || glow > 0.05;
      cull(viewer?.camera);
    },
    telemetry() {
      let detailTris = 0, instTris = 0, draws = 0;
      detail.traverse((o) => { if (!o.isMesh) return; draws++; if (o.isInstancedMesh) instTris += trisOf(o) * o.count; else detailTris += trisOf(o); });
      return { ...counts, shellTris: staticMeshes.reduce((n, m) => n + trisOf(m), 0), sharedShell, detailTris, instTris, detailDraws: draws, detailVisible: detail.visible, glow: Number(glow.toFixed(2)) };
    },
    dispose() {
      for (const g of geometries) g.dispose();
      for (const m of instanced) m.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      walkGeometry?.dispose(); obstacleGeometry?.dispose();
      group.clear();
      group.removeFromParent();
      lightDefs.length = 0;
    },
  };
}
