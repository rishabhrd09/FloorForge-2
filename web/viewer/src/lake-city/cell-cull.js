// The city's static parts are merged into one draw per material, and one such draw spans the whole valley: its bounding
// sphere is always in view, so the cobalt pots of a villa behind the visitor were still sent to the GPU, in every pass.
// Here each of these meshes learns where its triangles really are (a few dozen boxes) and answers three.js's own
// question "are you in this frustum?" (Object3D.intersectsFrustum) from those boxes. It is left out of a pass only when
// every one of its boxes is outside, so not one pixel changes.
//
// The boxes are measured after the boot, a slice of triangles per frame, from the arrays that stay in memory anyway.
// No allocation once that is done. A mesh that moves, or whose instances are rewritten, falls back to its sphere.
const CELL = 14;        // m, side of the first sorting grid
const BOXES = 40;       // at most, per mesh
export const PAD = 1.6; // m: more than the wind can bend the tallest crown in the shader (1.5 m), or a wave or an awning move
const MIN_RADIUS = 45;  // m: smaller things are served well enough by their sphere
const key = (x, z) => (Math.floor(x / CELL) + 2048) * 4096 + (Math.floor(z / CELL) + 2048);

/** May this mesh be served by boxes? Shader materials can place their vertices anywhere, unless the caller knows them. */
export function wantsCells(o, okShader = null) {
  if (!o?.isMesh || o.isSkinnedMesh || o.isBatchedMesh || !o.frustumCulled || !o.geometry?.attributes?.position || o.geometry.morphAttributes?.position || o.userData.noCells) return false;
  if (o.geometry.isInstancedBufferGeometry || o.geometry.attributes.position.isInterleavedBufferAttribute) return false;
  const m = Array.isArray(o.material) ? null : o.material;
  if (!m || (m.isShaderMaterial && !okShader?.(o))) return false;
  if (o.isInstancedMesh) return true;
  if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
  return o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis() >= MIN_RADIUS;
}

/** Joins the sorted cells into at most `n` boxes: always halve the longest box at the widest gap in the middle of it. */
export function packBoxes(cells, n = BOXES) {
  let groups = [cells];
  const bounds = (list) => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (const c of list) for (let k = 0; k < 3; k++) { if (c[k] < b[k]) b[k] = c[k]; if (c[k + 3] > b[k + 3]) b[k + 3] = c[k + 3]; } return b; };
  const long = (b) => Math.max(b[3] - b[0], b[5] - b[2]);
  let boxes = groups.map(bounds);
  while (groups.length < n) {
    let w = -1, best = CELL * 1.5;
    for (let i = 0; i < groups.length; i++) if (groups[i].length > 1 && long(boxes[i]) > best) { best = long(boxes[i]); w = i; }
    if (w < 0) break;
    const b = boxes[w], ax = b[3] - b[0] >= b[5] - b[2] ? 0 : 2, list = groups[w].slice().sort((p, q) => p[ax] + p[ax + 3] - q[ax] - q[ax + 3]);
    let at = list.length >> 1, gap = -Infinity;
    for (let i = Math.max(1, Math.floor(list.length * 0.25)); i <= Math.min(list.length - 1, Math.ceil(list.length * 0.75)); i++) { const g = list[i][ax] - list[i - 1][ax + 3]; if (g > gap) { gap = g; at = i; } }
    const A = list.slice(0, at), B = list.slice(at);
    groups.splice(w, 1, A, B); boxes.splice(w, 1, bounds(A), bounds(B));
  }
  return boxes;
}

// Scene boxes of one mesh, a slice at a time: step(budget) returns true when `boxes` is ready.
class Measure {
  constructor(mesh) {
    this.mesh = mesh; this.i = 0; this.cells = new Map();
    const g = mesh.geometry;
    this.n = mesh.isInstancedMesh ? mesh.instanceMatrix.count : (g.index ? g.index.count : g.attributes.position.count);
    if (mesh.isInstancedMesh && !g.boundingSphere) g.computeBoundingSphere();
    this.version = mesh.isInstancedMesh ? mesh.instanceMatrix.version : g.attributes.position.version;
  }

  _add(x0, y0, z0, x1, y1, z1) {
    if (!(x1 - x0 + y1 - y0 + z1 - z0 < 1e6)) return;   // not finite: nothing the GPU could draw either
    const k = key((x0 + x1) / 2, (z0 + z1) / 2), c = this.cells.get(k);
    if (!c) { this.cells.set(k, [x0, y0, z0, x1, y1, z1]); return; }
    if (x0 < c[0]) c[0] = x0; if (y0 < c[1]) c[1] = y0; if (z0 < c[2]) c[2] = z0; if (x1 > c[3]) c[3] = x1; if (y1 > c[4]) c[4] = y1; if (z1 > c[5]) c[5] = z1;
  }

