// Procedural planting for the realistic viewer: instanced species variants, hedges, lawn grass and wind.
import * as THREE from 'three';
import { buildSpecies } from './plant-builders.js';
import { FoliageTextures } from './foliage-textures.js';
import { buildLawn } from './grass.js';
import { hashString, mulberry32 } from './util.js';
// >>> dream-veg: Dream Lake City's own plant builds and leaf material (dream-city/veg-*.js); unused elsewhere
import { buildDreamSpecies, compactDreamGeometry, hasDreamSpecies } from './dream-city/veg-species.js';
import { makeDreamLeafMaterial } from './dream-city/veg-material.js';
// <<<

const VARIANTS = 3;

// Shared foliage shader patch: wind sway, no back-face normal flip (bent card normals), soft translucency.
// When ffRealWind > 0.5 (opt-in for Villa Lago), replaces continuous wobble with realistic intermittent
// traveling wind-gust fronts, tall-tree cantilever sway & occasional gust-triggered leaf flutter!
export function patchFoliage(material, uniforms, { translucency = .45, instancedWind = true } = {}) {
  material.onBeforeCompile = (shader) => {
    const defaults = {
      ffRain: { value: 0 },
      ffRealWind: { value: 0 },
      ffWinterFrost: { value: 0 },
    };
    Object.assign(shader.uniforms, defaults, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aSway;
uniform float ffTime;
uniform float ffWind;
uniform vec2 ffWindDir;
uniform float ffGustPhase;
uniform float ffRain;
uniform float ffRealWind;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  #ifdef USE_INSTANCING
    vec3 ffBase = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  #else
    vec3 ffBase = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif
  if (ffRealWind > 0.5) {
    vec2 wn = normalize(ffWindDir + vec2(1e-4));
    vec2 wp = vec2(-wn.y, wn.x);
    float along = dot(ffBase.xz, wn);
    float across = dot(ffBase.xz, wp);
    // the city's one gust field (GLSL_WIND_GUST_FN in lake-city/physics.js), felt a little later than by the grass
    float ffT = ffTime - 0.35 * min(aSway, 1.4);
    float f1 = sin(along * 0.048 - ffT * 0.42 + sin(across * 0.032 + ffT * 0.14) * 1.45) * 0.5 + 0.5;
    float f2 = sin(along * 0.095 - ffT * 0.71 - across * 0.041 + 1.9) * 0.5 + 0.5;
    float lull = sin(ffT * 0.29 + along * 0.015 + cos(across * 0.021) * 1.1) * 0.5 + 0.5;
    float peak = smoothstep(0.36, 0.92, (f1 * 0.58 + f2 * 0.42) * (0.48 + 0.62 * lull));
    float rFloor = clamp(ffRain, 0.0, 1.0) * 0.34;
    float gust = min(1.85, (0.16 + rFloor + pow(max(peak, 1e-4), 1.68) * 1.18) * ffWind);
    // Realistic intermittent calm-to-gust breeze: calm quiet moments punctuated by traveling gust bursts!
    float gustBurst = smoothstep(0.28, 0.84, peak + rFloor * 0.55);
    float flutEnv = (0.09 + 0.91 * pow(max(gustBurst, 1e-4), 1.85)) * ffWind;
    float ph = ffTime * 0.92 + ffBase.x * 0.27 + ffBase.z * 0.21;
    // Tier 1: Trunk & primary bough slow downwind cantilever bend + damped natural sway
    float swCl = clamp(aSway, 0.0, 2.0);
    float hCurve = swCl * (0.64 + 0.36 * swCl);
    // Tier 2: Cheap linear crown-phase offset lets opposite branches breathe out of phase (zero atan/sqrt!)
    float brPh = ph + (position.x - position.z) * 0.48 + position.y * 0.32;
    float bendMain = (gust * 0.068 + sin(brPh) * 0.044 * gust) * hCurve;
    float bendCross = cos(brPh * 0.82 + ffBase.z * 0.19) * 0.031 * gust * hCurve;
    // Tier 3: Individual leaf & twig flutter stronger at free leaf tips via uv.y (same low ALU budget as baseline!)
    #ifdef USE_UV
      float tipFlex = 0.42 + 0.58 * clamp(uv.y, 0.0, 1.0);
    #else
      float tipFlex = 0.72;
    #endif
    float lSeed = position.x * 4.3 + position.y * 5.1 + position.z * 3.9 + ffBase.x;
    float leafRustle = (sin(ffTime * 5.6 + lSeed) * 0.62
                      + cos(ffTime * 10.4 + position.z * 5.6 - position.y * 4.1) * 0.38)
                     * 0.042 * flutEnv * swCl * tipFlex;
    float leafCross = sin(ffTime * 8.2 + position.x * 5.4 - position.z * 4.8) * 0.028 * flutEnv * swCl * tipFlex;
    vec3 ffWOff = vec3(
      wn.x * (bendMain + leafRustle) + wp.x * (bendCross + leafCross),
      (sin(ffTime * 7.0 + lSeed) * 0.013 * flutEnv * tipFlex - abs(bendMain) * 0.18) * swCl,
      wn.y * (bendMain + leafRustle) + wp.y * (bendCross + leafCross)
    );
    // Inverse-transform world-space wind into local instance/object space so every rotated tree leans downwind coherently!
    #ifdef USE_INSTANCING
      mat3 ffIm = mat3(modelMatrix) * mat3(instanceMatrix);
    #else
      mat3 ffIm = mat3(modelMatrix);
    #endif
    transformed += vec3(
      dot(ffIm[0], ffWOff) / max(1e-4, dot(ffIm[0], ffIm[0])),
      dot(ffIm[1], ffWOff) / max(1e-4, dot(ffIm[1], ffIm[1])),
      dot(ffIm[2], ffWOff) / max(1e-4, dot(ffIm[2], ffIm[2]))
    );
  } else {
    #ifndef USE_INSTANCING
      vec3 ffBaseLeg = (modelMatrix * vec4(transformed.x * 0.45, 0.0, transformed.z * 0.45, 1.0)).xyz;
    #else
      vec3 ffBaseLeg = ffBase;
    #endif
    float ph = ffTime * 1.15 + ffBaseLeg.x * .37 + ffBaseLeg.z * .29;
    float gust = .65 + .35 * sin(ffGustPhase + dot(ffBaseLeg.xz, ffWindDir) * .06);
    float s = aSway * ffWind * gust;
    float swayMain = sin(ph) * .045 + sin(ffTime * 5.3 + position.y * 4.1 + position.x * 3.7) * .012;
    float swayCross = cos(ph * .83) * .035 + cos(ffTime * 4.7 + position.z * 3.9) * .01;
    transformed.x += (ffWindDir.x * swayMain - ffWindDir.y * swayCross) * s;
    transformed.z += (ffWindDir.y * swayMain + ffWindDir.x * swayCross) * s;
    transformed.y += sin(ffTime * 6.1 + position.x * 5.0 + position.z * 4.0) * .006 * s;
  }
}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 ffSunDir;
uniform vec3 ffSunColor;
uniform float ffWinterFrost;`)
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <color_fragment>', `#include <color_fragment>
${translucency > 0.02 ? `{
  #ifndef FLAT_SHADED
  if (ffWinterFrost > 0.01) {
    vec3 ffUpV = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float ffUp = smoothstep(0.10, 0.66, dot(normalize(vNormal), ffUpV));
    float ffFrost = clamp(ffWinterFrost * (0.14 + 0.76 * ffUp), 0.0, 0.86);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.79, 0.82, 0.86), ffFrost);
  }
  #endif
}` : `{
  #ifndef FLAT_SHADED
  if (ffWinterFrost > 0.01) {
    vec3 ffUpV = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float ffUp = smoothstep(0.42, 0.84, dot(normalize(vNormal), ffUpV));
    float ffFrost = clamp(ffWinterFrost * ffUp * 0.62, 0.0, 0.64);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.81, 0.85), ffFrost);
  }
  #endif
}`}`)
      .replace('#include <opaque_fragment>', `{
  vec3 sunV = normalize((viewMatrix * vec4(ffSunDir, 0.0)).xyz);
  // vViewPosition = -mvPosition (surface->camera); backlit peak occurs when lookRay (-vViewPosition) aligns with sunV.
  float back = pow(max(dot(normalize(-vViewPosition), sunV), 0.0), 2.8);
  float wrap = max(0.0, (dot(normal, sunV) + 0.38) / 1.38) * 0.24;
  float elev = smoothstep(-0.04, 0.22, ffSunDir.y);
  outgoingLight += diffuseColor.rgb * ffSunColor * (back + wrap) * ${translucency.toFixed(3)} * elev;
}
#include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'ff-foliage-v3-' + translucency;
}

export function mergeStaticPlantChunks(chunks, wantColor) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const ch of chunks) {
    const p = ch.geo.attributes.position;
    if (!p || !p.count) continue;
    totalVerts += p.count * ch.matrices.length;
    totalIdx += (ch.geo.index ? ch.geo.index.count : p.count) * ch.matrices.length;
  }
  if (!totalVerts || !totalIdx) return null;
  const pos = new Float32Array(totalVerts * 3);
  const nor = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const sway = new Float32Array(totalVerts);
  const col = wantColor ? new Float32Array(totalVerts * 3) : null;
  const idx = totalVerts <= 65535 ? new Uint16Array(totalIdx) : new Uint32Array(totalIdx);
  const v = new THREE.Vector3(), n = new THREE.Vector3(), nMat = new THREE.Matrix3();
  let vOff = 0, iOff = 0;
  for (const ch of chunks) {
    const g = ch.geo;
    const gp = g.attributes.position, gn = g.attributes.normal, guv = g.attributes.uv, gs = g.attributes.aSway, gc = g.attributes.color;
    const gIdx = g.index?.array;
    const vc = gp.count;
    for (const m of ch.matrices) {
      nMat.getNormalMatrix(m);
      for (let i = 0; i < vc; i++) {
        v.fromBufferAttribute(gp, i).applyMatrix4(m);
        pos[(vOff + i) * 3] = v.x; pos[(vOff + i) * 3 + 1] = v.y; pos[(vOff + i) * 3 + 2] = v.z;
        if (gn) { n.fromBufferAttribute(gn, i).applyMatrix3(nMat).normalize(); }
        else n.set(0, 1, 0);
        nor[(vOff + i) * 3] = n.x; nor[(vOff + i) * 3 + 1] = n.y; nor[(vOff + i) * 3 + 2] = n.z;
        if (guv) { uv[(vOff + i) * 2] = guv.getX(i); uv[(vOff + i) * 2 + 1] = guv.getY(i); }
        sway[vOff + i] = gs ? gs.getX(i) : 0;
        if (col) {
          col[(vOff + i) * 3] = gc ? gc.getX(i) : 1;
          col[(vOff + i) * 3 + 1] = gc ? gc.getY(i) : 1;
          col[(vOff + i) * 3 + 2] = gc ? gc.getZ(i) : 1;
        }
      }
      if (gIdx) {
        for (let k = 0; k < gIdx.length; k++) idx[iOff++] = vOff + gIdx[k];
      } else {
        for (let k = 0; k < vc; k++) idx[iOff++] = vOff + k;
      }
      vOff += vc;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

export class Vegetation {
  constructor(viewer, data, { density = 1, variants = VARIANTS, mergeOutdoor = false, calibrateDielectric = false } = {}) {
    this.viewer = viewer;
    this.group = new THREE.Group();
    this.group.name = 'vegetation';
    this.count = 0;
    this.meshes = [];
    this.geometries = [];
    this.mergeOutdoor = Boolean(mergeOutdoor);
    this.calibrateDielectric = Boolean(calibrateDielectric);
    this._outdoorChunks = this.mergeOutdoor ? new Map() : null;
    this._floorChunks = this.mergeOutdoor ? new Map() : null;
    this._variantCount = Math.max(1, variants | 0);
    this.dreamVeg = Boolean(data?.lakeCityWorld?.dream?.enabled || data?.lakeCityWorld?.krishnaWorld?.enabled);   // >>> dream-veg <<<
    this.uniforms = {
      ffTime: { value: 0 }, ffWind: { value: 1 },
      ffWindDir: { value: new THREE.Vector2(0.84, 0.54) },
      ffGustPhase: { value: 0 },
      ffRain: { value: 0 },
      ffRealWind: { value: 0 },
      ffWinterFrost: { value: 0 },
      ffActorPos: { value: new THREE.Vector4(0, -999, 0, 0) },
      ffSunDir: { value: new THREE.Vector3(.4, .7, .5) }, ffSunColor: { value: new THREE.Color('#fff2d8') },
    };
    const list = data.vegetation || [];
    const lawns = data.lawns || [];
    const renderer = viewer.renderer;
    this.tex = new FoliageTextures(renderer, viewer.q.textures, this.calibrateDielectric ? { minLinearY: 0.052 } : {});
    this.materials = this.makeMaterials(viewer);
    this.instances = [];
    // Group plant instances by species (+ options) and variant.
    const groups = new Map();
    for (const item of list) {
      const species = item.species || 'shrub_round';
      if (species === 'hedge') { this.addHedge(item); continue; }
      const seed = (item.seed ?? hashString(item.id || species)) >>> 0;
      const variant = seed % this._variantCount;
      const optsKey = JSON.stringify(item.options || {});
      const key = species + '|' + variant + '|' + optsKey;
      if (!groups.has(key)) groups.set(key, { species, variant, opts: item.options || {}, items: [] });
      groups.get(key).items.push(item);
    }
    for (const g of groups.values()) this.addInstanced(g);
    if (this.mergeOutdoor && this._outdoorChunks?.size) {
      for (const [, entry] of this._outdoorChunks) {
        const merged = mergeStaticPlantChunks(entry.chunks, Boolean(entry.mat.vertexColors));
        for (const ch of entry.chunks) ch.geo.dispose();
        if (!merged) continue;
        if (entry.mat.userData?.dreamVeg) compactDreamGeometry(merged);   // >>> dream-veg: compact vertex attributes <<<
        this.geometries.push(merged);
        const mesh = new THREE.Mesh(merged, entry.mat);
        mesh.castShadow = entry.castShadow;
        mesh.receiveShadow = true;
        mesh.name = `veg-outdoor-merged-${entry.mat.name || 'part'}`;
        this.group.add(mesh);
        this.meshes.push(mesh);
      }
      this._outdoorChunks.clear();
    }
    if (this.mergeOutdoor && this._floorChunks?.size) {
      for (const [, entry] of this._floorChunks) {
        const merged = mergeStaticPlantChunks(entry.chunks, Boolean(entry.mat.vertexColors));
        for (const ch of entry.chunks) ch.geo.dispose();
        if (!merged) continue;
        if (entry.mat.userData?.dreamVeg) compactDreamGeometry(merged);   // >>> dream-veg: compact vertex attributes <<<
        this.geometries.push(merged);
        const mesh = new THREE.Mesh(merged, entry.mat);
        mesh.castShadow = entry.castShadow;
        mesh.receiveShadow = true;
        mesh.name = `veg-floor${entry.floor}-merged-${entry.mat.name || 'part'}`;
        mesh.userData.cutawayFloor = entry.floor;
        this.group.add(mesh);
        this.meshes.push(mesh);
      }
      this._floorChunks.clear();
    }
    // Lawn grass blades.
    if (lawns.length && density > 0) {
      const lawn = buildLawn(lawns, density, this.uniforms, data.materials?.grass?.color);
      if (lawn) { this.group.add(lawn); this.meshes.push(lawn); this.lawn = lawn; }
    }
  }

  leafMaterial(map, opts = {}) {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: .42, side: THREE.DoubleSide, roughness: opts.roughness ?? .62, metalness: 0, color: opts.color || '#ffffff', envMapIntensity: .7 });
    patchFoliage(m, this.uniforms, { translucency: opts.translucency ?? .45 });
    return m;
  }

  // Atlases used only by some species are painted and wrapped in a material on first use.
  lazyMaterial(name) {
    if (!this.materials[name]) {
      const make = { gardenLeaves: () => this.leafMaterial(this.tex.gardenLeaves, { roughness: .5, translucency: .5 }),
        gardenFlowers: () => this.leafMaterial(this.tex.gardenFlowers, { roughness: .7, translucency: .6 }),
        ...(this.dreamVeg ? { dreamLeaf: () => makeDreamLeafMaterial(this.uniforms, this.viewer.renderer) } : {}) }[name];   // >>> dream-veg <<<
      if (!make) return null;
      this.materials[name] = make();
      this.materials[name].name = 'plant-foliage-' + name;
    }
    return this.materials[name];
  }

  makeMaterials(viewer) {
    const u = this.uniforms;
    const leaf = (map, opts = {}) => this.leafMaterial(map, opts);
    const bark = viewer.synth.make('bark', { base: '#5e5a4f', alt: '#7d8470', params: [.8, 0, 0, 0] });
    const smoothBark = viewer.synth.make('bark', { base: '#6f7064', alt: '#7f8a72', params: [.12, 0, 0, 0], seed: 3 });
    const palmBark = viewer.synth.make('bark', { base: '#8f8676', alt: '#8c8a78', params: [.25, 14, 0, 0] });
    const greenStem = viewer.synth.make('bark', { base: '#5f7440', alt: '#6f8a48', params: [.05, 0, 0, 0] });
    const barkMat = (t) => { const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap }); patchFoliage(m, u, { translucency: 0 }); return m; };
    const mass = new THREE.MeshStandardMaterial({ color: this.calibrateDielectric ? '#2e4722' : '#233518', roughness: .95 });
    patchFoliage(mass, u, { translucency: .05 });
    const solid = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .7 });
    patchFoliage(solid, u, { translucency: .35 });
    const set = {
      cluster: leaf(this.tex.cluster, { color: '#e6f0dc' }),
      clusterLight: leaf(this.tex.clusterLight, { color: '#f4f7ea' }),
      leaves: leaf(this.tex.leaves, { roughness: .45, translucency: .5 }),
      fronds: leaf(this.tex.fronds, { translucency: .55 }),
      flowers: leaf(this.tex.flowers, { roughness: .7, translucency: .6 }),
      solid,
      bark: barkMat(bark), smoothBark: barkMat(smoothBark), palmBark: barkMat(palmBark), greenStem: barkMat(greenStem), mass,
    };
    // Names travel into the presentation export, where offline renderers recognise foliage and bark.
    for (const [key, m] of Object.entries(set)) m.name = (/bark|stem/i.test(key) ? 'plant-bark-' : 'plant-foliage-') + key;
    return set;
  }

  partMaterial(part, spec) {
    if (spec.leafAtlas === 'dreamLeaf') return this.lazyMaterial('dreamLeaf');   // >>> dream-veg: one material per plant <<<
    if (part === 'wood') return spec.bark === 'palm' ? this.materials.palmBark : spec.bark === 'smooth' ? this.materials.smoothBark : spec.woodColor ? this.materials.greenStem : this.materials.bark;
    if (part === 'mass') return this.materials.mass;
    if (part === 'flowers') return spec.flowerAtlas ? this.lazyMaterial(spec.flowerAtlas) : this.materials.flowers;
    return this.materials[spec.leafAtlas] || this.lazyMaterial(spec.leafAtlas) || this.materials.cluster;
  }

  matrixFor(item) {
    const p = item.position || [0, 0, 0];
    const s = item.scale ?? 1;
    const rnd = mulberry32((item.seed ?? hashString(item.id || 'x')) ^ 0x9e3779b9);
    const sy = s * (.92 + rnd() * .16);
    const m = new THREE.Matrix4();
    m.compose(new THREE.Vector3(p[0], p[2], -p[1]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), item.rotation ?? rnd() * Math.PI * 2), new THREE.Vector3(s, sy, s));
    return m;
  }

  addInstanced(g) {
    const seed = hashString(g.species + ':' + g.variant + ':' + JSON.stringify(g.opts));
    const spec = this.dreamVeg && hasDreamSpecies(g.species) ? buildDreamSpecies(g.species, seed, g.opts) : buildSpecies(g.species, seed, g.opts);   // >>> dream-veg <<<
    const outItems = this.mergeOutdoor ? g.items.filter((it) => (it.floor ?? -1) < 0) : [];
    const inItems = this.mergeOutdoor ? g.items.filter((it) => (it.floor ?? -1) >= 0) : g.items;
    for (const [part, geo] of Object.entries(spec.parts)) {
      if (!geo) continue;
      const mat = this.partMaterial(part, spec);
      const cast = part !== 'flowers';
      if (this.mergeOutdoor) {
        let usedOrig = false;
        const takeGeo = () => {
          if (!usedOrig) { usedOrig = true; return geo; }
          return geo.clone();
        };
        if (outItems.length) {
          const key = mat.uuid;
          if (!this._outdoorChunks.has(key)) this._outdoorChunks.set(key, { mat, castShadow: cast, chunks: [] });
          else if (cast) this._outdoorChunks.get(key).castShadow = true;
          this._outdoorChunks.get(key).chunks.push({ geo: takeGeo(), matrices: outItems.map((it) => this.matrixFor(it)) });
        }
        if (inItems.length) {
          const byFl = new Map();
          for (const it of inItems) {
            const fl = it.floor ?? 0;
            if (!byFl.has(fl)) byFl.set(fl, []);
            byFl.get(fl).push(it);
          }
          for (const [fl, flItems] of byFl) {
            const fKey = `${fl}|${mat.uuid}`;
            if (!this._floorChunks.has(fKey)) this._floorChunks.set(fKey, { floor: fl, mat, castShadow: cast, chunks: [] });
            else if (cast) this._floorChunks.get(fKey).castShadow = true;
            this._floorChunks.get(fKey).chunks.push({ geo: takeGeo(), matrices: flItems.map((it) => this.matrixFor(it)) });
          }
        }
        continue;
      }
      if (inItems.length) {
        const matrices = inItems.map((it) => this.matrixFor(it));
        this.geometries.push(geo);
        const mesh = new THREE.InstancedMesh(geo, mat, inItems.length);
        matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
        mesh.instanceMatrix.needsUpdate = true;
        mesh.castShadow = cast;
        mesh.receiveShadow = true;
        mesh.computeBoundingSphere();
        mesh.userData.items = inItems;
        mesh.userData.matrices = matrices;
        this.group.add(mesh);
        this.meshes.push(mesh);
      }
    }
    this.count += g.items.length;
  }

  addHedge(item) {
    const spec = (this.dreamVeg ? buildDreamSpecies : buildSpecies)('hedge', (item.seed ?? hashString(item.id || 'hedge')) >>> 0, { size: item.size || [2, .5, 1], ...(item.options || {}) });   // >>> dream-veg <<<
    const m = this.matrixFor({ ...item, scale: 1, rotation: item.rotation ?? 0 });
    for (const [part, geo] of Object.entries(spec.parts)) {
      if (!geo) continue;
      const mat = this.partMaterial(part, spec);
      if (this.mergeOutdoor && (item.floor ?? -1) < 0) {
        const key = mat.uuid;
        if (!this._outdoorChunks.has(key)) this._outdoorChunks.set(key, { mat, castShadow: true, chunks: [] });
        else this._outdoorChunks.get(key).castShadow = true;
        this._outdoorChunks.get(key).chunks.push({ geo, matrices: [m] });
        continue;
      }
      this.geometries.push(geo);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.applyMatrix4(m);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.userData.items = [item];
      this.group.add(mesh);
      this.meshes.push(mesh);
    }
    this.count += 1;
  }

  setDensity(d) { if (this.lawn) this.lawn.userData.setDensity?.(d); }

  // Dollhouse/plan: hide indoor plants above the viewed floor.
  setCutaway(cut, floor) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const mesh of this.meshes) {
      if (mesh.userData.cutawayFloor !== undefined) {
        mesh.visible = !(cut && mesh.userData.cutawayFloor > floor);
        continue;
      }
      const items = mesh.userData.items;
      if (!items) continue;
      if (mesh.isInstancedMesh) {
        items.forEach((it, i) => mesh.setMatrixAt(i, cut && (it.floor ?? -1) > floor ? zero : mesh.userData.matrices[i]));
        mesh.instanceMatrix.needsUpdate = true;
      } else mesh.visible = !(cut && (items[0].floor ?? -1) > floor);
    }
  }

  update(time, camera) {
    this.uniforms.ffTime.value = time;
    if (!this.uniforms._externalGustSync) this.uniforms.ffGustPhase.value = time * 0.42;
    const env = this.viewer.env;
    if (env) {
      this.uniforms.ffSunDir.value.copy(env.sunDir);
      this.uniforms.ffSunColor.value.copy(env.sun.color).multiplyScalar(Math.min(1.5, env.sun.intensity / 3));
    }
    if (this.lawn) this.lawn.userData.update?.(camera);
  }

  dispose() {
    for (const g of this.geometries) g.dispose();
    if (this.lawn) {
      this.lawn.geometry?.dispose();
      this.lawn.material?.dispose?.();
    }
    if (this.materials) for (const m of Object.values(this.materials)) { m.dispose(); m.userData?.ownedTexture?.dispose?.(); }   // >>> dream-veg: the Dream atlas <<<
    this.tex?.dispose();
    this.group.clear();
  }
}
