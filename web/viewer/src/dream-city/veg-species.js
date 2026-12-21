// Dream Lake City — tree, shrub and hedge geometry for the Dream vegetation look (veg-material.js shades it).
// Replaces, in Dream only, the engine's faceted crown masses and few big cards (plant-builders.js) with the way
// real-time foliage is modelled for film-like trees:
//   - real structure: tapered trunks with a flared, lobed root collar and bark tint (white birch with dark lenticel
//     bands, grey kadamba, red-brown pine), primary limbs and secondary branches that stay visible through the gaps;
//   - crowns made of many small leaf-cluster cards (veg-atlas.js sprays) hung on those branches, each rooted at its
//     twig and growing outward, so light and sky pass between them;
//   - "puffy" normals transferred from the crown volume (no facets: the crown lights as one soft form) and a baked
//     occlusion / colour gradient: darker and cooler toward the crown centre and underside, warm fresh growth at the
//     sunny top, ±10 % value and hue per cluster;
//   - per-vertex wind weights (aSway): 0 at the root, rising along trunk and limbs; conifers and clipped shrubs stiff,
//     willow curtains long and loose.
// Output matches plant-builders.js buildSpecies(): { parts: { wood, leaves, flowers?, mass? }, leafAtlas, height }.
// leafAtlas 'dreamLeaf' routes the foliage (and the shrub cores in `mass`) to the Dream leaf material and the wood to
// the tinted Dream bark (vegetation.js / forest.js, Dream-guarded).
import * as THREE from 'three';
import { GeoBuilder } from '../plant-builders.js';
import { mulberry32 } from '../util.js';
import { DL, DL_H, DL_SIZE, DL_SOLID, cellRect } from './veg-atlas.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const TAU = Math.PI * 2;
const INSET = 1.5 / DL_SIZE, INSV = 1.5 / DL_H;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- primitives
const _c = new THREE.Color();
function col(r, g, b) { return _c.setRGB(Math.min(1, r), Math.min(1, g), Math.min(1, b)).clone(); }

/**
 * A leaf-cluster card rooted at `root`, growing along `up` (h) and spanning `right` (w). `n` is the shading normal
 * (crown-volume normal), `s0` / `s1` the wind weights at root and tip, `c` the vertex colour.
 */
function leafCard(b, root, right, up, w, h, cell, n, s0, s1, c) {
  const [u0, v0, du, dv] = cellRect(cell), cu = u0 + INSET, cv = v0 + INSV, sz = du - 2 * INSET, szv = dv - 2 * INSV;
  const hw = w * 0.5;
  const p0 = root.clone().addScaledVector(right, -hw);
  const p1 = root.clone().addScaledVector(right, hw);
  const p2 = p1.clone().addScaledVector(up, h);
  const p3 = p0.clone().addScaledVector(up, h);
  const i0 = b.vert(p0, n, cu, cv, s0, c);
  const i1 = b.vert(p1, n, cu + sz, cv, s0, c);
  const i2 = b.vert(p2, n, cu + sz, cv + szv, s1, c);
  const i3 = b.vert(p3, n, cu, cv + szv, s1, c);
  b.tri(i0, i1, i2); b.tri(i0, i2, i3);
}

// Any vector perpendicular to `d`.
const perp = (d) => (Math.abs(d.y) < 0.92 ? UP.clone().cross(d) : V(1, 0, 0).cross(d)).normalize();

/** Tapered bark tube along `pts` with per-point radii, sway and colour; `flare` adds a lobed root collar. */
function bark(b, pts, radii, sides, sway, tint, { flare = 0, lobes = 5, bands = null, rnd = null } = {}) {
  const n = pts.length;
  let normal = null;
  let len = 0;
  let total = 0;
  for (let i = 1; i < n; i++) total += pts[i].distanceTo(pts[i - 1]);
  const S = DL_SOLID, us = S.su - 2 * INSET;
  const rings = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const t = (i < n - 1 ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize();
    if (!normal) normal = perp(t);
    else { const bn = t.clone().cross(normal); normal = bn.cross(t).normalize(); }
    const bn = t.clone().cross(normal).normalize();
    if (i > 0) len += p.distanceTo(pts[i - 1]);
    const ring = [];
    const r = radii[i];
    const f = flare ? flare * Math.exp(-Math.max(0, p.y + 0.35) / 0.42) : 0;
    let shade = 1;
    if (bands && rnd) shade = rnd() < bands ? 0.32 + rnd() * 0.2 : 0.9 + rnd() * 0.12;
    const sw = typeof sway === 'function' ? sway(i / (n - 1), p) : sway[0] + (sway[1] - sway[0]) * (i / (n - 1));
    for (let k = 0; k <= sides; k++) {
      const a = (k / sides) * TAU;
      const lobe = f ? 1 + f * (0.55 + 0.45 * Math.sin(a * lobes + 0.7)) : 1;
      const dir = normal.clone().multiplyScalar(Math.cos(a)).addScaledVector(bn, Math.sin(a));
      const cc = col(tint.r * shade, tint.g * shade, tint.b * shade);
      ring.push(b.vert(p.clone().addScaledVector(dir, r * lobe), dir, S.u0 + INSET + us * (k / sides), S.v0 + S.sv * (0.04 + 0.82 * len / Math.max(1e-3, total)), sw, cc));
    }
    rings.push(ring);
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = rings[i][k], c = rings[i][k + 1], d = rings[i + 1][k], e = rings[i + 1][k + 1];
    b.tri(a, c, d); b.tri(c, e, d);
  }
}

// Curved polyline: start, direction, length, segments, gravity (droop) and upward curl, wobble.
function curve(start, dir, len, segs, droop, curl, wob, rnd) {
  const pts = [start.clone()];
  const d = dir.clone().normalize();
  const step = len / segs;
  let p = start.clone();
  for (let i = 1; i <= segs; i++) {
    d.y += (curl - droop) * step;
    d.x += (rnd() - 0.5) * wob; d.z += (rnd() - 0.5) * wob;
    d.normalize();
    p = p.clone().addScaledVector(d, step);
    pts.push(p);
  }
  return pts;
}

const ptAt = (pts, t) => {
  const f = clamp01(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), k = f - i;
  return pts[i].clone().lerp(pts[i + 1], k);
};
const dirAt = (pts, t) => {
  const f = clamp01(t) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f));
  return pts[i + 1].clone().sub(pts[i]).normalize();
};

/** Crown volume: an ellipsoid (centre, radii) used for normals, occlusion and the colour gradient. */
class Crown {
  constructor(c, r, { tint, top = null, under = null, aoMin = 0.42 }) {
    this.c = c; this.r = r; this.tint = tint; this.top = top || tint; this.under = under || tint; this.aoMin = aoMin;
  }
  // radial depth 0 (centre) .. 1 (surface) and the outward normal of the ellipsoid through p
  depth(p) { return Math.hypot((p.x - this.c.x) / this.r.x, (p.y - this.c.y) / this.r.y, (p.z - this.c.z) / this.r.z); }
  normal(p, cardN = null, k = 0.2) {
    const n = V((p.x - this.c.x) / (this.r.x * this.r.x), (p.y - this.c.y) / (this.r.y * this.r.y), (p.z - this.c.z) / (this.r.z * this.r.z));
    if (n.lengthSq() < 1e-8) n.set(0, 1, 0);
    n.normalize();
    if (cardN) n.multiplyScalar(1 - k).addScaledVector(cardN, k).normalize();
    return n;
  }
  // occlusion and colour: dark, cool interior and underside; warm fresh top; per-cluster jitter
  colour(p, rnd, jitter = 0.1) {
    const d = clamp01(this.depth(p));
    const h = clamp01((p.y - (this.c.y - this.r.y)) / (2 * this.r.y));
    const ao = this.aoMin + (1 - this.aoMin) * smooth(0.15, 1.0, d) * (0.7 + 0.3 * h);
    const base = h > 0.55 ? this.tint.clone().lerp(this.top, (h - 0.55) / 0.45) : this.tint.clone().lerp(this.under, (0.55 - h) / 0.55 * 0.8);
    const v = 1 + (rnd() - 0.5) * 2 * jitter;
    const hue = (rnd() - 0.5) * jitter;
    return col(base.r * ao * v * (1 + hue), base.g * ao * v, base.b * ao * v * (1 - hue));
  }
}

/** A spray card at `root` on a branch heading `dir`, oriented outward from the crown with some randomness. */
function spray(b, crown, root, dir, rnd, { cell, w, h, s0, s1, outward = 0.6, droop = 0, flat = 0, jitter = 0.1, nk = 0.2 }) {
  const out = crown.normal(root);
  const grow = dir.clone().multiplyScalar(1 - outward).addScaledVector(out, outward);
  grow.x += (rnd() - 0.5) * 0.7; grow.y += (rnd() - 0.5) * 0.5 - droop; grow.z += (rnd() - 0.5) * 0.7;
  grow.normalize();
  let right = perp(grow);
  right.applyAxisAngle(grow, rnd() * Math.PI);
  if (flat > 0) {
    // lay the card toward horizontal (conifer boughs, flat pine clouds): right stays horizontal
    const hz = V(-grow.z, 0, grow.x);
    if (hz.lengthSq() > 1e-4) right.lerp(hz.normalize(), flat).normalize();
  }
  const cardN = right.clone().cross(grow).normalize();
  if (cardN.dot(out) < 0) cardN.negate();
  const tip = root.clone().addScaledVector(grow, h * 0.6);
  leafCard(b, root, right, grow, w, h, cell, crown.normal(tip, cardN, nk), s0, s1, crown.colour(tip, rnd, jitter));
}

