// Tree trunks and crowns as colliders. The forest is instanced foliage with no collision, so the avatar walked
// through trunks, a chase camera looked straight through them, and the shoulder camera (2.2 m up once pitched
// down) grazed the underside of a cherry tree's blossom (about 2.3 m up), which then filled half the frame. Here:
//   trunks    vertical cylinders in two small BVHs: `walkBvh`, solid for walking and for the cameras (the lens
//             pushes in front of a trunk rather than having it hide the body), and `pathBvh`, the few trunks
//             planted on a walkway, which stay passable on foot (a blocked path is worse) but still stop a camera;
//   canopies  the underside height and spread of each crown that starts well above head height, on a coarse grid:
//             ceilingAt() gives the lowest underside over a point, and the shoulder camera keeps below it.
// Built from the forest's own placements and species geometry (forest.js speciesCameraInfo), so it follows any
// change to the planting.

import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const SIDES = 8;
const CELL = 8;                 // m, canopy grid
const MIN_TRUNK_R = 0.05;       // thinner stems are not worth a collider (shrubs, bamboo canes)
const CANOPY_MIN_UP = 1.9;      // m above the ground: a crown lower than this is a bush the camera goes round
const CANOPY_MAX_UP = 4.5;      // ... higher than this, the camera never reaches it
const EDGE_IN = 0.8;            // the full ceiling holds inside this fraction of the crown's radius,
const EDGE_OUT = 1.1;           // and fades out by this fraction (crowns are rounded at their rims)

function trunkBvh(list) {
  if (!list.length) return null;
  const pos = [];
  for (const t of list) {
    for (let i = 0; i < SIDES; i++) {
      const a0 = (i / SIDES) * Math.PI * 2, a1 = ((i + 1) / SIDES) * Math.PI * 2;
      const x0 = t.x + Math.cos(a0) * t.r, z0 = t.z + Math.sin(a0) * t.r;
      const x1 = t.x + Math.cos(a1) * t.r, z1 = t.z + Math.sin(a1) * t.r;
      pos.push(x0, t.y0, z0, x1, t.y0, z1, x1, t.top, z1, x0, t.y0, z0, x1, t.top, z1, x0, t.top, z0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const index = new Uint32Array(pos.length / 3);
  for (let i = 0; i < index.length; i++) index[i] = i;
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return new MeshBVH(geometry, { maxLeafSize: 8 });
}

// Whether a trunk of radius r at plan (x, y) stands on a walkway ribbon (spec paths: points, width), kerb included.
export function pathRibbonTest(paths = []) {
  const ribbons = [];
  for (const p of paths) {
    const pts = p?.points;
    if (!Array.isArray(pts) || pts.length < 2) continue;
    const half = (p.width ?? 2) / 2 + 0.15;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    ribbons.push({ pts, half, x0: x0 - half - 1, y0: y0 - half - 1, x1: x1 + half + 1, y1: y1 + half + 1 });
  }
  return (x, y, r) => {
    for (const b of ribbons) {
      if (x < b.x0 - r || x > b.x1 + r || y < b.y0 - r || y > b.y1 + r) continue;
      for (let i = 0; i + 1 < b.pts.length; i++) {
        const [ax, ay] = b.pts[i], [bx, by] = b.pts[i + 1];
        const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
        if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < b.half + r) return true;
      }
    }
    return false;
  };
}

// trees: [{ x, z, y0, r, top, cy, cr }] in scene coordinates: trunk axis (x, z) from the ground y0 to top with
// radius r; canopy underside at height cy over a disc of radius cr (cy Infinity for none). onPath(planX, planY, r)
// says whether a trunk stands on a walkway.
export function buildTreeCamera(trees, { onPath = null } = {}) {
  if (!Array.isArray(trees) || !trees.length) return null;
  const solid = [], onWalk = [];
  for (const t of trees) {
    if (!(t.r >= MIN_TRUNK_R) || !(t.top > t.y0 + 0.3)) continue;
    (onPath?.(t.x, -t.z, t.r) ? onWalk : solid).push(t);
  }
  const walkBvh = trunkBvh(solid), pathBvh = trunkBvh(onWalk);
  const grid = new Map();
  let canopies = 0;
  for (const t of trees) {
    const up = t.cy - t.y0;
    if (!(t.cr > 0.6) || !(up >= CANOPY_MIN_UP && up <= CANOPY_MAX_UP)) continue;
    canopies++;
    const reach = t.cr * EDGE_OUT;
    for (let gx = Math.floor((t.x - reach) / CELL); gx <= Math.floor((t.x + reach) / CELL); gx++) {
      for (let gz = Math.floor((t.z - reach) / CELL); gz <= Math.floor((t.z + reach) / CELL); gz++) {
        const key = gx * 73856093 ^ gz * 19349663;
        let list = grid.get(key);
        if (!list) grid.set(key, list = []);
        list.push(t);
      }
    }
  }
  return {
    walkBvh,
    pathBvh,
    trunks: solid.length + onWalk.length,
    onPaths: onWalk.map((t) => ({ species: t.species, x: +t.x.toFixed(1), y: +(-t.z).toFixed(1) })),
    canopies,
    // The lowest canopy underside over (x, z), or Infinity: full height inside a crown, rising away at its rim.
    ceilingAt(x, z) {
      const list = grid.get(Math.floor(x / CELL) * 73856093 ^ Math.floor(z / CELL) * 19349663);
      if (!list) return Infinity;
      let ceil = Infinity;
      for (const t of list) {
        const d = Math.hypot(x - t.x, z - t.z) / t.cr;
        if (d >= EDGE_OUT) continue;
        const k = d <= EDGE_IN ? 0 : (d - EDGE_IN) / (EDGE_OUT - EDGE_IN);
        ceil = Math.min(ceil, t.cy + k * k * 3);
      }
      return ceil;
    },
    dispose() { walkBvh?.geometry?.dispose(); pathBvh?.geometry?.dispose(); },
  };
}
