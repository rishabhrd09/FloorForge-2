// Dream Lake City — shared planting materials (gardens.js, mahals.js).
// Dream's plants and hanging decorations reuse the Lake City engine's botanical wind shading (pbr.js
// patchBotanicalCard: travelling gusts, leaf flutter, backlit translucency) and are set up so the static draw merge
// (lake-city/draw-merge.js) folds them into draws the city already makes:
//   - opaque wind-swayed parts take the baked-constant card patch and the villas' hedge tags, so the merge moves
//     their tuning into the per-vertex aVlcBot attribute and batches them with the city's own hedges;
//   - alpha-tested sprays are drawn with the villas' own flower-card material instance (same texture, same wind),
//     so they are merged into that one draw.
// uv.y is the sway weight: 0 = held still, 1 = free (with droopWeight 1 the sense is inverted: 1 = the fixed top).
import * as THREE from 'three';
import { makeFlowerSprayCardTex, patchBotanicalCard } from '../lake-city/pbr.js';

// Sway amplitudes are stored in the merged draw as n / 255 * 0.25; materials that must move in step with a merged
// part (lantern glass next to its merged brass frame) use the same quantised value.
export const quantSway = (amp) => (Math.round((amp / 0.25) * 255) / 255) * 0.25;

const villaMeshes = (lc) => lc?.villas?.group?.children || [];

/** Opaque, vertex-coloured, wind-swayed material (foliage, stems, garlands, hanging lanterns). */
export function swayMaterial(lc, shared, name, { roughness = 0.8, metalness = 0, translucency = 0.3, swayAmp = 0.05, droopWeight = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  m.name = name;
  if (shared) patchBotanicalCard(m, shared, { translucency, swayAmp: quantSway(swayAmp), droopWeight });
  // same tags as the villas' clipped hedges (winter snow settles on them too), so both share one merged draw
  if (villaMeshes(lc).some((o) => o.name === 'vlc-villas-hedge')) m.userData.vlcSnowRoof = true;
  return m;
}

/**
 * Material for alpha-tested flower / leaf sprays (pbr.js addCrossedCard). Returns { material, like, owned }:
 * `like` is the villas' spray mesh whose shadow / layer flags a mesh must copy to join its draw; `owned` lists what
 * the caller has to dispose (empty when the villas' material is reused).
 */
export function sprayMaterial(lc, shared) {
  const like = villaMeshes(lc).find((o) => o.name === 'vlc-villas-bloom' && o.material?.map && o.material.alphaTest > 0) || null;
  if (like) return { material: like.material, like, owned: [] };
  const tex = makeFlowerSprayCardTex();
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex || null, alphaTest: tex ? 0.34 : 0, side: THREE.DoubleSide, roughness: 0.72, metalness: 0, envMapIntensity: 0.65 });
  material.name = 'dream-sprays';
  if (shared) patchBotanicalCard(material, shared, { translucency: 0.42, swayAmp: 0.024 });
  return { material, like: null, owned: tex ? [material, tex] : [material] };
}

/** Copy the flags the static merge keys on, so `mesh` lands in the same batch as `like`. */
export function matchBatch(mesh, like) {
  if (!like) return mesh;
  mesh.castShadow = like.castShadow; mesh.receiveShadow = like.receiveShadow;
  mesh.layers.mask = like.layers.mask; mesh.renderOrder = like.renderOrder; mesh.frustumCulled = like.frustumCulled;
  for (const [k, v] of Object.entries(like.userData || {})) if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) mesh.userData[k] = v;
  return mesh;
}