// ---------------------------------------------------------------- branching broadleaf trees
// A decurrent broadleaf tree: trunk, `limbs` primaries spreading into the crown, two orders of secondaries; foliage
// clusters along the outer two thirds of every terminal shoot.
function broadleafTree(rnd, P) {
  const wood = new GeoBuilder(), fine = new GeoBuilder(), leaves = new GeoBuilder(), flowers = P.flowerCell != null ? new GeoBuilder() : null;
  const H = P.H * (0.94 + rnd() * 0.12);
  const k = P.stiff ?? 1;
  const crown = new Crown(V(0, P.crownY * H, 0), V(P.crownR, P.crownRy * H, P.crownR), { tint: P.tint, top: P.top, under: P.under, aoMin: P.aoMin ?? 0.42 });
  const ft = P.flowerTint || col(1, 1, 1);
  const bloom = new Crown(crown.c, crown.r, { tint: ft, top: col(Math.min(1, ft.r * 1.05), Math.min(1, ft.g * 1.05), Math.min(1, ft.b * 1.05)), under: col(ft.r * 0.85, ft.g * 0.82, ft.b * 0.85), aoMin: 0.55 });
  const swayAt = (y) => Math.pow(clamp01(y / H), 1.5) * k;
  const trunkH = P.trunkH * H;
  const tr = curve(V(0, -0.35, 0), V((rnd() - 0.5) * 0.12, 1, (rnd() - 0.5) * 0.12), trunkH + 0.35, 6, 0, 0, 0.05, rnd);
  bark(wood, tr, tr.map((_, i) => P.trunkR * (1 - 0.32 * i / (tr.length - 1))), 10, (t, p) => swayAt(p.y), P.barkTint, { flare: P.flare ?? 0.5, bands: P.bands, rnd });
  const shoots = [];
  const grow = (start, dir, len, r, depth, s0) => {
    const segs = depth === 0 ? 5 : 4;
    const pts = curve(start, dir, len, segs, P.droop * (depth + 1) * 0.06, P.curl ?? 0.04, 0.18, rnd);
    // keep every branch inside the crown: twigs end under the foliage, not poking out of it
    const lim = depth === 0 ? 0.72 : 0.86;
    for (let i = 1; i < pts.length; i++) if (crown.depth(pts[i]) > lim && pts[i].y > trunkH) { const k2 = lim / crown.depth(pts[i]); pts[i].sub(crown.c).multiplyScalar(k2).add(crown.c); }
    const tip = pts[pts.length - 1];
    const s1 = Math.max(s0, swayAt(tip.y)) + 0.12 * k * (depth + 1);
    bark(depth >= 1 ? fine : wood, pts, pts.map((_, i) => r * (1 - 0.6 * i / segs)), depth < 1 ? 7 : depth < 2 ? 5 : 4, [s0, s1], P.barkTint, { bands: P.bands, rnd });
    if (depth >= P.depth) { shoots.push({ pts, s0, s1 }); return; }
    const kids = depth === 0 ? 3 : 2 + (rnd() < 0.5 ? 1 : 0);
    for (let i = 0; i < kids; i++) {
      const t = 0.45 + 0.55 * (i + 1) / kids;
      const at = ptAt(pts, t);
      const d0 = dirAt(pts, t);
      const az = rnd() * TAU;
      const nd = d0.clone().multiplyScalar(0.6).add(V(Math.cos(az), P.rise ?? 0.35, Math.sin(az)).multiplyScalar(P.spread)).normalize();
      grow(at, nd, len * (0.6 + rnd() * 0.15), r * 0.5, depth + 1, s0 + (s1 - s0) * t);
    }
    if (depth >= 1) shoots.push({ pts, s0, s1 });
  };
  const top = tr[tr.length - 1];
  for (let i = 0; i < P.limbs; i++) {
    const a = (i / P.limbs) * TAU + rnd() * 0.6;
    const y = trunkH * (P.limbLow ?? 0.8) + (top.y - trunkH * (P.limbLow ?? 0.8)) * (i / P.limbs);
    const at = V(top.x * (y / top.y), y, top.z * (y / top.y));
    const d = V(Math.cos(a) * P.spread, P.limbRise ?? 0.85, Math.sin(a) * P.spread).normalize();
    grow(at, d, P.limbLen * H * (0.85 + rnd() * 0.3), P.trunkR * 0.55, 0, swayAt(y));
  }
  // a leader keeps the crown full over the trunk
  grow(top, V((rnd() - 0.5) * 0.2, 1, (rnd() - 0.5) * 0.2), P.limbLen * H * 0.8, P.trunkR * 0.5, 1, swayAt(top.y));
  const anchors = [];
  for (const sh of shoots) for (let i = 0; i <= 6; i++) { const t = 0.25 + 0.75 * i / 6; anchors.push({ p: ptAt(sh.pts, t), d: dirAt(sh.pts, t), s: sh.s0 + (sh.s1 - sh.s0) * t }); }
  // clothe every shoot tip, then fill the crown
  for (const sh of shoots) {
    const tip = sh.pts[sh.pts.length - 1], d = dirAt(sh.pts, 1);
    for (let q = 0; q < 3; q++) {
      const sz = P.card * (0.8 + rnd() * 0.4);
      spray(leaves, crown, tip.clone().addScaledVector(d, -0.15 * q), d, rnd, { cell: P.cells[Math.floor(rnd() * P.cells.length)], w: sz * (P.aspect ?? 0.9), h: sz, s0: sh.s1, s1: sh.s1 + 0.08 * k, outward: 0.4, droop: P.leafDroop ?? 0, flat: P.flat ?? 0, jitter: P.jitter ?? 0.1 });
    }
  }
  fillCrown(leaves, flowers, crown, bloom, anchors, rnd, { ...P, k });
  return { wood, fine, leaves, ...(flowers ? { flowers, flowerAtlas: 'dreamLeaf' } : {}), leafAtlas: 'dreamLeaf', height: H };
}

// Foliage volume fill: clumps of sprays fill the crown (a union of billowy lobes; a 3-D noise keeps sky holes between
// clumps), each spray rooted on the nearest twig anchor and growing away from it, so the crown reads as foliage on
// branches, not a shell. P: clusters, card, cells, aspect, lobes, clump, gaps, bottom, outward, leafDroop, flat,
// jitter, flowerCell / flowerShare, k (stiffness).
function fillCrown(leaves, flowers, crown, bloom, anchors, rnd, P) {
  const k = P.k ?? 1;
  const nz = [rnd() * 10, rnd() * 10, rnd() * 10];
  const fq = (P.clump ?? 0.9) / Math.max(0.4, Math.min(1, crown.r.x / 2.5));
  const clumpAt = (p) => Math.sin(p.x * fq + nz[0]) * Math.sin(p.y * fq * 1.3 + nz[1]) * Math.sin(p.z * fq + nz[2]) + 0.5 * Math.sin((p.x + p.z) * fq * 2.1 + nz[1]);
  const lobes = [{ c: crown.c.clone(), r: crown.r.clone().multiplyScalar(0.8) }];
  const nL = P.lobes ?? 6;
  for (let i = 0; i < nL; i++) {
    const a = (i / nL) * TAU + rnd() * 0.8, up = (rnd() - 0.3) * 0.7;
    const off = V(Math.cos(a) * crown.r.x * 0.55, up * crown.r.y, Math.sin(a) * crown.r.z * 0.55);
    const rs = 0.45 + rnd() * 0.2;
    lobes.push({ c: crown.c.clone().add(off), r: V(crown.r.x * rs, crown.r.y * rs * 1.15, crown.r.z * rs) });
  }
  const lobeVol = lobes.map((l) => l.r.x * l.r.y * l.r.z);
  const volSum = lobeVol.reduce((a, b) => a + b, 0);
  let placed = 0;
  for (let tries = 0; placed < P.clusters && tries < P.clusters * 6; tries++) {
    let pick = rnd() * volSum, L = lobes[0];
    for (let i = 0; i < lobes.length; i++) { pick -= lobeVol[i]; if (pick <= 0) { L = lobes[i]; break; } }
    const u = rnd() * 2 - 1, th = rnd() * TAU, rr = Math.sqrt(1 - u * u);
    const d = 1 - 0.55 * Math.pow(rnd(), 1.6);
    const p = V(L.c.x + Math.cos(th) * rr * L.r.x * d, L.c.y + u * L.r.y * d, L.c.z + Math.sin(th) * rr * L.r.z * d);
    if (crown.depth(p) > 1.05) continue;
    if (p.y < crown.c.y - crown.r.y * (P.bottom ?? 0.7)) continue;
    if (clumpAt(p) < (P.gaps ?? -0.35) + (1 - d) * 0.6) continue;
    let best = anchors[0], bd = Infinity;
    for (const a of anchors) { const q = a.p.distanceToSquared(p); if (q < bd) { bd = q; best = a; } }
    const sz = P.card * 1.15 * (0.75 + rnd() * 0.5);
    const away = p.clone().sub(best.p);
    const dist = away.length();
    const root = dist > sz * 0.6 ? p.clone().addScaledVector(away, -sz * 0.35 / dist) : p;
    const isFlower = flowers && rnd() < (P.flowerShare ?? 0);
    const fs = isFlower ? (P.flowerCard ?? 1) : 1;
    spray(isFlower ? flowers : leaves, isFlower ? bloom : crown, root, dist > 1e-3 ? away.normalize() : best.d, rnd, {
      cell: isFlower ? P.flowerCell : P.cells[Math.floor(rnd() * P.cells.length)], w: sz * fs * (P.aspect ?? 0.9), h: sz * fs,
      s0: best.s + 0.04, s1: best.s + 0.04 + 0.08 * k, outward: P.outward ?? 0.5, droop: P.leafDroop ?? 0, flat: P.flat ?? 0, jitter: P.jitter ?? 0.1,
    });
    placed++;
  }
}

