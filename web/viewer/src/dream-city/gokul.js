// Dream Lake City — Gokul, the village of Bal Krishna's childhood, with Nand Bhavan at its heart
// (spec: dream.gokul, floorforge/dream_gokul.py; see ./index.js for the module contract).
//
// A walk-in Braj hamlet on the north shore of Lago Brienz-Bhojtal beyond Vrindavan: Nand Bhavan's courtyard house
// (./gokul-nandbhavan.js, furnished by ./gokul-props.js), its gaushala and cows (./gokul-cattle.js), six neighbouring
// huts, the lane, a well, the banyan chaupal, a lotus pond and the ghat with its boat (./gokul-village.js). Mud, lime,
// timber, thatch and clay tile; post-and-lintel openings only.
//
// Budget: nothing of the village is folded into the city's static draws. All of it lives in one detail group that is
// shown only while the village is large on screen (projected size, with hysteresis); hidden, its geometry and the
// atlas go back to the driver at once (three.js re-uploads from the CPU copies on return), so the city's hero and
// panorama views pay nothing. Inside: about twenty draws (one per material, one instanced draw for every flower), one
// 1024 x 512 atlas, no runtime material or shader changes (flames, smoke, motes and glow animate through uniforms).
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';
import { chainCompile } from '../lake-city/pbr.js';
import { quantizeStaticGeometry } from '../lake-city/geometry-quantize.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bucket, Soup, Frame, lin } from './gokul-kit.js';
import { cellAt, cellUV, makeGokulAtlas } from './gokul-atlas.js';
import { buildNandBhavan } from './gokul-nandbhavan.js';
import { furnishNandBhavan } from './gokul-props.js';
import { buildVillage } from './gokul-village.js';
import { enrichGokul } from './gokul-life.js';
import { buildCattle } from './gokul-cattle.js';

// camera distance to the village bounds (m) at which the detail appears / goes (hysteresis): from Vrindavan's east
// edge it is there, from the hero garden, the panorama and the far shore it is not
const SHOW_D = 95, HIDE_D = 125;
const LAMP = { day: 0, overcast: 0.15, golden: 0.2, sunset: 0.75, dusk: 1, night: 1, aurora: 1 };
const GLOW = { day: 0.0, overcast: 0.2, golden: 0.35, sunset: 1.2, dusk: 2.4, night: 2.6, aurora: 2.4 };
const SHAFT = { day: 0.55, golden: 1.0, sunset: 0.7, overcast: 0.0, dusk: 0, night: 0, aurora: 0 };
// warm bounce inside the roofed rooms: indirect-light tint (rgb) and an ochre fill (a), per grade
const WARM = { day: [1.2, 1.02, 0.8, 0.07], golden: [1.22, 1.0, 0.76, 0.06], overcast: [1.1, 1.0, 0.86, 0.05], sunset: [1.15, 0.96, 0.74, 0.035],
  dusk: [1.05, 0.92, 0.78, 0.0], night: [1.0, 0.92, 0.8, 0.0], aurora: [1.0, 0.95, 0.9, 0.0] };

