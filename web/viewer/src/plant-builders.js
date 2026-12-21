// Procedural plant geometry. Each builder returns parts {wood, leaves, flowers, mass} as BufferGeometries
// built in a local frame (Y up, base at origin). Attributes: position, normal, uv, aSway (0 rigid .. 1 tip).
import * as THREE from 'three';
import { mulberry32 } from './util.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.sway = []; this.col = []; this.idx = []; this.hasColor = false; }
  get count() { return this.pos.length / 3; }
  vert(p, n, u, v, s, color) {
    this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.sway.push(s);
    if (color) { this.hasColor = true; this.col.push(color.r, color.g, color.b); } else this.col.push(1, 1, 1);
    return this.count - 1;
  }
  tri(a, b, c) { this.idx.push(a, b, c); }
  build() {
    if (!this.idx.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.sway, 1));
    if (this.hasColor) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

// Tapered tube along a polyline (parallel-transport frames). uv: u around (0..circ/uvScale), v along.
export function tube(b, points, radii, sides = 7, sway = [0, .2], uvScale = [.6, 1.2]) {
  const n = points.length;
  let normal = null;
  let lengthSoFar = 0;
  const rings = [];
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const t = (i < n - 1 ? points[i + 1].clone().sub(p) : p.clone().sub(points[i - 1])).normalize();
    if (!normal) { normal = Math.abs(t.y) < .9 ? V(0, 1, 0).cross(t).normalize() : V(1, 0, 0).cross(t).normalize(); }
    else { const bin = t.clone().cross(normal); normal = bin.cross(t).normalize(); }
    const bin = t.clone().cross(normal).normalize();
    if (i > 0) lengthSoFar += p.distanceTo(points[i - 1]);
    const r = radii[i];
    const ring = [];
    const circ = 2 * Math.PI * Math.max(r, .01);
    const sw = sway[0] + (sway[1] - sway[0]) * (i / (n - 1));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const dir = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(bin, Math.sin(a));
      ring.push(b.vert(p.clone().addScaledVector(dir, r), dir, (k / sides) * circ / uvScale[0], lengthSoFar / uvScale[1], sw));
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = rings[i][k], c = rings[i][k + 1], d = rings[i + 1][k], e = rings[i + 1][k + 1];
    // Counter-clockwise seen from outside, matching the outward ring normals (front faces face out).
    b.tri(a, c, d); b.tri(c, e, d);
  }
}

// Curved path helper: start, direction, length, gravity bend, upward curl.
function curve(start, dir, len, segs, bend = 0, curl = 0, jitter = 0, rnd = Math.random) {
  const pts = [start.clone()];
  const d = dir.clone().normalize();
  const step = len / segs;
  let p = start.clone();
  for (let i = 1; i <= segs; i++) {
    d.y -= bend * step * 1.2;
    d.y += curl * step;
    if (jitter) { d.x += (rnd() - .5) * jitter; d.z += (rnd() - .5) * jitter; }
    d.normalize();
    p = p.clone().addScaledVector(d, step);
    pts.push(p);
  }
  return pts;
}

// Alpha card (quad) centred at c; normal can be bent toward `radial` for volumetric canopy shading.
export function card(b, c, right, up, w, h, cell, cells = 2, sway = .6, radial = null, bendNormals = .75, color = null) {
  const n = right.clone().cross(up).normalize();
  const nn = radial ? n.clone().multiplyScalar(1 - bendNormals).addScaledVector(radial, bendNormals).normalize() : n;
  const cu = (cell % cells) / cells, cv = Math.floor(cell / cells) / cells, s = 1 / cells;
  const hw = w / 2, hh = h / 2;
  const i0 = b.vert(c.clone().addScaledVector(right, -hw).addScaledVector(up, -hh), nn, cu, cv, sway * .6, color);
  const i1 = b.vert(c.clone().addScaledVector(right, hw).addScaledVector(up, -hh), nn, cu + s, cv, sway * .6, color);
  const i2 = b.vert(c.clone().addScaledVector(right, hw).addScaledVector(up, hh), nn, cu + s, cv + s, sway, color);
  const i3 = b.vert(c.clone().addScaledVector(right, -hw).addScaledVector(up, hh), nn, cu, cv + s, sway, color);
  b.tri(i0, i1, i2); b.tri(i0, i2, i3);
}

// A leaf blade: a folded, drooping strip with the atlas cell mapped base→tip (v) and edge→edge (u).
export function blade(b, base, dir, side, len, width, cell, { segs = 4, bend = .25, fold = .18, sway = [.4, 1], cells = 2, twist = 0, widthProfile = null } = {}) {
  const cu = (cell % cells) / cells, cv = Math.floor(cell / cells) / cells, s = 1 / cells;
  const pts = curve(base, dir, len, segs, bend, 0);
  const rows = [];
  const sideN = side.clone().normalize();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const p = pts[i];
    const tangent = (i < segs ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize();
    let sd = sideN.clone();
    if (twist) sd.applyAxisAngle(tangent, twist * t);
    const up = sd.clone().cross(tangent).normalize();
    if (up.y < 0) up.negate();
    const wp = widthProfile ? widthProfile(t) : Math.sin(Math.min(1, t * 1.15) * Math.PI) * .9 + .1 * (1 - t);
    const hw = width * .5 * Math.max(.05, wp);
    const foldUp = up.clone().multiplyScalar(fold * hw);
    const l = p.clone().addScaledVector(sd, -hw).add(foldUp);
    const r = p.clone().addScaledVector(sd, hw).add(foldUp);
    const sw = sway[0] + (sway[1] - sway[0]) * t;
    rows.push([
      b.vert(l, up.clone().addScaledVector(sd, -.35).normalize(), cu, cv + s * t, sw),
      b.vert(p, up, cu + s * .5, cv + s * t, sw),
      b.vert(r, up.clone().addScaledVector(sd, .35).normalize(), cu + s, cv + s * t, sw),
    ]);
  }
  for (let i = 0; i < segs; i++) for (let k = 0; k < 2; k++) {
    const a = rows[i][k], c = rows[i][k + 1], d = rows[i + 1][k], e = rows[i + 1][k + 1];
    b.tri(a, c, e); b.tri(a, e, d);
  }
}

// Noise-displaced ellipsoid used as the dense inner mass of clipped shrubs and canopies.
function blob(b, center, radii, rnd, detail = 2, bumps = .08, sway = .15, flatBottom = false) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const pos = g.attributes.position;
  const seeds = [rnd() * 10, rnd() * 10, rnd() * 10];
  const base = b.count;
  for (let i = 0; i < pos.count; i++) {
    const v = V(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const n = 1 + bumps * (Math.sin(v.x * 5 + seeds[0]) * Math.sin(v.y * 4 + seeds[1]) * Math.sin(v.z * 5 + seeds[2]) + .35 * Math.sin(v.x * 11 + v.z * 9 + seeds[0]));
    const p = V(v.x * radii.x * n, v.y * radii.y * n, v.z * radii.z * n);
    if (flatBottom && p.y < -radii.y * .55) p.y = -radii.y * .55 + (p.y + radii.y * .55) * .25;
    b.vert(p.clone().add(center), v, v.x * .5 + .5, v.y * .5 + .5, sway);
  }
  const idx = g.index ? g.index.array : [...Array(pos.count).keys()];
  for (let i = 0; i < idx.length; i += 3) b.tri(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
  g.dispose();
}

// Cards scattered over an ellipsoid surface (plus a few inside) to make a leafy, fuzzy silhouette.
function canopyCards(b, center, radii, count, size, rnd, { cells = [0, 1, 2], swayScale = 1, depth = .12, upBias = .15, sizeJitter = .35, grid = 2 } = {}) {
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + .5) / count * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i + rnd() * .4;
    const dir = V(Math.cos(th) * r, y + upBias * (rnd() - .3), Math.sin(th) * r).normalize();
    const inset = 1 - depth * rnd();
    const p = V(dir.x * radii.x * inset, dir.y * radii.y * inset, dir.z * radii.z * inset).add(center);
    const radial = V(dir.x / radii.x, dir.y / radii.y, dir.z / radii.z).normalize();
    let right = UP.clone().cross(radial);
    if (right.lengthSq() < 1e-4) right = V(1, 0, 0);
    right.normalize();
    let up = radial.clone().cross(right).normalize();
    const rot = (rnd() - .5) * Math.PI;
    right.applyAxisAngle(radial, rot); up.applyAxisAngle(radial, rot);
    // Tilt cards so they are not perfectly tangent (reads as layered foliage).
    const tilt = (rnd() - .5) * .9;
    up.applyAxisAngle(right, tilt);
    const s = size * (1 - sizeJitter * .5 + sizeJitter * rnd());
    const sway = Math.min(1, (.35 + .65 * (p.y / Math.max(.5, center.y + radii.y))) * swayScale);
    card(b, p, right, up, s, s, cells[Math.floor(rnd() * cells.length)], grid, sway, radial, .8);
  }
}

// ---------------- species ----------------
const SPECIES = {};

SPECIES.frangipani = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const tips = [];
  const branch = (start, dir, len, r0, depth) => {
    const pts = curve(start, dir, len, 5, -.05, .22, .1, rnd);
    const r1 = r0 * .8;
    tube(wood, pts, pts.map((_, i) => r0 + (r1 - r0) * i / (pts.length - 1)), 8, [depth * .12, depth * .12 + .15]);
    const end = pts[pts.length - 1];
    const endDir = end.clone().sub(pts[pts.length - 2]).normalize();
    if (depth >= 3 || len < .3) { tips.push({ p: end, d: endDir }); return; }
    const kids = depth === 0 ? 3 : rnd() < .6 ? 2 : 3;
    const az0 = rnd() * Math.PI * 2;
    for (let k = 0; k < kids; k++) {
      const az = az0 + k * Math.PI * 2 / kids + (rnd() - .5) * .6;
      const spread = .45 + rnd() * .35;
      const nd = endDir.clone().multiplyScalar(Math.cos(spread)).add(V(Math.cos(az), 0, Math.sin(az)).multiplyScalar(Math.sin(spread))).normalize();
      nd.y = Math.max(nd.y, .25);
      branch(end, nd.normalize(), len * (.72 + rnd() * .15), r1 * .92, depth + 1);
    }
  };
  const trunkH = .7 + rnd() * .3;
  const trunk = curve(V(0, 0, 0), V((rnd() - .5) * .15, 1, (rnd() - .5) * .15), trunkH, 4, 0, 0, .05, rnd);
  tube(wood, trunk, trunk.map((_, i) => .17 - .03 * i / 4), 9, [0, .05]);
  branch(trunk[trunk.length - 1], V((rnd() - .5) * .2, 1, (rnd() - .5) * .2), .62 + rnd() * .15, .135, 0);
  for (const { p, d } of tips) {
    // Rosette of broad obovate leaves radiating from each blunt branch tip.
    const n = 16 + Math.floor(rnd() * 8);
    for (let i = 0; i < n; i++) {
      const az = i / n * Math.PI * 2 + rnd() * .3;
      const el = .2 + rnd() * .8;
      const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).add(d.clone().multiplyScalar(.3)).normalize();
      const side = UP.clone().cross(dir).normalize();
      const len = .34 + rnd() * .16;
      blade(leaves, p.clone().addScaledVector(dir, .02), dir, side, len, len * .42, 0, { segs: 3, bend: .55, fold: .28, sway: [.65, 1] });
    }
    if (rnd() < .55) {
      const c = p.clone().addScaledVector(d, .1).add(V(0, .06, 0));
      const s = .24 + rnd() * .1;
      card(flowers, c, V(1, 0, 0), V(0, 0, 1), s, s, 0, 2, .9, UP, .6);
      card(flowers, c.clone().add(V(0, .03, 0)), V(.7, 0, .7).normalize(), V(-.7, .1, .7).normalize(), s * .9, s * .9, 0, 2, .9, UP, .6);
    }
  }
  return { wood, leaves, flowers, leafAtlas: 'leaves', height: 3.4, bark: 'smooth' };
};

