// The visitor's clothes for a walk through Braj: a knee-length kurta slit at the sides, a sash round the waist, churidar and
// juttis, over the engine's own walking figure (bungalow-live/avatar.js).
//
// The kurta is cut from the figure itself: at every height the cloth stands on the outline of the body and both legs there,
// hangs straight down from the widest place, and opens a little towards the hem. The waist follows the hips, the hem the two
// thighs, front and back alike, so a stride opens it at the slits. Same cloth materials as the shirt: no new shader.
import * as THREE from 'three';

const TOP = 1.05, HEM = 0.565, SLIT = 0.8, ROWS = 16, HALF = 28, CZ = -0.028, HIPS = 0, THIGH_L = 14, THIGH_R = 17;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const VISITOR_LOOKS = Object.freeze({
  nathan: { skin: '#e9c09c', kurta: '#e6cf9c', sheen: '#fff0cc', trim: '#b4472a', trimSheen: '#e59a6a', lower: '#d8c8a8', lowerSheen: '#f0e4c8' },
  companion: { skin: '#e3b892', kurta: '#3d5590', sheen: '#8ea6dc', trim: '#d9a136', trimSheen: '#ffe0a0', lower: '#ece3cf', lowerSheen: '#ffffff' },
});

/** Radius of the convex outline of the points {x, z} round (0, CZ), in every one of `n` directions. */
function outline(pts, n) {
  const h = new Float64Array(n), out = new Float64Array(n), D = Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)]);
  for (let i = 0; i < n; i++) { let m = 0; for (const p of pts) m = Math.max(m, p[0] * D[i][0] + (p[1] - CZ) * D[i][1]); h[i] = m; }
  for (let i = 0; i < n; i++) { let r = 9; for (let j = 0; j < n; j++) { const c = D[i][0] * D[j][0] + D[i][1] * D[j][1]; if (c > 0.05) r = Math.min(r, h[j] / c); } out[i] = r; }
  return out;
}

function rows(av) {
  const n = HALF * 2, src = [av.meshes['shirt.shirt'], av.meshes.joggers].map((m) => m.geometry.attributes.position), R = []; let above = null;
  for (let k = 0; k <= ROWS; k++) {
    const y = TOP + (HEM - TOP) * (k / ROWS), pts = []; for (const P of src) for (let i = 0; i < P.count; i++) if (Math.abs(P.getY(i) - y) < 0.022 && Math.abs(P.getX(i)) < 0.23) pts.push([P.getX(i), P.getZ(i)]);
    const r = outline(pts, n), t = k / ROWS; for (let i = 0; i < n; i++) r[i] = Math.max(r[i], above ? above[i] - 0.0015 : 0); above = r.slice();
    R.push({ y, r: r.map((v, i) => { const a = (i / n) * Math.PI * 2; return v + 0.007 + 0.016 * sm(0.08, 0.35, t) + 0.022 * t ** 1.5 + t * (0.0065 * Math.cos(9 * a + 0.7) + 0.004 * Math.cos(14 * a - 1.1 + 2 * t)); }) });
  }
  return R;
}

class Cloth {
  constructor() { this.p = []; this.si = []; this.sw = []; this.ix = []; }
  v(x, y, z) { const hang = sm(1.0, 0.8, y), h = 1 - 0.94 * hang, s = sm(-0.075, 0.075, x); this.p.push(x, y, z); this.si.push(HIPS, THIGH_L, THIGH_R, 0); this.sw.push(h, (1 - h) * (1 - s), (1 - h) * s, 0); return this.p.length / 3 - 1; }
  grid(o, nu, nv) { for (let k = 0; k < nv; k++) for (let i = 0; i < nu; i++) { const a = o + k * (nu + 1) + i, b = a + nu + 1; this.ix.push(a, a + 1, b, a + 1, b + 1, b); } }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); g.setIndex(this.ix); g.computeVertexNormals(); return g; }
}