// ---------------------------------------------------------------- conifers
// Excurrent conifer: one straight leader, whorls of drooping boughs, layered flat needle sprays along each bough
// (fir, spruce, deodar), or open level tiers (araucaria).
function conifer(rnd, P) {
  const wood = new GeoBuilder(), fine = new GeoBuilder(), leaves = new GeoBuilder(), snow = P.snow ? new GeoBuilder() : null;
  const H = P.H * (0.94 + rnd() * 0.12);
  const k = P.stiff ?? 0.6;
  const crown = new Crown(V(0, H * 0.5, 0), V(P.R * 0.8, H * 0.55, P.R * 0.8), { tint: P.tint, top: P.top, under: P.under, aoMin: 0.38 });
  const swayAt = (y) => Math.pow(clamp01(y / H), 1.6) * k;
  const tr = [V(0, -0.35, 0), V(0, 0.2, 0), V(0, H * 0.35, 0), V(0, H * 0.7, 0), V(0, H * 0.98, 0)];
  bark(wood, tr, [P.trunkR, P.trunkR * 0.85, P.trunkR * 0.62, P.trunkR * 0.36, 0.02], 9, (t, p) => swayAt(p.y), P.barkTint, { flare: 0.45, rnd });
  const profile = (t) => P.R * Math.pow(Math.max(0.03, 1 - t), P.shape ?? 0.9) * (0.9 + 0.2 * rnd());
  let az = rnd() * TAU;
  const y0 = P.clear ?? 0.9;
  for (let y = y0; y < H - 0.35; y += P.whorl * (0.85 + rnd() * 0.3)) {
    const t = (y - y0) / (H - y0);
    const n = Math.max(3, Math.round(P.boughs - t * 2));
    for (let i = 0; i < n; i++) {
      const a = az + (i / n) * TAU + (rnd() - 0.5) * 0.4;
      const L = profile(t);
      const out = V(Math.cos(a), P.rise ?? -0.05, Math.sin(a)).normalize();
      const pts = curve(V(0, y, 0), out, L, 4, P.droop * (1 - t * 0.6), P.tipCurl ?? 0.05, 0.08, rnd);
      const s0 = swayAt(y), s1 = s0 + (0.25 + 0.3 * (L / P.R)) * k;
      if (L > 0.45) bark(fine, pts, pts.map((_, j) => P.trunkR * 0.15 * (1 - 0.8 * j / 4) * (1 - t * 0.5)), 4, [s0, s1], P.barkTint, {});
      // sprays along the bough: one flat over it, one hanging off each side (layered, drooping)
      const m = Math.max(2, Math.round(L / P.spacing));
      for (let j = 0; j < m; j++) {
        const f = (j + 0.6) / m;
        const root = ptAt(pts, f * 0.92);
        const dir = dirAt(pts, f);
        const s = s0 + (s1 - s0) * f;
        const sz = P.card * (0.85 + 0.3 * (1 - t)) * (0.8 + rnd() * 0.4);
        for (let q = 0; q < P.perStep; q++) {
          spray(leaves, crown, root, dir, rnd, {
            cell: P.cells[Math.floor(rnd() * P.cells.length)], w: sz * 0.95, h: sz, s0: s, s1: s + 0.06 * k,
            outward: 0.25, droop: P.sprayDroop ?? 0.25, flat: q === 0 ? 0.9 : 0.35, jitter: 0.09, nk: 0.35,
          });
        }
        if (snow && f > 0.3 && rnd() < 0.7) {
          const c = root.clone().add(V(0, 0.07, 0));
          snowPad(snow, c, sz * 0.5, 0.045 + 0.035 * (1 - t), sz * 0.2, a, s, rnd);
        }
      }
    }
    az += 2.39996;
  }
  // leader tip
  for (let q = 0; q < 3; q++) leafCard(leaves, V(0, H - 0.75, 0), V(Math.cos(q * 1.05), 0, Math.sin(q * 1.05)), UP, 0.36, 0.85, P.cells[0], UP.clone(), swayAt(H - 0.7), swayAt(H) + 0.05, col(P.top.r, P.top.g, P.top.b));
  if (snow) snowPad(snow, V(0, H - 0.5, 0), 0.22, 0.2, 0.22, 0, swayAt(H), rnd);
  return { wood, fine, leaves, ...(snow ? { flowers: snow, flowerAtlas: 'snowPillow' } : {}), leafAtlas: 'dreamLeaf', height: H };
}

// A soft cushion of settled snow along a bough: a low lumpy dome (8 x 2 rings, 24 triangles), elongated along the bough.
function snowPad(b, c, rx, ry, rz, yaw, sway, rnd) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const su = DL_SOLID.u0 + DL_SOLID.su * 0.5, sv = DL_SOLID.v0 + DL_SOLID.sv * 0.97;
  const P = (x, y, z) => V(c.x + x * cy - z * sy, c.y + y, c.z + x * sy + z * cy);
  const N = (x, y, z) => V(x * cy - z * sy, y, x * sy + z * cy).normalize();
  const w = 0.9 + 0.1 * rnd();
  const top = b.vert(P(0, ry, 0), V(0, 1, 0), su, sv, sway, col(0.9 * w, 0.92 * w, 0.95 * w));
  const mid = [], low = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU, ca = Math.cos(a), sa = Math.sin(a), l = 0.85 + 0.3 * rnd();
    mid.push(b.vert(P(ca * rx * 0.75 * l, ry * 0.6, sa * rz * 0.75 * l), N(ca * 0.6, 0.8, sa * 0.6), su, sv, sway, col(0.86 * w, 0.89 * w, 0.93 * w)));
    low.push(b.vert(P(ca * rx * l, -ry * 0.2, sa * rz * l), N(ca, 0.15, sa), su, sv, sway, col(0.78 * w, 0.82 * w, 0.88 * w)));
  }
  for (let k = 0; k < 8; k++) {
    const k1 = (k + 1) % 8;
    b.tri(top, mid[k1], mid[k]);
    b.tri(mid[k], mid[k1], low[k1]); b.tri(mid[k], low[k1], low[k]);
  }
}

// ---------------------------------------------------------------- columnar (Italian cypress)
function cypress(rnd, P = {}) {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = (P.H ?? 9.4) * (0.94 + rnd() * 0.12);
  const R = P.R ?? 0.85;
  const k = 0.42;
  const tint = col(0.55, 0.7, 0.42);
  const crown = new Crown(V(0, H * 0.5, 0), V(R, H * 0.52, R), { tint, top: col(0.62, 0.78, 0.44), under: col(0.42, 0.58, 0.4), aoMin: 0.36 });
  const swayAt = (y) => Math.pow(clamp01(y / H), 1.7) * k;
  const tr = [V(0, -0.35, 0), V(0, 0.3, 0), V(0, H * 0.5, 0), V(0, H * 0.96, 0)];
  bark(wood, tr, [0.26, 0.2, 0.12, 0.02], 8, (t, p) => swayAt(p.y), col(0.42, 0.34, 0.27), { flare: 0.4, rnd });
  // flame outline: widest a third of the way up, a soft point; lumpy tufts break the silhouette
  const prof = (t) => R * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.97)), 0.62) * (1 - 0.42 * t) + 0.04;
  const tuft = (t, a) => 1 + 0.16 * Math.sin(a * 3 + t * 17 + 1.3) * Math.sin(t * 9 + a * 2) + 0.08 * Math.sin(a * 7 + t * 31);
  const count = P.count ?? 720;
  for (let i = 0; i < count; i++) {
    const t = 0.04 + 0.95 * Math.pow((i + rnd()) / count, 0.92);
    const a = rnd() * TAU;
    const inner = rnd() < 0.22;
    const rr = prof(t) * tuft(t, a) * (inner ? 0.45 + rnd() * 0.2 : 0.8 + rnd() * 0.22);
    const y = 0.25 + t * (H - 0.4);
    const root = V(Math.cos(a) * rr * 0.75, y - 0.15, Math.sin(a) * rr * 0.75);
    const out = V(Math.cos(a), 0, Math.sin(a));
    const grow = V(out.x * 0.35, 1, out.z * 0.35).normalize();
    grow.x += (rnd() - 0.5) * 0.35; grow.z += (rnd() - 0.5) * 0.35; grow.normalize();
    const right = V(-out.z, 0, out.x).applyAxisAngle(grow, (rnd() - 0.5) * 0.9);
    const h = (0.55 + rnd() * 0.35) * (1 - 0.3 * t);
    const tip = root.clone().addScaledVector(grow, h * 0.6);
    const s = swayAt(y);
    leafCard(leaves, root, right, grow, h * 0.8, h, DL.scale, crown.normal(tip, out, 0.15), s, s + 0.04, crown.colour(tip, rnd, 0.09).multiplyScalar(inner ? 0.62 : 1));
  }
  return { wood, leaves, leafAtlas: 'dreamLeaf', height: H };
}