SPECIES.shrub_round = (rnd, opts = {}) => {
  const mass = new GeoBuilder(), leaves = new GeoBuilder();
  const R = opts.radius || .5;
  const c = V(0, R * .92, 0);
  blob(mass, c, V(R * .9, R * .85, R * .9), rnd, 3, .05, .1, true);
  canopyCards(leaves, c, V(R, R * .93, R), Math.round(210 * (R / .5) ** 2), R * .5, rnd, { swayScale: .25, depth: .1, upBias: .05 });
  return { mass, leaves, leafAtlas: 'cluster', height: R * 1.85 };
};

SPECIES.shrub_flowering = (rnd, opts = {}) => {
  const mass = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder(), wood = new GeoBuilder();
  const R = .55;
  const c = V(0, R * .8, 0);
  blob(mass, c, V(R * .7, R * .62, R * .7), rnd, 2, .12, .2, true);
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2;
    const pts = curve(V(Math.cos(a) * .05, 0, Math.sin(a) * .05), V(Math.cos(a) * .4, 1, Math.sin(a) * .4), R * 1.2, 3, 0, 0, .2, rnd);
    tube(wood, pts, pts.map((_, k) => .015 - k * .003), 5, [0, .5]);
  }
  canopyCards(leaves, c, V(R, R * .85, R), 150, R * .55, rnd, { cells: [0, 1, 2], depth: .35, upBias: .1, swayScale: .8 });
  const cell = opts.flower ?? 1;
  const heads = 16 + Math.floor(rnd() * 10);
  for (let i = 0; i < heads; i++) {
    const th = rnd() * Math.PI * 2, y = rnd() * .9 + .05;
    const r = Math.sqrt(1 - y * y);
    const dir = V(Math.cos(th) * r, y, Math.sin(th) * r).normalize();
    const p = V(dir.x * R, dir.y * R * .85, dir.z * R).add(c);
    let right = UP.clone().cross(dir); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
    const up = dir.clone().cross(right).normalize();
    const s = (cell === 1 ? .22 : .16) + rnd() * .08;
    card(flowers, p.addScaledVector(dir, .02), right, up, s, s, cell, 2, .8, dir, .5);
  }
  return { wood, mass, leaves, flowers, leafAtlas: 'clusterLight', height: R * 1.7 };
};

SPECIES.conifer_column = (rnd) => {
  const mass = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 2.3, R = .36;
  const g = new GeoBuilder();
  // Lathe-like column: widest in the lower third, rounded top.
  const rings = 14, sides = 14;
  const profile = (t) => R * Math.pow(Math.sin(Math.PI * Math.min(1, .08 + t * .95)), .55) * (1 - .35 * t) + .01;
  const idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const r = profile(t);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * Math.PI * 2;
      const wob = 1 + .06 * Math.sin(a * 3 + t * 9 + rnd());
      const n = V(Math.cos(a), .25, Math.sin(a)).normalize();
      idx.push(mass.vert(V(Math.cos(a) * r * wob, t * H, Math.sin(a) * r * wob), n, k / sides, t, t * .3));
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
    const a = idx[i * (sides + 1) + k], b1 = idx[i * (sides + 1) + k + 1], c1 = idx[(i + 1) * (sides + 1) + k], d = idx[(i + 1) * (sides + 1) + k + 1];
    mass.tri(a, c1, b1); mass.tri(b1, c1, d);
  }
  const count = 380;
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rnd(), .9);
    const a = rnd() * Math.PI * 2;
    const r = profile(t) * (1.02 + rnd() * .12);
    const radial = V(Math.cos(a), .35 + (t > .85 ? 1.2 : 0), Math.sin(a)).normalize();
    const p = V(Math.cos(a) * r, t * H, Math.sin(a) * r);
    let right = UP.clone().cross(radial); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
    const up = radial.clone().cross(right).normalize();
    const s = .24 + rnd() * .12;
    card(leaves, p, right, up.applyAxisAngle(radial, (rnd() - .5) * .8), s, s * 1.15, 3, 2, .1 + t * .3, radial, .7);
  }
  return { mass, leaves, leafAtlas: 'cluster', height: H };
};

SPECIES.topiary_spiral = (rnd) => {
  const mass = new GeoBuilder(), leaves = new GeoBuilder(), wood = new GeoBuilder();
  const H = 1.9, turns = 3.4;
  tube(wood, [V(0, 0, 0), V(0, H * .5, 0), V(0, H, 0)], [.03, .025, .015], 6, [0, 0]);
  const pts = [], radii = [];
  const N = 70;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = t * turns * Math.PI * 2;
    const R = .36 * (1 - t) + .06;
    pts.push(V(Math.cos(a) * R * .55, .2 + t * (H - .25), Math.sin(a) * R * .55));
    radii.push(.2 * (1 - t) + .06);
  }
  tube(mass, pts, radii, 10, [.05, .2]);
  for (let i = 0; i < 900; i++) {
    const j = Math.floor(rnd() * N);
    const t = j / N;
    const p0 = pts[j];
    const tangent = pts[Math.min(N, j + 1)].clone().sub(pts[Math.max(0, j - 1)]).normalize();
    let nrm = V(rnd() - .5, rnd() - .5, rnd() - .5); nrm.addScaledVector(tangent, -nrm.dot(tangent)).normalize();
    const p = p0.clone().addScaledVector(nrm, radii[j] * (1 + rnd() * .12));
    let right = tangent.clone(); const up = nrm.clone().cross(right).normalize();
    right = up.clone().cross(nrm).normalize();
    const s = (.16 + rnd() * .08) * (1.1 - t * .4);
    card(leaves, p, right, up, s, s, 3, 2, .2, nrm, .75);
  }
  return { wood, mass, leaves, leafAtlas: 'cluster', height: H };
};

SPECIES.strelitzia = (rnd) => {
  const leaves = new GeoBuilder(), wood = new GeoBuilder();
  const n = 8 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const az = i / n * Math.PI * 2 + rnd() * .5;
    const lean = .12 + rnd() * .35;
    const dir = V(Math.cos(az) * lean, 1, Math.sin(az) * lean).normalize();
    const start = V(Math.cos(az) * .06, 0, Math.sin(az) * .06);
    const plen = .7 + rnd() * .7;
    const pts = curve(start, dir, plen, 4, .05, 0, .04, rnd);
    tube(wood, pts, pts.map((_, k) => .028 - k * .004), 5, [.05, .6]);
    const top = pts[pts.length - 1];
    const d2 = top.clone().sub(pts[pts.length - 2]).normalize();
    const side = UP.clone().cross(d2.clone().setY(0).lengthSq() > 1e-4 ? d2 : V(1, 0, 0)).normalize();
    const len = .9 + rnd() * .45;
    blade(leaves, top, d2.clone().add(V(Math.cos(az) * .25, 0, Math.sin(az) * .25)).normalize(), side, len, .38 + rnd() * .08, 2, { segs: 6, bend: .38, fold: .12, sway: [.6, 1], twist: (rnd() - .5) * .8 });
  }
  return { wood, leaves, leafAtlas: 'leaves', height: 2.2, woodColor: '#6f7d4a' };
};

SPECIES.cordyline = (rnd) => {
  const leaves = new GeoBuilder(), wood = new GeoBuilder();
  const trunkH = .15 + rnd() * .2;
  tube(wood, [V(0, 0, 0), V(0, trunkH, 0)], [.03, .025], 6, [0, .1]);
  const n = 18 + Math.floor(rnd() * 8);
  for (let i = 0; i < n; i++) {
    const az = i * 2.399 + rnd() * .3;
    const el = .5 + rnd() * .9;
    const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const side = UP.clone().cross(dir).normalize();
    const len = .38 + rnd() * .22;
    blade(leaves, V(0, trunkH, 0), dir, side, len, .13, 1, { segs: 4, bend: .8, fold: .25, sway: [.5, 1] });
  }
  return { wood, leaves, leafAtlas: 'leaves', height: .8 };
};

SPECIES.palm = (rnd) => {
  const leaves = new GeoBuilder(), wood = new GeoBuilder();
  const H = 5.6 + rnd() * 1.5;
  const lean = V((rnd() - .5) * .25, 1, (rnd() - .5) * .25).normalize();
  const trunk = curve(V(0, 0, 0), lean, H, 10, -.01, .02, .02, rnd);
  tube(wood, trunk, trunk.map((_, i) => .17 - .05 * i / 10), 9, [0, .15], [.5, .6]);
  const top = trunk[trunk.length - 1];
  const n = 13 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const az = i * 2.399 + rnd() * .2;
    const el = .9 - (i / n) * 1.25 + (rnd() - .5) * .2;
    const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const side = UP.clone().cross(dir).normalize();
    blade(leaves, top, dir, side, 2.3 + rnd() * .8, 1.25, i % 4, { segs: 7, bend: .55, fold: .05, sway: [.35, 1], cells: 2, widthProfile: () => 1 });
  }
  return { wood, leaves, leafAtlas: 'fronds', height: H + 1.2, woodColor: '#8f8474', bark: 'palm' };
};

SPECIES.grass_ornamental = (rnd, opts = {}) => {
  const leaves = new GeoBuilder();
  const n = 90;
  const base = new THREE.Color(opts.color || '#6b8a3a'), tip = base.clone().lerp(new THREE.Color('#d9d49a'), .45);
  for (let i = 0; i < n; i++) {
    const az = rnd() * Math.PI * 2;
    const el = .55 + rnd() * .95;
    const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    const side = UP.clone().cross(dir).normalize();
    const len = .6 + rnd() * .4;
    const start = leaves.count;
    blade(leaves, V(Math.cos(az) * .05, 0, Math.sin(az) * .05), dir, side, len, .022, 0, { segs: 4, bend: 1.1, fold: 0, sway: [.2, 1], widthProfile: (t) => 1 - t * .9 });
    for (let k = start; k < leaves.count; k++) {
      const t = (leaves.pos[k * 3 + 1]) / .8;
      const c = base.clone().lerp(tip, Math.min(1, Math.max(0, t)));
      leaves.col[k * 3] = c.r; leaves.col[k * 3 + 1] = c.g; leaves.col[k * 3 + 2] = c.b;
    }
    leaves.hasColor = true;
  }
  return { leaves, leafAtlas: 'solid', height: .7 };
};