export function buildGokul(ctx) {
  const { lc, viewer } = ctx;
  const gk = ctx.dream?.gokul;
  const sampler = ctx.sampler || lc?.sampler;
  if (!gk?.house || !sampler) return null;
  const shared = ctx.shared || lc?.sharedUniforms || null;
  const group = new THREE.Group();
  group.name = 'dream-gokul';
  const detail = new THREE.Group();
  detail.name = 'dream-gokul-detail';
  group.add(detail);
  const geometries = [], materials = [], textures = [];

  // ---- buckets ---------------------------------------------------------------------------------------------------------
  const K = {
    plaster: new Bucket('plaster'), timber: new Bucket('timber'), tile: new Bucket('tile'), thatch: new Bucket('thatch'), earth: new Bucket('earth'),
    floor: new Bucket('floor'), stone: new Bucket('stone'), clay: new Bucket('clay'), brass: new Bucket('brass'), cloth: new Bucket('cloth', { sway: true }),
    decal: new Bucket('decal'), bark: new Bucket('bark'), cattle: new Bucket('cattle', { anim: true }), glow: new Bucket('glow'), water: new Bucket('water'),
    swing: new Bucket('swing'), boat: new Bucket('boat'),
    walk: new Soup(), obst: new Soup(),
    flowers: [], flames: [], smoke: [], lights: [], plants: [], grassObstacles: [], soot: [], shafts: [],
    sampler, gk,
    /** soot above a lamp / hearth: plan point and radius (the stain rises up the wall and onto the ceiling) */
    sootAt(p, r) { if (K.soot.length < 16 * 4) { const q = s2t(p[0], p[1], p[2]); K.soot.push(q.x, q.y, q.z, r); } },
    flower(p, s, kind = 'marigold') { K.flowers.push(p[0], p[1], p[2], s, FLOWER[kind] ?? 0); },
    flame(p, s = 1) { K.flames.push(p[0], p[1], p[2], s); },
    light(p, color, distance, level, { priority = 2, kind = 'lamp' } = {}) {
      K.lights.push({ pos: s2t(p[0], p[1], p[2]), color, distance, decay: 2, intensity: 0, priority, level, kind });
    },
  };
  K.cloth.defUV = cellAt('white', 0.5, 0.5); K.decal.defUV = cellAt('white', 0.5, 0.5);
  K.tile.defUV = cellAt('white', 0.5, 0.5); K.thatch.defUV = cellAt('thatch', 0.5, 0.5);
  const house = buildNandBhavan(K, gk);
  const furn = furnishNandBhavan(K, gk, house) || {};
  enrichGokul(K, gk, house);
  const village = buildVillage(K, gk);
  if (!gk.gaushala.living) buildCattle(K, gk);   // (alive: ./vrindavan-avatars.js moves the herd)

  // ---- materials ---------------------------------------------------------------------------------------------------------
  const atlas = makeGokulAtlas();
  if (atlas) textures.push(atlas);
  const own = (m) => { materials.push(m); return m; };
  const std = (name, p) => { const m = own(new THREE.MeshStandardMaterial({ vertexColors: true, ...p })); m.name = name; return m; };
  const M = {
    plaster: std('gokul-lime-plaster', { roughness: 0.93 }),
    timber: std('gokul-timber', { roughness: 0.72 }),
    tile: std('gokul-clay-tile-roof', { roughness: 0.86, map: atlas }),
    thatch: std('gokul-thatch', { roughness: 0.97, map: atlas }),
    earth: std('gokul-earth-paving', { roughness: 0.96 }),
    floor: std('gokul-floor-lipai', { roughness: 0.82 }),
    stone: std('gokul-sandstone', { roughness: 0.84 }),
    clay: std('gokul-terracotta-ware', { roughness: 0.9 }),
    brass: std('gokul-brass', { roughness: 0.3, metalness: 0.88 }),
    bark: std('gokul-tree-bark', { roughness: 0.95 }),
    cattle: std('gokul-cattle-figure', { roughness: 0.68 }),
    cloth: std('gokul-cloth', { roughness: 0.86, map: atlas, alphaTest: 0.42, side: THREE.DoubleSide }),
    decal: std('gokul-mandana-decal', { roughness: 0.9, map: atlas, alphaTest: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    glow: std('gokul-lamp-glow', { roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0 }),
    water: std('gokul-pond-water', { roughness: 0.1, metalness: 0.0, envMapIntensity: 1.4 }),
  };
  M.swing = M.timber; M.boat = M.timber;
  // the glow draw: emissive follows the vertex colour (warm flame-lit lantern glass, chulha embers)
  chainCompile(M.glow, 'gokul-glow', (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vColor.rgb;');
  });
  // ---- hand-made surfaces: lime-wash over mud, geru dado, gobar-mitti floors, soot, warm bounce indoors ---------------
  // All world-space and procedural (no textures): value noise for the tone and a micro-relief normal, a wavy hand-painted
  // dado edge with a lime line and geru dots, splash-back at the foot of walls, rain streaks, soot plumes over lamps and
  // the chulha (uGkSoot), and inside the roofed rooms a warm bounce (the lime and the lipai floor throw ochre light back).
  const H0 = gk.house, [hcx, hcy] = H0.center, [hhu, hhv] = H0.half, [c0u, c0v, c1u, c1v] = H0.court;
  const sootArr = [];
  for (let i = 0; i < 16; i++) sootArr.push(new THREE.Vector4(0, -999, 0, 0.001));
  const hutRects = (gk.huts || []).filter((h) => h.open).slice(0, 2).map((h) => {
    const sw = Math.abs(Math.sin(h.yaw)) > 0.5, hu = (sw ? h.size[1] : h.size[0]) / 2, hv = (sw ? h.size[0] : h.size[1]) / 2;
    return new THREE.Vector4(h.center[0] - hu, -(h.center[1] + hv), h.center[0] + hu, -(h.center[1] - hv));
  });
  while (hutRects.length < 2) hutRects.push(new THREE.Vector4(0, 0, -1, -1));
  const SU = {
    uGkSoot: { value: sootArr },
    uGkHouse: { value: new THREE.Vector4(hcx - hhu, -(hcy + hhv), hcx + hhu, -(hcy - hhv)) },
    uGkCourt: { value: new THREE.Vector4(hcx + c0u, -(hcy + c1v), hcx + c1u, -(hcy + c0v)) },
    uGkHuts: { value: hutRects },
    uGkRoofY: { value: gk.house.floorZ + gk.house.wallTop - 0.05 },
    uGkWarm: { value: new THREE.Vector4(1.12, 0.98, 0.8, 0.05) },
  };
  const GK_NOISE = `
uniform vec4 uGkSoot[16];
uniform vec4 uGkHouse; uniform vec4 uGkCourt; uniform vec4 uGkHuts[2]; uniform float uGkRoofY; uniform vec4 uGkWarm;
varying vec3 vGkW; varying vec3 vGkN;
float gkH3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gkN3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gkH3(i), gkH3(i + vec3(1, 0, 0)), f.x), mix(gkH3(i + vec3(0, 1, 0)), gkH3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(gkH3(i + vec3(0, 0, 1)), gkH3(i + vec3(1, 0, 1)), f.x), mix(gkH3(i + vec3(0, 1, 1)), gkH3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float gkInRect(vec2 q, vec4 r) { return step(r.x, q.x) * step(q.x, r.z) * step(r.y, q.y) * step(q.y, r.w); }
float gkInside() {
  vec2 q = vGkW.xz;
  float inH = gkInRect(q, uGkHouse) * (1.0 - gkInRect(q, uGkCourt)) * step(vGkW.y, uGkRoofY);
  float inT = max(gkInRect(q, uGkHuts[0]), gkInRect(q, uGkHuts[1])) * step(vGkW.y, 2.4);
  return max(inH, inT);
}
float gkSoot() {
  float k = 0.0;
  for (int i = 0; i < 16; i++) {
    vec4 s = uGkSoot[i]; vec3 d = vGkW - s.xyz;
    d.y = d.y > 0.0 ? d.y * 0.42 : -d.y * 2.6;
    k = max(k, 1.0 - smoothstep(0.0, s.w, length(d)));
  }
  return k;
}
`;
  const surface = (mat, tag, o) => chainCompile(mat, `gokul-surf-${tag}`, (shader) => {
    Object.assign(shader.uniforms, SU);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGkW;\nvarying vec3 vGkN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vGkW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n  vGkN = normalize(mat3(modelMatrix) * objectNormal);');
    let col = '';
    if (o.plaster) col += `
  {
    vec3 wN = normalize(vGkN); float vert = 1.0 - smoothstep(0.35, 0.75, abs(wN.y));
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    float limeK = smoothstep(0.5, 0.66, lum);
    float n1 = gkN3(vGkW * 0.9), n2 = gkN3(vGkW * 3.3), n3 = gkN3(vGkW * 0.21 + 7.0);
    // lime-wash over mud: off-white drifting to pale ochre where the wash is thin, never two metres alike
    vec3 ochre = diffuseColor.rgb * vec3(0.96, 0.84, 0.64);
    diffuseColor.rgb = mix(diffuseColor.rgb, ochre, limeK * smoothstep(0.35, 0.85, n3 * 0.8 + n1 * 0.2) * 0.5);
    diffuseColor.rgb *= 1.0 - 0.07 * (n2 - 0.5) - 0.05 * (n1 - 0.5);
    // geru dado about 0.9 m above the floors with a wavy, hand-painted edge, a lime line and a row of geru dots above
    float edge = 1.24 + 0.018 * sin(vGkW.x * 3.1 + vGkW.z * 2.7) + 0.016 * (n2 - 0.5);
    float y = vGkW.y;
    float dado = vert * limeK * (1.0 - smoothstep(edge - 0.004, edge + 0.004, y)) * step(0.36, y) * step(y, 1.6);
    vec3 geru = vec3(0.34, 0.075, 0.032) * (0.85 + 0.3 * n2) * (0.92 + 0.16 * n1);
    diffuseColor.rgb = mix(diffuseColor.rgb, geru, dado);
    float line = vert * limeK * smoothstep(edge - 0.002, edge + 0.006, y) * (1.0 - smoothstep(edge + 0.028, edge + 0.036, y)) * step(y, 1.6);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.9, 0.82), line);
    float al = (vGkW.x + vGkW.z) * 7.0, dy = (y - edge - 0.085) * 7.0;
    float dots = vert * limeK * (1.0 - smoothstep(0.08, 0.12, length(vec2(fract(al) - 0.5, dy)))) * step(y, 1.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, geru * 1.1, dots);
    // splash-back at the foot of the walls, rain streaks from the parapets
    float splash = vert * (1.0 - smoothstep(0.0, 0.42 + 0.25 * n1, y + 0.25)) * (0.55 + 0.45 * n2);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.55, 0.47), splash * 0.75);
    float st = smoothstep(0.62, 0.9, gkN3(vec3((vGkW.x + vGkW.z) * 6.5, y * 0.32, 3.0))) * smoothstep(1.6, 3.2, y) * vert * (1.0 - gkInside());
    diffuseColor.rgb *= 1.0 - st * 0.16 * (0.6 + 0.4 * n2);
  }`;
    if (o.lipai) col += `
  {
    // gobar-mitti lipai: warm ochre-tan, hand-swept arcs, the odd darker patch where it was re-plastered
    vec3 wN = normalize(vGkN);
    float gkFlat = smoothstep(0.7, 0.9, wN.y);
    float inHouse = ${o.earth ? 'gkInRect(vGkW.xz, uGkHouse)' : '1.0'};
    float n1 = gkN3(vGkW * 1.3), n3 = gkN3(vGkW * 0.3 + 3.0);
    vec3 lipai = vec3(0.4, 0.25, 0.12) * (0.88 + 0.24 * n3) * (0.94 + 0.12 * n1);
    float k = gkFlat * inHouse * ${o.earth ? '0.85' : '0.9'};
    vec2 q = vGkW.xz / 0.85; vec2 cid = floor(q); vec2 f = fract(q) - 0.5;
    float h = gkH3(vec3(cid, 1.0));
    vec2 c = vec2(h - 0.5, -0.9 + 0.3 * gkH3(vec3(cid, 2.0)));
    float r = length(f - c);
    float arcs = sin(r * 46.0 + h * 6.28) * (1.0 - smoothstep(0.6, 1.1, r));
    lipai *= 1.0 + 0.022 * arcs * (0.5 + 0.5 * gkN3(vGkW * 2.0)) + 0.035 * (gkN3(vGkW * 8.0) - 0.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, lipai, k);
  }`;
    if (o.soot) col += `
  {
    float sk = gkSoot();
    diffuseColor.rgb *= 1.0 - 0.72 * sk * sk;
  }`;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + GK_NOISE)
      .replace('#include <color_fragment>', '#include <color_fragment>' + col);
    if (o.bump) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  {
    // trowelled micro-relief: a soft undulation and finer grit, as a derivative bump on the shading normal
    float gh = (gkN3(vGkW * 1.6) * 0.012 + gkN3(vGkW * 5.5) * 0.0035 + gkN3(vGkW * 19.0) * 0.0008) * ${o.bump.toFixed(2)};
    vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
    vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
    float det = dot(dpx, r1);
    vec2 dh = vec2(dFdx(gh), dFdy(gh));
    vec3 grad = sign(det) * (dh.x * r1 + dh.y * r2);
    normal = normalize(abs(det) * normal - grad);
  }`);
    if (o.lipai) shader.fragmentShader = shader.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, 0.5 + 0.25 * gkN3(vGkW * 2.1), smoothstep(0.7, 0.9, normalize(vGkN).y) * ${o.earth ? 'gkInRect(vGkW.xz, uGkHouse) * 0.6' : '0.8'});`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  {
    float ins = gkInside();
    reflectedLight.indirectDiffuse *= mix(vec3(1.0), uGkWarm.rgb, ins);
    reflectedLight.indirectDiffuse += diffuseColor.rgb * uGkWarm.a * ins * vec3(1.0, 0.78, 0.52);
  }`);
  });
  // cloth, torans and leaves sway in the shared wind (aSway: 0 pinned .. 1 free)
  if (shared) {
    chainCompile(M.cloth, 'gokul-cloth-sway', (shader) => {
      shader.uniforms.uGkTime = shared.uTime; shader.uniforms.uGkWind = shared.uWindDir; shader.uniforms.uGkWindStr = shared.uWindStrength || { value: 1 };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSway;\nuniform float uGkTime;\nuniform vec2 uGkWind;\nuniform float uGkWindStr;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz;
    float g = 0.55 + 0.45 * sin(uGkTime * 1.3 + wp.x * 0.35 + wp.z * 0.27);
    float f = sin(uGkTime * 6.1 + wp.x * 9.0 + wp.z * 7.0) * 0.35;
    vec2 wd = normalize(uGkWind + vec2(1e-4));
    transformed += vec3(wd.x, 0.0, wd.y) * aSway * 0.045 * uGkWindStr * (g + f) + vec3(0.0, 0.012 * aSway * f, 0.0);
  }`);
    });
  }
  surface(M.plaster, 'plaster', { plaster: true, soot: true, bump: 1 });
  surface(M.floor, 'floor', { lipai: true, soot: false, bump: 0.5 });
  surface(M.earth, 'earth', { lipai: true, earth: true, bump: 0.6 });
  surface(M.timber, 'timber', { soot: true });
  surface(M.stone, 'stone', { bump: 0.8 });
  surface(M.clay, 'clay', { soot: false });
  surface(M.cloth, 'cloth', {});
  surface(M.cattle, 'cattle', {});
  // idle life for the cattle (rig data from gokul-cattle.js): head turns and dips, ears flick, tails swish, jaws chew,
  // calves nuzzle. Rotations about each part's pivot; each animal has its own phase so no two move together.
  chainCompile(M.cattle, 'gokul-cattle-rig', (shader) => {
    shader.uniforms.uGkTime = shared?.uTime || { value: 0 };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aAnim; attribute vec4 aAnim2; uniform float uGkTime;
vec3 gkRot(vec3 p, vec3 c, vec3 ax, float a) { vec3 d = p - c; float cs = cos(a), sn = sin(a); return c + d * cs + cross(ax, d) * sn + ax * dot(ax, d) * (1.0 - cs); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  if (aAnim.w > 0.5) {
    float part = aAnim.w; vec3 pv = aAnim.xyz; float yw = aAnim2.x, ph = aAnim2.y * 37.0, fl = aAnim2.z;
    float t = uGkTime + ph;
    vec3 fwd = vec3(cos(yw), 0.0, -sin(yw)), up = vec3(0.0, 1.0, 0.0), rt = cross(fwd, up);
    if (part > 3.5 && part < 4.5) {
      // tail: lazy sway with a quick swish now and then
      float sw = 0.12 * sin(t * 0.9) + 0.45 * sin(t * 5.2) * smoothstep(0.82, 0.97, sin(t * 0.31 + 1.3));
      transformed = gkRot(transformed, pv, up, sw * (fl > 1.5 ? 0.3 : 1.0));
    } else {
      if (part > 1.5 && part < 3.5) {
        // ear flick: a quick roll about the face axis, one ear at a time
        float s = part < 2.5 ? 1.0 : -1.0;
        float fk = smoothstep(0.9, 1.0, sin(t * 0.83 + s * 1.7)) * sin(t * 21.0) * 0.32 + 0.05 * sin(t * 0.7 + s);
        transformed = gkRot(transformed, pv, fwd, fk * s);
      }
      if (part > 4.5) transformed += rt * sin(t * 5.6) * 0.007 * (0.5 + 0.5 * sin(t * 0.21));
      // head: slow look-around, a dip to graze / nuzzle
      float yaw = (0.22 * sin(t * 0.21) + 0.08 * sin(t * 0.57 + 1.0)) * (fl > 1.5 ? 0.6 : 1.0);
      float dip = fl > 0.5 && fl < 1.5 ? 0.1 + 0.12 * sin(t * 1.4) * smoothstep(0.2, 0.8, sin(t * 0.37)) : 0.06 * sin(t * 0.33) - 0.04;
      transformed = gkRot(transformed, pv, rt, -dip * aAnim2.w);
      transformed = gkRot(transformed, pv, up, yaw * aAnim2.w);
    }
  }`);
  });
  for (let i = 0; i < Math.min(16, K.soot.length / 4); i++) sootArr[i].set(K.soot[i * 4], K.soot[i * 4 + 1], K.soot[i * 4 + 2], K.soot[i * 4 + 3]);
  const WELD = new Set(['cattle', 'clay', 'brass', 'cloth', 'bark', 'plaster', 'timber', 'tile', 'thatch', 'stone', 'earth', 'floor']);
  const addMesh = (bk, mat, { shadow = true, receive = true, name = null } = {}) => {
    let geo = bk.build({ uv: Boolean(mat.map) });
    if (!geo) return null;
    // smooth sculpted / turned buckets share most corners: weld them into an indexed mesh (the cows drop ~5x)
    if (WELD.has(bk.name)) { const m = mergeVertices(geo, 1e-4); geo.dispose(); geo = m; geo.computeBoundingSphere(); }
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name || `dream-gokul-${bk.name}`;
    mesh.castShadow = shadow; mesh.receiveShadow = receive;
    detail.add(mesh);
    return mesh;
  };
  for (const k of ['plaster', 'timber', 'tile', 'thatch', 'earth', 'floor', 'stone', 'clay', 'brass', 'bark', 'cattle', 'cloth']) addMesh(K[k], M[k]);
  addMesh(K.decal, M.decal, { shadow: false });
  addMesh(K.glow, M.glow, { shadow: false });
  const waterMesh = addMesh(K.water, M.water, { shadow: false });

  // moving pieces: the courtyard jhula (sways about its branch) and the moored boat (bobs)
  const swingInfo = furn.swing || null;
  let swingMesh = null, boatMesh = null;
  if (K.swing.count) {
    const pv = swingInfo?.pivot ? s2t(...swingInfo.pivot) : new THREE.Vector3();
    for (let i = 0; i < K.swing.pos.length; i += 3) { K.swing.pos[i] -= pv.x; K.swing.pos[i + 1] -= pv.y; K.swing.pos[i + 2] -= pv.z; }
    swingMesh = addMesh(K.swing, M.timber, { name: 'dream-gokul-jhula' });
    swingMesh.position.copy(pv);
    swingMesh.userData.axis = swingInfo?.axis || 0;
  }
  if (K.boat.count) {
    const bp = village.boat?.pivot ? s2t(...village.boat.pivot) : new THREE.Vector3();
    for (let i = 0; i < K.boat.pos.length; i += 3) { K.boat.pos[i] -= bp.x; K.boat.pos[i + 1] -= bp.y; K.boat.pos[i + 2] -= bp.z; }
    boatMesh = addMesh(K.boat, M.timber, { name: 'dream-gokul-boat' });
    boatMesh.position.copy(bp);
  }

  // every flower (torans, garlands, puja, jhula, pond lotus buds) in one instanced draw
  const FL = K.flowers;
  let flowerMesh = null;
  if (FL.length) {
    const n = FL.length / 5;
    const fg = new THREE.IcosahedronGeometry(1, 1);
    // ruffled petals: push alternate vertices in/out
    const pa = fg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const k = 0.82 + 0.28 * Math.abs(Math.sin(i * 2.399)); pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k * 0.78, pa.getZ(i) * k); }
    fg.computeVertexNormals();
    geometries.push(fg);
    const fm = own(new THREE.MeshStandardMaterial({ roughness: 0.8 }));
    fm.name = 'gokul-marigold-flower';
    flowerMesh = new THREE.InstancedMesh(fg, fm, n);
    flowerMesh.name = 'dream-gokul-flowers';
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const o = i * 5;
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), i * 1.7);
      sc.setScalar(FL[o + 3]);
      m4.compose(s2t(FL[o], FL[o + 1], FL[o + 2]), q, sc);
      flowerMesh.setMatrixAt(i, m4);
      const pal = FLOWER_COL[FL[o + 4]] || FLOWER_COL[0];
      c.setRGB(pal[0], pal[1], pal[2]);
      flowerMesh.setColorAt(i, c);
    }
    flowerMesh.castShadow = false; flowerMesh.receiveShadow = true;
    flowerMesh.computeBoundingSphere();
    detail.add(flowerMesh);
  }

  // diya / lantern flames: camera-facing teardrops, flickering in the vertex shader, one additive-free HDR draw
  let flameMesh = null, flameMat = null;
  if (K.flames.length) {
    const n = K.flames.length / 4;
    const pos = new Float32Array(n * 4 * 3), cor = new Float32Array(n * 4 * 3), idx = [];
    for (let i = 0; i < n; i++) {
      const o = i * 4, p = s2t(K.flames[o], K.flames[o + 1], K.flames[o + 2]), s = K.flames[o + 3];
      const k = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
      for (let j = 0; j < 4; j++) { pos.set([p.x, p.y, p.z], (i * 4 + j) * 3); cor.set([k[j][0], k[j][1], s * (0.8 + 0.4 * Math.abs(Math.sin(i * 7.3)))], (i * 4 + j) * 3); }
      idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aCorner', new THREE.BufferAttribute(cor, 3));
    g.setIndex(idx);
    g.computeBoundingSphere();
    geometries.push(g);
    flameMat = own(new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, 0.75), transparent: true, depthWrite: false }));
    flameMat.name = 'gokul-diya-flame';
    const uLit = { value: 0 };
    flameMat.userData.uLit = uLit;
    chainCompile(flameMat, 'gokul-flame', (shader) => {
      shader.uniforms.uGkTime = shared?.uTime || { value: 0 }; shader.uniforms.uGkLit = uLit;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCorner;\nuniform float uGkTime;\nuniform float uGkLit;\nvarying vec2 vFl;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float ph = position.x * 13.1 + position.z * 7.7;
    float fl = 1.0 + 0.16 * sin(uGkTime * 11.0 + ph) + 0.1 * sin(uGkTime * 23.0 + ph * 1.7);
    float sz = aCorner.z * 0.028 * uGkLit;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(0.0, 1.0, 0.0);
    transformed += right * aCorner.x * sz * 0.55 + up * aCorner.y * sz * 1.9 * fl + right * sin(uGkTime * 5.0 + ph) * 0.004 * aCorner.y;
    vFl = aCorner.xy;
  }`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFl;')
        .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float y = vFl.y; float hw = 0.95 * sqrt(max(0.0, y)) * (1.0 - y * 0.85);
    float e = 1.0 - smoothstep(hw * 0.55, hw, abs(vFl.x));
    float core = (1.0 - smoothstep(0.0, hw * 0.6, abs(vFl.x))) * (1.0 - smoothstep(0.15, 0.55, y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(3.6, 3.2, 2.6), core);
    diffuseColor.a *= e * smoothstep(0.0, 0.08, y);
  }`);
    });
    flameMesh = new THREE.Mesh(g, flameMat);
    flameMesh.name = 'dream-gokul-flames';
    g.boundingSphere.radius += 0.5; flameMesh.renderOrder = 3;
    detail.add(flameMesh);
  }

  // chulha smoke: soft puffs rising and widening (vertex-animated, transparent, depthWrite off)
  let smokeMesh = null;
  if (K.smoke.length) {
    const per = 7, src = K.smoke;   // [x, y, z, height, spread]
    const n = (src.length / 5) * per;
    const pos = new Float32Array(n * 4 * 3), cor = new Float32Array(n * 4 * 4), uv = new Float32Array(n * 4 * 2), idx = [];
    const [u0, v0, u1, v1] = cellUV('smoke');
    let q = 0;
    for (let s = 0; s < src.length; s += 5) {
      for (let k = 0; k < per; k++, q++) {
        const p = s2t(src[s], src[s + 1], src[s + 2]);
        const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
        for (let j = 0; j < 4; j++) {
          pos.set([p.x, p.y, p.z], (q * 4 + j) * 3);
          cor.set([c[j][0], c[j][1], k / per, src[s + 3]], (q * 4 + j) * 4);
          uv.set([j === 0 || j === 3 ? u0 : u1, j < 2 ? v0 : v1], (q * 4 + j) * 2);
        }
        idx.push(q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSmoke', new THREE.BufferAttribute(cor, 4));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    geometries.push(g);
    const sm = own(new THREE.MeshBasicMaterial({ map: atlas, color: 0xd9d4cc, transparent: true, depthWrite: false, opacity: 0.55 }));
    sm.name = 'gokul-chulha-smoke';
    chainCompile(sm, 'gokul-smoke', (shader) => {
      shader.uniforms.uGkTime = shared?.uTime || { value: 0 };
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSmoke;\nuniform float uGkTime;\nvarying float vSmA;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float H = aSmoke.w;
    float spread = 0.15 + 0.28 * H;
    float t = fract(uGkTime * 0.07 + aSmoke.z);
    float rise = t * H;
    float r = (0.18 + t * spread) ;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float drift = sin(uGkTime * 0.6 + aSmoke.z * 9.0) * 0.25 * t;
    transformed += vec3(drift + t * t * 0.6, rise, drift * 0.6) + (right * aSmoke.x + up * aSmoke.y) * r;
    vSmA = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.55, 1.0, t)) * clamp(H / 3.0, 0.3, 1.0);
  }`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSmA;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a = clamp(diffuseColor.a * 2.6, 0.0, 1.0) * vSmA;');
    });
    smokeMesh = new THREE.Mesh(g, sm);
    smokeMesh.name = 'dream-gokul-smoke'; g.boundingSphere.radius += 4.5; smokeMesh.renderOrder = 4;
    detail.add(smokeMesh);
  }

  // sun shaft + dust motes in the churning room (aligned to the live sun each grade change)
  let shaftMesh = null, motes = null;
  const shaftU = { uGkTime: shared?.uTime || { value: 0 }, uShaft: { value: 0 }, uMo: { value: 0 } };
  if (K.shaftDef) {
    // every sunlit window throws its own barred beam: one draw, each beam a unit box placed in the vertex shader from
    // its window (origin, across, height, inward) along the live sun direction; beams on the shaded side fade out
    const list = [K.shaftDef, ...K.shafts];
    const bx = new THREE.BoxGeometry(1, 1, 1); bx.translate(0, 0, -0.5);
    const bi = bx.index.array, bp = bx.attributes.position.array, nv = bx.attributes.position.count;
    const n = list.length, pos = new Float32Array(n * nv * 3), aO = new Float32Array(n * nv * 3), aX = new Float32Array(n * nv * 3), aI = new Float32Array(n * nv * 4), idx = [];
    list.forEach((sd, k) => {
      const o = s2t(sd.origin[0], sd.origin[1], sd.origin[2]), x = s2t(sd.across[0], sd.across[1], 0).normalize().multiplyScalar(sd.w), inw = s2t(sd.inward[0], sd.inward[1], 0).normalize();
      for (let v = 0; v < nv; v++) {
        const q = k * nv + v;
        pos.set([bp[v * 3], bp[v * 3 + 1], bp[v * 3 + 2]], q * 3);
        aO.set([o.x, o.y, o.z], q * 3); aX.set([x.x, x.y, x.z], q * 3); aI.set([inw.x, inw.z, sd.h, sd.len], q * 4);
      }
      for (let t = 0; t < bi.length; t++) idx.push(bi[t] + k * nv);
    });
    bx.dispose();
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    bg.setAttribute('aShO', new THREE.BufferAttribute(aO, 3));
    bg.setAttribute('aShX', new THREE.BufferAttribute(aX, 3));
    bg.setAttribute('aShI', new THREE.BufferAttribute(aI, 4));
    bg.setIndex(idx);
    const ob = gk.bounds;
    bg.boundingSphere = new THREE.Sphere(s2t((ob[0] + ob[2]) / 2, (ob[1] + ob[3]) / 2, gk.z + 2), Math.hypot(ob[2] - ob[0], ob[3] - ob[1]) / 2);
    geometries.push(bg);
    const shm = own(new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 1, side: THREE.DoubleSide }));
    shm.name = 'gokul-sun-shaft';
    const sunU = shared?.uSunDir || { value: new THREE.Vector3(-0.76, 0.47, 0.45).normalize() };
    chainCompile(shm, 'gokul-shaft2', (shader) => {
      shader.uniforms.uShaft = shaftU.uShaft; shader.uniforms.uGkSunDir = sunU;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aShO;\nattribute vec3 aShX;\nattribute vec4 aShI;\nuniform vec3 uGkSunDir;\nvarying vec3 vShP;\nvarying float vShF;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    vec3 sd = normalize(uGkSunDir);
    vec3 inw = vec3(aShI.x, 0.0, aShI.y);
    vShF = clamp(-dot(sd, inw) * 2.0, 0.0, 1.0) * step(0.02, sd.y);
    transformed = aShO + aShX * position.x + vec3(0.0, aShI.z, 0.0) * position.y + sd * aShI.w * position.z;
    vShP = vec3(position.x * length(aShX), position.y, position.z);
  }`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uShaft;\nvarying vec3 vShP;\nvarying float vShF;')
        .replace('#include <color_fragment>', `#include <color_fragment>
  {
    float along = -vShP.z;
    float edge = (1.0 - smoothstep(0.32, 0.5, abs(vShP.y)));
    float bars = 0.35 + 0.65 * smoothstep(0.18, 0.32, abs(fract(vShP.x / 0.13) - 0.5));
    diffuseColor.a = 0.1 * uShaft * vShF * edge * bars * smoothstep(0.0, 0.08, along) * (1.0 - smoothstep(0.55, 1.0, along));
  }`);
    });
    shaftMesh = new THREE.Mesh(bg, shm);
    shaftMesh.name = 'dream-gokul-sunshaft'; shaftMesh.renderOrder = 5;
    detail.add(shaftMesh);
    // motes inside the same unit box (the matrix places them in the beam)
    const nM = 220, mp = new Float32Array(nM * 3);
    let r = 7;
    const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
    for (let i = 0; i < nM; i++) mp.set([rnd() - 0.5, rnd() - 0.5, -rnd()], i * 3);
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
    geometries.push(mg);
    const mm = own(new THREE.PointsMaterial({ color: 0xfff0d0, size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
    mm.name = 'gokul-dust-motes';
    chainCompile(mm, 'gokul-motes', (shader) => {
      shader.uniforms.uGkTime = shaftU.uGkTime; shader.uniforms.uShaft = shaftU.uMo;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uGkTime;\nuniform float uShaft;\nvarying float vMo;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  {
    float ph = position.x * 37.0 + position.y * 53.0 + position.z * 71.0;
    transformed.x += sin(uGkTime * 0.21 + ph) * 0.06;
    transformed.y += sin(uGkTime * 0.17 + ph * 1.3) * 0.06;
    transformed.z = -fract(-position.z + uGkTime * 0.004 * (0.5 + fract(ph)));
    vMo = uShaft * (0.4 + 0.6 * fract(ph * 0.37)) * (1.0 - smoothstep(0.38, 0.5, max(abs(transformed.x), abs(transformed.y))));
  }`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMo;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.a *= vMo;');
    });
    motes = new THREE.Points(mg, mm);
    motes.name = 'dream-gokul-motes'; motes.matrixAutoUpdate = false; motes.renderOrder = 6; mg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -0.5), 0.9);
    detail.add(motes);
  }

  // ---- collision, lights, plants -----------------------------------------------------------------------------------
  // ---- far proxy: one small vertex-coloured draw (walls, roofs, huts, the shed) shown only while the detail is away --
  const farProxy = (() => {
    const B = new Bucket('proxy');
    const H = gk.house, [hx, hy] = H.center, fz = H.floorZ, z0 = gk.z - 0.2;
    const F = new Frame(hx, hy, 0, H.yaw || 0);
    const lime = lin('#e8dfcb'), geru = lin('#9a4b2f'), tile = lin('#a85a3a'), mud = lin('#a08468'), thatch = lin('#a8905e'), roofMud = lin('#a08b6c');
    const [HU, HV] = H.half, [vu0, vv0, vu1, vv1] = H.verandah;
    // outer walls (a ring of four boxes), courtyard faces, flat roofs, the pent roofs as four sloped quads
    const T = fz + H.parapet;
    B.fbox(F, -HU, -HV, z0, HU, -HV + 0.5, T, lime, { shade: 0.85 }); B.fbox(F, -HU, HV - 0.5, z0, HU, HV, T, lime, { shade: 0.85 });
    B.fbox(F, -HU, -HV, z0, -HU + 0.5, HV, T, lime, { shade: 0.85 }); B.fbox(F, HU - 0.5, -HV, z0, HU, HV, T, lime, { shade: 0.85 });
    for (const [u0, v0, u1, v1] of [[-HU, -HV, HU, vv0], [-HU, vv1, HU, HV], [-HU, vv0, vu0, vv1], [vu1, vv0, HU, vv1]]) B.fbox(F, u0, v0, z0, u1, v1, fz + H.wallTop, roofMud, { shade: 0.8, top: roofMud });
    B.fbox(F, -HU - 0.01, -HV - 0.01, z0, HU + 0.01, HV + 0.01, fz + 0.3, geru, { top: geru });
    const eu = 8.45, ev = 6.45, ew = fz + 2.6, tw = fz + H.pentTop;
    const P = (u, v, w) => F.p(u, v, w);
    B.quad(P(-eu, -ev, ew), P(eu, -ev, ew), P(vu1, vv0, tw), P(vu0, vv0, tw), tile, [0, 0, 1]);
    B.quad(P(eu, ev, ew), P(-eu, ev, ew), P(vu0, vv1, tw), P(vu1, vv1, tw), tile, [0, 0, 1]);
    B.quad(P(-eu, ev, ew), P(-eu, -ev, ew), P(vu0, vv0, tw), P(vu0, vv1, tw), tile, [0, 0, 1]);
    B.quad(P(eu, -ev, ew), P(eu, ev, ew), P(vu1, vv1, tw), P(vu1, vv0, tw), tile, [0, 0, 1]);
    B.fbox(F, -3, -15, fz + H.wallTop, 3, -10.1, fz + H.wallTop + H.upperRoom.wallH, lime, { shade: 0.85 });
    const rz = fz + H.wallTop + H.upperRoom.wallH;
    B.quad(P(-3.5, -15.4, rz), P(3.5, -15.4, rz), P(0.5, -12.5, rz + 1.3), P(-0.5, -12.5, rz + 1.3), tile, [0, 0, 1]);
    B.quad(P(3.5, -9.6, rz), P(-3.5, -9.6, rz), P(-0.5, -12.5, rz + 1.3), P(0.5, -12.5, rz + 1.3), tile, [0, 0, 1]);
    // huts: a box and a pyramid roof each
    for (const h of gk.huts) {
      const G = new Frame(h.center[0], h.center[1], 0, h.yaw), hu = h.size[0] / 2, hv = h.size[1] / 2, wz = gk.z + h.plinth + h.wallH;
      B.fbox(G, -hu, -hv, z0, hu, hv, wz, h.roof === 'tile' ? lime : mud, { shade: 0.85, bottom: false });
      const c = h.roof === 'tile' ? tile : thatch, o = 0.5, tz = wz + 1.7;
      const e = [G.p(-hu - o, -hv - o, wz - 0.15), G.p(hu + o, -hv - o, wz - 0.15), G.p(hu + o, hv + o, wz - 0.15), G.p(-hu - o, hv + o, wz - 0.15)], ap = G.p(0, 0, tz);
      for (let i = 0; i < 4; i++) B.tri(e[i], e[(i + 1) % 4], ap, c, [0, 0, 1]);
    }
    // the gaushala's thatch lean-to and haystacks
    const g = gk.gaushala.shed;
    B.quad([hx + g[2] + 0.9, hy + g[3] + 0.4, gk.z + 2.3], [hx + g[2] + 0.9, hy + g[1] - 0.4, gk.z + 2.3], [hx + g[0], hy + g[1] - 0.4, gk.z + 3.6], [hx + g[0], hy + g[3] + 0.4, gk.z + 3.6], thatch, [0, 0, 1]);
    for (const [x, y] of gk.haystacks) B.lathe(x, y, gk.z, [[1.5, 0], [1.5, 1.4], [0, 3.3]], 6, thatch);
    const geo = B.build({ uv: false });
    geometries.push(geo);
    const m = own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    m.name = 'gokul-far-proxy';
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = 'dream-gokul-far-proxy';
    mesh.castShadow = false; mesh.receiveShadow = true;
    const holder = new THREE.Group();       // a sub-group: never folded into the city's static draws
    holder.name = 'dream-gokul-far';
    holder.add(mesh);
    group.add(holder);
    return holder;
  })();

  const walkGeometry = K.walk.build();
  const obstacleGeometry = K.obst.build();
  const lightDefs = K.lights;
  const lightLevel = lightDefs.map((d) => d.level);

  // ---- per frame: distance cull of the whole village (hysteresis) -----------------------------------------------
  const [bx0, by0, bx1, by1] = gk.bounds;
  const bc = [(bx0 + bx1) / 2, (by0 + by1) / 2];
  let prewarm = false, near = false, lamp = 0, lampTarget = 0, glowK = 0, glowTarget = 0;
  const cull = (cam) => {
    let want = near;
    if (cam?.isPerspectiveCamera) {
      const px = cam.position.x, py = -cam.position.z, pz = cam.position.y;
      const dx = Math.max(bx0 - px, 0, px - bx1), dy = Math.max(by0 - py, 0, py - by1), dz = Math.max(0, pz - gk.z - 12);
      const d = Math.hypot(dx, dy, dz);
      want = near ? d < HIDE_D : d < SHOW_D;
    }
    near = want;
    const vis = prewarm || near;
    if (detail.visible === vis) return;
    detail.visible = vis;
    farProxy.visible = !vis;
    if (!vis) {
      // leaving the village: give the GPU buffers and the atlas back at once (re-uploaded from the CPU copies on return)
      detail.traverse((o) => { if (o.isMesh || o.isPoints) o.geometry.dispose(); });
      flowerMesh?.dispose();
      for (const t of textures) t.dispose();
    }
  };
  // normals Int8x4, colours Uint8x4 (before the first upload)
  const quant = quantizeStaticGeometry([detail, farProxy]);
  detail.visible = false;
  cull(viewer?.camera);

  const sunDir = new THREE.Vector3(), tmpM = new THREE.Matrix4(), basis = new THREE.Matrix4(), tmpV = new THREE.Vector3();
  const sd0 = K.shaftDef;
  const shO = sd0 ? s2t(sd0.origin[0], sd0.origin[1], sd0.origin[2]) : null;
  const shX = sd0 ? s2t(sd0.across[0], sd0.across[1], 0).normalize().multiplyScalar(sd0.w) : null;
  const shY = sd0 ? new THREE.Vector3(0, sd0.h, 0) : null;
  const shIn = sd0 ? s2t(sd0.inward[0], sd0.inward[1], 0).normalize() : null;
  const alignShaft = () => {
    if (!shaftMesh || !sd0) return;
    if (shared?.uSunDir?.value) sunDir.copy(shared.uSunDir.value).normalize();
    else sunDir.set(-0.85, 0.32, 0.25).normalize();
    // the beam runs from the window into the room, away from the sun
    const az = tmpV.copy(sunDir).multiplyScalar(sd0.len);
    const facing = -sunDir.dot(shIn);
    basis.makeBasis(shX, shY, az);
    tmpM.makeTranslation(shO.x, shO.y, shO.z).multiply(basis);
    if (motes) { motes.matrix.copy(tmpM); motes.matrixWorldNeedsUpdate = true; }
    shaftU.uShaft.value = shaftU.base;
    shaftU.uMo.value = facing > 0.05 && sunDir.y > 0.02 ? shaftU.base * Math.min(1, facing * 2) : 0;
  };
  let shaftTick = 0;
  shaftU.base = 1;

  const telemetry = () => {
    let draws = 0, tris = 0;
    detail.traverse((o) => { if (o.isMesh) { draws++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } });
    return { draws, tris: Math.round(tris), visible: detail.visible, lights: lightDefs.length, plants: K.plants.length, flowers: FL.length / 5, flames: K.flames.length / 4,
      walkTris: (walkGeometry?.attributes.position.count || 0) / 3, quantMB: quant.savedMB, obstacleTris: (obstacleGeometry?.attributes.position.count || 0) / 3 };
  };

  return {
    group,
    walkGeometry,
    obstacleGeometry,
    plants: K.plants,
    grassObstacles: [{ kind: 'obb', cx: bc[0], cy: bc[1], hx: (bx1 - bx0) / 2, hy: (by1 - by0) / 2, yaw: 0 }, ...K.grassObstacles],
    lightDefs,
    interactables: [],
    anchors: Object.fromEntries(Object.entries(gk.anchors || {}).map(([k, a]) => [k, { pos: a.pos.slice(), yaw: a.yaw }])),
    detailVisible: () => detail.visible,
    update(dt, time, state) {
      cull(state?.camera || viewer?.camera);
      if (!detail.visible) return;
      const t = time || 0;
      if (sd0 && ++shaftTick % 30 === 1) alignShaft();
      if (swingMesh) {
        const a = Math.sin(t * 1.15) * 0.07 + Math.sin(t * 0.43) * 0.025;
        swingMesh.rotation.set(0, 0, 0);
        swingMesh.rotateOnAxis(swingInfo?.axisVec || X_AXIS, a);
      }
      if (boatMesh) { boatMesh.position.y = (village.boat?.pivot ? village.boat.pivot[2] : 0) + Math.sin(t * 0.9) * 0.025; boatMesh.rotation.z = Math.sin(t * 0.7) * 0.02; boatMesh.rotation.x = Math.sin(t * 0.55 + 1) * 0.012; }
      if (lamp !== lampTarget || glowK !== glowTarget) {
        const k = Math.min(1, (dt || 0.016) * 2.5);
        lamp += (lampTarget - lamp) * k; glowK += (glowTarget - glowK) * k;
        if (Math.abs(lamp - lampTarget) < 0.01) lamp = lampTarget;
        if (Math.abs(glowK - glowTarget) < 0.01) glowK = glowTarget;
        M.glow.emissiveIntensity = glowK;
        if (flameMat) flameMat.userData.uLit.value = lamp > 0.02 ? 1 : 0.6;
      }
    },
    updateLighting(grade, rain, state) {
      const k = LAMP[grade] ?? (state?.dark ? 1 : 0);
      for (let i = 0; i < lightDefs.length; i++) lightDefs[i].intensity = lightLevel[i] * k;
      lampTarget = k; glowTarget = GLOW[grade] ?? (state?.dark ? 2.4 : 0);
      shaftU.base = (SHAFT[grade] ?? 0) * (rain ? 0 : 1);
      const wm = WARM[grade] || WARM.day;
      SU.uGkWarm.value.set(wm[0], wm[1], wm[2], wm[3] * (rain ? 0.6 : 1));
      alignShaft();
      if (flameMat) flameMat.userData.uLit.value = k > 0.02 ? 1 : 0.6;
    },
    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      cull(viewer?.camera);
    },
    prewarmShadows(on) { this.setPrewarmVisible(on); },
    telemetry,
    dispose() {
      for (const g of geometries) g.dispose();
      flowerMesh?.dispose();
      for (const m of materials) m.dispose();
      for (const t of textures) t.dispose();
      walkGeometry?.dispose(); obstacleGeometry?.dispose();
      group.clear();
      group.removeFromParent();
      lightDefs.length = 0;
    },
  };
}

const X_AXIS = new THREE.Vector3(1, 0, 0);
const FLOWER = { marigold: 0, yellow: 1, white: 2, rose: 3, lotus: 4, red: 5 };
const FLOWER_COL = [[1.0, 0.36, 0.02], [1.0, 0.7, 0.04], [0.95, 0.93, 0.86], [0.85, 0.08, 0.16], [0.95, 0.5, 0.66], [0.75, 0.05, 0.05]];