  step(budget) {
    const { mesh } = this, e = mesh.matrixWorld.elements, g = mesh.geometry, P = g.attributes.position, end = Math.min(this.n, this.i + budget);
    if (mesh.isInstancedMesh) {
      const a = mesh.instanceMatrix.array, s = g.boundingSphere, c = s.center, big = mesh.matrixWorld.getMaxScaleOnAxis();
      for (; this.i < end; this.i++) {
        const o = this.i * 16, k = Math.sqrt(Math.max(a[o] ** 2 + a[o + 1] ** 2 + a[o + 2] ** 2, a[o + 4] ** 2 + a[o + 5] ** 2 + a[o + 6] ** 2, a[o + 8] ** 2 + a[o + 9] ** 2 + a[o + 10] ** 2));
        if (k < 1e-5) continue;   // parked
        const lx = a[o] * c.x + a[o + 4] * c.y + a[o + 8] * c.z + a[o + 12], ly = a[o + 1] * c.x + a[o + 5] * c.y + a[o + 9] * c.z + a[o + 13], lz = a[o + 2] * c.x + a[o + 6] * c.y + a[o + 10] * c.z + a[o + 14];
        const x = e[0] * lx + e[4] * ly + e[8] * lz + e[12], y = e[1] * lx + e[5] * ly + e[9] * lz + e[13], z = e[2] * lx + e[6] * ly + e[10] * lz + e[14], r = s.radius * k * big;
        this._add(x - r, y - r, z - r, x + r, y + r, z + r);
      }
      return this.i >= this.n;
    }
    const ix = g.index;
    for (; this.i + 2 < end + 2 && this.i + 2 < this.n; this.i += 3) {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let k = 0; k < 3; k++) {
        const v = ix ? ix.getX(this.i + k) : this.i + k, a = P.getX(v), b = P.getY(v), c = P.getZ(v);
        const x = e[0] * a + e[4] * b + e[8] * c + e[12], y = e[1] * a + e[5] * b + e[9] * c + e[13], z = e[2] * a + e[6] * b + e[10] * c + e[14];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      this._add(x0, y0, z0, x1, y1, z1);
    }
    return this.i + 2 >= this.n;
  }

  finish() {
    const list = packBoxes([...this.cells.values()]), boxes = new Float32Array(list.length * 6);
    list.forEach((b, i) => { for (let k = 0; k < 3; k++) { boxes[i * 6 + k] = b[k] - PAD; boxes[i * 6 + 3 + k] = b[k + 3] + PAD; } });
    return boxes;
  }
}

/** True when any box touches the frustum. The box that was in view last time is asked first. */
export function boxesInFrustum(boxes, planes, from = 0) {
  const n = boxes.length / 6;
  for (let t = 0; t < n; t++) {
    const i = ((from + t) % n) * 6;
    let inside = true;
    for (let p = 0; p < 6 && inside; p++) {
      const { normal: N, constant } = planes[p];
      inside = N.x * boxes[N.x > 0 ? i + 3 : i] + N.y * boxes[N.y > 0 ? i + 4 : i + 1] + N.z * boxes[N.z > 0 ? i + 5 : i + 2] + constant >= 0;
    }
    if (inside) return i / 6;
  }
  return -1;
}

export class CellCull {
  constructor() { this.on = true; this.queue = []; this.now = null; this.meshes = new Map(); this.stats = { meshes: 0, boxes: 0, left: 0 }; }

  /** Everything under `roots` that wants boxes is measured in the frames to come. */
  adopt(roots, okShader = null) {
    for (const r of roots) r?.traverse((o) => { if (!this.meshes.has(o) && wantsCells(o, okShader)) { this.meshes.set(o, null); this.queue.push(o); } });
    this.stats.left = this.queue.length + (this.now ? 1 : 0);
  }

  /** One slice of measuring; costs nothing once everything is measured. */
  step(budget = 24000) {
    if (!this.now) {
      const mesh = this.queue.pop();
      if (!mesh) return false;
      this.now = mesh.parent ? new Measure(mesh) : null;
      if (!this.now) return true;
    }
    if (this.now.step(budget)) { this._install(this.now.mesh, this.now); this.now = null; this.stats.left = this.queue.length; }
    return true;
  }

  /** Measures for a small share of the time since the last call, so a slow device is done as soon as a fast one. */
  stepShare(share = 0.04, clock = performance) {
    if (!this.now && !this.queue.length) return;
    const t = clock.now(), end = t + Math.min(40, Math.max(0.5, (t - (this._at ?? t)) * share));
    this._at = t;
    while (this.step(8000) && clock.now() < end);
  }

  _install(mesh, m) {
    const boxes = m.finish(), W = mesh.matrixWorld.elements, was = [W[0], W[5], W[10], W[12], W[13], W[14]], g = mesh.geometry, A = mesh.isInstancedMesh ? mesh.instanceMatrix : g.attributes.position, cull = this;
    if (boxes.length < 12 || A.version !== m.version) return;   // one box is no better than the sphere; instances that change are not ours
    let last = 0;
    const own = mesh.intersectsFrustum;
    mesh.intersectsFrustum = function (frustum) {
      if (!own.call(this, frustum)) return false;
      const e = this.matrixWorld.elements;
      if (!cull.on || this.geometry !== g || A.version !== m.version || e[12] !== was[3] || e[13] !== was[4] || e[14] !== was[5] || e[0] !== was[0] || e[5] !== was[1] || e[10] !== was[2]) return true;
      const hit = boxesInFrustum(boxes, frustum.planes, last);
      if (hit < 0) return false;
      last = hit;
      return true;
    };
    this.meshes.set(mesh, boxes);
    this.stats.meshes++; this.stats.boxes += boxes.length / 6;
  }

  dispose() { for (const o of this.meshes.keys()) if (Object.hasOwn(o, 'intersectsFrustum')) delete o.intersectsFrustum; this.meshes.clear(); this.queue.length = 0; this.now = null; }
}
