import * as THREE from 'three';
import { chainCompile } from './pbr.js';

// Lake City static draw-call merge (R4).
//
// The district modules already merge their geometry city-wide, one mesh per material, so every material is one draw
// call in every pass whatever the camera sees. Many of those materials differ only in their roughness/metalness
// scalars (bronze vs brass vs iron, ivory vs clay pots, ...) or share the very same textures across modules
// (villa plinths and district limestone use one synthesised stone). This pass folds such meshes together:
//   * roughness, metalness, env-map strength and normal-map strength move into a per-vertex attribute (aVlcRM,
//     Uint8x4) read by a small shader patch that replaces Three's roughness/metalness/normalScale *uniforms* and
//     scales its envMapIntensity uniform (texture maps still multiply exactly as before); exporters split such meshes
//     back into one part per original value (export.js) and the viewer's lookdev views read the same attribute
//     (decorateVertexRMDebugMaterial);
//   * the material colour is baked into the vertex colours (it multiplies them anyway);
//   * DoubleSide parts joining FrontSide ones are folded into mirrored FrontSide copies (all-DoubleSide batches stay
//     DoubleSide);
//   * texture coordinates are dropped where nothing reads them (no map, no card patch).
// The result renders the same pixels with fewer draws and fewer programs.
//
// Deliberately conservative - a mesh is only merged when nothing can tell the difference:
//   * direct children of the given module groups, identity local transform, visible, plain Mesh (no instancing,
//     skinning, morphs, multi-material groups or custom draw ranges) and not named in `excludeNames`;
//   * opaque, alpha-test free, non-emissive MeshStandard/MeshPhysical materials with no shader patch of their own;
//   * materials the modules animate (rain-wet roughness, env boosts, colours...) are found by running the modules'
//     own lighting updates under several grades/rain levels (`probeDynamic`) and are left alone;
//   * meshes that already share one material instance (patched or not) are merged with that same instance;
//   * wind-swayed botanical cards (pbr.js patchBotanicalCard) whose only patch is that card shader merge too: their
//     translucency / sway / droop tuning moves into a second per-vertex attribute (aVlcBot) read by the card patch's
//     per-vertex variant, supplied by the caller as `botcardPatch`.
// Shadow, reflection and layer flags are part of every merge key, so passes see exactly the same geometry.

export const VERTEX_RM_TAG = 'vlc-vrm4';
// aVlcRM = (roughness, metalness, env scale / ENV_SCALE, normalScale / NORMAL_SCALE), Uint8 normalized. The scales
// make 1.0 exact (64/255 and 128/255).
//
// Env strength: three.js (r163+) feeds a material without an envMap of its own the *scene's* environmentIntensity
// (the grade's value), ignoring material.envMapIntensity; only materials with their own envMap use their own value.
// The attribute therefore holds a factor on the uniform: 1 for scene-lit parts, the part's own envMapIntensity for
// parts with an envMap (the merged material's own envMapIntensity is 1). A bucket never mixes the two (the envMap is
// part of its key).
export const VERTEX_RM_ENV_SCALE = 255 / 64;
export const VERTEX_RM_NORMAL_SCALE = 255 / 128;
// The environment-light chunk with its intensity scaled per vertex (no self-referencing macro).
const ENVMAP_PHYSICAL_PARS = THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('envMapIntensity', '( envMapIntensity * vVlcRM.z )');

