import * as THREE from 'three';
import { evalGerstnerWave, sampleWindGust } from './physics.js';
// Fallen leaves and blossom on the water near you. They feel what the lake feels: a gust sets them drifting a moment
// later, waves and a passing boat's wake lift and tilt them, a hull shoulders them aside and draws some along behind it,
// and the bank stops them. A small pool follows the visitor, so the whole lake costs one draw and a few leaves of physics.

const COUNT = 110, REACH = 21, STEP = 1 / 30;
const TINTS = [[0.72, 0.24, 0.045], [0.80, 0.46, 0.07], [0.58, 0.13, 0.04], [0.52, 0.50, 0.10], [0.82, 0.36, 0.05], [0.90, 0.58, 0.64]];

function leafGeometry() {
  // a curled leaf: a raised midrib, edges lifted off the water, a short stalk
  const pos = [], nor = [], idx = [], rows = [[-0.62, 0.012, 0.02], [-0.5, 0.05, 0.03], [-0.18, 0.30, 0.0], [0.16, 0.26, 0.015], [0.5, 0.0, 0.10]];
  for (const [z, w, y] of rows) { pos.push(-w, y + w * 0.34, z, 0, y, z, w, y + w * 0.34, z); nor.push(0.3, 0.95, 0, 0, 1, 0, -0.3, 0.95, 0); }
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < 2; c++) { const a = r * 3 + c; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

export class FloatLeaves {
  /** bodyAt(x, y, pad) -> { id, waterZ } | null, as the terrain sampler gives it. */
  constructor({ bodyAt, seed = 7 }) {
    this.bodyAt = bodyAt; this._s = seed; this._acc = 0; this._turn = 0; this._fx = this._fy = 0; this.live = 0;
    this.leaves = Array.from({ length: COUNT }, (_, i) => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, a: 0, w: 0, size: 0.09 + 0.06 * this._r(), z: 0, body: null, tint: TINTS[i % TINTS.length] }));
    this.mesh = new THREE.InstancedMesh(leafGeometry(), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.62, metalness: 0 }), COUNT);
    this.mesh.name = 'vlc-float-leaves'; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = true;
    const c = new THREE.Color(); this.leaves.forEach((l, i) => { const k = 0.75 + 0.5 * this._r(); if (i % TINTS.length === 5) l.size *= 0.55; this.mesh.setColorAt(i, c.setRGB(l.tint[0] * k, l.tint[1] * k, l.tint[2] * k)); });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); this._p = new THREE.Vector3(); this._k = new THREE.Vector3(); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < COUNT; i++) this.mesh.setMatrixAt(i, this._m.makeScale(0, 0, 0));
  }
  _r() { this._s = (this._s * 16807) % 2147483647; return this._s / 2147483647; }

  _place(l, fx, fy, near) {
    const a = this._r() * 6.283, d = REACH * (near ? Math.sqrt(this._r()) : 0.72 + 0.26 * this._r()), x = fx + Math.cos(a) * d, y = fy + Math.sin(a) * d, b = this.bodyAt(x, y, -0.35);
    l.on = Boolean(b); if (!b) return; l.x = x; l.y = y; l.vx = l.vy = l.w = 0; l.a = this._r() * 6.283; l.z = b.waterZ; l.body = b.id;
  }

  /** One fixed step. hull: { x, y, yaw, speed, halfLength, halfBeam } or null. */
  step(dt, t, fx, fy, wind, hull) {
    this._turn = (this._turn + 1) % 6;
    for (let i = 0; i < COUNT; i++) {
      const l = this.leaves[i]; if (!l.on || Math.hypot(l.x - fx, l.y - fy) > REACH) { if (i % 6 === this._turn) this._place(l, fx, fy, !this._seeded); continue; }
      const g = sampleWindGust(l.x, -l.y, t - 0.8, wind).gust, s = 0.012 + 0.075 * g, dx = wind.windDirX, dy = -wind.windDirZ, n = Math.hypot(dx, dy) || 1;
      const ex = Math.sin(l.y * 0.37 + t * 0.13 + i) * 0.014, ey = Math.sin(l.x * 0.41 - t * 0.11 + i * 2) * 0.014, k = Math.min(1, dt / 1.1);
      l.vx += (dx / n * s + ex - l.vx) * k; l.vy += (dy / n * s + ey - l.vy) * k; l.w += ((ex - ey) * 6 - l.w) * k;
      if (hull) {
        const rx = l.x - hull.x, ry = l.y - hull.y, sn = Math.sin(hull.yaw), c = Math.cos(hull.yaw), f = -rx * sn + ry * c, side = rx * c + ry * sn; // forward, starboard
        const hl = hull.halfLength + 0.35, hb = hull.halfBeam + 0.45, v = Math.abs(hull.speed);
        if (Math.abs(f) < hl && Math.abs(side) < hb) { // shouldered aside by the hull
          const sg = side >= 0 ? 1 : -1, push = (1 - Math.abs(side) / hb) * (0.5 + 0.55 * v); l.vx += (c * sg * push - l.vx * 0.2) * Math.min(1, dt * 9); l.vy += (sn * sg * push - l.vy * 0.2) * Math.min(1, dt * 9); l.w += sg * push * dt * 9;
          if (Math.abs(side) < hull.halfBeam) { const o = sg * (hull.halfBeam + 0.04) - side; l.x += c * o; l.y += sn * o; }
        } else if (v > 0.4 && f < -hl && f > -hl - 5 && Math.abs(side) < hb * 1.3) { const d = v * 0.30 * (1 + (f + hl) / 5) * Math.sign(hull.speed), m = Math.min(1, dt * 2.5); l.vx += (-sn * d - l.vx) * m; l.vy += (c * d - l.vy) * m; l.w += Math.sign(side || 1) * v * dt; } // drawn along in the wake
      }
      const nx = l.x + l.vx * dt, ny = l.y + l.vy * dt;
      if (this.bodyAt(nx, ny, -0.12)) { l.x = nx; l.y = ny; } else { l.vx *= -0.25; l.vy *= -0.25; }
      l.a += l.w * dt;
    }
  }

  update(dt, t, focus, { wind, calm = 0.5, rain = 0, freeze = () => 0, hull = null, rockAt = null } = {}) {
    const fx = focus.x, fy = -focus.z;
    if (Math.hypot(fx - this._fx, fy - this._fy) > REACH * 0.5) { this._seeded = false; for (const l of this.leaves) l.on = false; } // a jump to another view: leaves are already there
    this._fx = fx; this._fy = fy; this._acc = Math.min(0.2, this._acc + Math.max(0, dt)); if (!this._seeded) { for (let k = 0; k < 6; k++) this.step(STEP, t, fx, fy, wind, null); this._seeded = true; }
    while (this._acc >= STEP) { this._acc -= STEP; this.step(STEP, t, fx, fy, wind, hull); }
    let live = 0;
    for (let i = 0; i < COUNT; i++) {
      const l = this.leaves[i], edge = l.on ? 1 - Math.min(1, Math.max(0, (Math.hypot(l.x - fx, l.y - fy) - REACH + 4) / 4)) : 0, ice = l.on ? freeze(l.body) : 0;
      if (!l.on || edge <= 0 || ice > 0.35) { this.mesh.setMatrixAt(i, this._m.makeScale(0, 0, 0)); continue; }
      const w = evalGerstnerWave(l.x, l.y, t, { calm, rain, freeze: ice, shoreDist: 6, waveScale: l.body === 'ponds' ? 0.2 : 1, windStrength: wind.windStrength }), k = l.body === 'lago-sereno' ? rockAt?.(l.x, l.y, l.a, 0.12, 0.1) : null;
      this._e.set(-w.nz * 0.8 + (k ? k.pitch : 0), l.a, w.nx * 0.8 + (k ? k.roll : 0), 'YXZ'); this._k.setScalar(l.size * edge); live++;
      this.mesh.setMatrixAt(i, this._m.compose(this._p.set(l.x, l.z + w.height + (k ? k.heave : 0) + 0.014, -l.y), this._q.setFromEuler(this._e), this._k));
    }
    this.live = live; this.mesh.visible = live > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.mesh.removeFromParent(); }
}