// ---------------------------------------------------------------- weeping willow
function willow(rnd) {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 7.4;
  const tint = col(0.62, 0.78, 0.38);
  const crown = new Crown(V(0, 4.2, 0), V(4.2, 3.6, 4.2), { tint, top: col(0.72, 0.84, 0.42), under: col(0.5, 0.64, 0.36), aoMin: 0.5 });
  const tr = curve(V(0, -0.35, 0), V((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3), 3.2, 5, 0, 0, 0.12, rnd);
  bark(wood, tr, tr.map((_, i) => 0.42 * (1 - 0.45 * i / 5)), 10, (t) => 0.1 * t, col(0.4, 0.35, 0.29), { flare: 0.6, rnd });
  const top = tr[tr.length - 1];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + rnd() * 0.5;
    const limb = curve(top.clone().add(V(0, -0.3 * rnd(), 0)), V(Math.cos(a) * 0.7, 0.85, Math.sin(a) * 0.7), 3.4 + rnd() * 0.8, 6, 0.32, 0, 0.12, rnd);
    bark(wood, limb, limb.map((_, j) => 0.13 * (1 - 0.8 * j / 6)), 6, [0.12, 0.42], col(0.42, 0.37, 0.3), {});
    // curtains: hanging strands from the arch, long pendulums (sway grows down the strand)
    for (let j = 2; j < limb.length; j++) {
      const o = limb[j];
      for (let q = 0; q < 3; q++) spray(leaves, crown, o.clone().add(V((rnd() - 0.5) * 0.6, 0, (rnd() - 0.5) * 0.6)), dirAt(limb, j / limb.length), rnd, { cell: DL.willow, w: 0.5, h: 0.9, s0: 0.4, s1: 0.7, outward: 0.3, droop: 1.4, jitter: 0.1 });
      for (let d = 0; d < 9; d++) {
        const root = o.clone().add(V((rnd() - 0.5) * 1.5, 0.1 - rnd() * 0.3, (rnd() - 0.5) * 1.5));
        const drop = 1.2 + rnd() * 3.0 * (root.y / 5);
        const ang = rnd() * Math.PI;
        const right = V(Math.cos(ang), 0, Math.sin(ang));
        const n = crown.normal(root, null);
        let y = root.y;
        const segs = 2;
        for (let q = 0; q < segs; q++) {
          const h = drop / segs;
          const r0 = V(root.x, y, root.z);
          const s0 = 0.45 + 0.5 * (q / segs), s1 = 0.45 + 0.5 * ((q + 1) / segs);
          leafCard(leaves, r0, right, V((rnd() - 0.5) * 0.12, -1, (rnd() - 0.5) * 0.12).normalize(), 0.36 + rnd() * 0.16, h * 1.08, DL.willow, n, s0 + 0.35, s1 + 0.55, crown.colour(r0, rnd, 0.1));
          y -= h;
          if (y < 0.5) break;
        }
      }
    }
  }
  return { wood, leaves, leafAtlas: 'dreamLeaf', height: H };
}

// ---------------------------------------------------------------- olive
function olive(rnd) {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = 5.0;
  const tint = col(0.62, 0.68, 0.54);
  const barkT = col(0.52, 0.5, 0.45);
  const crown = new Crown(V(0, 3.4, 0), V(2.4, 1.5, 2.4), { tint, top: col(0.7, 0.74, 0.6), under: col(0.5, 0.56, 0.48), aoMin: 0.45 });
  // gnarled, twisting twin stems
  const stems = [];
  for (const [ox, oz, lx, lz] of [[-0.18, 0.05, -0.35, 0.1], [0.24, -0.06, 0.25, -0.12]]) {
    const pts = [V(ox, -0.35, oz)];
    let p = V(ox, 0, oz);
    for (let i = 1; i <= 6; i++) {
      p = p.clone().add(V(lx * 0.45 + Math.sin(i * 1.7 + ox * 9) * 0.14, 0.5, lz * 0.45 + Math.cos(i * 1.3 + oz * 9) * 0.14));
      pts.push(p);
    }
    bark(wood, pts, pts.map((_, i) => (i === 0 ? 0.5 : 0.36) * (1 - 0.55 * i / 6)), 10, (t) => 0.15 * t * t, barkT, { flare: 0.5, lobes: 3, rnd });
    stems.push(pts);
  }
  const pads = [[-1.7, 3.2, 0.4, 1.0], [-0.9, 2.6, 0.9, 0.8], [-1.3, 2.1, -0.5, 0.7], [0.1, 3.3, -0.4, 0.9], [0.5, 4.3, -0.1, 1.2], [1.6, 3.5, 0.5, 1.0], [1.2, 2.6, -0.8, 0.8]];
  for (const [px, py, pz, pr] of pads) {
    const st = px < 0 ? stems[0] : stems[1];
    const from = st[3 + Math.floor(rnd() * 3)];
    const to = V(px, py - 0.15, pz);
    const mid = from.clone().lerp(to, 0.5).add(V(0, -0.15, 0));
    bark(wood, [from, mid, to], [0.13, 0.09, 0.05], 6, [0.12, 0.3], barkT, {});
    // clumped cloud of silver-green sprays: flat-bottomed, rounded top (the olive's pruned "cloud")
    const pad = new Crown(V(px, py, pz), V(pr * 1.05, pr * 0.55, pr * 1.05), { tint, top: crown.top, under: crown.under, aoMin: 0.5 });
    const anchors = [0.4, 0.7, 1].map((t) => ({ p: from.clone().lerp(to, t), d: to.clone().sub(from).normalize(), s: 0.15 + 0.2 * t }));
    for (let q = 0; q < 6; q++) { const a = rnd() * TAU; anchors.push({ p: to.clone().add(V(Math.cos(a) * pr * 0.5, 0.05, Math.sin(a) * pr * 0.5)), d: V(Math.cos(a), 0.4, Math.sin(a)).normalize(), s: 0.35 }); }
    fillCrown(leaves, null, pad, null, anchors, rnd, { clusters: Math.round(110 * pr * pr), card: 0.36, cells: [DL.olive], lobes: 3, clump: 2, gaps: -0.6, bottom: 0.45, outward: 0.7, jitter: 0.1, k: 0.4 });
  }
  return { wood, leaves, leafAtlas: 'dreamLeaf', height: H };
}

// ---------------------------------------------------------------- ashoka (Polyalthia longifolia pendula)
function ashoka(rnd, P = {}) {
  const wood = new GeoBuilder(), leaves = new GeoBuilder();
  const H = (P.H ?? 9.0) * (0.95 + rnd() * 0.1);
  const k = 0.5;
  const tint = col(0.42, 0.62, 0.3);
  const crown = new Crown(V(0, H * 0.52, 0), V(0.9, H * 0.5, 0.9), { tint, top: col(0.5, 0.7, 0.32), under: col(0.34, 0.5, 0.28), aoMin: 0.4 });
  const swayAt = (y) => Math.pow(clamp01(y / H), 1.5) * k;
  bark(wood, [V(0, -0.35, 0), V(0, 0.4, 0), V(0, H * 0.5, 0), V(0, H * 0.97, 0)], [0.2, 0.15, 0.09, 0.02], 8, (t, p) => swayAt(p.y), col(0.4, 0.36, 0.3), { flare: 0.4, rnd });
  const R = (t) => (t < 0.1 ? 0.15 : 0.18 + 0.78 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)), 0.7) * (1 - 0.6 * t));
  const count = P.count ?? 620;
  for (let i = 0; i < count; i++) {
    const t = 0.1 + 0.88 * Math.pow((i + rnd()) / count, 0.95);
    const a = rnd() * TAU;
    const rr = R(t) * (0.55 + 0.5 * rnd());
    const y = t * H;
    const root = V(Math.cos(a) * rr, y + 0.25, Math.sin(a) * rr);
    const out = V(Math.cos(a), 0, Math.sin(a));
    // drooping sprays: out and down at varied angles, crossed in pairs so no card is ever seen edge-on as a strip
    const grow = V(out.x * (0.35 + rnd() * 0.5), -1, out.z * (0.35 + rnd() * 0.5));
    grow.x += (rnd() - 0.5) * 0.4; grow.z += (rnd() - 0.5) * 0.4; grow.normalize();
    const h = 0.5 + rnd() * 0.25, w = 0.36 + rnd() * 0.1;
    const s = swayAt(y);
    const r0 = perp(grow).applyAxisAngle(grow, rnd() * Math.PI);
    for (let q = 0; q < 2; q++) {
      const right = r0.clone().applyAxisAngle(grow, q * (Math.PI / 2 + (rnd() - 0.5) * 0.5));
      leafCard(leaves, root, right, grow, w, h, DL.ashoka, crown.normal(root, out, 0.2), s, s + 0.12, crown.colour(root, rnd, 0.1));
    }
    // a dark inner layer stops the column reading as a screen of cards against the sky
    if (i % 3 === 0) {
      const ri = V(Math.cos(a + 1.3) * rr * 0.4, y + 0.1, Math.sin(a + 1.3) * rr * 0.4);
      leafCard(leaves, ri, perp(grow), V(0, -1, 0), w * 1.1, h * 1.1, DL.ashoka, crown.normal(ri, out, 0.1), s, s + 0.06, crown.colour(ri, rnd, 0.08).multiplyScalar(0.6));
    }
  }
  return { wood, leaves, leafAtlas: 'dreamLeaf', height: H };
}