const MAP_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'bumpMap', 'lightMap',
  'displacementMap', 'envMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap',
  'sheenRoughnessMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap',
  'iridescenceMap', 'iridescenceThicknessMap', 'anisotropyMap',
];
// Everything (besides colour, roughness and metalness) that changes how a Standard/Physical material shades.
const SCALAR_KEYS = [
  'type', 'blending', 'blendSrc', 'blendDst', 'blendEquation', 'depthTest', 'depthWrite', 'depthFunc', 'colorWrite',
  'stencilWrite', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'alphaHash', 'alphaToCoverage',
  'premultipliedAlpha', 'dithering', 'toneMapped', 'fog', 'flatShading', 'wireframe', 'shadowSide', 'clipShadows',
  'clipIntersection', 'forceSinglePass', 'precision',
  // MeshPhysicalMaterial
  'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'ior', 'specularIntensity', 'transmission',
  'thickness', 'attenuationDistance', 'iridescence', 'iridescenceIOR', 'anisotropy', 'anisotropyRotation', 'dispersion',
];
const VECTOR_KEYS = ['iridescenceThicknessRange', 'sheenColor', 'specularColor', 'attenuationColor'];
// Parameters that only reach the shader together with their map.
const MAP_PARAMS = {
  normalMap: ['normalMapType'], bumpMap: ['bumpScale'], displacementMap: ['displacementScale', 'displacementBias'],
  aoMap: ['aoMapIntensity'], lightMap: ['lightMapIntensity'], clearcoatNormalMap: ['clearcoatNormalScale'], envMap: ['envMapRotation'],
};
const DYNAMIC_PROPS = ['roughness', 'metalness', 'envMapIntensity', 'opacity', 'emissiveIntensity', 'visible', 'transparent'];
// Map slots that make a material read the uv attribute.
const UV_MAP_SLOTS = MAP_SLOTS.filter((k) => k !== 'envMap');
// Per-vertex env factor of a part (see VERTEX_RM_ENV_SCALE).
const envFactor = (m) => (m.envMap ? (m.envMapIntensity ?? 1) : 1);

const ROUGHNESS_CHUNK = `float roughnessFactor = vVlcRM.x;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`;
const METALNESS_CHUNK = `float metalnessFactor = vVlcRM.y;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`;