SPECIES.tree_standard = (rnd) => {
  const wood = new GeoBuilder(), mass = new GeoBuilder(), leaves = new GeoBuilder();
  const trunkH = 1.9 + rnd() * .3;
  const trunk = curve(V(0, 0, 0), V(0, 1, 0), trunkH + .5, 5, 0, 0, .03, rnd);
  tube(wood, trunk, trunk.map((_, i) => .075 - .03 * i / 5), 8, [0, .1]);
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const pts = curve(V(0, trunkH, 0), V(Math.cos(a), 1.1, Math.sin(a)), .6, 3, 0, 0, .1, rnd);
    tube(wood, pts, [.035, .028, .02, .012], 5, [.1, .3]);
  }
  const c = V(0, trunkH + .55, 0);
  blob(mass, c, V(.82, .68, .82), rnd, 2, .1, .3);
  canopyCards(leaves, c, V(.95, .8, .95), 420, .42, rnd, { cells: [0, 1, 2], depth: .2, upBias: .1, swayScale: .9 });
  return { wood, mass, leaves, leafAtlas: 'clusterLight', height: trunkH + 1.4 };
};

SPECIES.tree_shade = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), mass = new GeoBuilder();
  const tips = [];
  const branch = (start, dir, len, r0, depth) => {
    const pts = curve(start, dir, len, 4, .02, .05, .25, rnd);
    tube(wood, pts, pts.map((_, i) => r0 * (1 - .35 * i / 4)), depth < 2 ? 7 : 5, [depth * .15, depth * .15 + .2]);
    const end = pts[pts.length - 1];
    const d = end.clone().sub(pts[pts.length - 2]).normalize();
    if (depth >= 3) { tips.push(end); return; }
    const kids = 2 + (rnd() < .7 ? 1 : 0);
    for (let k = 0; k < kids; k++) {
      const az = rnd() * Math.PI * 2;
      const nd = d.clone().multiplyScalar(.7).add(V(Math.cos(az), .3, Math.sin(az)).multiplyScalar(.6)).normalize();
      branch(end, nd, len * (.68 + rnd() * .12), r0 * .62, depth + 1);
    }
  };
  const trunkH = 2 + rnd() * .6;
  const trunk = curve(V(0, 0, 0), V(0, 1, 0), trunkH, 4, 0, 0, .06, rnd);
  tube(wood, trunk, trunk.map((_, i) => .2 - .06 * i / 4), 9, [0, .05]);
  branch(trunk[trunk.length - 1], V(.1, 1, .05), 1.6, .15, 0);
  for (const t of tips) {
    blob(mass, t, V(.7, .55, .7), rnd, 1, .15, .6);
    canopyCards(leaves, t, V(.95, .75, .95), 38, .62, rnd, { cells: [0, 1, 2], depth: .4, swayScale: 1 });
  }
  return { wood, leaves, mass, leafAtlas: 'clusterLight', height: 7 };
};

SPECIES.monstera = (rnd) => {
  const leaves = new GeoBuilder(), wood = new GeoBuilder();
  const n = 7 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const az = i * 2.399 + rnd() * .4;
    const lean = .3 + rnd() * .5;
    const dir = V(Math.cos(az) * lean, 1, Math.sin(az) * lean).normalize();
    const pts = curve(V(0, 0, 0), dir, .45 + rnd() * .35, 3, .15, 0, .05, rnd);
    tube(wood, pts, pts.map(() => .011), 5, [.1, .7]);
    const top = pts[pts.length - 1];
    const out = V(Math.cos(az), -.1 - rnd() * .3, Math.sin(az)).normalize();
    const side = UP.clone().cross(out).normalize();
    blade(leaves, top, out, side, .42 + rnd() * .15, .5, 3, { segs: 4, bend: .35, fold: .1, sway: [.5, 1], widthProfile: (t) => Math.sin(Math.min(1, .15 + t) * Math.PI) * .95 + .05 });
  }
  return { wood, leaves, leafAtlas: 'leaves', height: 1.0, woodColor: '#4f6b35' };
};

SPECIES.fiddle_leaf = (rnd) => {
  const leaves = new GeoBuilder(), wood = new GeoBuilder();
  const H = 1.5 + rnd() * .3;
  const stem = curve(V(0, 0, 0), V((rnd() - .5) * .1, 1, (rnd() - .5) * .1), H, 6, 0, 0, .05, rnd);
  tube(wood, stem, stem.map((_, i) => .025 - .012 * i / 6), 6, [0, .3]);
  for (let i = 0; i < 26; i++) {
    const t = .35 + .65 * (i / 26);
    const p = stem[Math.min(6, Math.floor(t * 6))].clone().lerp(stem[Math.min(6, Math.ceil(t * 6))], (t * 6) % 1);
    const az = i * 2.399;
    const dir = V(Math.cos(az), .25 + rnd() * .5, Math.sin(az)).normalize();
    const side = UP.clone().cross(dir).normalize();
    blade(leaves, p, dir, side, .3 + rnd() * .1, .28, 0, { segs: 3, bend: .5, fold: .2, sway: [.4, .9], widthProfile: (tt) => Math.sin(Math.min(1, .1 + tt * .95) * Math.PI) * (.7 + .3 * tt) + .1 });
  }
  return { wood, leaves, leafAtlas: 'leaves', height: H + .2 };
};

SPECIES.hedge = (rnd, opts = {}) => {
  const [L, Wd, Hh] = opts.size || [2, .5, 1];
  const mass = new GeoBuilder(), leaves = new GeoBuilder();
  const box = new THREE.BoxGeometry(L - .06, Hh - .06, Wd - .06, Math.max(2, Math.round(L * 3)), 3, 2);
  const pos = box.attributes.position, nor = box.attributes.normal;
  const base = mass.count;
  for (let i = 0; i < pos.count; i++) {
    const p = V(pos.getX(i), pos.getY(i) + Hh / 2, pos.getZ(i));
    p.addScaledVector(V(nor.getX(i), nor.getY(i), nor.getZ(i)), (Math.sin(p.x * 7 + p.y * 5) * .5 + .5) * .03);
    mass.vert(p, V(nor.getX(i), nor.getY(i), nor.getZ(i)), 0, 0, .05);
  }
  const idx = box.index.array;
  for (let i = 0; i < idx.length; i += 3) mass.tri(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
  box.dispose();
  // Cards on each exposed face, density per square metre.
  const faces = [
    { n: V(0, 1, 0), c: V(0, Hh, 0), u: V(1, 0, 0), v: V(0, 0, 1), a: L, b: Wd },
    { n: V(0, 0, 1), c: V(0, Hh / 2, Wd / 2), u: V(1, 0, 0), v: V(0, 1, 0), a: L, b: Hh },
    { n: V(0, 0, -1), c: V(0, Hh / 2, -Wd / 2), u: V(1, 0, 0), v: V(0, 1, 0), a: L, b: Hh },
    { n: V(1, 0, 0), c: V(L / 2, Hh / 2, 0), u: V(0, 0, 1), v: V(0, 1, 0), a: Wd, b: Hh },
    { n: V(-1, 0, 0), c: V(-L / 2, Hh / 2, 0), u: V(0, 0, 1), v: V(0, 1, 0), a: Wd, b: Hh },
  ];
  for (const f of faces) {
    const count = Math.round(f.a * f.b * 70);
    for (let i = 0; i < count; i++) {
      const p = f.c.clone().addScaledVector(f.u, (rnd() - .5) * f.a).addScaledVector(f.v, (rnd() - .5) * f.b).addScaledVector(f.n, .01 + rnd() * .05);
      let right = f.u.clone().applyAxisAngle(f.n, rnd() * Math.PI);
      const up = f.n.clone().cross(right).normalize().applyAxisAngle(right, (rnd() - .5) * .8);
      right = up.clone().cross(f.n).normalize();
      const s = .2 + rnd() * .1;
      card(leaves, p, right, up, s, s, Math.floor(rnd() * 3), 2, .15 + .2 * (p.y / Hh), f.n, .7);
    }
  }
  if (!opts.flowers) return { mass, leaves, leafAtlas: 'cluster', height: Hh };
  // A flowering hedge (heritage gardens): small blooms scattered over the clipped top and upper sides.
  const flowers = new GeoBuilder();
  const cell = { white: GF.jasmine, red: GF.geranium, yellow: GF.yellow, pink: GF.periwinkle }[opts.flowers] ?? GF.jasmine;
  for (const f of faces) {
    const count = Math.round(f.a * f.b * (f.n.y > .5 ? 26 : 9));
    for (let i = 0; i < count; i++) {
      const p = f.c.clone().addScaledVector(f.u, (rnd() - .5) * f.a).addScaledVector(f.v, (rnd() - .5) * f.b).addScaledVector(f.n, .05 + rnd() * .03);
      if (f.n.y < .5 && p.y < Hh * .45) continue;
      let right = f.u.clone().applyAxisAngle(f.n, rnd() * Math.PI);
      const up = f.n.clone().cross(right).normalize();
      right = up.clone().cross(f.n).normalize();
      const s = .08 + rnd() * .05;
      card(flowers, p, right, up, s, s, cell, 4, .3, f.n, .6);
    }
  }
  return { mass, leaves, flowers, leafAtlas: 'cluster', flowerAtlas: 'gardenFlowers', height: Hh };
};

// ---------------- Indian garden species (the Heritage Bungalow sample) ----------------
// Cells of the 4x4 garden atlases painted in foliage-textures.js (gardenLeafAtlas / gardenFlowerAtlas).
export const GL = { neem: 0, mango: 1, ashoka: 2, araucaria: 3, areca: 4, croton: 5, croton2: 6, poinsettia: 7, tulsi: 8, rose: 9, leafy: 10, tomato: 11, strap: 12, heart: 13, bougainvillea: 14, feathery: 15 };
export const GF = { marigold: 0, yellow: 1, red: 2, pink: 3, white: 4, periwinkle: 5, geranium: 6, orange: 7, amaryllis: 8, bractWhite: 9, magenta: 10, purple: 11, jasmine: 12, mango: 13, tulsi: 14, daisy: 15 };
const CLUMP_FLOWER = { marigold: GF.marigold, yellow: GF.yellow, red: GF.geranium, pink: GF.periwinkle, purple: GF.purple, white: GF.daisy, orange: GF.orange };

// A spreading broadleaf tree: flared trunk, forked limbs, mid-crown depth tufts & leafy domes at each branch tip.
function broadleaf(rnd, { trunkH, trunkR, limb, spread, depth = 3, tip, cards, cardSize, cell, massScale = .7, height, fruit = 0 }) {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), mass = new GeoBuilder(), flowers = new GeoBuilder();
  const tips = [];
  const midForks = [];
  const branch = (start, dir, len, r0, d) => {
    const pts = curve(start, dir, len, 4, .018, .035, .24, rnd);
    const sw0 = .12 + d * .24, sw1 = .34 + d * .26;
    tube(wood, pts, pts.map((_, i) => r0 * (1 - .34 * i / 4)), d < 2 ? 8 : 5, [sw0, sw1]);
    const end = pts[pts.length - 1];
    const dd = end.clone().sub(pts[pts.length - 2]).normalize();
    if (d === depth - 1) midForks.push(end);
    if (d >= depth) { tips.push(end); return; }
    const kids = d === 0 ? 4 : 2 + (rnd() < .65 ? 1 : 0);
    const az0 = rnd() * Math.PI * 2;
    for (let k = 0; k < kids; k++) {
      const az = az0 + k * Math.PI * 2 / kids + (rnd() - .5) * .72;
      const nd = dd.clone().multiplyScalar(.54).add(V(Math.cos(az), .52 + (rnd() - .5) * .16, Math.sin(az)).multiplyScalar(spread)).normalize();
      branch(end, nd, len * (.70 + rnd() * .14), r0 * .62, d + 1);
    }
  };
  const trunk = curve(V(0, 0, 0), V((rnd() - .5) * .12, 1, (rnd() - .5) * .12), trunkH, 5, 0, 0, .06, rnd);
  tube(wood, trunk, trunk.map((_, i) => trunkR * (i === 0 ? 1.28 : 1 - .24 * i / 5)), 10, [0, .14]);
  branch(trunk[trunk.length - 1], V((rnd() - .5) * .22, 1, (rnd() - .5) * .22), limb, trunkR * .82, 0);
  // Subtle mid-crown foliage pockets prevent hollow-umbrella silhouettes and catch dappled sunlight.
  for (const mf of midForks) {
    canopyCards(leaves, mf, tip.clone().multiplyScalar(.72), Math.round(cards * .32), cardSize * .95, rnd,
      { cells: [cell], grid: 4, depth: .48, swayScale: 1.05, upBias: .18 });
  }
  for (const t of tips) {
    blob(mass, t, tip.clone().multiplyScalar(massScale), rnd, 1, .22, .85);
    canopyCards(leaves, t, tip, cards, cardSize, rnd, { cells: [cell], grid: 4, depth: .50, swayScale: 1.38, upBias: .24 });
    for (let i = 0; i < fruit; i++) {
      const a = rnd() * Math.PI * 2;
      const p = t.clone().add(V(Math.cos(a) * tip.x * .78, -tip.y * (.32 + rnd() * .28), Math.sin(a) * tip.z * .78));
      card(flowers, p, V(Math.cos(a + 1.6), 0, Math.sin(a + 1.6)), V(0, 1, 0), .20, .28, GF.mango, 4, .88);
    }
  }
  return { wood, leaves, mass, ...(fruit ? { flowers, flowerAtlas: 'gardenFlowers' } : {}), leafAtlas: 'gardenLeaves', height };
}