// ---------------------------------------------------------------- shrubs and hedges
// Clipped ball / mound: a dense core (mass, the box cell, soft radial normals) under a shell of small leaf cards and a
// few untrimmed sprigs breaking the outline.
function clippedBall(rnd, { R = 0.5, sy = 0.92, tint = col(0.5, 0.66, 0.36), cell = DL.box, sprigs = DL.broad2, flowerCell = null, flowerTint = null, count = null } = {}) {
  const mass = new GeoBuilder(), leaves = new GeoBuilder(), flowers = flowerCell != null ? new GeoBuilder() : null;
  const c = V(0, R * sy * 0.95, 0);
  const crown = new Crown(c, V(R, R * sy, R), { tint, top: col(tint.r * 1.15, tint.g * 1.12, tint.b * 1.05), under: col(tint.r * 0.75, tint.g * 0.8, tint.b * 0.85), aoMin: 0.5 });
  // core: smooth sphere sampling the dense middle of the cell (opaque leaf mat), flat-ish bottom
  const g = new THREE.IcosahedronGeometry(1, 3);
  const pos = g.attributes.position;
  const [cu, cv, s, sV] = cellRect(cell);
  const base = mass.count;
  for (let i = 0; i < pos.count; i++) {
    const v = V(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
    const p = V(v.x * R * 0.9, v.y * R * sy * 0.9, v.z * R * 0.9).add(c);
    if (p.y < 0.02) p.y = 0.02 + (p.y - 0.02) * 0.15;
    const u = cu + s * 0.5, w = cv + sV * 0.5;
    mass.vert(p, crown.normal(p), u, w, 0.05 + 0.1 * clamp01(p.y / (2 * R)), crown.colour(p, rnd, 0.05).multiplyScalar(0.9));
  }
  const idx = g.index ? g.index.array : [...Array(pos.count).keys()];
  for (let i = 0; i < idx.length; i += 3) mass.tri(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
  g.dispose();
  // shell: leaf cards lying almost tangent, rooted just inside the surface
  const n = count ?? Math.round(300 * (R / 0.5) ** 2);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + 0.5) / n * 1.7;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i + rnd() * 0.5;
    const dir = V(Math.cos(th) * r, y, Math.sin(th) * r).normalize();
    const p = V(dir.x * R * 0.86, dir.y * R * sy * 0.86, dir.z * R * 0.86).add(c);
    if (p.y < 0.05) continue;
    const nn = crown.normal(p);
    let right = perp(nn).applyAxisAngle(nn, rnd() * TAU);
    const grow = nn.clone().cross(right).normalize().applyAxisAngle(right, -0.35 - rnd() * 0.3);
    right = grow.clone().cross(nn).normalize();
    const sz = R * (0.42 + rnd() * 0.18);
    const root = p.clone().addScaledVector(grow, -sz * 0.4);
    const sw = 0.08 + 0.12 * clamp01(p.y / (2 * R));
    leafCard(leaves, root, right, grow, sz, sz, cell, crown.normal(p, null), sw, sw + 0.02, crown.colour(p.clone().addScaledVector(nn, 0.05), rnd, 0.08));
  }
  // untrimmed sprigs
  for (let i = 0; i < Math.round(n * 0.12); i++) {
    const th = rnd() * TAU, u = 0.1 + rnd() * 0.9;
    const dir = V(Math.cos(th) * Math.sqrt(1 - u * u), u, Math.sin(th) * Math.sqrt(1 - u * u));
    const p = V(dir.x * R * 0.92, dir.y * R * sy * 0.92, dir.z * R * 0.92).add(c);
    spray(leaves, crown, p, dir, rnd, { cell: sprigs, w: R * 0.35, h: R * 0.42, s0: 0.15, s1: 0.32, outward: 0.9, jitter: 0.08 });
  }
  if (flowers) {
    for (let i = 0; i < Math.round(n * 0.35); i++) {
      const th = rnd() * TAU, u = -0.1 + rnd() * 1.05;
      const dir = V(Math.cos(th) * Math.sqrt(Math.max(0, 1 - u * u)), u, Math.sin(th) * Math.sqrt(Math.max(0, 1 - u * u)));
      const p = V(dir.x * R * 0.95, dir.y * R * sy * 0.95, dir.z * R * 0.95).add(c);
      if (p.y < 0.08) continue;
      const nn = crown.normal(p);
      const right = perp(nn).applyAxisAngle(nn, rnd() * TAU);
      const grow = nn.clone().cross(right).normalize().applyAxisAngle(right, -0.6);
      const sz = R * (0.36 + rnd() * 0.2);
      const fc = flowerTint ? col(flowerTint.r * (0.85 + rnd() * 0.25), flowerTint.g * (0.85 + rnd() * 0.25), flowerTint.b * (0.85 + rnd() * 0.25)) : col(1, 1, 1);
      leafCard(flowers, p.clone().addScaledVector(grow, -sz * 0.3), right, grow, sz, sz, flowerCell, nn, 0.2, 0.3, fc);
    }
  }
  return { mass, leaves, ...(flowers ? { flowers, flowerAtlas: 'dreamLeaf' } : {}), leafAtlas: 'dreamLeaf', height: R * sy * 1.9 };
}

// Loose flowering / variegated shrub: a few stems, clusters of sprays on them, flowers over the top.
function looseShrub(rnd, { R = 0.6, H = 1.2, tint = col(0.56, 0.72, 0.38), cells = [DL.broad2, DL.small], clusters = 70, card = null, flowerCell = null, flowerTint = null, flowerShare = 0.3 } = {}) {
  const wood = null, fine = new GeoBuilder(), leaves = new GeoBuilder(), flowers = flowerCell != null ? new GeoBuilder() : null;
  const crown = new Crown(V(0, H * 0.55, 0), V(R, H * 0.5, R), { tint, top: col(tint.r * 1.12, tint.g * 1.1, tint.b), under: col(tint.r * 0.78, tint.g * 0.82, tint.b * 0.9), aoMin: 0.45 });
  const ft = flowerTint || col(1, 1, 1);
  const bloom = new Crown(crown.c, crown.r, { tint: ft, aoMin: 0.62 });
  const anchors = [];
  for (let i = 0; i < 7; i++) {
    const a = rnd() * TAU;
    const pts = curve(V(Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05), V(Math.cos(a) * 0.5, 1, Math.sin(a) * 0.5), H * (0.75 + rnd() * 0.3), 4, 0.1, 0, 0.25, rnd);
    bark(fine, pts, pts.map((_, k) => 0.02 * (1 - 0.6 * k / 4)), 4, [0, 0.4], col(0.36, 0.3, 0.24), {});
    for (let q = 1; q <= 4; q++) anchors.push({ p: pts[q], d: dirAt(pts, q / 4), s: 0.1 * q });
  }
  fillCrown(leaves, flowers, crown, bloom, anchors, rnd, { clusters, card: card ?? R * 0.62, cells, lobes: 4, clump: 2.2, gaps: -0.7, bottom: 0.85, outward: 0.7, jitter: 0.12, flowerCell, flowerShare, k: 0.5 });
  return { fine, leaves, ...(flowers ? { flowers, flowerAtlas: 'dreamLeaf' } : {}), leafAtlas: 'dreamLeaf', height: H };
}

