import * as THREE from 'three';

// Lake City GPU-memory reclaim: static, non-skinned meshes keep Float32 positions and UVs (world-scale tiling UVs
// need the precision), but store normals as Int8x4 normalized and vertex colours as Uint8x4 normalized.
// Both are 4-byte-aligned vertex formats, so ANGLE/Metal binds them natively with no hidden conversion copy.
// Must run before the geometry is first uploaded (replacing an uploaded attribute would leak its GL buffer).
//
// Skipped: skinned/morphing geometry, Points/Lines, interleaved or non-Float32 attributes, attributes whose usage is
// not StaticDrawUsage, vertex colours outside [0, 1] (HDR tints), colours on ShaderMaterials (their GLSL declares
// `color` itself), and anything flagged userData.noQuantize on the mesh or geometry.
export function quantizeStaticGeometry(roots, { skipRoots = [] } = {}) {
  const stats = { geometries: 0, normals: 0, colors: 0, skipped: 0, savedBytes: 0 };
  const seen = new Set();
  const skipSet = new Set(skipRoots.filter(Boolean));
  const isStatic = (a) => a && (a.usage === undefined || a.usage === THREE.StaticDrawUsage);
  for (const root of roots) {
    if (!root || skipSet.has(root)) continue;
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || !o.geometry || seen.has(o.geometry)) return;
      const g = o.geometry;
      seen.add(g);
      let p = o;
      while (p) {
        if (skipSet.has(p)) { stats.skipped++; return; }
        p = p.parent;
      }
      if (o.userData?.noQuantize || g.userData?.noQuantize || Object.keys(g.morphAttributes || {}).length) {
        stats.skipped++;
        return;
      }
      if (!isStatic(g.attributes.position)) {
        stats.skipped++;
        return;
      }
      stats.geometries++;
      const n = g.attributes.normal;
      if (n && !n.isInterleavedBufferAttribute && n.array instanceof Float32Array && n.itemSize === 3 && isStatic(n)) {
        g.setAttribute('normal', quantizeNormals(n));
        stats.normals++;
        stats.savedBytes += n.count * 8;
      }
      const c = g.attributes.color;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const shaderMat = mats.some((m) => m?.isShaderMaterial);
      if (c && !shaderMat && !c.isInterleavedBufferAttribute && c.array instanceof Float32Array && c.itemSize === 3 && isStatic(c)) {
        const q = quantizeColors(c);
        if (q) {
          g.setAttribute('color', q);
          stats.colors++;
          stats.savedBytes += c.count * 8;
        }
      }
    });
  }
  stats.savedMB = +(stats.savedBytes / 1048576).toFixed(1);
  return stats;
}

function quantizeNormals(attr) {
  const src = attr.array;
  const count = attr.count;
  const dst = new Int8Array(count * 4);
  for (let i = 0, s = 0, d = 0; i < count; i++, s += 3, d += 4) {
    const x = src[s];
    const y = src[s + 1];
    const z = src[s + 2];
    const len = Math.hypot(x, y, z);
    const inv = len > 1e-8 ? 127 / len : 0;
    dst[d] = Math.round(x * inv);
    dst[d + 1] = Math.round(y * inv);
    dst[d + 2] = Math.round(z * inv);
  }
  return new THREE.BufferAttribute(dst, 4, true);
}

function quantizeColors(attr) {
  const src = attr.array;
  for (let i = 0; i < src.length; i++) {
    const v = src[i];
    if (!(v >= -1e-4 && v <= 1.0001)) return null; // HDR or invalid tint: keep full precision
  }
  const count = attr.count;
  const dst = new Uint8Array(count * 4);
  for (let i = 0, s = 0, d = 0; i < count; i++, s += 3, d += 4) {
    dst[d] = Math.round(Math.min(1, Math.max(0, src[s])) * 255);
    dst[d + 1] = Math.round(Math.min(1, Math.max(0, src[s + 1])) * 255);
    dst[d + 2] = Math.round(Math.min(1, Math.max(0, src[s + 2])) * 255);
    dst[d + 3] = 255;
  }
  return new THREE.BufferAttribute(dst, 4, true);
}

// Texture slots of the built-in materials that sample a uv attribute (channel 0 unless the texture says otherwise).
const UV_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap',
  'displacementMap', 'lightMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap',
  'sheenRoughnessMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap',
  'iridescenceThicknessMap', 'anisotropyMap', 'specularMap', 'gradientMap'];

function isCustomMaterial(m) {
  return Boolean(m.isShaderMaterial || m.isRawShaderMaterial
    || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile
    || m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey);
}

// Lake City GPU-memory reclaim: static meshes whose materials sample no texture still upload a uv attribute
// (8 bytes a vertex; about 4.5 MB across the city's lamp glows, torans and plain trim). Drops it from geometries
// whose every user in the scene is a static mesh under `roots` with a built-in material that has no texture (custom
// shaders may read uv, so their geometry keeps it; so does anything flagged userData.keepUV). The geometry export
// keeps uv only where it exists, and map-less meshes need none. Must run before the geometry is first uploaded.
export function stripUnusedUVs(scene, roots, { skipRoots = [] } = {}) {
  const stats = { geometries: 0, savedBytes: 0, kept: 0 };
  const allowed = new Set();
  const skipSet = new Set(skipRoots.filter(Boolean));
  const visit = (o, inSkip) => {
    const skip = inSkip || skipSet.has(o);
    if (!skip && o.isMesh && !o.isSkinnedMesh) allowed.add(o);
    for (const c of o.children) visit(c, skip);
  };
  for (const root of roots) if (root) visit(root, false);
  const users = new Map();
  scene.traverse((o) => {
    if (!o.geometry?.attributes?.uv) return;
    if (!users.has(o.geometry)) users.set(o.geometry, []);
    users.get(o.geometry).push(o);
  });
  for (const [g, objs] of users) {
    if (g.userData?.keepUV) { stats.kept++; continue; }
    const ok = objs.every((o) => {
      if (!allowed.has(o) || o.userData?.keepUV) return false;
      const mats = [...(Array.isArray(o.material) ? o.material : [o.material]), o.customDepthMaterial, o.customDistanceMaterial].filter(Boolean);
      return mats.length > 0 && mats.every((m) => !isCustomMaterial(m) && !UV_SLOTS.some((k) => m[k]));
    });
    if (!ok) { stats.kept++; continue; }
    stats.savedBytes += g.attributes.uv.array.byteLength;
    g.deleteAttribute('uv');
    stats.geometries++;
  }
  return stats;
}