SPECIES.neem = (rnd) => broadleaf(rnd, { trunkH: 2.35, trunkR: .25, limb: 2.25, spread: .80, tip: V(1.42, 1.18, 1.42), cards: 102, cardSize: .74, cell: GL.neem, massScale: .54, height: 9.6 });

SPECIES.mango = (rnd) => broadleaf(rnd, { trunkH: 1.50, trunkR: .26, limb: 1.95, spread: .88, tip: V(1.36, 1.22, 1.36), cards: 116, cardSize: .68, cell: GL.mango, massScale: .56, height: 7.7, fruit: 1 });

SPECIES.ashoka = (rnd) => {
  // Polyalthia longifolia 'pendula': organic billowing spire densely hung with cascading wavy foliage & graceful breeze sway.
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), mass = new GeoBuilder();
  const H = 9.1 + rnd() * .6;
  const leanX = (rnd() - .5) * .28, leanZ = (rnd() - .5) * .28;
  const spine = [V(0, 0, 0), V(leanX * .22, H * .32, leanZ * .22), V(leanX * .62, H * .66, leanZ * .62), V(leanX, H * .97, leanZ)];
  const spineAt = (t) => V(leanX * Math.pow(t, 1.35), t * H, leanZ * Math.pow(t, 1.35));
  tube(wood, spine, [.19, .14, .09, .028], 8, [0, .72]);
  const R = (t) => {
    if (t < .12) return .06;
    const base = .12 + .76 * Math.pow(Math.sin(Math.PI * Math.min(1, .09 + t * .93)), .72) * (1 - .48 * t);
    // Natural billowing tier undulation avoids a rigid geometric cone silhouette
    return base * (1 + .13 * Math.sin(t * 21.0 + 0.7) + .06 * Math.cos(t * 35.0));
  };
  // Inner mass: organic undulating core with graduated height sway matching the spire
  const rings = 20, sides = 14, idx = [];
  for (let i = 0; i <= rings; i++) {
    const t = .09 + .88 * i / rings, r = R(t) * .64;
    const sc = spineAt(t);
    const sw = .14 + .82 * Math.pow(t, 1.2);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * Math.PI * 2;
      const wob = 1 + .14 * Math.sin(a * 3 + t * 13 + rnd() * .6);
      idx.push(mass.vert(V(sc.x + Math.cos(a) * r * wob, sc.y, sc.z + Math.sin(a) * r * wob), V(Math.cos(a), .18, Math.sin(a)).normalize(), k / sides, t, sw));
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < sides; k++) {
    const a = idx[i * (sides + 1) + k], b1 = idx[i * (sides + 1) + k + 1], c1 = idx[(i + 1) * (sides + 1) + k], d = idx[(i + 1) * (sides + 1) + k + 1];
    mass.tri(a, c1, b1); mass.tri(b1, c1, d);
  }
  // Drooping branchlets along the spire carrying lush curtains of feathered hanging foliage
  for (let i = 0; i < 24; i++) {
    const t = .13 + .80 * i / 24, a = rnd() * Math.PI * 2;
    const sc = spineAt(t);
    const pts = curve(sc, V(Math.cos(a), .18, Math.sin(a)), R(t) * .92, 2, .44, 0, .12, rnd);
    const sw0 = .18 + .55 * t;
    tube(wood, pts, [.018, .012, .006], 4, [sw0, sw0 + .35]);
  }
  const count = 820;
  for (let i = 0; i < count; i++) {
    const t = .14 + .85 * Math.pow(rnd(), .92);
    const a = rnd() * Math.PI * 2;
    const sc = spineAt(t);
    const r = R(t) * (.86 + rnd() * .32);
    const out = V(Math.cos(a), 0, Math.sin(a));
    const p = V(sc.x + Math.cos(a) * r, sc.y, sc.z + Math.sin(a) * r);
    const right = V(-out.z, 0, out.x).applyAxisAngle(out, (rnd() - .5) * .42);
    const down = V(0, -1, 0).addScaledVector(out, .20 + rnd() * .24).normalize();
    const sway = .26 + 1.15 * Math.pow(t, 1.12);
    card(leaves, p, right, down, .40 + rnd() * .16, .64 + rnd() * .24, GL.ashoka, 4, sway, out.clone().setY(.26).normalize(), .64);
  }
  const top = spineAt(.96);
  for (let k = 0; k < 6; k++) card(leaves, top, V(Math.cos(k * 1.05), 0, Math.sin(k * 1.05)), V(0, -1, 0), .34, .82, GL.ashoka, 4, 1.38, V(Math.cos(k * 1.05), .65, Math.sin(k * 1.05)).normalize(), .5);
  return { wood, leaves, mass, leafAtlas: 'gardenLeaves', height: H };
};

SPECIES.araucaria = (rnd) => {
  // Cook / Norfolk pine: lush open tiers of level whorled branches with expressive breezy tip bounce.
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 8.1 + rnd() * .5;
  tube(wood, [V(0, 0, 0), V(0, H * .5, 0), V(0, H, 0)], [.16, .095, .022], 8, [0, .52]);
  const y0 = 1.0, step = .35;
  let az = rnd() * Math.PI * 2;
  for (let y = y0; y < H - .25; y += step * (.9 + rnd() * .2)) {
    const t = (y - y0) / (H - y0);
    const L = 1.82 * Math.pow(1 - t, .84) + .20;
    const arms = t < .55 ? 6 : 5;
    for (let k = 0; k < arms; k++) {
      const a = az + k * Math.PI * 2 / arms + (rnd() - .5) * .26;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const pts = curve(V(0, y, 0), out.clone().setY(-.04), L, 3, -.04, .14, .06, rnd);
      const swBase = .16 + .48 * t;
      tube(wood, pts, pts.map((_, i) => .032 * (1 - .7 * i / 3)), 4, [swBase, swBase + .52]);
      const n = Math.max(3, Math.round(L / .125));
      for (let j = 0; j < n; j++) {
        const f = (j + .5) / n;
        const p = pts[0].clone().lerp(pts[pts.length - 1], f);
        const right = out.clone();
        const up = V(-out.z, 0, out.x);
        const w = (.58 * (1 - .44 * f) + .13) * (1 - .34 * t);
        const sway = .24 + .72 * f + .48 * t;
        card(leaves, p.clone().add(V(0, .03, 0)), right, up.clone().applyAxisAngle(right, .35), .44, w, GL.araucaria, 4, sway, V(0, 1, 0), .6);
        card(leaves, p.clone().add(V(0, -.02, 0)), right, up.clone().applyAxisAngle(right, -.35), .44, w * .92, GL.araucaria, 4, sway, V(0, 1, 0), .6);
      }
    }
    az += 2.399;
  }
  for (let k = 0; k < 4; k++) card(leaves, V(0, H - .2, 0), V(Math.cos(k * 1.57), 0, Math.sin(k * 1.57)), V(0, 1, 0), .28, .66, GL.araucaria, 4, 1.15);
  return { wood, leaves, leafAtlas: 'gardenLeaves', height: H };
};

SPECIES.areca = (rnd) => {
  // A clumping butterfly palm: slender ringed canes and arching feathery fronds.
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const n = 6 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + rnd() * .4;
    const lean = .06 + rnd() * .2;
    const h = 1.1 + rnd() * .9;
    const pts = curve(V(Math.cos(a) * .06, 0, Math.sin(a) * .06), V(Math.cos(a) * lean, 1, Math.sin(a) * lean), h, 4, 0, 0, .03, rnd);
    tube(wood, pts, pts.map((_, k) => .028 - .004 * k), 6, [0, .35]);
    const top = pts[pts.length - 1];
    const fronds = 3 + Math.floor(rnd() * 3);
    for (let j = 0; j < fronds; j++) {
      const fa = a + (j - fronds / 2) * .9 + (rnd() - .5) * .4;
      const el = .7 + rnd() * .5;
      const dir = V(Math.cos(fa) * Math.cos(el), Math.sin(el), Math.sin(fa) * Math.cos(el)).normalize();
      const side = UP.clone().cross(dir).normalize();
      blade(leaves, top, dir, side, .9 + rnd() * .5, .6, (i + j) % 4, { segs: 6, bend: .75, fold: .05, sway: [.4, 1], cells: 2, widthProfile: (t) => Math.sin(Math.min(1, .15 + t) * Math.PI) * .8 + .2 });
    }
  }
  return { wood, leaves, leafAtlas: 'fronds', height: 2.5, woodColor: '#9a9a4a' };
};

