// The V behind everything that swims or cruises on its own: distant launches and the swans. Each trail is a ribbon laid
// along the water the craft has actually crossed (its path a moment ago), so it curves with the course, travels outwards
// at the Kelvin angle and thins out with age. One mesh for the whole group; only a few hundred vertices move.
import * as THREE from 'three';

const COLS = 7;
const U = [0.0, 0.25, 0.40, 0.5, 0.60, 0.75, 1.0]; // edge, inside of the arm, foam lane, centre, and back out
const KELVIN = 0.34; // tan of the half angle of a ship's wake

function wakeTexture() {
  if (typeof document === 'undefined') return null;
  const w = 128, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) return null;
  const im = x.createImageData(w, h), d = im.data;
  let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = Array.from({ length: 16 * 32 }, rnd), N = (a, b) => { // tileable value noise
    const i = Math.floor(a), j = Math.floor(b), f = a - i, t = b - j, k = (p, q) => g[(((q % 32) + 32) % 32) * 16 + (((p % 16) + 16) % 16)], e = f * f * (3 - 2 * f), r = t * t * (3 - 2 * t);
    return (k(i, j) * (1 - e) + k(i + 1, j) * e) * (1 - r) + (k(i, j + 1) * (1 - e) + k(i + 1, j + 1) * e) * r;
  };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w, v = j / h, m = Math.min(u, 1 - u); // m: 0 at the outer edge
    // short crests, each lying across the arm at an angle, brightest along the cusp line
    const arm = Math.exp(-Math.pow((m - 0.10) / 0.062, 2)), crest = Math.pow(0.5 + 0.5 * Math.sin((v * 6 - m * 7) * Math.PI * 2), 2.2);
    const lacy = N(u * 16, v * 32) * 0.6 + N(u * 32 + 3, v * 64) * 0.4, lane = Math.exp(-Math.pow((u - 0.5) / 0.085, 2));
    const across = 0.10 * Math.pow(0.5 + 0.5 * Math.sin(v * 8 * Math.PI * 2), 3) * (m > 0.16 ? 1 : 0);
    const a = arm * crest * (0.55 + 0.45 * lacy) + lane * Math.max(0, lacy * 2.1 - 0.62) + across, k = (j * w + i) * 4;
    d[k] = 236; d[k + 1] = 244; d[k + 2] = 246; d[k + 3] = Math.round(255 * Math.min(1, a));
  }
  x.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

export function makeWakeMaterial() {
  const map = wakeTexture();
  return new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.62, metalness: 0, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 0.55 });
}

/**
 * trails: [{ at(t, out) -> out.x/out.y in plan metres, beam, life (s), tile (m of track per texture repeat), arm, lane }]
 * update(i, t, height, fade): lay trail i for time t; height(x, y) gives the water level there.
 */
export class WakeRibbons extends THREE.Mesh {
  constructor(trails, material, rows = 20) {
    const g = new THREE.BufferGeometry(), n = trails.length * (rows + 1) * COLS, idx = [];
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4).fill(1), 4).setUsage(THREE.DynamicDrawUsage));
    const nor = new Float32Array(n * 3); for (let i = 0; i < n; i++) nor[i * 3 + 1] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    for (let k = 0; k < trails.length; k++) for (let r = 0; r < rows; r++) for (let c = 0; c < COLS - 1; c++) {
      const a = (k * (rows + 1) + r) * COLS + c, b = a + COLS; idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    g.setIndex(idx);
    super(g, material);
    this.trails = trails; this.rows = rows; this.fades = trails.map(() => 1);
    this.renderOrder = 3; this.userData.skipPlanarRefl = true;
  }

  update(i, t, height, fade = 1) {
    const q = this.trails[i], g = this.geometry, P = g.attributes.position.array, T = g.attributes.uv.array, C = g.attributes.color.array, a = this._a ||= { x: 0, y: 0 }, b = this._b ||= { x: 0, y: 0 };
    this.fades[i] = fade;
    let dist = 0, lx = 0, ly = 0;
    q.at(t, a); q.at(t - 0.05, b);
    // Texture runs with the track over the ground, not with the craft: crests stay where they were made and move outwards.
    const speed = Math.hypot(a.x - b.x, a.y - b.y) / 0.05, run = (t * speed) / q.tile;
    for (let r = 0; r <= this.rows; r++) {
      const age = q.life * Math.pow(r / this.rows, 1.45);
      q.at(t - age, a); q.at(t - age - 0.05, b);
      let dx = a.x - b.x, dy = a.y - b.y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      if (r) dist += Math.hypot(a.x - lx, a.y - ly);
      lx = a.x; ly = a.y;
      const W = q.beam * 0.5 + dist * KELVIN, arm = Math.min(W * 0.6, q.beam * 0.22 + dist * 0.06), lane = Math.min(W - arm, q.beam * 0.42 * (1 + 0.5 * age / q.life));
      const off = [-W, -W + arm, -lane, 0, lane, W - arm, W], young = Math.min(1, r / 1.5), old = Math.pow(1 - r / this.rows, 1.1);
      const aArm = q.arm * old * (0.35 + 0.65 * young) * fade, aLane = q.lane * Math.exp(-3.2 * age / q.life) * old * fade, z = height(a.x, a.y) + 0.035;
      for (let c = 0; c < COLS; c++) {
        const k = (i * (this.rows + 1) + r) * COLS + c;
        P[k * 3] = a.x + dy * off[c]; P[k * 3 + 1] = z; P[k * 3 + 2] = -(a.y - dx * off[c]);
        T[k * 2] = U[c]; T[k * 2 + 1] = run - dist / q.tile;
        C[k * 4 + 3] = c === 0 || c === 6 ? aArm : c === 1 || c === 5 ? aArm * 0.8 : aLane;
      }
    }
    g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = g.attributes.color.needsUpdate = true;
  }

  /** How strongly trail i shows, as a scale matrix: the question the old instanced trails answered. */
  getMatrixAt(i, m) { const f = this.fades[i]; return m.makeScale(f, f, f); }
}
