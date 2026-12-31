// Dream Lake City — the flower fields on the Hokkaido hill: rows of real plants (lavender, roses, marigold, daisies,
// heather, periwinkle) that follow the contour bands already painted on the ground, so the stripes seen from the air
// become plants when you walk up the boardwalk. Six instanced beds share the city's leaf material (same wind, rain,
// frost and light as every other Dream plant). They are only drawn near the hill, and thin out with distance: the
// instances are stored in a shuffled order, so a shorter count is an even thinning. No allocation after the build.
import * as THREE from 'three';
import { fbm2 } from '../lake-city/geo.js';
import { DL, DL_BLOOM } from './veg-atlas.js';
import { buildDreamClump, compactDreamGeometry } from './veg-species.js';

export const FLOWER_BEDS = [
  { id: 'lavender', bloom: DL_BLOOM.spike, tint: [0.50, 0.36, 0.92], share: 1.5, h: 0.52 },
  { id: 'rose', bloom: DL_BLOOM.petal5, tint: [1.0, 0.42, 0.60], share: 1.1, h: 0.42 },
  { id: 'marigold', bloom: DL_BLOOM.marigold, tint: [1.0, 0.74, 0.16], share: 1.1, h: 0.40 },
  { id: 'daisy', bloom: DL_BLOOM.petal5, tint: [1.0, 1.0, 0.94], share: 0.9, h: 0.38 },
  { id: 'heather', bloom: DL_BLOOM.spike, tint: [0.88, 0.34, 0.66], share: 1.5, h: 0.46 },
  { id: 'periwinkle', bloom: DL_BLOOM.petal5, tint: [0.60, 0.50, 1.0], share: 1.1, h: 0.38 },
];
const ROW = 0.92, STEP = 0.60, WALK = 2.45, FAR = 125;
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The same wavy contour the terrain paints its bands along (terrain.js, Hokkaido hillside). */
const wave = (hk, x, y) => Math.sin((x - hk.x0) * 0.095) * 3.8 + (fbm2(x * 0.06, y * 0.06, 2) - 0.5) * 4.5;

/** Plants of the hill: [{ x, y, bed, s, yaw }] in plan metres, in rows along the contour, clear of the boardwalk. */
export function layFlowerRows(hk, { step = STEP, row = ROW } = {}) {
  const out = [], n = FLOWER_BEDS.length, hcx = (hk.x0 + hk.x1) / 2, hcy = (hk.y0 + hk.y1) / 2, hrx = (hk.x1 - hk.x0) * 0.52, hry = (hk.y1 - hk.y0) * 0.52, H = hk.y1 - hk.y0;
  let i = 0;
  for (let c = hk.y0 - 6; c < hk.y1 + 8; c += row) {
    const bed = Math.max(0, Math.min(n - 1, Math.floor(((c - hk.y0) / H) * n)));
    for (let x0 = hk.x0 - 4; x0 < hk.x1 + 4; x0 += step) {
      i++;
      const x = x0 + (hash(i, 1) - 0.5) * 0.24;
      if (Math.abs(x - hk.stairX) < WALK) continue;
      let y = c - wave(hk, x, c); y = c - wave(hk, x, y); y += (hash(i, 2) - 0.5) * 0.20;
      if (y < hk.y0 - 3 || y > hk.y1 - 1.6) continue;
      const warp = (fbm2(x * 0.042 + 1.4, y * 0.042 - 2.1, 2) - 0.5) * 0.24;
      const edge = 1 - smooth(0.62, 1.0, Math.hypot((x - hcx) / hrx, (y - hcy) / hry) + warp);
      if (hash(i, 3) > edge * 1.15 - 0.06) continue;   // the field frays out into the grass
      out.push({ x, y, bed, s: 0.80 + hash(i, 4) * 0.42, yaw: hash(i, 5) * Math.PI * 2, o: hash(i, 6) });
    }
  }
  return out.sort((a, b) => a.o - b.o);
}

/** Share of the plants worth drawing at distance d (m) from the nearest part of the field. */
export const flowerShare = (d) => (d > FAR ? 0 : 1 - 0.62 * smooth(22, 85, d));

export class FlowerHill {
  constructor({ hill, sampler, material }) {
    this.group = new THREE.Group(); this.group.name = 'dream-flower-hill';
    this.hill = hill; this.meshes = []; this._t = 1;
    const beds = FLOWER_BEDS.map(() => []);
    for (const p of layFlowerRows(hill)) beds[p.bed].push(p);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), sc = new THREE.Vector3();
    this.count = 0;
    beds.forEach((list, b) => {
      if (!list.length) return;
      const B = FLOWER_BEDS[b];
      const geo = buildDreamClump({ seed: 6100 + b * 37, x: 0, y: 0, z: 0, rx: 0.40, ry: 0.40, h: B.h, cells: [DL.small], tint: [0.36, 0.52, 0.28], card: 0.30, density: 0.26, flowerCell: B.bloom === DL_BLOOM.spike ? DL.tuft : B.bloom, flowerTint: B.tint, flowerShare: B.share });
      compactDreamGeometry(geo);
      const mesh = new THREE.InstancedMesh(geo, material, list.length);
      list.forEach((p, i) => {
        at.set(p.x, sampler.landHeight(p.x, p.y) - 0.03, -p.y);
        mesh.setMatrixAt(i, m.compose(at, q.setFromAxisAngle(up, p.yaw), sc.set(p.s, p.s * (0.9 + 0.2 * p.o), p.s)));
      });
      mesh.name = `dream-flower-hill-${B.id}`; mesh.castShadow = false; mesh.receiveShadow = true;
      mesh.userData.skipPlanarRefl = true; mesh.computeBoundingSphere(); mesh.userData.full = list.length;
      this.count += list.length; this.meshes.push(mesh); this.group.add(mesh);
    });
  }

  /** @param {{x:number,y:number,z:number}} cam scene metres; winter 0..1 (city snow) */
  update(dt, cam, winter = 0) {
    this._t += Math.min(dt, 0.1); if (this._t < 0.25) return; this._t = 0;
    const h = this.hill, dx = Math.max(h.x0 - cam.x, 0, cam.x - h.x1), dy = Math.max(h.y0 + cam.z, 0, -cam.z - h.y1), d = Math.hypot(dx, dy, Math.max(0, cam.y - 12)), k = winter > 0.5 ? 0 : flowerShare(d);   // under winter snow the beds rest
    this.group.visible = k > 0;
    for (const m of this.meshes) m.count = Math.max(1, Math.round(m.userData.full * (k || 1)));
  }

  dispose() { for (const m of this.meshes) { m.geometry.dispose(); m.dispose(); } this.group.removeFromParent(); }
}