SPECIES.rose_bush = (rnd, opts = {}) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const cell = GF[opts.color] ?? GF.red;
  const canes = 7 + Math.floor(rnd() * 4);
  for (let i = 0; i < canes; i++) {
    const a = rnd() * Math.PI * 2, lean = .15 + rnd() * .35;
    const pts = curve(V(Math.cos(a) * .04, 0, Math.sin(a) * .04), V(Math.cos(a) * lean, 1, Math.sin(a) * lean), .55 + rnd() * .4, 4, .05, 0, .2, rnd);
    tube(wood, pts, pts.map((_, k) => .01 - .0015 * k), 4, [0, .6]);
    for (let j = 1; j < pts.length; j++) {
      for (let q = 0; q < 3; q++) {
        const p = pts[j].clone().add(V((rnd() - .5) * .12, (rnd() - .5) * .08, (rnd() - .5) * .12));
        const r = V(rnd() - .5, rnd() * .6, rnd() - .5).normalize();
        let right = UP.clone().cross(r); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
        card(leaves, p, right, r.clone().cross(right).normalize(), .16, .16, GL.rose, 4, .4 + .5 * j / pts.length, r, .6);
      }
    }
    const tip = pts[pts.length - 1];
    for (let q = 0; q < 1 + Math.floor(rnd() * 2); q++) {
      const p = tip.clone().add(V((rnd() - .5) * .08, .03 + rnd() * .04, (rnd() - .5) * .08));
      const face = V(rnd() - .5, .8, rnd() - .5).normalize();
      let right = UP.clone().cross(face); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
      card(flowers, p, right, face.clone().cross(right).normalize(), .11 + rnd() * .03, .11 + rnd() * .03, cell, 4, .8, face, .5);
    }
  }
  return { wood, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: .9, woodColor: '#4f6a32' };
};

SPECIES.flower_clump = (rnd, opts = {}) => {
  // Marigolds, geraniums, periwinkles and gerberas: a low mound of foliage studded with blooms.
  const mass = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const R = .25;
  const c = V(0, R * .75, 0);
  blob(mass, c, V(R * .8, R * .65, R * .8), rnd, 2, .1, .2, true);
  const leafCell = opts.color === 'marigold' || opts.color === 'yellow' ? GL.feathery : GL.tulsi;
  canopyCards(leaves, c, V(R, R * .8, R), 64, .17, rnd, { cells: [leafCell, GL.rose], grid: 4, depth: .3, swayScale: .4, upBias: .25 });
  const cell = CLUMP_FLOWER[opts.color] ?? GF.marigold;
  const heads = 20 + Math.floor(rnd() * 8);
  for (let i = 0; i < heads; i++) {
    const th = rnd() * Math.PI * 2, y = .25 + rnd() * .75;
    const r = Math.sqrt(1 - y * y);
    const dir = V(Math.cos(th) * r, y, Math.sin(th) * r).normalize();
    const p = V(dir.x * R * 1.02, dir.y * R * .85, dir.z * R * 1.02).add(c);
    let right = UP.clone().cross(dir); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
    const s = .075 + rnd() * .035;
    card(flowers, p.addScaledVector(dir, .015), right, dir.clone().cross(right).normalize(), s, s, cell, 4, .5, dir, .5);
  }
  return { mass, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: R * 1.75 };
};

SPECIES.amaryllis = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const n = 9 + Math.floor(rnd() * 4);
  for (let i = 0; i < n; i++) {
    const az = i * 2.399 + rnd() * .3, el = .7 + rnd() * .6;
    const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
    blade(leaves, V(0, .02, 0), dir, UP.clone().cross(dir).normalize(), .4 + rnd() * .15, .06, GL.strap, { segs: 4, bend: .9, fold: .2, sway: [.4, 1], cells: 4 });
  }
  const stalks = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < stalks; i++) {
    const a = rnd() * Math.PI * 2;
    const top = V(Math.cos(a) * .08, .55 + rnd() * .15, Math.sin(a) * .08);
    tube(wood, [V(0, 0, 0), top.clone().multiplyScalar(.5), top], [.012, .01, .008], 5, [0, .5]);
    for (let k = 0; k < 4; k++) {
      const fa = a + k * Math.PI / 2;
      const face = V(Math.cos(fa), .35, Math.sin(fa)).normalize();
      const right = V(-Math.sin(fa), 0, Math.cos(fa));
      card(flowers, top.clone().addScaledVector(face, .07), right, face.clone().cross(right).normalize(), .17, .17, GF.amaryllis, 4, .7, face, .5);
    }
  }
  return { wood, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: .72, woodColor: '#5c7a38' };
};

SPECIES.croton = (rnd, opts = {}) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const poinsettia = opts.leaf === 'poinsettia';
  const stems = 3 + Math.floor(rnd() * 3);
  for (let i = 0; i < stems; i++) {
    const a = rnd() * Math.PI * 2, lean = .1 + rnd() * .25;
    const pts = curve(V(0, 0, 0), V(Math.cos(a) * lean, 1, Math.sin(a) * lean), .45 + rnd() * .25, 3, 0, 0, .1, rnd);
    tube(wood, pts, [.016, .013, .01, .008], 5, [0, .4]);
    const top = pts[pts.length - 1];
    const count = 12 + Math.floor(rnd() * 6);
    for (let k = 0; k < count; k++) {
      const t = k / count;
      const base = pts[Math.min(pts.length - 1, Math.floor(1 + t * (pts.length - 1)))].clone().lerp(top, t * .5);
      const az = k * 2.399 + rnd() * .3;
      const el = poinsettia ? .25 + (1 - t) * .4 : .1 + rnd() * .8;
      const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
      const cell = poinsettia ? (t > .45 ? GL.poinsettia : GL.heart) : (k % 3 === 0 ? GL.croton2 : GL.croton);
      blade(leaves, base, dir, UP.clone().cross(dir).normalize(), .17 + rnd() * .08, .085, cell, { segs: 3, bend: .45, fold: .15, sway: [.4, .9], cells: 4 });
    }
  }
  return { wood, leaves, leafAtlas: 'gardenLeaves', height: .85, woodColor: '#5c6b3a' };
};

SPECIES.climber = (rnd, opts = {}) => {
  // Roses and creepers trained on a mesh fence: a deep green curtain along local X, flowering on both faces.
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const L = opts.length || 2, Hh = opts.height || 2;
  for (let i = 0; i < 4; i++) {
    const pts = [];
    let x = (rnd() - .5) * L * .5;
    for (let j = 0; j <= 6; j++) { x += (rnd() - .5) * .5; pts.push(V(Math.max(-L / 2, Math.min(L / 2, x)), Hh * j / 6, (rnd() - .5) * .08)); }
    tube(wood, pts, pts.map((_, k) => .012 - .0012 * k), 4, [0, .3]);
  }
  const count = Math.round(L * Hh * 70);
  for (let i = 0; i < count; i++) {
    const y = Math.pow(rnd(), .8) * Hh, side = rnd() < .5 ? -1 : 1;
    const p = V((rnd() - .5) * L, y, side * (.04 + rnd() * .12));
    const n = V((rnd() - .5) * .6, (rnd() - .3) * .5, side).normalize();
    let right = UP.clone().cross(n); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
    right.applyAxisAngle(n, rnd() * Math.PI);
    card(leaves, p, right, n.clone().cross(right).normalize(), .2 + rnd() * .08, .2 + rnd() * .08, rnd() < .6 ? GL.heart : GL.rose, 4, .3 + .5 * y / Hh, n, .7);
  }
  const cell = { white: GF.jasmine, pink: GF.pink, red: GF.red, yellow: GF.yellow }[opts.flowers] ?? GF.white;
  const blooms = Math.round(L * Hh * 11);
  for (let i = 0; i < blooms; i++) {
    const y = .3 + rnd() * (Hh - .25), side = rnd() < .5 ? -1 : 1;
    const p = V((rnd() - .5) * L, y, side * (.14 + rnd() * .06));
    const n = V((rnd() - .5) * .4, .2, side).normalize();
    let right = UP.clone().cross(n); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
    const s = (cell === GF.jasmine ? .13 : .1) + rnd() * .04;
    card(flowers, p, right, n.clone().cross(right).normalize(), s, s, cell, 4, .5, n, .5);
  }
  return { wood, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: Hh };
};

SPECIES.bougainvillea = (rnd, opts = {}) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const cell = opts.bracts === 'white' ? GF.bractWhite : GF.magenta;
  const canes = 8 + Math.floor(rnd() * 5);
  for (let i = 0; i < canes; i++) {
    const a = rnd() * Math.PI * 2;
    const pts = curve(V(0, 0, 0), V(Math.cos(a) * .45, 1, Math.sin(a) * .45), 1.1 + rnd() * .6, 5, .45, 0, .15, rnd);
    tube(wood, pts, pts.map((_, k) => .016 - .002 * k), 4, [0, .6]);
    for (let j = 1; j < pts.length; j++) {
      const outer = j / (pts.length - 1);
      for (let q = 0; q < 3; q++) {
        const p = pts[j].clone().add(V((rnd() - .5) * .22, (rnd() - .5) * .14, (rnd() - .5) * .22));
        const r = V(rnd() - .5, rnd() * .5 + .1, rnd() - .5).normalize();
        let right = UP.clone().cross(r); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
        const bract = rnd() < .25 + .55 * outer;
        card(bract ? flowers : leaves, p, right, r.clone().cross(right).normalize(), bract ? .17 + rnd() * .07 : .18, bract ? .17 + rnd() * .07 : .18,
          bract ? cell : GL.bougainvillea, 4, .4 + .5 * outer, r, .6);
      }
    }
  }
  return { wood, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: 1.4 };
};

SPECIES.tulsi = (rnd) => {
  const wood = new GeoBuilder(), mass = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const R = .22, c = V(0, .3, 0);
  for (let i = 0; i < 5; i++) {
    const a = rnd() * Math.PI * 2;
    const pts = curve(V(0, 0, 0), V(Math.cos(a) * .3, 1, Math.sin(a) * .3), .42, 3, 0, 0, .15, rnd);
    tube(wood, pts, [.01, .008, .006, .004], 4, [0, .4]);
  }
  blob(mass, c, V(R * .7, R * .8, R * .7), rnd, 2, .12, .2, true);
  canopyCards(leaves, c, V(R, R * 1.05, R), 70, .13, rnd, { cells: [GL.tulsi], grid: 4, depth: .3, swayScale: .5, upBias: .3 });
  for (let i = 0; i < 14; i++) {
    const th = rnd() * Math.PI * 2, r = rnd() * R * .8;
    const p = V(Math.cos(th) * r, c.y + R * (.75 + rnd() * .3), Math.sin(th) * r);
    card(flowers, p, V(Math.cos(th + 1.6), 0, Math.sin(th + 1.6)), V(0, 1, 0), .05, .14, GF.tulsi, 4, .7);
  }
  return { wood, mass, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: .55 };
};