// Clipped hedge of size [L, W, H] (box centred on x/z, base at y 0): core box + leafy shell + sprigs on top.
function hedge(rnd, opts = {}) {
  const [L, Wd, Hh] = opts.size || [2, 0.5, 1];
  const mass = new GeoBuilder(), leaves = new GeoBuilder();
  const tint = col(0.48, 0.64, 0.34);
  const crown = new Crown(V(0, Hh * 0.5, 0), V(L * 0.5, Hh * 0.5, Wd * 0.5), { tint, top: col(0.56, 0.72, 0.38), under: col(0.38, 0.52, 0.32), aoMin: 0.55 });
  const box = new THREE.BoxGeometry(L - 0.08, Hh - 0.06, Wd - 0.08, Math.max(2, Math.round(L * 2)), 2, 1);
  const pos = box.attributes.position;
  const cell = DL.box;
  const [cu, cv, s, sV] = cellRect(cell);
  const base = mass.count;
  for (let i = 0; i < pos.count; i++) {
    const p = V(pos.getX(i), pos.getY(i) + Hh / 2, pos.getZ(i));
    // round the clipped edges' normals so the box shades softly
    const n = V(p.x / (L * 0.5), (p.y - Hh * 0.5) / (Hh * 0.5), p.z / (Wd * 0.5));
    n.x = Math.sign(n.x) * Math.pow(Math.abs(n.x), 4); n.y = Math.sign(n.y) * Math.pow(Math.abs(n.y), 4); n.z = Math.sign(n.z) * Math.pow(Math.abs(n.z), 4);
    if (n.lengthSq() < 1e-6) n.set(0, 1, 0);
    n.normalize();
    mass.vert(p, n, cu + s * 0.5, cv + sV * 0.5, 0.04, crown.colour(p, rnd, 0.04).multiplyScalar(0.85));
  }
  const idx = box.index.array;
  for (let i = 0; i < idx.length; i += 3) mass.tri(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
  box.dispose();
  const faces = [
    { n: V(0, 1, 0), c: V(0, Hh, 0), u: V(1, 0, 0), v: V(0, 0, 1), a: L, b: Wd },
    { n: V(0, 0, 1), c: V(0, Hh / 2, Wd / 2), u: V(1, 0, 0), v: V(0, 1, 0), a: L, b: Hh },
    { n: V(0, 0, -1), c: V(0, Hh / 2, -Wd / 2), u: V(1, 0, 0), v: V(0, 1, 0), a: L, b: Hh },
    { n: V(1, 0, 0), c: V(L / 2, Hh / 2, 0), u: V(0, 0, 1), v: V(0, 1, 0), a: Wd, b: Hh },
    { n: V(-1, 0, 0), c: V(-L / 2, Hh / 2, 0), u: V(0, 0, 1), v: V(0, 1, 0), a: Wd, b: Hh },
  ];
  for (const f of faces) {
    const count = Math.round(f.a * f.b * 80);
    for (let i = 0; i < count; i++) {
      const p = f.c.clone().addScaledVector(f.u, (rnd() - 0.5) * f.a * 0.96).addScaledVector(f.v, (rnd() - 0.5) * f.b * 0.96).addScaledVector(f.n, -0.03);
      if (p.y < 0.04) continue;
      let right = f.u.clone().applyAxisAngle(f.n, rnd() * Math.PI);
      const grow = f.n.clone().cross(right).normalize().applyAxisAngle(right, -0.3 - rnd() * 0.35);
      right = grow.clone().cross(f.n).normalize();
      const sz = 0.22 + rnd() * 0.1;
      const sw = 0.05 + 0.1 * (p.y / Hh);
      leafCard(leaves, p.clone().addScaledVector(grow, -sz * 0.4), right, grow, sz, sz, cell, crown.normal(p, f.n, 0.5), sw, sw + 0.02, crown.colour(p, rnd, 0.08));
    }
  }
  for (let i = 0; i < Math.round(L * Wd * 6 + L * 2); i++) {
    const p = V((rnd() - 0.5) * L * 0.95, Hh - 0.04, (rnd() - 0.5) * Wd * 0.9);
    spray(leaves, crown, p, UP, rnd, { cell: DL.broad2, w: 0.16, h: 0.2, s0: 0.12, s1: 0.25, outward: 0.6, jitter: 0.08 });
  }
  return { mass, leaves, leafAtlas: 'dreamLeaf', height: Hh };
}

// Bougainvillea: arching woody canes, leaves and masses of magenta bracts (bush or wall cascade).
function bougainvillea(rnd, { cascade = false } = {}) {
  const wood = new GeoBuilder(), leaves = new GeoBuilder(), flowers = new GeoBuilder();
  const H = cascade ? 3.1 : 1.8;
  const R = cascade ? 1.1 : 0.8;
  const tint = col(0.5, 0.66, 0.34);
  const crown = new Crown(V(0, H * 0.6, 0), V(R, H * 0.48, R), { tint, aoMin: 0.45 });
  // bracts take their colour from the atlas (vivid magenta), only shaded by depth: a green-tinted crown made them maroon
  const bloom = new Crown(crown.c, crown.r, { tint: col(1, 1, 1), top: col(1, 1, 1), under: col(0.86, 0.82, 0.86), aoMin: 0.6 });
  const canes = [];
  for (let i = 0; i < (cascade ? 9 : 7); i++) {
    const a = rnd() * TAU;
    const pts = curve(V(Math.cos(a) * 0.06, 0, Math.sin(a) * 0.06), V(Math.cos(a) * 0.35, 1, Math.sin(a) * 0.35), H * (0.85 + rnd() * 0.3), 5, cascade ? 0.25 : 0.18, 0, 0.3, rnd);
    bark(wood, pts, pts.map((_, k) => 0.035 * (1 - 0.7 * k / 5)), 4, [0, 0.45], col(0.4, 0.32, 0.25), {});
    canes.push(pts);
  }
  for (let i = 0; i < (cascade ? 340 : 190); i++) {
    const st = canes[i % canes.length];
    const t = 0.25 + 0.75 * Math.sqrt(rnd());
    const isF = rnd() < 0.55;
    // leaves fill the inside of the bush, bracts sit toward the outside where the sun reaches
    const spread = isF ? 0.32 : 0.22;
    const root = ptAt(st, t).add(V((rnd() - 0.5) * spread * 2, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * spread * 2));
    const sz = (isF ? 0.3 : 0.32) * (0.8 + rnd() * 0.4);
    spray(isF ? flowers : leaves, isF ? bloom : crown, root, dirAt(st, t), rnd, { cell: isF ? DL.bract : DL.broad, w: sz, h: sz, s0: 0.4 * t, s1: 0.4 * t + 0.1, outward: isF ? 0.75 : 0.5, droop: cascade ? 0.5 : 0.1, jitter: 0.08 });
  }
  return { wood, leaves, flowers, flowerAtlas: 'dreamLeaf', leafAtlas: 'dreamLeaf', height: H };
}

// ---------------------------------------------------------------- species table
const BARK = {
  brown: col(0.36, 0.3, 0.25), grey: col(0.46, 0.44, 0.4), birch: col(0.95, 0.94, 0.9), cherry: col(0.32, 0.22, 0.2),
  pine: col(0.5, 0.33, 0.24), dark: col(0.28, 0.25, 0.22),
};

const DREAM = {
  // broad plane / oak shade tree: wide dome, mid-green, dense
  tree_shade: (rnd) => broadleafTree(rnd, {
    H: 7.6, trunkH: 0.34, trunkR: 0.24, limbs: 5, limbLen: 0.3, spread: 0.8, depth: 2, droop: 0.4, rise: 0.3,
    crownY: 0.64, crownR: 3.2, crownRy: 0.34, clusters: 1100, card: 0.62, scatter: 0.55, cells: [DL.broad, DL.broad, DL.broad2],
    tint: col(0.5, 0.68, 0.34), top: col(0.66, 0.78, 0.36), under: col(0.36, 0.5, 0.32), barkTint: BARK.grey,
  }),
  // neem: an umbrella of fine pinnate foliage on a forked trunk
  neem: (rnd) => broadleafTree(rnd, {
    H: 9.5, trunkH: 0.3, trunkR: 0.26, limbs: 5, limbLen: 0.28, spread: 0.85, depth: 2, droop: 0.35, rise: 0.22,
    crownY: 0.68, crownR: 3.6, crownRy: 0.3, clusters: 1150, card: 0.64, scatter: 0.6, cells: [DL.broad2, DL.small],
    tint: col(0.52, 0.7, 0.34), top: col(0.68, 0.8, 0.38), under: col(0.36, 0.52, 0.32), barkTint: BARK.dark, flat: 0.3,
  }),
  // mango: dense, dark, glossy dome
  mango: (rnd) => broadleafTree(rnd, {
    H: 7.5, trunkH: 0.24, trunkR: 0.27, limbs: 5, limbLen: 0.3, spread: 0.85, depth: 2, droop: 0.3, rise: 0.4,
    crownY: 0.6, crownR: 3.0, crownRy: 0.4, clusters: 1000, card: 0.68, scatter: 0.55, cells: [DL.bigleaf, DL.broad],
    tint: col(0.38, 0.56, 0.3), top: col(0.52, 0.66, 0.32), under: col(0.28, 0.42, 0.26), barkTint: BARK.dark, aoMin: 0.36,
  }),
  // kadamba: straight grey bole, near-level tiers, broad rounded crown of big leaves and golden flower balls
  dream_kadamba: (rnd) => broadleafTree(rnd, {
    H: 9.0, trunkH: 0.4, trunkR: 0.3, limbs: 7, limbLen: 0.3, spread: 1.15, depth: 2, droop: 0.2, rise: 0.15, limbRise: 0.45, limbLow: 0.85,
    crownY: 0.66, crownR: 3.6, crownRy: 0.36, clusters: 1450, card: 0.8, scatter: 0.55, cells: [DL.bigleaf, DL.bigleaf, DL.broad],
    tint: col(0.44, 0.62, 0.32), top: col(0.58, 0.72, 0.34), under: col(0.32, 0.46, 0.28), barkTint: BARK.grey, flare: 0.7,
    flowerCell: DL.kadamba, flowerShare: 0.14, flowerCard: 0.8,
  }),
  // cherry: low, wide, airy, almost all blossom
  sakura_blossom: (rnd) => broadleafTree(rnd, {
    H: 6.6, trunkH: 0.3, trunkR: 0.22, limbs: 6, limbLen: 0.32, spread: 1.0, depth: 2, droop: 0.45, rise: 0.25, limbRise: 0.6,
    crownY: 0.68, crownR: 3.0, crownRy: 0.3, clusters: 950, card: 0.62, scatter: 0.5, cells: [DL.small],
    tint: col(0.56, 0.7, 0.4), barkTint: BARK.cherry, bands: 0.12, flowerCell: DL.blossom, flowerShare: 0.82, jitter: 0.07,
  }),
  // silver birch: slender white stem, ascending then weeping twigs, small airy leaves
  silver_birch: (rnd) => broadleafTree(rnd, {
    H: 6.6, trunkH: 0.4, trunkR: 0.15, limbs: 6, limbLen: 0.3, spread: 0.55, depth: 2, droop: 0.9, rise: 0.2, limbRise: 1.2,
    crownY: 0.64, crownR: 1.9, crownRy: 0.4, clusters: 850, card: 0.5, scatter: 0.35, cells: [DL.small], leafDroop: 0.55,
    tint: col(0.66, 0.8, 0.38), top: col(0.78, 0.86, 0.4), under: col(0.5, 0.64, 0.34), barkTint: BARK.birch, bands: 0.22, flare: 0.3, outward: 0.45,
  }),
  // Japanese maple in autumn: layered, spreading, crimson to gold
  japanese_maple: (rnd) => broadleafTree(rnd, {
    H: 6.2, trunkH: 0.26, trunkR: 0.16, limbs: 5, limbLen: 0.33, spread: 1.0, depth: 2, droop: 0.35, rise: 0.25, limbRise: 0.7,
    crownY: 0.64, crownR: 2.6, crownRy: 0.34, clusters: 850, card: 0.58, scatter: 0.45, cells: [DL.maple], flat: 0.35,
    tint: col(1.0, 0.62, 0.5), top: col(1.0, 0.8, 0.52), under: col(0.8, 0.4, 0.36), barkTint: BARK.dark, jitter: 0.16,
  }),
  // fir / spruce: dark, layered drooping boughs
  alpine_fir: (rnd) => conifer(rnd, {
    H: 7.8, R: 2.0, trunkR: 0.3, whorl: 0.42, boughs: 6, droop: 0.38, tipCurl: 0.12, spacing: 0.3, perStep: 3, card: 0.74,
    cells: [DL.needle], tint: col(0.42, 0.56, 0.42), top: col(0.5, 0.64, 0.44), under: col(0.3, 0.42, 0.36), barkTint: BARK.brown,
  }),
  snowy_alpine_fir: (rnd) => conifer(rnd, {
    H: 8.5, R: 2.2, trunkR: 0.34, whorl: 0.44, boughs: 6, droop: 0.42, tipCurl: 0.1, spacing: 0.3, perStep: 3, card: 0.74,
    cells: [DL.needle], tint: col(0.4, 0.54, 0.44), top: col(0.48, 0.62, 0.48), under: col(0.28, 0.4, 0.36), barkTint: BARK.brown, snow: true,
  }),
  // araucaria (hero garden): open level tiers of rope-like branchlets
  araucaria: (rnd) => conifer(rnd, {
    H: 8.2, R: 1.9, trunkR: 0.17, whorl: 0.62, boughs: 5, droop: 0.05, tipCurl: 0.2, rise: 0.05, spacing: 0.32, perStep: 2, card: 0.5, shape: 0.8, clear: 1.2,
    cells: [DL.needle, DL.scale], tint: col(0.42, 0.6, 0.38), top: col(0.52, 0.68, 0.4), under: col(0.32, 0.46, 0.32), barkTint: BARK.brown, sprayDroop: 0.05, stiff: 0.5,
  }),
  // Cedrus deodara (stadium rim): broad cone of level tiers whose tips droop, glaucous blue-green, nodding leader
  dream_deodar: (rnd) => conifer(rnd, {
    H: 15.0, R: 4.6, trunkR: 0.42, whorl: 0.95, boughs: 7, droop: 0.19, tipCurl: 0, rise: 0.08, spacing: 0.5, perStep: 3, card: 1.05, shape: 0.92, clear: 1.9,
    cells: [DL.needle], tint: col(0.42, 0.54, 0.5), top: col(0.52, 0.64, 0.56), under: col(0.28, 0.38, 0.36), barkTint: BARK.dark, sprayDroop: 0.4, stiff: 0.45,
  }),
  // English oak (stadium rim): short massive bole forking low into crooked limbs, a broad lumpy dome
  dream_oak: (rnd) => broadleafTree(rnd, {
    H: 11.5, trunkH: 0.26, trunkR: 0.46, limbs: 6, limbLen: 0.34, spread: 1.0, depth: 2, droop: 0.35, rise: 0.3, limbRise: 0.55,
    crownY: 0.62, crownR: 5.0, crownRy: 0.38, clusters: 1500, card: 1.05, scatter: 0.6, cells: [DL.broad, DL.broad2, DL.broad],
    tint: col(0.46, 0.62, 0.32), top: col(0.62, 0.74, 0.34), under: col(0.32, 0.46, 0.28), barkTint: BARK.grey, flare: 0.6, aoMin: 0.34,
  }),
  // potted citrus (café): a clear stem, a small dense rounded head of glossy leaves
  potted_lemon: (rnd) => broadleafTree(rnd, {
    H: 1.55, trunkH: 0.4, trunkR: 0.035, limbs: 4, limbLen: 0.28, spread: 0.9, depth: 1, droop: 0.2, rise: 0.35, limbRise: 0.9,
    crownY: 0.68, crownR: 0.5, crownRy: 0.3, clusters: 170, card: 0.24, scatter: 0.5, cells: [DL.bigleaf, DL.broad],
    tint: col(0.36, 0.56, 0.26), top: col(0.48, 0.66, 0.3), under: col(0.26, 0.4, 0.22), barkTint: BARK.dark, flare: 0.1, aoMin: 0.4, stiff: 0.5,
  }),
  // potted olive (café): a slim stem, a light silver-green head
  potted_olive: (rnd) => broadleafTree(rnd, {
    H: 1.95, trunkH: 0.46, trunkR: 0.05, limbs: 3, limbLen: 0.32, spread: 1.0, depth: 1, droop: 0.25, rise: 0.3, limbRise: 0.8,
    crownY: 0.7, crownR: 0.62, crownRy: 0.26, clusters: 210, card: 0.28, scatter: 0.5, cells: [DL.olive],
    tint: col(0.62, 0.68, 0.54), top: col(0.72, 0.76, 0.6), under: col(0.48, 0.54, 0.46), barkTint: BARK.grey, flare: 0.1, aoMin: 0.45, stiff: 0.5,
  }),
  italian_cypress: (rnd) => cypress(rnd),
  weeping_willow: (rnd) => willow(rnd),
  cloud_olive: (rnd) => olive(rnd),
  ashoka: (rnd) => ashoka(rnd),
  dream_ashoka: (rnd) => ashoka(rnd, { H: 6.8, count: 520 }),
  shrub_round: (rnd, o = {}) => clippedBall(rnd, { R: o.radius || 0.5 }),
  dream_box_ball: (rnd, o = {}) => clippedBall(rnd, { R: o.radius || 0.45 }),
  variegated_bush: (rnd) => looseShrub(rnd, { R: 0.75, H: 1.9, tint: col(0.7, 0.8, 0.5), cells: [DL.broad2, DL.small, DL.broad], clusters: 170, flowerCell: DL.floret, flowerTint: col(1, 1, 0.95), flowerShare: 0.14 }),
  shrub_flowering: (rnd, o = {}) => looseShrub(rnd, { R: 0.6, H: 1.0, cells: [DL.broad2], clusters: 130, flowerCell: DL.floret, flowerTint: [col(1, 0.75, 0.3), col(1, 0.95, 0.4), col(0.95, 0.4, 0.45), col(1, 0.6, 0.75), col(1, 1, 1), col(0.7, 0.6, 1)][(o.flower ?? 1) % 6], flowerShare: 0.4 }),
  bougainvillea: (rnd) => bougainvillea(rnd),
  bougainvillea_cascade: (rnd) => bougainvillea(rnd, { cascade: true }),
  hedge: (rnd, o) => hedge(rnd, o),
};

// litter radius (m) and tint under each planted tree
const LEAFLITTER = col(1, 1, 1), NEEDLES = col(0.9, 0.78, 0.66), PETALS = col(1.05, 0.9, 0.9), REDS = col(1.1, 0.8, 0.72);
const LITTER = {
  tree_shade: [2.3, LEAFLITTER], neem: [2.4, LEAFLITTER], mango: [2.2, LEAFLITTER], dream_kadamba: [2.5, LEAFLITTER],
  sakura_blossom: [2.1, PETALS], silver_birch: [1.4, LEAFLITTER], japanese_maple: [2.0, REDS], weeping_willow: [2.2, LEAFLITTER],
  cloud_olive: [1.8, LEAFLITTER], ashoka: [0.9, LEAFLITTER], dream_ashoka: [0.9, LEAFLITTER], dream_oak: [3.4, LEAFLITTER],
  alpine_fir: [1.5, NEEDLES], snowy_alpine_fir: [1.6, NEEDLES], araucaria: [1.1, NEEDLES], dream_deodar: [3.0, NEEDLES],
  italian_cypress: [0.85, NEEDLES],
};

// A shallow disc of litter (DL.litter, treated as solid by the shader: no flutter, no translucency) centred on the
// trunk: its rim dips 6 cm below the soil so it meets uneven ground without a floating edge.
function groundLitter(b, R, y, tint, rnd) {
  const [u0, v0, du, dv] = cellRect(DL.litter), cu = u0 + du * 0.5, cv = v0 + dv * 0.5;
  const segs = 12, a0 = rnd() * TAU, up = V(0, 1, 0);
  const tone = (k) => col(tint.r * k, tint.g * k, tint.b * k);
  const c = b.vert(V(0, y + 0.03, 0), up, cu, cv, 0, tone(0.55));
  const ring = (rr, yy, k) => {
    const out = [];
    for (let i = 0; i < segs; i++) {
      const a = a0 + (i / segs) * TAU, w = 1 + (rnd() - 0.5) * 0.24;
      out.push(b.vert(V(Math.cos(a) * R * rr * w, yy, Math.sin(a) * R * rr * w), up, cu + Math.cos(a - a0) * du * 0.47 * rr, cv + Math.sin(a - a0) * dv * 0.47 * rr, 0, tone(k * (0.92 + rnd() * 0.16))));
    }
    return out;
  };
  const r1 = ring(0.55, y + 0.02, 0.75), r2 = ring(1, y - 0.06, 0.95);
  for (let i = 0; i < segs; i++) {
    const j = (i + 1) % segs;
    b.tri(c, r1[j], r1[i]);
    b.tri(r1[i], r1[j], r2[j]); b.tri(r1[i], r2[j], r2[i]);
  }
}

/** True when Dream has its own build of this species. */
export const hasDreamSpecies = (name) => Object.prototype.hasOwnProperty.call(DREAM, name);

// One geometry per plant: wood, cores and snow (solid atlas cell) first, then the cards. Returns the merged geometry
// and the vertex index where the cards start.
function combine(geos) {
  const list = geos.filter(Boolean);
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), sw = new Float32Array(nv), cl = new Float32Array(nv * 3);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    const a = g.attributes, c = a.position.count;
    pos.set(a.position.array, vo * 3); nor.set(a.normal.array, vo * 3); uv.set(a.uv.array, vo * 2); sw.set(a.aSway.array, vo);
    if (a.color) cl.set(a.color.array, vo * 3); else cl.fill(1, vo * 3, (vo + c) * 3);
    const gi = g.index.array;
    for (let k = 0; k < gi.length; k++) idx[io + k] = gi[k] + vo;
    vo += c; io += gi.length;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  out.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// A reduced copy for distance: all wood / solid parts kept, a deterministic share of the cards kept and grown about
// their own centres so the thinner crown keeps its coverage and silhouette.
function thinCards(geo, coreEnd, cardStart, keep, boost, keepFine) {
  const a = geo.attributes, idx = geo.index.array;
  const nCards = (a.position.count - cardStart) / 4;
  const solidEnd = keepFine ? cardStart : coreEnd;
  let solidTris = 0;
  while (solidTris < idx.length && idx[solidTris] < solidEnd && idx[solidTris + 1] < solidEnd && idx[solidTris + 2] < solidEnd) solidTris += 3;
  const kept = [];
  for (let q = 0; q < nCards; q++) if (((Math.imul(q + 1, 2654435761) >>> 0) / 4294967296) < keep) kept.push(q);
  // vertices: the solid part as is, then the kept cards packed after it (fine wood dropped when not kept)
  const base = solidEnd;
  const nv = base + kept.length * 4;
  const pick = (attr, n) => {
    const src = attr.array, dst = new Float32Array(nv * n);
    dst.set(src.subarray(0, base * n), 0);
    kept.forEach((q, j) => dst.set(src.subarray((cardStart + q * 4) * n, (cardStart + q * 4 + 4) * n), (base + j * 4) * n));
    return dst;
  };
  const pos = pick(a.position, 3);
  for (let j = 0; j < kept.length; j++) {
    const o = (base + j * 4) * 3;
    for (let c = 0; c < 3; c++) {
      const m = (pos[o + c] + pos[o + 3 + c] + pos[o + 6 + c] + pos[o + 9 + c]) * 0.25;
      for (let v = 0; v < 4; v++) pos[o + v * 3 + c] = m + (pos[o + v * 3 + c] - m) * boost;
    }
  }
  const outIdx = nv > 65535 ? new Uint32Array(solidTris + kept.length * 6) : new Uint16Array(solidTris + kept.length * 6);
  outIdx.set(idx.subarray(0, solidTris), 0);
  kept.forEach((q, j) => { const b = base + j * 4, o = solidTris + j * 6; outIdx[o] = b; outIdx[o + 1] = b + 1; outIdx[o + 2] = b + 2; outIdx[o + 3] = b; outIdx[o + 4] = b + 2; outIdx[o + 5] = b + 3; });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(pick(a.normal, 3), 3));
  out.setAttribute('uv', new THREE.BufferAttribute(pick(a.uv, 2), 2));
  out.setAttribute('aSway', new THREE.BufferAttribute(pick(a.aSway, 1), 1));
  out.setAttribute('color', new THREE.BufferAttribute(pick(a.color, 3), 3));
  out.setIndex(new THREE.BufferAttribute(outIdx, 1));
  out.computeBoundingSphere();
  return out;
}