// Per-vertex roughness/metalness: replaces the uniform term of Three's roughnessmap/metalnessmap chunks.
export function patchVertexRoughMetal(material) {
  if (!material || material.userData?.__vlcVertexRM) return material;
  material.userData ||= {};
  material.userData.__vlcVertexRM = true;
  return chainCompile(material, VERTEX_RM_TAG, (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aVlcRM;\nvarying vec4 vVlcRM;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
\tvVlcRM = vec4( aVlcRM.xy, aVlcRM.z * ${VERTEX_RM_ENV_SCALE.toFixed(6)}, aVlcRM.w * ${VERTEX_RM_NORMAL_SCALE.toFixed(7)} );`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vVlcRM;')
      .replace('#include <envmap_physical_pars_fragment>', ENVMAP_PHYSICAL_PARS)
      // The define follows the uniform's declaration, so only its uses are redirected to the per-vertex value.
      .replace('#include <normalmap_pars_fragment>', '#include <normalmap_pars_fragment>\n#define normalScale vec2( vVlcRM.w )')
      .replace('#include <roughnessmap_fragment>', ROUGHNESS_CHUNK)
      .replace('#include <metalnessmap_fragment>', METALNESS_CHUNK);
  });
}

import { BOTCARD_SWAY_SCALE } from './pbr.js';

// A material whose only shader patch is the baked-constant botanical card patch.
const isPlainBotcard = (m) => {
  const bot = m.userData?.__vlcBotParams;
  if (!bot || bot.perVertex || typeof m.customProgramCacheKey !== 'function') return false;
  if (!/^vlc-botcard2-[^|]*$/.test(String(m.customProgramCacheKey()))) return false;
  return bot.translucency >= 0 && bot.translucency <= 1 && bot.swayAmp >= 0 && bot.swayAmp <= BOTCARD_SWAY_SCALE
    && bot.droopWeight >= 0 && bot.droopWeight <= 1;
};

const hasOwnCompile = (m) => (typeof m.onBeforeCompile === 'function' && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile)
  || Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');

const primitiveSig = (obj) => {
  if (!obj) return '';
  const out = [];
  for (const k of Object.keys(obj).sort()) {
    const v = obj[k];
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out.push(`${k}=${v}`);
  }
  return out.join(',');
};

const vecSig = (v) => {
  if (!v) return '-';
  if (v.isColor) return v.getHexString();
  if (Array.isArray(v)) return v.join(',');
  if (v.isEuler) return `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)},${v.order}`;
  return [v.x, v.y, v.z, v.w].filter((x) => x !== undefined).map((x) => Number(x).toFixed(4)).join(',');
};

function materialShadeSig(m) {
  const parts = [];
  for (const k of SCALAR_KEYS) if (k in m) parts.push(`${k}:${m[k]}`);
  for (const k of VECTOR_KEYS) if (k in m) parts.push(`${k}:${vecSig(m[k])}`);
  for (const k of MAP_SLOTS) {
    if (!m[k]) continue;
    parts.push(`${k}:${m[k].uuid}`);
    for (const p of MAP_PARAMS[k] || []) parts.push(`${p}:${typeof m[p] === 'object' ? vecSig(m[p]) : m[p]}`);
  }
  parts.push(`defines:${primitiveSig(m.defines)}`);
  parts.push(`ud:${primitiveSig(m.userData)}`);
  parts.push(`clip:${m.clippingPlanes ? m.clippingPlanes.length : 0}`);
  return parts.join('|');
}

function objectSig(o) {
  return [
    o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.layers.mask, o.frustumCulled ? 1 : 0, o.renderOrder || 0,
    primitiveSig(o.userData),
  ].join('|');
}

const isIdentityLocal = (o) => o.position.lengthSq() === 0
  && o.quaternion.x === 0 && o.quaternion.y === 0 && o.quaternion.z === 0 && o.quaternion.w === 1
  && o.scale.x === 1 && o.scale.y === 1 && o.scale.z === 1;

const ALLOWED_ATTRS = new Set(['position', 'normal', 'uv', 'color']);

function eligibleMesh(o, excludeNames, excludeMesh) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || o.isLOD) return false;
  if (!o.visible || excludeNames.has(o.name) || excludeMesh?.(o)) return false;
  if (o.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender || o.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return false;
  if (!isIdentityLocal(o) || o.children.length) return false;
  const g = o.geometry, m = o.material;
  if (!g?.isBufferGeometry || !m || Array.isArray(m)) return false;
  if (!g.attributes.position || !g.attributes.normal || g.groups.length) return false;
  if (Object.keys(g.morphAttributes || {}).length) return false;
  if (g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return false;
  for (const name of Object.keys(g.attributes)) {
    if (!ALLOWED_ATTRS.has(name)) return false;
    const a = g.attributes[name];
    if (a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute) return false;
  }
  if (g.attributes.position.itemSize !== 3 || g.attributes.normal.itemSize !== 3) return false;
  if (g.attributes.uv && g.attributes.uv.itemSize !== 2) return false;
  if (g.attributes.color && g.attributes.color.itemSize !== 3) return false;
  if (!m.isMeshStandardMaterial || !m.visible) return false;
  if (m.side === THREE.BackSide) return false;
  return true;
}

// Materials a module's lighting update rewrites at runtime (rain-wet roughness, env boosts, colours...).
function findDynamicMaterials(materials, probeDynamic) {
  const dynamic = new Set();
  if (typeof probeDynamic !== 'function' || !materials.length) return dynamic;
  const snap = (m) => {
    // envMapIntensity is inert on scene-lit materials (see VERTEX_RM_ENV_SCALE).
    const out = DYNAMIC_PROPS.map((k) => (k === 'envMapIntensity' && !m.envMap ? 0 : m[k]));
    out.push(m.color?.getHex?.(), m.emissive?.getHex?.(), m.side, vecSig(m.normalScale));
    for (const k of MAP_SLOTS) out.push(m[k]?.uuid || '');
    return out.join('|');
  };
  const restore = materials.map((m) => {
    const vals = {};
    for (const k of DYNAMIC_PROPS) vals[k] = m[k];
    return { m, vals, color: m.color?.clone(), emissive: m.emissive?.clone(), side: m.side, normalScale: m.normalScale?.clone(), maps: MAP_SLOTS.map((k) => m[k]) };
  });
  const base = new Map(materials.map((m) => [m, snap(m)]));
  probeDynamic(() => {
    for (const m of materials) if (!dynamic.has(m) && snap(m) !== base.get(m)) dynamic.add(m);
  });
  for (const r of restore) {
    Object.assign(r.m, r.vals);
    if (r.color) r.m.color.copy(r.color);
    if (r.emissive) r.m.emissive.copy(r.emissive);
    r.m.side = r.side;
    if (r.normalScale) r.m.normalScale.copy(r.normalScale);
    MAP_SLOTS.forEach((k, i) => { if (r.m[k] !== r.maps[i]) r.m[k] = r.maps[i]; });
  }
  return dynamic;
}

// Update a contiguous vertex-color span in place (handles both Float32 and quantized Uint8x4 normalized buffers!).
export function writeVertexSpanColor(colAttr, start, count, c) {
  if (!colAttr || count <= 0) return;
  const arr = colAttr.array;
  const stride = colAttr.itemSize;
  const end = Math.min(colAttr.count, start + count);
  if (colAttr.normalized && arr instanceof Uint8Array) {
    const r = Math.round(Math.min(1, Math.max(0, c.r)) * 255);
    const g = Math.round(Math.min(1, Math.max(0, c.g)) * 255);
    const b = Math.round(Math.min(1, Math.max(0, c.b)) * 255);
    for (let i = start; i < end; i++) {
      const o = i * stride;
      arr[o] = r; arr[o + 1] = g; arr[o + 2] = b;
    }
  } else {
    for (let i = start; i < end; i++) {
      const o = i * stride;
      arr[o] = c.r; arr[o + 1] = c.g; arr[o + 2] = c.b;
    }
  }
  colAttr.needsUpdate = true;
}

// Concatenate source meshes into one indexed geometry in module-group space.
// bakeColor: fold material.color into the vertex colours (RM merges, whose material is white); otherwise the
// vertex colours are copied as they are and the shared material keeps applying its own colour.
function buildMergedGeometry(entries, { withRM, foldDoubleSide, bakeColor, withBot = false, withUV = true }) {
  let vCount = 0, iCount = 0;
  for (const e of entries) {
    const g = e.mesh.geometry;
    const n = g.attributes.position.count;
    const idx = g.index ? g.index.count : n;
    const copies = foldDoubleSide && e.mesh.material.side === THREE.DoubleSide ? 2 : 1;
    vCount += n * copies;
    iCount += idx * copies;
  }
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const uv = withUV ? new Float32Array(vCount * 2) : null;
  const col = new Float32Array(vCount * 3);
  const rm = withRM ? new Uint8Array(vCount * 4) : null;
  const bot = withBot ? new Uint8Array(vCount * 4) : null;
  const mergedThemeSpans = [];
  // Sources without an index stay without one (an index would only add 4 bytes per vertex here).
  const indexed = entries.some((e) => e.mesh.geometry.index);
  const index = !indexed ? null : vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
  const c = new THREE.Color();
  let vo = 0, io = 0;
  for (const e of entries) {
    const g = e.mesh.geometry, m = e.mesh.material;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, C = g.attributes.color;
    const useVC = Boolean(C && (m.vertexColors || !bakeColor));
    const copies = foldDoubleSide && m.side === THREE.DoubleSide ? 2 : 1;
    const r8 = Math.round(THREE.MathUtils.clamp(m.roughness ?? 1, 0, 1) * 255);
    const m8 = Math.round(THREE.MathUtils.clamp(m.metalness ?? 0, 0, 1) * 255);
    const e8 = Math.round(THREE.MathUtils.clamp(envFactor(m) / VERTEX_RM_ENV_SCALE, 0, 1) * 255);
    const n8 = Math.round(THREE.MathUtils.clamp((m.normalScale?.x ?? 1) / VERTEX_RM_NORMAL_SCALE, 0, 1) * 255);
    const bp = m.userData?.__vlcBotParams;
    const bt8 = bp ? Math.round(THREE.MathUtils.clamp(bp.translucency, 0, 1) * 255) : 0;
    const bs8 = bp ? Math.round(THREE.MathUtils.clamp(bp.swayAmp / BOTCARD_SWAY_SCALE, 0, 1) * 255) : 0;
    const bd8 = bp ? Math.round(THREE.MathUtils.clamp(bp.droopWeight, 0, 1) * 255) : 0;
    const srcSpans = e.mesh.userData?.themeSpans;
    const n = P.count;
    for (let copy = 0; copy < copies; copy++) {
      if (srcSpans?.length) {
        for (const sp of srcSpans) {
          mergedThemeSpans.push({ ...sp, start: vo + sp.start });
        }
      } else if (e.mesh.userData?.themeMat && bakeColor) {
        mergedThemeSpans.push({ bMat: e.mesh.userData.themeMat, start: vo, count: n });
      }
      const flip = copy === 1 ? -1 : 1;
      for (let i = 0; i < n; i++) {
        const v = vo + i;
        pos[v * 3] = P.getX(i); pos[v * 3 + 1] = P.getY(i); pos[v * 3 + 2] = P.getZ(i);
        nor[v * 3] = N.getX(i) * flip; nor[v * 3 + 1] = N.getY(i) * flip; nor[v * 3 + 2] = N.getZ(i) * flip;
        if (U && uv) { uv[v * 2] = U.getX(i); uv[v * 2 + 1] = U.getY(i); }
        if (useVC) c.setRGB(C.getX(i), C.getY(i), C.getZ(i)); else c.setRGB(1, 1, 1);
        if (bakeColor) c.multiply(m.color);
        col[v * 3] = c.r; col[v * 3 + 1] = c.g; col[v * 3 + 2] = c.b;
        if (rm) { rm[v * 4] = r8; rm[v * 4 + 1] = m8; rm[v * 4 + 2] = e8; rm[v * 4 + 3] = n8; }
        if (bot) { bot[v * 4] = bt8; bot[v * 4 + 1] = bs8; bot[v * 4 + 2] = bd8; }
      }
      const I = g.index;
      const triCount = (I ? I.count : n) / 3;
      if (!index && copy === 1) {
        // Non-indexed mirrored copy: reverse each triangle's winding in the vertex data itself.
        for (let t = 0; t < triCount; t++) {
          const b = vo + t * 3 + 1, d = vo + t * 3 + 2;
          for (const arr of [pos, nor, col]) for (let k = 0; k < 3; k++) { const tmp = arr[b * 3 + k]; arr[b * 3 + k] = arr[d * 3 + k]; arr[d * 3 + k] = tmp; }
          for (let k = 0; uv && k < 2; k++) { const tmp = uv[b * 2 + k]; uv[b * 2 + k] = uv[d * 2 + k]; uv[d * 2 + k] = tmp; }
        }
      }
      for (let t = 0; index && t < triCount; t++) {
        const a = I ? I.getX(t * 3) : t * 3;
        const b = I ? I.getX(t * 3 + 1) : t * 3 + 1;
        const d = I ? I.getX(t * 3 + 2) : t * 3 + 2;
        index[io++] = vo + a;
        if (copy === 1) { index[io++] = vo + d; index[io++] = vo + b; } else { index[io++] = vo + b; index[io++] = vo + d; }
      }
      vo += n;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (rm) geo.setAttribute('aVlcRM', new THREE.BufferAttribute(rm, 4, true));
  if (bot) geo.setAttribute('aVlcBot', new THREE.BufferAttribute(bot, 4, true));
  if (index) geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  if (mergedThemeSpans.length) geo.userData.themeSpans = mergedThemeSpans;
  return geo;
}

/**
 * Merge static meshes of the given module groups into fewer draws.
 * @param {object} opts
 * @param {THREE.Object3D[]} opts.groups      module groups whose direct mesh children may be merged
 * @param {Set<string>} [opts.excludeNames]    meshes looked up or toggled by name elsewhere
 * @param {(check: () => void) => void} [opts.probeDynamic]  drives the modules' lighting updates, calling check() after each
 * @param {(mesh: THREE.Mesh) => boolean} [opts.excludeMesh]  extra per-mesh veto
 * @param {THREE.Object3D} [opts.into]       add merged meshes here instead of a new group (e.g. their own parent)
 * @param {(mesh: THREE.Mesh, sources: THREE.Mesh[]) => void} [opts.onMerged]  bookkeeping hook per merged mesh
 * @param {(material: THREE.Material) => void} [opts.botcardPatch]  applies the per-vertex botanical card patch
 * @returns {{group: THREE.Group|null, merged: number, removed: number, savedDraws: number, programsSaved: number, meshes: object[], dispose: () => void}}
 */
export function mergeStaticDraws({
  groups = [], excludeNames = new Set(), probeDynamic = null, excludeMesh = null, into = null, onMerged = null, botcardPatch = null,
  name = 'lake-city-static-merged',
} = {}) {
  const candidates = [];
  for (const grp of groups) {
    if (!grp) continue;
    for (const o of grp.children) if (eligibleMesh(o, excludeNames, excludeMesh)) candidates.push(o);
  }
  const mats = [...new Set(candidates.map((o) => o.material))];
  const botcardOK = (m) => typeof botcardPatch === 'function' && isPlainBotcard(m);
  const dynamic = findDynamicMaterials(mats.filter((m) => !hasOwnCompile(m) || botcardOK(m)), probeDynamic);

  const buckets = new Map();
  for (const mesh of candidates) {
    const m = mesh.material;
    // Per-vertex scalars must fit their encodings; DoubleSide parts are folded into mirrored FrontSide copies,
    // which only shades identically without a tangent-space normal/bump map.
    const ns = m.normalScale;
    const botcard = botcardOK(m);
    const flexible = (!hasOwnCompile(m) || botcard) && !dynamic.has(m) && !m.transparent && m.opacity === 1 && !m.alphaTest
      && m.emissive.getHex() === 0 && !m.emissiveMap
      && envFactor(m) >= 0 && envFactor(m) <= VERTEX_RM_ENV_SCALE
      && (!m.normalMap || (ns.x === ns.y && ns.x >= 0 && ns.x <= VERTEX_RM_NORMAL_SCALE))
      && !(m.side === THREE.DoubleSide && (m.normalMap || m.bumpMap));
    const key = flexible
      ? `rm|${botcard ? 'botcard|' : ''}${materialShadeSig(m)}|${objectSig(mesh)}`
      : `inst|${m.uuid}|${objectSig(mesh)}`;
    if (!buckets.has(key)) buckets.set(key, { key, flexible, botcard: flexible && botcard, entries: [] });
    buckets.get(key).entries.push({ mesh, parent: mesh.parent });
  }

  const out = new THREE.Group();
  out.name = name;
  const created = [];
  const ownedMaterials = [];
  let removed = 0, programsSaved = 0;
  for (const b of buckets.values()) {
    if (b.entries.length < 2) continue;
    const materialsIn = [...new Set(b.entries.map((e) => e.mesh.material))];
    const useRM = b.flexible && materialsIn.length > 1;
    const allDouble = b.entries.every((e) => e.mesh.material.side === THREE.DoubleSide);
    let material;
    if (useRM) {
      const src = materialsIn[0];
      material = src.clone();
      material.name = `vlc-merged-${src.name || 'mat'}`;
      material.color.set(0xffffff);
      material.vertexColors = true;
      material.side = allDouble ? THREE.DoubleSide : THREE.FrontSide;
      // Roughness/metalness uniforms are unused by the patched shader (exporters split per vertex value); keep a
      // vertex-weighted average. The env uniform is scaled per vertex, so it stays at 1.
      let wR = 0, wM = 0, wN = 0;
      for (const e of b.entries) {
        const n = e.mesh.geometry.attributes.position.count;
        wR += (e.mesh.material.roughness ?? 1) * n; wM += (e.mesh.material.metalness ?? 0) * n; wN += n;
      }
      material.roughness = wN ? wR / wN : 1;
      material.metalness = wN ? wM / wN : 0;
      material.envMapIntensity = 1;
      material.userData = { ...material.userData, __vlcMergedRM: true };
      if (b.botcard) {
        // clone() copies the flags but not the shader patch: re-apply the card patch in its per-vertex form.
        delete material.userData.__vlcBotCard;
        delete material.userData.__vlcBotParams;
        botcardPatch(material);
      }
      patchVertexRoughMetal(material);
      ownedMaterials.push(material);
      programsSaved += materialsIn.length - 1;
    } else if (materialsIn.length === 1) {
      // One shared material instance (patched or not): plain geometry merge, the material is kept as it is.
      material = materialsIn[0];
      // A vertex-coloured material must find colours on every part (a missing attribute would read black).
      if (material.vertexColors && !b.entries.every((e) => e.mesh.geometry.attributes.color)) continue;
    } else {
      continue;
    }
    // uv: only where a source has it and something reads it (an RM material's remaining patches - this one, CSM,
    // the card patch - read uv only in the card patch; a shared instance may carry any patch, so it keeps them).
    const anyUV = b.entries.some((e) => e.mesh.geometry.attributes.uv);
    const withUV = anyUV && (!useRM || b.botcard || UV_MAP_SLOTS.some((k) => material[k]));
    const geo = buildMergedGeometry(b.entries, {
      withRM: useRM, foldDoubleSide: useRM && !allDouble, bakeColor: useRM, withBot: useRM && b.botcard, withUV,
    });
    if (!useRM && !material.vertexColors) geo.deleteAttribute('color');
    const first = b.entries[0].mesh;
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = `vlc-merged-${b.entries.map((e) => e.mesh.name.replace(/^vlc-/, '') || 'part').slice(0, 4).join('+')}${b.entries.length > 4 ? `+${b.entries.length - 4}` : ''}`;
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.layers.mask = first.layers.mask;
    mesh.frustumCulled = first.frustumCulled;
    mesh.renderOrder = first.renderOrder;
    mesh.userData = { ...first.userData, mergedFrom: b.entries.map((e) => e.mesh.name || '(anon)') };
    for (const k of Object.keys(mesh.userData)) if (mesh.userData[k] && typeof mesh.userData[k] === 'object' && k !== 'mergedFrom') delete mesh.userData[k];
    if (geo.userData.themeSpans?.length) mesh.userData.themeSpans = geo.userData.themeSpans;
    (into || out).add(mesh);
    created.push({ mesh, sources: b.entries.length, materials: materialsIn.length, rm: useRM });
    for (const e of b.entries) {
      e.parent.remove(e.mesh);
      removed++;
    }
    onMerged?.(mesh, b.entries.map((e) => e.mesh));
  }
  const merged = created.length;
  return {
    group: merged && !into ? out : null,
    merged,
    removed,
    savedDraws: removed - merged,
    programsSaved,
    dynamicMaterials: dynamic.size,
    meshes: created.map((c) => ({ name: c.mesh.name, sources: c.sources, materials: c.materials, rm: c.rm, vertices: c.mesh.geometry.attributes.position.count })),
    // Why a candidate stayed on its own (debugging): its bucket key and size.
    buckets: [...buckets.values()].map((b) => ({ key: b.key, names: b.entries.map((e) => e.mesh.name || '(anon)'), flexible: b.flexible })),
    dispose() {
      for (const c of created) { c.mesh.geometry.dispose(); c.mesh.removeFromParent(); }
      for (const m of ownedMaterials) m.dispose();
      out.removeFromParent();
    },
  };
}

// For exporters: one {geometry, roughness, metalness, envMapIntensity, normalScale} part per distinct per-vertex value
// (envMapIntensity is the per-vertex env factor: 1 for scene-lit parts).
// Every triangle comes from one source mesh, so its first vertex carries the triangle's values.
export function splitVertexRoughMetal(geometry) {
  const rm = geometry?.attributes?.aVlcRM;
  if (!rm) return null;
  const index = geometry.index;
  const triCount = (index ? index.count : geometry.attributes.position.count) / 3;
  const byKey = new Map();
  for (let t = 0; t < triCount; t++) {
    const v = index ? index.getX(t * 3) : t * 3;
    const k = (rm.array[v * 4] | (rm.array[v * 4 + 1] << 8) | (rm.array[v * 4 + 2] << 16) | (rm.array[v * 4 + 3] << 24)) >>> 0;
    let list = byKey.get(k);
    if (!list) { list = []; byKey.set(k, list); }
    list.push(index ? index.getX(t * 3) : t * 3, index ? index.getX(t * 3 + 1) : t * 3 + 1, index ? index.getX(t * 3 + 2) : t * 3 + 2);
  }
  const parts = [];
  for (const [k, list] of byKey) {
    const g = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(geometry.attributes)) if (name !== 'aVlcRM' && name !== 'aVlcBot') g.setAttribute(name, attr);
    g.setIndex(list);
    parts.push({
      geometry: g,
      roughness: (k & 255) / 255,
      metalness: ((k >>> 8) & 255) / 255,
      envMapIntensity: ((k >>> 16) & 255) / 255 * VERTEX_RM_ENV_SCALE,
      normalScale: ((k >>> 24) & 255) / 255 * VERTEX_RM_NORMAL_SCALE,
    });
  }
  return parts;
}

// Lookdev views (viewer _makeDebugMaterial) for merged materials: their roughness / metalness / normal strength live
// in aVlcRM, so the views that show them read it per vertex. Returns the decorated debug material.
// Declarations go first: MeshNormalMaterial's fragment shader has no <common> chunk.
const DEBUG_VRM_VERTEX = (shader) => {
  shader.vertexShader = `attribute vec4 aVlcRM;\nvarying vec4 vVlcRM;\n${shader.vertexShader}`
    .replace('#include <begin_vertex>', `#include <begin_vertex>
\tvVlcRM = vec4( aVlcRM.xyz, aVlcRM.w * ${VERTEX_RM_NORMAL_SCALE.toFixed(7)} );`);
  shader.fragmentShader = `varying vec4 vVlcRM;\n${shader.fragmentShader}`;
};
export function decorateVertexRMDebugMaterial(debugMaterial, src, mode) {
  if (!debugMaterial || debugMaterial === src || !src?.userData?.__vlcVertexRM) return debugMaterial;
  if (mode === 'roughness') {
    // Same output as the viewer's view (black = mirror, white = matte), per vertex; the map's green channel multiplies.
    debugMaterial.color.setRGB(1, 1, 1);
    debugMaterial.onBeforeCompile = (shader) => {
      DEBUG_VRM_VERTEX(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `float _rv = vVlcRM.x;
#ifdef USE_MAP
  _rv *= texture2D( map, vMapUv ).g;
#endif
  diffuseColor.rgb = vec3( _rv );`);
    };
    debugMaterial.customProgramCacheKey = () => 'ff-dbg-rough-vrm';
  } else if (mode === 'albedo_fc') {
    // Merged materials are never emissive; metal vs dielectric is decided per vertex (same threshold and colours as
    // the viewer's view).
    debugMaterial.onBeforeCompile = (shader) => {
      DEBUG_VRM_VERTEX(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `{
  float _y = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 _fc = vVlcRM.y >= 0.65 ? vec3(0.01, 0.78, 0.95)
    : (_y < 0.03 ? vec3(0.0, 0.02, 1.0) : _y > 0.85 ? vec3(1.0, 0.01, 0.0) : vec3(0.02, 0.14 + 0.55 * _y, 0.03));
  outgoingLight = _fc;
}
#include <opaque_fragment>`);
    };
    debugMaterial.customProgramCacheKey = () => 'ff-dbg-fc-vrm';
  } else if (mode === 'normals' && debugMaterial.normalMap) {
    debugMaterial.onBeforeCompile = (shader) => {
      DEBUG_VRM_VERTEX(shader);
      shader.fragmentShader = shader.fragmentShader.replace('#include <normalmap_pars_fragment>', '#include <normalmap_pars_fragment>\n#define normalScale vec2( vVlcRM.w )');
    };
    debugMaterial.customProgramCacheKey = () => 'ff-dbg-normals-vrm';
  }
  return debugMaterial;
}