/** A sheet on the kurta's own surface, `lift` metres above it: from angle a to b (turns), rows y0 down to y1. */
function sheet(C, R, a, b, y0, y1, lift, nu, nv, shape = null) {
  const o = C.p.length / 3, n = HALF * 2;
  for (let k = 0; k <= nv; k++) for (let i = 0; i <= nu; i++) {
    const y = y0 + (y1 - y0) * (k / nv), q = Math.min(ROWS - 1e-6, Math.max(0, ((TOP - y) / (TOP - HEM)) * ROWS)), k0 = Math.floor(q), f = q - k0, u = (a + (b - a) * (i / nu)) * n, i0 = Math.floor(u), g = u - i0, at = (row, j) => R[row].r[((j % n) + n) % n];
    const r = (at(k0, i0) * (1 - g) + at(k0, i0 + 1) * g) * (1 - f) + (at(k0 + 1, i0) * (1 - g) + at(k0 + 1, i0 + 1) * g) * f + lift + (shape ? shape(i / nu, k / nv) : 0), t = (u / n) * Math.PI * 2;
    C.v(Math.cos(t) * r, y, CZ + Math.sin(t) * r);
  }
  C.grid(o, nu, nv);
}

/** Dresses a walking figure; the geometry belongs to it from then on and goes when it goes. */
export function dressVisitor(av, look = VISITOR_LOOKS[av.preset] || VISITOR_LOOKS.nathan) {
  if (!av?.meshes?.joggers || av.meshes.kurta) return null;
  const R = rows(av), cloth = new Cloth(), trim = new Cloth(), wide = 0.012;
  // front and back are two panels; above the slits their edges are sewn, below they part and the front lies over the back
  for (const f of [0, 1]) { const o = cloth.p.length / 3; for (let k = 0; k <= ROWS; k++) for (let i = 0; i <= HALF; i++) { const e = i === 0 || i === HALF ? sm(SLIT, HEM, R[k].y) : 0, a = ((f * HALF + i) / (HALF * 2)) * Math.PI * 2, r = R[k].r[(f * HALF + i) % (HALF * 2)] + e * (f ? 0.008 : -0.006), c = e * wide * (i === 0 ? 1 : -1); cloth.v(Math.cos(a + c) * r, R[k].y, CZ + Math.sin(a + c) * r); } cloth.grid(o, HALF, ROWS); }
  // the sash: three soft folds round the waist, knotted at the left, two ends hanging; a woven border along the hem
  sheet(trim, R, 0, 1, TOP + 0.012, 0.985, 0.009, 48, 6, (u, v) => 0.008 * Math.sin(Math.PI * v) + 0.0028 * Math.cos(v * Math.PI * 6 + 5 * Math.sin(u * 6.28)));
  for (const [c, w, l] of [[0.615, 0.034, 0.70], [0.65, 0.03, 0.76]]) sheet(trim, R, c - w / 2, c + w / 2, 1.0, l, 0.017, 5, 9, (u, v) => 0.006 * Math.cos(u * 12.5 + 1) * (0.4 + v));
  for (const f of [0, 0.5]) sheet(trim, R, f + 0.006, f + 0.494, HEM + 0.026, HEM + 0.002, 0.0035, 40, 1);
  const shirt = av.meshes['shirt.shirt'], out = {};
  for (const [name, C, mat] of [['kurta', cloth, shirt.material], ['kurtaTrim', trim, av.meshes['shirt.shirtTrim'].material]]) {
    const g = C.done(), m = new THREE.SkinnedMesh(g, mat); m.name = `bp2-${name}`; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.bind(av.skeleton, shirt.bindMatrix); av.rig.add(m); av.meshes[name] = m; av.geometries.push(g); out[name] = m;
  }
  const paint = (name, c, s) => { const m = av.meshes[name]?.material; if (!m) return; m.color.set(c); if (s && m.sheenColor) m.sheenColor.set(s); };
  paint('skin.skin', look.skin); paint('shirt.shirt', look.kurta, look.sheen); paint('shirt.shirtTrim', look.trim, look.trimSheen); paint('joggers', look.lower, look.lowerSheen); paint('skin.sock', look.lower, look.lowerSheen);
  paint('shoes.shoeUpper', '#7b4b2a'); paint('shoes.shoeSole', '#4b2f1d'); paint('shoes.shoeAccent', '#b98a3a'); paint('shoes.shoeLace', '#7b4b2a');
  return out;
}