/**
 * Same contract as plant-builders.js buildSpecies(), except that the whole plant is ONE part ('leaves', drawn with the
 * Dream leaf material) and it brings its own distance levels: { parts: { leaves }, lods: [g1, g2], camSpec } where
 * camSpec holds the separate wood / foliage geometries for forest.js speciesCameraInfo (CPU only, never uploaded).
 */
export function buildDreamSpecies(name, seed, opts = {}) {
  const rnd = mulberry32((seed >>> 0) ^ 0x5eed1e);
  const out = DREAM[name](rnd, opts);
  // ground under a planted tree (opts.ground = the height of the soil in the plant's own space): fallen leaves or
  // needles, darkest at the trunk where the crown shades it most
  const lit = LITTER[name];
  if (opts.ground != null && lit) { out.ground = new GeoBuilder(); groundLitter(out.ground, lit[0], opts.ground, lit[1], mulberry32((seed >>> 0) ^ 0x1177e)); }
  const g = {};
  for (const key of ['wood', 'fine', 'mass', 'flowers', 'leaves', 'ground']) if (out[key]) g[key] = out[key].build();
  const camSpec = { height: out.height, parts: { wood: g.wood?.clone() || null, leaves: g.leaves?.clone() || null } };
  const snow = out.flowerAtlas === 'snowPillow';
  const core = [g.ground, g.wood, g.mass, snow ? g.flowers : null].filter(Boolean);
  const coreEnd = core.reduce((n, x) => n + x.attributes.position.count, 0);
  const cardStart = coreEnd + (g.fine ? g.fine.attributes.position.count : 0);
  const geo = combine([...core, g.fine, snow ? null : g.flowers, g.leaves]);
  // one distance level (forest.js: from 55 m, Ultra farther): two instanced draws per species at most, never three
  const lods = cardStart < geo.attributes.position.count ? [thinCards(geo, coreEnd, cardStart, 0.42, 1.45, false), null] : [null, null];
  return { leafAtlas: 'dreamLeaf', height: out.height, parts: { leaves: geo }, lods, camSpec, dream: true };
}