SPECIES.vegetable = (rnd, opts = {}) => {
  const leaves = new GeoBuilder(), flowers = new GeoBuilder(), mass = new GeoBuilder();
  if (opts.kind === 'leafy') {
    const n = 9 + Math.floor(rnd() * 5);
    for (let i = 0; i < n; i++) {
      const az = i * 2.399 + rnd() * .3, el = .5 + rnd() * .6;
      const dir = V(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).normalize();
      blade(leaves, V(0, .02, 0), dir, UP.clone().cross(dir).normalize(), .22 + rnd() * .08, .14, GL.leafy, { segs: 3, bend: .6, fold: .2, sway: [.3, .8], cells: 4 });
    }
    return { leaves, leafAtlas: 'gardenLeaves', height: .3 };
  }
  const R = .26, c = V(0, .28, 0);
  blob(mass, c, V(R * .7, R * .75, R * .7), rnd, 2, .12, .2, true);
  canopyCards(leaves, c, V(R, R * 1.05, R), 60, .18, rnd, { cells: [GL.tomato], grid: 4, depth: .35, swayScale: .5 });
  const fruit = opts.kind === 'brinjal' ? GF.purple : GF.geranium;
  for (let i = 0; i < 8; i++) {
    const th = rnd() * Math.PI * 2;
    const p = V(Math.cos(th) * R * .9, c.y - R * .2 + rnd() * R * .6, Math.sin(th) * R * .9);
    card(flowers, p, V(Math.cos(th + 1.6), 0, Math.sin(th + 1.6)), V(0, 1, 0), .07, .07, fruit, 4, .5);
  }
  return { mass, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: .55 };
};

// ---- Villa Lago (Bungalow Lake City) extended procedural botanical species ----
// Strictly additive; zero existing species or seeds are modified.

function addLeafBlob(b, cx, cy, cz, rx, ry, rz, colorHex, segU = 7, segV = 5, swayBase = 0.35) {
  const baseC = new THREE.Color(colorHex);
  const start = b.count;
  for (let iv = 0; iv <= segV; iv++) {
    const phi = -Math.PI * 0.5 + (iv / segV) * Math.PI;
    const cp = Math.cos(phi), sp = Math.sin(phi);
    const shade = 0.76 + 0.34 * ((sp + 1) * 0.5);
    const col = baseC.clone().multiplyScalar(shade);
    for (let iu = 0; iu <= segU; iu++) {
      const th = (iu / segU) * Math.PI * 2;
      const nx = Math.cos(th) * cp, ny = sp, nz = Math.sin(th) * cp;
      const wob = 1 + 0.14 * Math.sin(th * 3 + phi * 4);
      const p = V(cx + nx * rx * wob, cy + ny * ry * wob, cz + nz * rz * wob);
      b.vert(p, V(nx, ny, nz).normalize(), iu / segU, iv / segV, swayBase + Math.max(0, ny) * 0.25, col);
    }
  }
  const stride = segU + 1;
  for (let iv = 0; iv < segV; iv++) for (let iu = 0; iu < segU; iu++) {
    const a = start + iv * stride + iu;
    b.tri(a, a + stride, a + 1);
    b.tri(a + 1, a + stride, a + stride + 1);
  }
}

SPECIES.italian_cypress = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 9.0 + rnd() * 1.2, R = 0.82;
  // Flared root buttress descending -0.35 m below origin so trunks seat solidly on any terrain slope!
  tube(wood, [V(0, -0.35, 0), V(0, 0.05, 0), V(0, 1.35, 0), V(0, H * 0.72, 0)], [0.34, 0.22, 0.15, 0.05], 7, [0, 0.18]);
  const profile = (t) => R * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.94)), 0.62) * (1 - 0.58 * t) + 0.04;
  // Layered inner-shaded + outer-sunlit vertical flame cypress sprays (zero opaque plastic mass cone!)
  const nCards = 280;
  for (let i = 0; i < nCards; i++) {
    const t = Math.pow((i + rnd() * 0.85) / nCards, 0.86);
    const a = i * 2.39996 + (rnd() - 0.5) * 0.35;
    const isInner = (i % 3 === 0);
    const r = profile(t) * (isInner ? (0.35 + rnd() * 0.28) : (0.72 + rnd() * 0.36));
    const rad = V(Math.cos(a), 0.48 + (t > 0.78 ? 0.9 : 0), Math.sin(a)).normalize();
    let right = UP.clone().cross(rad); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
    const s = (isInner ? 0.72 : 0.62) + (1 - t) * 0.38 + rnd() * 0.12;
    const ao = isInner ? 0.72 : (0.90 + 0.16 * t);
    const col = new THREE.Color(ao * 0.92, ao, ao * 0.88);
    card(leaves, V(Math.cos(a) * r, 0.88 + t * (H - 0.88), Math.sin(a) * r), right, rad.clone().cross(right).normalize(), s, s * 1.48, 3, 2, 0.08 + t * 0.48, rad, 0.66, col);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    const right = V(Math.cos(a), 0, Math.sin(a));
    card(leaves, V(0, H - 0.32, 0), right, UP, 0.34, 0.92, 3, 2, 0.52, UP, 0.48);
  }
  return { wood, leaves, leafAtlas: 'cluster', height: H };
};

SPECIES.weeping_willow = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 7.4;
  // Grounded flared root collar descending -0.35 m below origin
  const trunk = [V(0, -0.35, 0), ...curve(V(0, 0, 0), V((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12), 2.8, 5, 0.08, 0, 0.08, rnd)];
  tube(wood, trunk, [0.54, 0.36, 0.30, 0.25, 0.22, 0.18, 0.14], 8, [0, 0.08]);
  const top = trunk[trunk.length - 1];
  const limbs = 7;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + rnd() * 0.35;
    const lPts = curve(top, V(Math.cos(a) * 0.72, 0.78, Math.sin(a) * 0.72), 3.1 + rnd() * 0.9, 5, 0.34, 0, 0.12, rnd);
    tube(wood, lPts, lPts.map((_, k) => 0.12 * (1 - k * 0.16)), 5, [0.08, 0.35]);
    for (let j = 2; j < lPts.length; j++) {
      const origin = lPts[j];
      for (let d = 0; d < 4; d++) {
        const dropLen = 2.4 + rnd() * 2.1;
        const ox = origin.x + (rnd() - 0.5) * 1.25;
        const oz = origin.z + (rnd() - 0.5) * 1.25;
        const oy = origin.y + 0.35 - dropLen * 0.5;
        const ang = rnd() * Math.PI;
        const right = V(Math.cos(ang), 0, Math.sin(ang));
        const rad = V(ox, 0.4, oz).normalize();
        card(leaves, V(ox, Math.max(0.8, oy), oz), right, UP, 0.62 + rnd() * 0.28, dropLen, 1, 2, 0.85, rad, 0.5);
      }
    }
  }
  return { wood, leaves, leafAtlas: 'clusterLight', height: H };
};

SPECIES.sakura_blossom = (rnd) => {
  // Architectural Japanese Cherry (Sakura): flared root buttress, multi-order gnarly primary & secondary limbs,
  // airy alpha-tested blossom & young-leaf sprig cards with crown depth AO (ZERO opaque pink plastic eggs!)
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const H = 6.6;
  const trunk = [V(0, -0.35, 0), ...curve(V(0, 0, 0), V((rnd() - 0.5) * 0.22, 1, (rnd() - 0.5) * 0.22), 2.35, 5, 0.12, 0.04, 0.12, rnd)];
  tube(wood, trunk, [0.46, 0.30, 0.24, 0.20, 0.17, 0.14, 0.11], 8, [0, 0.08]);
  const top = trunk[trunk.length - 1];
  const bCount = 6;
  for (let i = 0; i < bCount; i++) {
    const a = (i / bCount) * Math.PI * 2 + rnd() * 0.4;
    const pts = curve(top, V(Math.cos(a) * 0.90, 0.60 + rnd() * 0.22, Math.sin(a) * 0.90), 2.8 + rnd() * 1.0, 5, 0.15, 0.04, 0.14, rnd);
    tube(wood, pts, pts.map((_, k) => 0.105 * (1 - k * 0.16)), 5, [0.08, 0.32]);
    // Secondary forked boughs give authentic cherry silhouette when viewed from below!
    for (let j = 2; j < pts.length; j++) {
      const tip = pts[j];
      const subA = a + (j % 2 === 0 ? 0.65 : -0.65) + (rnd() - 0.5) * 0.3;
      const subPts = curve(tip, V(Math.cos(subA) * 0.85, 0.48, Math.sin(subA) * 0.85), 1.15 + rnd() * 0.45, 3, 0.14, 0, 0.10, rnd);
      tube(wood, subPts, [0.052, 0.036, 0.022, 0.012], 4, [0.22, 0.44]);
      const subTip = subPts[subPts.length - 1];
      const rr = 0.62 + rnd() * 0.32;
      // Sparse tender green leaves tucked near branch cores + lush airy layered blossom petal cards
      canopyCards(leaves, tip, V(rr * 1.1, rr * 0.55, rr * 1.1), 10, 0.36, rnd, {
        cells: [0, 1], grid: 2, depth: 0.32, swayScale: 0.52, upBias: 0.25,
      });
      canopyCards(flowers, subTip, V(rr * 1.65, rr * 0.88, rr * 1.65), 42, 0.44 + rnd() * 0.16, rnd, {
        cells: [GF.pink, GF.white, GF.bractWhite], grid: 4, depth: 0.48, swayScale: 0.62, upBias: 0.30,
      });
    }
  }
  canopyCards(flowers, V(top.x, top.y + 2.05, top.z), V(2.25, 1.08, 2.15), 64, 0.48, rnd, {
    cells: [GF.pink, GF.white, GF.bractWhite], grid: 4, depth: 0.45, swayScale: 0.58, upBias: 0.35,
  });
  return { wood, leaves, flowers, bark: 'smooth', leafAtlas: 'clusterLight', flowerAtlas: 'gardenFlowers', height: H };
};

SPECIES.bamboo_stalk = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 11.4;
  // 3 graceful towering Arashiyama jade bamboo culms per instance
  for (let s = 0; s < 3; s++) {
    const ox = (s - 1) * 0.36 + (rnd() - 0.5) * 0.22;
    const oz = (rnd() - 0.5) * 0.48;
    const leanX = (rnd() - 0.5) * 0.18;
    const leanZ = (rnd() - 0.5) * 0.18;
    const sh = 9.4 + rnd() * 3.4;
    const pts = curve(V(ox, 0, oz), V(leanX, 1, leanZ), sh, 7, 0.04, 0, 0.025, rnd);
    const rBase = 0.068 + rnd() * 0.024;
    tube(wood, pts, pts.map((_, k) => rBase * (1 - k * 0.085)), 6, [0, 0.48]);
    // Airy sunlit leaf sprays concentrated in the upper third (high glowing green cathedral!)
    for (let j = 4; j < pts.length; j++) {
      const p = pts[j];
      for (let q = 0; q < 4; q++) {
        const a = rnd() * Math.PI * 2;
        const off = V(Math.cos(a) * (0.45 + rnd() * 0.55), (rnd() - 0.3) * 0.45, Math.sin(a) * (0.45 + rnd() * 0.55));
        const right = V(-Math.sin(a), 0, Math.cos(a));
        const up = V(Math.cos(a) * 0.35, 0.92, Math.sin(a) * 0.35).normalize();
        card(leaves, p.clone().add(off), right, up, 0.92 + rnd() * 0.45, 0.64 + rnd() * 0.32, 0, 2, 0.72, up, 0.6);
      }
    }
  }
  return { wood, leaves, woodColor: '#5c7e3b', leafAtlas: 'clusterLight', height: H };
};

SPECIES.bougainvillea_cascade = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const H = 3.1;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd() * 0.4;
    const pts = curve(V(Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18), V(Math.cos(a) * 0.18, 1, Math.sin(a) * 0.18), 2.5 + rnd() * 0.85, 6, 0.14, 0, 0.16, rnd);
    tube(wood, pts, pts.map((_, k) => 0.024 - k * 0.0028), 4, [0, 0.45]);
    for (let j = 1; j < pts.length; j++) {
      const p = pts[j];
      for (let q = 0; q < 4; q++) {
        const pos = p.clone().add(V((rnd() - 0.5) * 0.52, (rnd() - 0.5) * 0.28, (rnd() - 0.5) * 0.52));
        const r = V(rnd() - 0.5, rnd() * 0.4 + 0.1, rnd() - 0.5).normalize();
        let right = UP.clone().cross(r); if (right.lengthSq() < 1e-3) right = V(1, 0, 0); right.normalize();
        const isBract = rnd() < 0.62;
        card(isBract ? flowers : leaves, pos, right, r.clone().cross(right).normalize(), 0.28 + rnd() * 0.14, 0.28 + rnd() * 0.14,
          isBract ? GF.magenta : GL.bougainvillea, 4, 0.38 + (j / pts.length) * 0.42, r, 0.6);
      }
    }
  }
  return { wood, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: H };
};

SPECIES.ivy_curtain = (rnd) => {
  const leaves = new GeoBuilder();
  const H = 2.6;
  for (let i = 0; i < 64; i++) {
    const x = (rnd() - 0.5) * 1.4, y = rnd() * H, z = (rnd() - 0.5) * 0.36;
    const right = V(1, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3).normalize();
    const up = V(0, 1, (rnd() - 0.5) * 0.25).normalize();
    card(leaves, V(x, y, z), right, up, 0.34 + rnd() * 0.16, 0.34 + rnd() * 0.16, GL.bougainvillea, 4, 0.28, V(0, 0.3, 1).normalize(), 0.5);
  }
  return { leaves, leafAtlas: 'gardenLeaves', height: H };
};

SPECIES.cloud_olive = (rnd) => {
  // Ancient sculpted Limone sul Garda niwaki pom-pom olive tree (u05!)
  const wood = new GeoBuilder(), mass = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 5.0;
  // Gnarled flared twin ancient trunks
  const t1 = curve(V(-0.18, 0, 0.05), V(-0.34, 1, 0.08), 3.1, 5, 0.06, 0, 0.10, rnd);
  const t2 = curve(V(0.24, 0, -0.06), V(0.22, 1, -0.06), 3.7, 5, 0.04, 0, 0.08, rnd);
  tube(wood, t1, [0.64, 0.45, 0.35, 0.28, 0.22, 0.16], 10, [0, 0.03]);
  tube(wood, t2, [0.60, 0.43, 0.34, 0.28, 0.22, 0.16], 10, [0, 0.03]);
  // Secondary sculptural spreading boughs + crisp clipped flat-bottom olive foliage cloud pads!
  const pads = [
    [-2.05, 3.35, 0.35, 1.05, 0.42, 0.96],
    [-1.15, 2.75, 0.72, 0.82, 0.36, 0.78],
    [-1.42, 1.98, -0.42, 0.68, 0.30, 0.64],
    [0.05,  3.15, -0.35, 0.88, 0.38, 0.82],
    [0.58,  4.52, -0.10, 1.42, 0.56, 1.32],
    [1.82,  3.58, 0.48, 1.08, 0.42, 1.02],
    [1.32,  2.55, -0.82, 0.84, 0.35, 0.78],
  ];
  for (const [px, py, pz, rx, ry, rz] of pads) {
    const root = px < 0 ? t1[3] : t2[3];
    tube(wood, [root, V((root.x + px) * 0.5, (root.y + py) * 0.5 - 0.12, (root.z + pz) * 0.5), V(px, py - 0.15, pz)],
      [0.20, 0.14, 0.09], 7, [0.02, 0.08]);
    blob(mass, V(px, py, pz), V(rx * 0.88, ry * 0.85, rz * 0.88), rnd, 2, 0.10, 0.12, true);
    canopyCards(leaves, V(px, py + 0.02, pz), V(rx * 1.08, ry * 1.05, rz * 1.08), 58, 0.36, rnd, {
      cells: [0, 1, 2, 3], grid: 2, depth: 0.25, swayScale: 0.22, upBias: 0.35,
    });
  }
  return { wood, mass, leaves, leafAtlas: 'cluster', height: H };
};

SPECIES.cycad_palm = (rnd) => {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 1.45;
  tube(wood, [V(0, 0, 0), V(0, 0.48, 0)], [0.26, 0.22], 8, [0, 0.02]);
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.15;
    const tier = i % 2 === 0 ? 0.52 : 0.82;
    const len = i % 2 === 0 ? 1.25 : 1.02;
    const dir = V(Math.cos(a) * Math.cos(tier), Math.sin(tier), Math.sin(a) * Math.cos(tier));
    const c = V(0, 0.44, 0).addScaledVector(dir, len * 0.52);
    const right = V(-Math.sin(a), 0, Math.cos(a));
    card(leaves, c, right, dir, 0.44, len, i % 4, 2, 0.25, dir, 0.4);
  }
  return { wood, leaves, bark: 'palm', leafAtlas: 'fronds', height: H };
};

SPECIES.variegated_bush = (rnd) => {
  // Lush feathery monsoon snow-bush with delicate cream-white variegated leaf shoots (no chunky blobs!)
  const wood = new GeoBuilder(), mass = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const H = 1.95;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.4;
    const pts = curve(V(0, 0, 0), V(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55), 1.0 + rnd() * 0.65, 4, 0.25, 0, 0.15, rnd);
    tube(wood, pts, [0.022, 0.017, 0.012, 0.008, 0.005], 4, [0, 0.35]);
  }
  blob(mass, V(0, 0.78, 0), V(0.68, 0.62, 0.68), rnd, 2, 0.14, 0.18, true);
  canopyCards(leaves, V(0, 0.90, 0), V(1.02, 0.88, 1.02), 120, 0.28, rnd, {
    cells: [GL.heart, GL.rose, GL.bougainvillea], grid: 4, depth: 0.38, swayScale: 0.42, upBias: 0.25,
  });
  canopyCards(flowers, V(0, 1.08, 0), V(1.06, 0.84, 1.06), 72, 0.24, rnd, {
    cells: [GF.bractWhite, GF.jasmine, GF.white], grid: 4, depth: 0.35, swayScale: 0.48, upBias: 0.35,
  });
  return { wood, mass, leaves, flowers, leafAtlas: 'gardenLeaves', flowerAtlas: 'gardenFlowers', height: H };
};

SPECIES.alpine_fir = (rnd) => {
  // Architectural European Alpine Silver Fir / Norway Spruce: flared root buttress, real wooden radiating bough limbs,
  // layered drooping feathery conifer needle boughs with crown depth AO (ZERO opaque plastic cone mass!)
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 7.4 + rnd() * 0.8;
  const Rbase = 1.98;
  tube(wood, [V(0, -0.35, 0), V(0, 0.05, 0), V(0, H * 0.45, 0), V(0, H * 0.92, 0)], [0.38, 0.24, 0.14, 0.035], 8, [0, 0.14]);
  const profile = (t) => Rbase * Math.pow(Math.max(0.02, 1 - t), 0.86) * (0.94 + 0.10 * Math.sin(t * 22.0));
  const tiers = 10;
  let az = rnd() * Math.PI * 2;
  for (let ti = 0; ti < tiers; ti++) {
    const t = ti / (tiers - 1);
    const y = 0.88 + t * (H - 1.25);
    const rTier = profile(t) * (0.92 + rnd() * 0.16);
    const boughs = Math.max(4, Math.round(6 - t * 2.2));
    for (let k = 0; k < boughs; k++) {
      const a = az + (k / boughs) * Math.PI * 2 + (rnd() - 0.5) * 0.34;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const right = V(-out.z, 0, out.x);
      const droop = -0.26 * (1 - t * 0.72);
      // Real woody tapered radiating conifer branch inside every lower/mid whorl!
      if (rTier > 0.65) {
        const bEnd = V(out.x * rTier * 0.82, y + droop * rTier * 0.72, out.z * rTier * 0.82);
        const bMid = V(out.x * rTier * 0.42, y + droop * rTier * 0.25, out.z * rTier * 0.42);
        tube(wood, [V(0, y + 0.06, 0), bMid, bEnd], [0.055 * (1 - t * 0.5), 0.034 * (1 - t * 0.5), 0.014], 4, [0.06 + t * 0.2, 0.18 + t * 0.35]);
      }
      const steps = Math.max(2, Math.round(rTier / 0.46));
      for (let s = 0; s < steps; s++) {
        const f = (s + 0.38) / steps;
        const dist = rTier * (0.24 + 0.82 * f);
        const py = y + droop * dist + (rnd() - 0.5) * 0.12;
        const p = V(out.x * dist, py, out.z * dist);
        const sz = (0.76 + (1 - t) * 0.42) * (0.88 + 0.22 * rnd());
        const upN = V(out.x * 0.52, 0.80, out.z * 0.52).normalize();
        const sw = 0.08 + t * 0.46 + f * 0.20;
        const ao = 0.68 + 0.34 * f * (0.72 + 0.28 * t);
        const col = new THREE.Color(ao * 0.90, ao, ao * 0.88);
        card(leaves, p, right, upN, sz * 1.12, sz * 0.84, (ti + k + s) % 4, 2, sw, upN, 0.68, col);
        const tilt = upN.clone().addScaledVector(out, 0.55).normalize();
        card(leaves, p.clone().add(V(0, -0.09, 0)), right, tilt, sz * 0.98, sz * 0.74, 3, 2, sw, tilt, 0.62, col);
      }
    }
    az += 2.39996;
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    card(leaves, V(0, H - 0.30, 0), V(Math.cos(a), 0, Math.sin(a)), UP, 0.44, 0.86, 3, 2, 0.58, UP, 0.52);
  }
  return { wood, leaves, leafAtlas: 'cluster', height: H };
};