// ---------------------------------------------------------------- climbers on built structures
// Plan (x, y, z-up) to scene (x, z, -y).
const T3 = (x, y, z) => V(x, z, -y);

/**
 * Wisteria over a pergola roof, built in scene space (one geometry, the Dream leaf material; forest.js bakes it into
 * the city's static Dream foliage batch, so it adds no draw). P (plan units): { x0, x1, y0, y1, z } the roof's leaf
 * bed (rafter tops), `posts` [[x, y]] where an old stem climbs, `gaps` rafter-gap y values, `seed`.
 *   - a layered mat of pinnate climber sprays lying over the rafters (two to three layers, thinner in some bays so the
 *     sun falls through in pools), the upper layer lit and fresh, the lower dark;
 *   - shoots that spill over both stringers and hang in loose curtains;
 *   - racemes hanging through the rafter gaps (pendulum wind weights: still at the stalk, swinging at the tip),
 *     lilac and white bays;
 *   - leafy growth climbing each stem.
 */
export function buildPergolaVine(P) {
  const rnd = mulberry32((P.seed >>> 0) ^ 0x71a5e);
  const b = new GeoBuilder(), fl = new GeoBuilder();
  const { x0, x1, y0, y1, z } = P;
  const xm = (x0 + x1) / 2, hw = (x1 - x0) / 2;
  const green = col(0.44, 0.6, 0.3), fresh = col(0.6, 0.74, 0.34), dark = col(0.24, 0.36, 0.2);
  const shade = (t, j = 0.1) => {   // t: 0 lower layer .. 1 top
    const c = t > 0.5 ? green.clone().lerp(fresh, (t - 0.5) * 2) : dark.clone().lerp(green, t * 2);
    const v = 1 + (rnd() - 0.5) * 2 * j, h = (rnd() - 0.5) * j;
    return col(c.r * v * (1 + h), c.g * v, c.b * v * (1 - h));
  };
  const cover = (x, y) => 0.55 + 0.45 * Math.sin(y * 0.43 + x * 1.7) * Math.cos(y * 0.11 + x * 0.6) + (rnd() - 0.5) * 0.3;
  // 1. the leaf mat over the rafters
  const step = 0.3;
  for (let y = y0; y <= y1; y += step) {
    for (let x = x0; x <= x1; x += step) {
      const c = cover(x, y);
      const layers = c < 0.25 ? 1 : c < 0.6 ? 2 : 3;
      for (let L = 0; L < layers; L++) {
        const t = layers === 1 ? 0.6 : L / (layers - 1);
        const px = x + (rnd() - 0.5) * step * 1.3, py = y + (rnd() - 0.5) * step * 1.3;
        const pz = z + 0.02 + t * 0.26 + (rnd() - 0.5) * 0.08;
        const a = rnd() * TAU;
        const tilt = 0.15 + rnd() * 0.75 + (t > 0.9 && rnd() < 0.3 ? 0.6 : 0);   // a few shoots stand up out of the mat
        const grow = T3(Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)).normalize();
        const right = T3(-Math.sin(a), Math.cos(a), (rnd() - 0.5) * 0.5).normalize();
        const root = T3(px, py, pz).addScaledVector(grow, -0.18);
        const sz = 0.46 + rnd() * 0.22;
        // shading normal: mostly the roof's up, then the card's own, so the mat lights as a soft slab
        const cn = right.clone().cross(grow).normalize();
        if (cn.y < 0) cn.negate();
        const n = V(0, 1, 0).multiplyScalar(0.7).addScaledVector(cn, 0.3).normalize();
        leafCard(b, root, right, grow, sz, sz, rnd() < 0.8 ? DL.vine : DL.small, n, 0.05, 0.12, shade(t));
      }
    }
  }
  // 2. curtains spilling over the stringers on both sides
  for (const side of [-1, 1]) {
    for (let y = y0 + 0.2; y <= y1 - 0.2; y += 0.42 + rnd() * 0.3) {
      if (cover(side > 0 ? x1 : x0, y) < 0.3 && rnd() < 0.6) continue;
      const len = 0.3 + rnd() * rnd() * 1.1;
      const px = (side > 0 ? x1 : x0) + side * (0.05 + rnd() * 0.12), py = y + (rnd() - 0.5) * 0.3;
      let top = T3(px, py, z + 0.12);
      const segs = Math.max(1, Math.round(len / 0.32));
      for (let i = 0; i < segs; i++) {
        const out = T3(side * (0.25 + rnd() * 0.3), (rnd() - 0.5) * 0.4, -1).normalize();
        const right = T3(0, 1, 0).applyAxisAngle(out, (rnd() - 0.5) * 0.8);
        const sz = 0.36 + rnd() * 0.16;
        const s0 = 0.08 + 0.12 * i, s1 = s0 + 0.12;
        const n = T3(side * 0.8, 0, 0.6).normalize();
        leafCard(b, top, right, out, sz * 0.9, sz, DL.vine, n, s0, s1, shade(0.35 + 0.3 * rnd()));
        top = top.clone().addScaledVector(out, sz * 0.75);
      }
    }
  }
  // 3. racemes through the rafter gaps (two crossed cards each)
  for (const gy of P.gaps || []) {
    const bay = Math.floor((gy - y0) / 6) % 2;
    const n = 3 + Math.floor(rnd() * 4);
    for (let q = 0; q < n; q++) {
      const px = x0 + 0.25 + rnd() * (x1 - x0 - 0.5), py = gy + (rnd() - 0.5) * 0.18;
      if (cover(px, py) < 0.2) continue;
      const h = 0.26 + rnd() * 0.3, w = h * (0.5 + rnd() * 0.1);
      const lean = T3((rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25, -1).normalize();
      const root = T3(px, py, z + 0.03);
      const lilac = bay ? col(0.8, 0.66, 1.0) : col(1.0, 0.98, 1.0);
      const c = col(lilac.r * (0.92 + rnd() * 0.12), lilac.g * (0.92 + rnd() * 0.12), lilac.b * (0.94 + rnd() * 0.08));
      const a = rnd() * Math.PI;
      for (let k = 0; k < 2; k++) {
        const right = T3(Math.cos(a + k * Math.PI / 2), Math.sin(a + k * Math.PI / 2), 0).normalize();
        const nn = right.clone().cross(lean).normalize().multiplyScalar(0.5).add(V(0, 0.6, 0)).normalize();
        leafCard(fl, root, right, lean, w, h, DL.wisteria, nn, 0.08, 0.55 + h * 0.6, c);
      }
    }
  }
  // 4. leafy growth up each old stem
  for (const [px, py] of P.posts || []) {
    for (let i = 0; i < 7; i++) {
      const t = (i + rnd() * 0.6) / 7, a = rnd() * TAU;
      const root = T3(px + Math.cos(a) * 0.2, py + Math.sin(a) * 0.2, P.zBase + 0.3 + t * (z - P.zBase - 0.3));
      const grow = T3(Math.cos(a) * 0.8, Math.sin(a) * 0.8, 0.5 - rnd()).normalize();
      const right = perp(grow);
      leafCard(b, root, right, grow, 0.34 + rnd() * 0.12, 0.36 + rnd() * 0.12, DL.vine, T3(Math.cos(a), Math.sin(a), 0.4).normalize(), 0.02, 0.1, shade(0.4 + 0.4 * rnd()));
    }
  }
  return combine([b.build(), fl.build()]);
}