SPECIES.silver_birch = (rnd) => {
  // Graceful Alpine / Nordic Silver Birch: flared root collar, pale curved trunk, delicate arching branches & airy fluttering leaves!
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 6.2 + rnd() * 0.7;
  const leanX = (rnd() - 0.5) * 0.14, leanZ = (rnd() - 0.5) * 0.14;
  const trunk = [V(0, -0.35, 0), ...curve(V(0, 0, 0), V(leanX, 1, leanZ).normalize(), H * 0.78, 7, 0.06, 0, 0.06, rnd)];
  tube(wood, trunk, trunk.map((_, i) => i === 0 ? 0.26 : 0.16 * (1 - 0.72 * (i - 1) / 7)), 7, [0, 0.26]);
  // Airy cascading upper birch boughs + finely spaced fluttering foliage sprays (zero heavy dark canopy block!)
  const boughs = 7;
  for (let i = 0; i < boughs; i++) {
    const t0 = 0.36 + (i / (boughs - 1)) * 0.58;
    const idx0 = Math.min(trunk.length - 1, Math.floor(t0 * (trunk.length - 1)));
    const start = trunk[idx0];
    const a = i * 2.39996 + (rnd() - 0.5) * 0.42;
    const bLen = (1.65 + rnd() * 0.85) * (1.12 - t0 * 0.48);
    const dir = V(Math.cos(a) * 0.78, 0.62 + rnd() * 0.22, Math.sin(a) * 0.78).normalize();
    const pts = curve(start, dir, bLen, 4, 0.24, 0, 0.12, rnd);
    tube(wood, pts, pts.map((_, k) => 0.042 * (1 - k * 0.20)), 4, [0.16 + t0 * 0.2, 0.46 + t0 * 0.35]);
    for (let j = 1; j < pts.length; j++) {
      const tip = pts[j];
      const rad = 0.62 + (1 - t0 * 0.35) * 0.36;
      canopyCards(leaves, tip, V(rad, rad * 0.78, rad), 12, 0.50 + rnd() * 0.12, rnd, {
        cells: [0, 1, 2], grid: 2, depth: 0.38, swayScale: 1.15, upBias: 0.22,
      });
    }
  }
  const crown = trunk[trunk.length - 1];
  canopyCards(leaves, crown.clone().add(V(0, 0.65, 0)), V(1.18, 0.95, 1.18), 28, 0.50, rnd, {
    cells: [0, 1, 2], grid: 2, depth: 0.42, swayScale: 1.18, upBias: 0.28,
  });
  return { wood, leaves, bark: 'smooth', leafAtlas: 'clusterLight', height: H };
};

SPECIES.japanese_maple = (rnd) => {
  // Kyoto Momiji Japanese Autumn Maple (Acer palmatum): flared root collar, curving multi-limb bark trunk
  // + layered sweeping crimson, scarlet, burnt-orange & golden-amber foliage clouds forming an autumn tunnel!
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 6.0 + rnd() * 0.7;
  const trunk = [V(0, -0.35, 0), ...curve(V(0, 0, 0), V((rnd() - 0.5) * 0.20, 1, (rnd() - 0.5) * 0.20).normalize(), 2.75, 5, 0.12, 0.04, 0.09, rnd)];
  tube(wood, trunk, [0.40, 0.25, 0.20, 0.17, 0.14, 0.12, 0.095], 8, [0, 0.10]);
  const top = trunk[trunk.length - 1];
  const autumnCols = ['#a8261a', '#c43e1b', '#d4681e', '#d69728', '#8d1d18', '#be321c'].map((h) => new THREE.Color(h));
  const limbs = 7;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    const len = 2.55 + rnd() * 1.15;
    const elev = 0.58 + rnd() * 0.28;
    const pts = curve(top, V(Math.cos(a) * 0.90, elev, Math.sin(a) * 0.90).normalize(), len, 5, 0.16, 0.06, 0.10, rnd);
    tube(wood, pts, pts.map((_, k) => 0.085 * (1 - k * 0.17)), 5, [0.10, 0.42]);
    for (let j = 2; j < pts.length; j++) {
      const tip = pts[j];
      const nSprays = j === pts.length - 1 ? 14 : 9;
      for (let k = 0; k < nSprays; k++) {
        const sa = rnd() * Math.PI * 2;
        const sr = 0.20 + rnd() * 1.00;
        const sy = (rnd() - 0.30) * 0.48;
        const p = V(tip.x + Math.cos(sa) * sr, Math.max(2.65, tip.y + sy), tip.z + Math.sin(sa) * sr);
        const rad = V(p.x, Math.max(0.45, p.y - 2.0), p.z).normalize();
        const yaw = rnd() * Math.PI;
        const right = V(Math.cos(yaw), (rnd() - 0.5) * 0.24, Math.sin(yaw)).normalize();
        const upDir = V(-Math.sin(yaw) * 0.32, 0.90, Math.cos(yaw) * 0.32).normalize();
        const sz = 0.50 + rnd() * 0.26;
        const shade = 0.80 + 0.30 * Math.min(1, Math.max(0, (p.y - 2.4) / 3.4));
        const col = autumnCols[Math.floor(rnd() * autumnCols.length)].clone().multiplyScalar(shade);
        card(leaves, p, right, upDir, sz * 1.16, sz * 0.88, 0, 1, 0.28 + Math.min(0.68, (p.y / H) * 0.65), rad, 0.62, col);
      }
    }
  }
  for (let k = 0; k < 28; k++) {
    const sa = k * 2.39996;
    const sr = Math.sqrt((k + 0.5) / 28) * 2.40;
    const p = V(Math.cos(sa) * sr, H - 0.85 + (1 - sr / 2.6) * 0.72 + (rnd() - 0.5) * 0.32, Math.sin(sa) * sr);
    const right = V(Math.cos(sa + 0.8), 0.14, Math.sin(sa + 0.8)).normalize();
    const upDir = V(-Math.sin(sa + 0.8) * 0.25, 0.94, Math.cos(sa + 0.8) * 0.25).normalize();
    const sz = 0.56 + rnd() * 0.24;
    const col = autumnCols[Math.floor(rnd() * autumnCols.length)].clone().multiplyScalar(0.95 + rnd() * 0.15);
    card(leaves, p, right, upDir, sz * 1.22, sz * 0.92, 0, 1, 0.58 + rnd() * 0.32, UP, 0.68, col);
  }
  return { wood, leaves, bark: 'smooth', leafAtlas: 'autumnMaple', height: H };
};

SPECIES.snowy_alpine_fir = (rnd) => {
  // Dense Snow-Laden Swiss Christmas Tree / Norway Spruce: flared root collar, real woody whorls,
  // feathery evergreen needle boughs & soft alpine snow cushions (ZERO opaque plastic cone!)
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const H = 8.0 + rnd() * 1.1;
  const Rbase = 2.15;
  tube(wood, [V(0, -0.35, 0), V(0, 0.05, 0), V(0, H * 0.45, 0), V(0, H * 0.92, 0)], [0.40, 0.26, 0.15, 0.036], 8, [0, 0.14]);
  const profile = (t) => Rbase * Math.pow(Math.max(0.02, 1 - t), 0.84) * (0.94 + 0.10 * Math.sin(t * 24.0));
  const tiers = 10;
  let az = rnd() * Math.PI * 2;
  for (let ti = 0; ti < tiers; ti++) {
    const t = ti / (tiers - 1);
    const y = 0.82 + t * (H - 1.18);
    const rTier = profile(t) * (0.94 + rnd() * 0.14);
    const boughs = Math.max(4, Math.round(6 - t * 2.2));
    for (let k = 0; k < boughs; k++) {
      const a = az + (k / boughs) * Math.PI * 2 + (rnd() - 0.5) * 0.30;
      const out = V(Math.cos(a), 0, Math.sin(a));
      const right = V(-out.z, 0, out.x);
      const droop = -0.30 * (1 - t * 0.68);
      if (rTier > 0.65) {
        const bEnd = V(out.x * rTier * 0.82, y + droop * rTier * 0.72, out.z * rTier * 0.82);
        tube(wood, [V(0, y + 0.06, 0), V(out.x * rTier * 0.42, y + droop * rTier * 0.25, out.z * rTier * 0.42), bEnd],
          [0.055 * (1 - t * 0.5), 0.034 * (1 - t * 0.5), 0.014], 4, [0.05 + t * 0.2, 0.16 + t * 0.32]);
      }
      const steps = Math.max(2, Math.round(rTier / 0.52));
      for (let s = 0; s < steps; s++) {
        const f = (s + 0.42) / steps;
        const dist = rTier * (0.26 + 0.80 * f);
        const py = y + droop * dist + (rnd() - 0.5) * 0.10;
        const p = V(out.x * dist, py, out.z * dist);
        const sz = (0.82 + (1 - t) * 0.44) * (0.90 + 0.20 * rnd());
        const upN = V(out.x * 0.55, 0.78, out.z * 0.55).normalize();
        const sw = 0.06 + t * 0.42 + f * 0.15;
        const ao = 0.66 + 0.36 * f * (0.72 + 0.28 * t);
        const col = new THREE.Color(ao * 0.88, ao, ao * 0.86);
        card(leaves, p.clone().add(V(0, -0.06, 0)), right, upN, sz * 1.14, sz * 0.86, (ti + k + s) % 4, 2, sw, upN, 0.65, col);
        if (f > 0.32 || s === steps - 1) {
          const rx = sz * 0.46, ry = 0.085 + (1 - t) * 0.055, rz = sz * 0.40;
          const spC = p.clone().add(V(out.x * 0.06, 0.065 + (1 - t) * 0.03, out.z * 0.06));
          addLeafBlob(flowers, spC.x, spC.y, spC.z, rx, ry, rz, f > 0.60 ? '#e2e8ee' : '#d2dce6', 6, 3, sw);
        }
      }
    }
    az += 2.39996;
  }
  addLeafBlob(flowers, 0, H - 0.40, 0, 0.28, 0.44, 0.28, '#e4eaf0', 6, 4, 0.48);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    card(leaves, V(0, H - 0.52, 0), V(Math.cos(a), 0, Math.sin(a)), UP, 0.44, 0.82, 3, 2, 0.52, UP, 0.50);
  }
  return { wood, leaves, flowers, leafAtlas: 'cluster', flowerAtlas: 'snowPillow', height: H };
};

export const SPECIES_NAMES = Object.keys(SPECIES);

export function buildSpecies(name, seed, opts = {}) {
  const fn = SPECIES[name] || SPECIES.shrub_round;
  const rnd = mulberry32(seed >>> 0);
  const out = fn(rnd, opts);
  const parts = {};
  for (const key of ['wood', 'leaves', 'flowers', 'mass']) if (out[key]) parts[key] = out[key].build();
  return { ...out, parts };
}
