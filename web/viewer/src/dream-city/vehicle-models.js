// Dream Lake City — procedural models of the Lakeside Dutch Bicycle and the Electric Garden Cart.
//
// Each model is ONE indexed geometry (rest pose, model space: forward -Z, right +X, up +Y, origin on the ground)
// whose vertices are rigidly bound to a handful of bones, so a ridden vehicle (steering, spinning wheels, cranks,
// suspension) is a single skinned draw and a parked one a single static draw of the very same buffers. Surface
// character lives in compact per-vertex attributes: colour, roughness/metalness (the engine's aVlcRM patch) and a lamp
// mask (aDlcLamp: head, tail) for the emissive lenses. Vertices and indices are ordered paint | accent | body | garland,
// so a repaint rewrites one span of the colour buffer and the unlockable marigold garland is a draw-range switch.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const DEG = Math.PI / 180;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// roughness / metalness presets
const M = {
  paint: [0.26, 0.1], chrome: [0.16, 0.95], steel: [0.36, 0.8], rubber: [0.9, 0], cream: [0.78, 0], leather: [0.55, 0],
  wicker: [0.8, 0], wood: [0.42, 0], plastic: [0.6, 0.03], cloth: [0.84, 0], petal: [0.72, 0], lens: [0.14, 0], brass: [0.3, 0.9],
};

class Parts {
  constructor() {
    this.lists = { paint: [], accent: [], body: [], garland: [], glass: [] };
  }

  // o: { at, rot (Euler XYZ), scale, m (Matrix4, overrides at/rot/scale), c, mat, bone, lamp (1 head | 2 tail), list }
  add(geo, o = {}) {
    // smooth parts keep their shared vertices; an indexed part without normals is faceted on purpose (flat normals)
    let g = geo.index && !geo.attributes.normal ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (o.m) _m.copy(o.m);
    else {
      const at = o.at || [0, 0, 0], rot = o.rot || [0, 0, 0];
      const sc = o.scale === undefined ? [1, 1, 1] : (typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale);
      _m.compose(_p.set(at[0], at[1], at[2]), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'XYZ')), _s.set(sc[0], sc[1], sc[2]));
    }
    g.applyMatrix4(_m);
    this.lists[o.list || 'body'].push({ g, c: new THREE.Color(o.c || '#888888'), mat: o.mat || M.plastic, bone: o.bone || 0, lamp: o.lamp || 0 });
    return this;
  }

  build(order = ['paint', 'accent', 'body', 'garland']) {
    const parts = order.flatMap((k) => this.lists[k]);
    let n = 0, ni = 0;
    for (const p of parts) { n += p.g.attributes.position.count; ni += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
    // 33 bytes a vertex: float positions, byte normals / colours / material / skinning (rigid binding: weight 1 or 0)
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 3);
    const rm = new Uint8Array(n * 4), lamp = new Uint8Array(n * 2), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
    const idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const spans = {};
    let o = 0, oi = 0;
    for (const k of order) {
      const start = o, istart = oi;
      for (const p of this.lists[k]) {
        const pc = p.g.attributes.position.count;
        pos.set(p.g.attributes.position.array.subarray(0, pc * 3), o * 3);
        const pn = p.g.attributes.normal.array;
        const r = Math.round(p.c.r * 255), gg = Math.round(p.c.g * 255), b = Math.round(p.c.b * 255);
        const ro = Math.round(p.mat[0] * 255), me = Math.round(p.mat[1] * 255);
        for (let i = 0; i < pc; i++) {
          const v = o + i, x = pn[i * 3], y = pn[i * 3 + 1], z = pn[i * 3 + 2], l = Math.hypot(x, y, z), q = l > 1e-8 ? 127 / l : 0;
          nor[v * 4] = Math.round(x * q); nor[v * 4 + 1] = Math.round(y * q); nor[v * 4 + 2] = Math.round(z * q);
          col[v * 3] = r; col[v * 3 + 1] = gg; col[v * 3 + 2] = b;
          rm[v * 4] = ro; rm[v * 4 + 1] = me; rm[v * 4 + 2] = 64; rm[v * 4 + 3] = 128;
          lamp[v * 2] = p.lamp === 1 ? 255 : 0; lamp[v * 2 + 1] = p.lamp === 2 ? 255 : 0;
          si[v * 4] = p.bone; sw[v * 4] = 255;
        }
        if (p.g.index) { const src = p.g.index.array; for (let i = 0; i < src.length; i++) idx[oi + i] = src[i] + o; oi += src.length; }
        else { for (let i = 0; i < pc; i++) idx[oi + i] = o + i; oi += pc; }
        o += pc;
        p.g.dispose();
      }
      spans[k] = { start, count: o - start, istart, icount: oi - istart };
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    geo.setAttribute('aVlcRM', new THREE.BufferAttribute(rm, 4, true));
    geo.setAttribute('aDlcLamp', new THREE.BufferAttribute(lamp, 2, true));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return { geo, spans, tris: ni / 3 };
  }
}

// ---- small geometry makers ----------------------------------------------------------------------------------------
// small or thin parts stay plain boxes: rounding there costs triangles nobody sees
const box = (w, h, d, r = 0, seg = 1) => (r > 0 && Math.max(w, h, d) >= 0.13 && Math.min(w, h, d) >= 0.032
  ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d));
const ball = (r, ws = 10, hs = 7) => new THREE.SphereGeometry(r, ws, hs);

function tube(points, r, radial = 8, perSpan = 6, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])), closed, 'centripetal');
  return new THREE.TubeGeometry(curve, Math.max(2, (points.length - (closed ? 0 : 1)) * perSpan), r, radial, closed);
}

// straight rod between two points (r0 at a, r1 at b)
function rod(a, b, r0, r1 = r0, radial = 8, capped = true) {
  _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
  const len = _a.distanceTo(_b);
  const g = new THREE.CylinderGeometry(r1, r0, len, radial, 1, !capped);
  _q.setFromUnitVectors(UP, _p.subVectors(_b, _a).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(_a.clone().add(_b).multiplyScalar(0.5), _q, _s.set(1, 1, 1)));
  return g;
}

// extrude a side profile [[z, y], ...] across x0..x1 (bevelled edges)
function extrudeX(profile, x0, x1, bevel = 0.02, bevelSeg = 2) {
  const sh = new THREE.Shape();
  profile.forEach(([z, y], i) => (i ? sh.lineTo(-z, y) : sh.moveTo(-z, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: x1 - x0 - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: bevelSeg, curveSegments: 4 });
  g.rotateY(Math.PI / 2);                    // shape x -> -z, extrusion -> +x
  g.translate(x0 + bevel, 0, 0);
  return g;
}

function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

// a curved band following a wheel (mudguards, fender arches): centre (cy, cz), angle phi from the top towards the
// front (-Z), half width hw, crowned across, with a little thickness (outer and inner skins)
function arcBand(cy, cz, r, hw, phi0, phi1, seg = 18, crown = 0.012, thick = 0.006, cx = 0) {
  const pos = [], idx = [];
  const cross = [[-1, 0], [-0.55, 0.75], [0, 1], [0.55, 0.75], [1, 0]];
  for (const [skin, sign] of [[0, 1], [thick, -1]]) {
    const base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = phi0 + (phi1 - phi0) * (i / seg);
      for (const [u, k] of cross) {
        const rr = r + crown * k - skin;
        pos.push(cx + u * hw, cy + rr * Math.cos(a), cz - rr * Math.sin(a));
      }
    }
    const w = cross.length;
    for (let i = 0; i < seg; i++) {
      for (let j = 0; j < w - 1; j++) {
        const a = base + i * w + j, b = a + 1, c = a + w, d = c + 1;
        if (sign > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function flipped(g) {
  const out = g.index ? g.toNonIndexed() : g.clone();
  const p = out.attributes.position.array, n = out.attributes.normal.array;
  for (let i = 0; i < p.length; i += 9) {
    for (const arr of [p, n]) {
      for (let k = 0; k < 3; k++) { const t = arr[i + 3 + k]; arr[i + 3 + k] = arr[i + 6 + k]; arr[i + 6 + k] = t; }
    }
  }
  for (let i = 0; i < n.length; i++) n[i] = -n[i];
  if (g.index) g.dispose();
  return out;
}

// a woven basket (open top) centred at `at` (bottom centre), oval in z
function addBasket(P, at, rTop, rBot, h, zSquash, o, { stakes = 14, bands = 4 } = {}) {
  const c1 = '#b98a4e', c2 = '#9a6c38', c3 = '#c99a5c';
  const sc = [1, 1, zSquash];
  const mk = (list) => ({ ...o, list: o.list || list });
  const wall = () => new THREE.CylinderGeometry(rTop, rBot, h, 16, 2, true);
  P.add(wall(), { ...mk(), at: [at[0], at[1] + h / 2, at[2]], scale: sc, c: c1, mat: M.wicker });
  const inner = flipped(new THREE.CylinderGeometry(rTop - 0.008, rBot - 0.008, h, 16, 1, true));
  P.add(inner, { ...mk(), at: [at[0], at[1] + h / 2, at[2]], scale: sc, c: c2, mat: M.wicker });
  P.add(new THREE.CylinderGeometry(rBot - 0.004, rBot - 0.004, 0.012, 16), { ...mk(), at: [at[0], at[1] + 0.008, at[2]], scale: sc, c: c2, mat: M.wicker });
  for (let i = 0; i <= bands; i++) {
    const t = i / bands, r = rBot + (rTop - rBot) * t;
    const rim = i === bands;
    const g = new THREE.TorusGeometry(r + 0.002, rim ? 0.011 : 0.0055, rim ? 5 : 3, 16);
    g.rotateX(Math.PI / 2);
    P.add(g, { ...mk(), at: [at[0], at[1] + h * t, at[2]], scale: sc, c: rim ? c3 : (i % 2 ? c3 : c2), mat: M.wicker });
  }
  for (let i = 0; i < stakes; i++) {
    const a = (i / stakes) * Math.PI * 2;
    const g = rod([Math.cos(a) * (rBot + 0.003), 0, Math.sin(a) * (rBot + 0.003) * zSquash], [Math.cos(a) * (rTop + 0.003), h, Math.sin(a) * (rTop + 0.003) * zSquash], 0.0045, 0.0045, 3, false);
    P.add(g, { ...mk(), at, c: c2, mat: M.wicker });
  }
}

// ===================================================================================================================
// Lakeside Dutch Bicycle
// ===================================================================================================================
export const BIKE = {
  wheelBase: 1.16, wheelR: 0.34, rearZ: 0.56, frontZ: -0.60, rake: 20 * DEG,
  pivot: [0, 0.98, -0.34], bb: [0, 0.29, 0.10], crankLen: 0.165, standLean: 8.5 * DEG,
  bones: [
    { name: 'body', pos: [0, 0, 0] },
    { name: 'steer', pos: [0, 0.98, -0.34], rot: [20 * DEG, 0, 0], order: 'XYZ' },
    { name: 'wheelF', parent: 'steer', pos: [0, 0.34, -0.60] },
    { name: 'wheelR', parent: 'body', pos: [0, 0.34, 0.56] },
    { name: 'crank', parent: 'body', pos: [0, 0.29, 0.10] },
    { name: 'pedalL', parent: 'crank', pos: [-0.15, 0.455, 0.10] },
    { name: 'pedalR', parent: 'crank', pos: [0.15, 0.125, 0.10] },
    { name: 'stand', parent: 'body', pos: [-0.045, 0.265, 0.20] },
  ],
  anchors: {
    riderRoot: { bone: 'body', pos: [0, 0.435, 0.30] },      // avatar origin: hips bone sits 0.525 above it
    gripL: { bone: 'steer', pos: [-0.298, 1.098, -0.13] },
    gripR: { bone: 'steer', pos: [0.298, 1.098, -0.13] },
    fpEye: { bone: 'body', pos: [0, 1.6, 0.10] },
    headLight: { bone: 'steer', pos: [0, 0.62, -2.1] },
  },
  mount: [-0.66, 0, 0.26], dismount: [[-0.72, 0, 0.24], [0.72, 0, 0.24], [0, 0, 1.35]],
};

function addBikeWheel(P, z, bone, rear) {
  const R = BIKE.wheelR, t = 0.021, y = R;
  const tyre = new THREE.TorusGeometry(R - t, t, 8, 30);
  tyre.rotateY(Math.PI / 2);
  P.add(tyre, { at: [0, y, z], bone, c: '#e4dac2', mat: M.cream, scale: [1.12, 1, 1] });
  const rim = new THREE.TorusGeometry(R - t * 2 - 0.004, 0.0105, 4, 26);
  rim.rotateY(Math.PI / 2);
  P.add(rim, { at: [0, y, z], bone, c: '#dfe3e8', mat: M.chrome, scale: [1.5, 1, 1] });
  const rr = R - t * 2 - 0.008;
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2, side = i % 2 ? 1 : -1, lace = a + side * 0.42;
    P.add(rod([side * 0.03, y + Math.cos(lace) * 0.026, z + Math.sin(lace) * 0.026], [0, y + Math.cos(a) * rr, z + Math.sin(a) * rr], 0.0016, 0.0016, 3, false), { bone, c: '#cfd4da', mat: M.chrome });
  }
  P.add(rod([-0.05, y, z], [0.05, y, z], rear ? 0.03 : 0.019, rear ? 0.03 : 0.019, 8), { bone, c: '#d5d9de', mat: M.chrome });
  for (const s of [-1, 1]) P.add(rod([s * 0.028, y, z], [s * 0.034, y, z], 0.03, 0.03, 8), { bone, c: '#cfd4da', mat: M.chrome });
  // amber spoke reflectors
  for (const a of [0.6, 0.6 + Math.PI]) {
    P.add(box(0.012, 0.03, 0.075, 0.004), { at: [0, y + Math.cos(a) * rr * 0.62, z + Math.sin(a) * rr * 0.62], rot: [a, 0, 0], bone, c: '#e08a1e', mat: M.lens });
  }
}

export function buildBicycleModel() {
  const P = new Parts();
  const R = BIKE.wheelR;
  const ST = 1, WF = 2, WR = 3, CR = 4, PL = 5, PR = 6, SD = 7;
  const paint = { list: 'paint', c: '#9ed3d0', mat: M.paint };
  const chrome = { c: '#e2e6ea', mat: M.chrome };
  const black = { c: '#2e3033', mat: M.steel };
  const cream = { c: '#e9e0cb', mat: M.cream };

  // ---- frame (lugged step-through) ----
  const dAx = [0, -Math.cos(BIKE.rake), -Math.sin(BIKE.rake)];
  const along = (d) => [BIKE.pivot[0] + dAx[0] * d, BIKE.pivot[1] + dAx[1] * d, BIKE.pivot[2] + dAx[2] * d];
  P.add(rod(along(0), along(0.27), 0.0225, 0.0225, 8), paint);                                             // head tube
  P.add(tube([[0, 0.745, -0.425], [0, 0.60, -0.36], [0, 0.44, -0.24], [0, 0.33, -0.07], [0, 0.29, 0.10]], 0.019, 8, 5), paint);   // swan down tube
  P.add(tube([[0, 0.93, -0.358], [0, 0.78, -0.30], [0, 0.62, -0.17], [0, 0.53, 0.02], [0, 0.50, 0.182]], 0.0145, 8, 5), paint);   // parallel top tube
  P.add(rod([0, 0.29, 0.10], [0, 0.80, 0.30], 0.0175, 0.0165, 8), paint);                                  // seat tube
  for (const s of [-1, 1]) {
    P.add(rod([s * 0.045, 0.29, 0.11], [s * 0.066, 0.34, 0.56], 0.0105, 0.009, 8), paint);                  // chain stays
    P.add(rod([s * 0.022, 0.765, 0.287], [s * 0.066, 0.34, 0.56], 0.0085, 0.008, 8), paint);                // seat stays
    P.add(box(0.008, 0.06, 0.05, 0.003), { ...paint, at: [s * 0.068, 0.345, 0.565] });                      // dropouts
  }
  // cream-lined lugs and the bottom bracket shell
  for (const d of [0.012, 0.258]) P.add(rod(along(d - 0.022), along(d + 0.022), 0.0262, 0.0262, 8), cream);
  P.add(rod([0, 0.735, 0.2745], [0, 0.80, 0.30], 0.0208, 0.0208, 8), cream);
  P.add(rod([0, 0.305, 0.106], [0, 0.345, 0.1217], 0.0212, 0.0212, 8), cream);
  P.add(rod([0, 0.493, 0.165], [0, 0.535, 0.1965], 0.0205, 0.0205, 8), cream);
  P.add(rod([-0.042, 0.29, 0.10], [0.042, 0.29, 0.10], 0.03, 0.03, 8), paint);
  for (const d of [-0.006, 0.276]) P.add(rod(along(d - 0.006), along(d + 0.006), 0.0275, 0.0275, 8), chrome);   // headset cups
  P.add(ball(0.019, 10, 6), { at: [0, 0.86, -0.408], scale: [0.85, 1.25, 0.3], c: '#c9a04e', mat: M.brass });      // brass head badge

  // ---- steering assembly: fork, stem, swept bars, bell, lamp, basket ----
  const fk = { ...paint, bone: ST };
  for (const s of [-1, 1]) {
    P.add(tube([[s * 0.046, 0.695, -0.444], [s * 0.056, 0.56, -0.492], [s * 0.058, 0.42, -0.555], [s * 0.058, 0.34, -0.60]], 0.0115, 6, 4), fk);
    P.add(box(0.008, 0.045, 0.04, 0.003), { ...fk, at: [s * 0.06, 0.342, -0.60] });
  }
  P.add(box(0.135, 0.03, 0.045, 0.012), { ...fk, at: [0, 0.698, -0.443], rot: [BIKE.rake, 0, 0] });        // fork crown
  P.add(rod(along(-0.012), along(-0.085), 0.0125, 0.0125, 8), { ...chrome, bone: ST });                     // quill
  P.add(tube([along(-0.085), [0, 1.074, -0.345], [0, 1.078, -0.40]], 0.0135, 6, 4), { ...chrome, bone: ST });
  P.add(tube([[-0.30, 1.095, -0.07], [-0.297, 1.10, -0.20], [-0.27, 1.10, -0.30], [-0.20, 1.09, -0.385], [-0.09, 1.079, -0.405], [0, 1.078, -0.405],
    [0.09, 1.079, -0.405], [0.20, 1.09, -0.385], [0.27, 1.10, -0.30], [0.297, 1.10, -0.20], [0.30, 1.095, -0.07]], 0.0108, 6, 4), { ...chrome, bone: ST });
  for (const s of [-1, 1]) {
    P.add(rod([s * 0.297, 1.10, -0.195], [s * 0.30, 1.095, -0.065], 0.0172, 0.0165, 8), { bone: ST, c: '#96603a', mat: M.leather });   // leather grips
    P.add(ball(0.0178, 8, 5), { bone: ST, at: [s * 0.30, 1.095, -0.064], scale: [1, 1, 0.5], ...chrome });
  }
  P.add(rod([0.262, 1.088, -0.305], [0.292, 1.082, -0.17], 0.0045, 0.004, 6), { ...chrome, bone: ST });      // brake lever
  P.add(ball(0.028, 10, 6), { bone: ST, at: [-0.165, 1.118, -0.392], scale: [1, 0.72, 1], ...chrome });      // bell
  P.add(box(0.012, 0.006, 0.03, 0.002), { bone: ST, at: [-0.196, 1.108, -0.372], ...chrome });
  // dynamo lamp
  P.add(ball(0.043, 10, 7), { bone: ST, at: [0, 0.79, -0.512], scale: [1, 1, 1.22], ...chrome });
  P.add(rod([0, 0.79, -0.547], [0, 0.79, -0.566], 0.039, 0.042, 10), { bone: ST, ...chrome });
  const lens = new THREE.CircleGeometry(0.036, 12);
  lens.rotateY(Math.PI);
  P.add(lens, { bone: ST, at: [0, 0.79, -0.5665], c: '#fff1c9', mat: M.lens, lamp: 1 });
  P.add(rod([0, 0.705, -0.46], [0, 0.76, -0.5], 0.006, 0.006, 6), { bone: ST, ...chrome });
  // front mudguard + stays
  P.add(arcBand(R, BIKE.frontZ, R + 0.022, 0.031, -82 * DEG, 58 * DEG, 14), fk);
  for (const s of [-1, 1]) {
    P.add(rod([s * 0.06, 0.34, -0.60], [s * 0.03, R + (R + 0.02) * Math.cos(-74 * DEG), BIKE.frontZ - (R + 0.02) * Math.sin(-74 * DEG)], 0.003, 0.003, 4, false), { ...chrome, bone: ST });
    P.add(rod([s * 0.072, 0.34, -0.60], [s * 0.094, 0.905, -0.585], 0.0045, 0.0045, 5, false), { ...chrome, bone: ST });   // basket struts
  }
  // wicker basket with tan straps
  addBasket(P, [0, 0.90, -0.578], 0.172, 0.132, 0.22, 0.84, { bone: ST });
  for (const s of [-1, 1]) P.add(box(0.022, 0.12, 0.008, 0.003), { bone: ST, at: [s * 0.07, 1.05, -0.432], rot: [-0.25, 0, 0], c: '#8a5a36', mat: M.leather });
  P.add(box(0.2, 0.012, 0.03, 0.004), { bone: ST, at: [0, 0.902, -0.585], ...black });

  // ---- rear: mudguard, white tail, reflector, rack, chain case ----
  P.add(arcBand(R, BIKE.rearZ, R + 0.022, 0.033, -104 * DEG, 78 * DEG, 18), paint);
  P.add(arcBand(R, BIKE.rearZ, R + 0.0235, 0.0335, -106 * DEG, -78 * DEG, 3, 0.012, 0.002), { c: '#ebe6da', mat: M.paint });
  const refl = new THREE.CircleGeometry(0.022, 10);
  P.add(refl, { at: [0, R + (R + 0.04) * Math.cos(-93 * DEG), BIKE.rearZ - (R + 0.04) * Math.sin(-93 * DEG)], rot: [0.05, 0, 0], c: '#c8201c', mat: M.lens, lamp: 2 });
  for (const s of [-1, 1]) P.add(rod([s * 0.066, 0.34, 0.56], [s * 0.03, R + (R + 0.02) * Math.cos(-88 * DEG), BIKE.rearZ - (R + 0.02) * Math.sin(-88 * DEG)], 0.003, 0.003, 4, false), chrome);
  const hull = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    hull.push([0.10 + Math.cos(a) * 0.112, 0.29 + Math.sin(a) * 0.112], [0.56 + Math.cos(a) * 0.056, 0.34 + Math.sin(a) * 0.056]);
  }
  P.add(extrudeX(convexHull(hull), 0.056, 0.094, 0.008, 1), paint);                                             // full chain case
  P.add(rod([0.0945, 0.29, 0.10], [0.097, 0.29, 0.10], 0.05, 0.05, 10), cream);
  P.add(tube([[-0.066, 0.738, 0.40], [-0.066, 0.738, 0.87], [0, 0.738, 0.905], [0.066, 0.738, 0.87], [0.066, 0.738, 0.40]], 0.0058, 5, 3), black);   // rack
  for (const z of [0.46, 0.60, 0.74]) P.add(rod([-0.066, 0.738, z], [0.066, 0.738, z], 0.0045, 0.0045, 5, false), black);
  for (const s of [-1, 1]) {
    P.add(rod([s * 0.066, 0.738, 0.82], [s * 0.074, 0.34, 0.565], 0.0048, 0.0048, 5, false), black);
    P.add(rod([s * 0.066, 0.738, 0.42], [s * 0.03, 0.70, 0.325], 0.0045, 0.0045, 5, false), black);
  }
  P.add(tube([[-0.05, 0.75, 0.52], [-0.05, 0.775, 0.70], [0, 0.765, 0.80], [0.05, 0.775, 0.70], [0.05, 0.75, 0.52]], 0.004, 4, 3), chrome);        // spring clip

  // ---- sprung leather saddle ----
  P.add(rod([0, 0.76, 0.284], [0, 0.826, 0.31], 0.0125, 0.0125, 8), chrome);                                // seat post
  {
    const nu = 10, nv = 8, pos = [], idx = [];
    for (let i = 0; i <= nu; i++) {
      const u = i / nu;
      const w = 0.026 + (0.108 - 0.026) * THREE.MathUtils.smoothstep(u, 0.12, 0.8) - 0.03 * THREE.MathUtils.smoothstep(u, 0.9, 1);
      const yTop = 0.86 - 0.014 * Math.sin(Math.PI * u) + 0.016 * THREE.MathUtils.smoothstep(u, 0.75, 1) - 0.02 * THREE.MathUtils.smoothstep(u, 0.93, 1);
      const zEnd = 0.185 + 0.29 * u - 0.012 * THREE.MathUtils.smoothstep(u, 0.9, 1);
      for (let j = 0; j <= nv; j++) {
        const a = (-112 + 224 * (j / nv)) * DEG;
        pos.push(Math.sin(a) * w, yTop - 0.03 + Math.cos(a) * 0.03 * (0.8 + 0.5 * u), zEnd);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + 1, c = a + nv + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    P.add(g, { c: '#99643a', mat: M.leather });
    P.add(box(0.15, 0.012, 0.2, 0.005), { at: [0, 0.818, 0.36], c: '#3a2c22', mat: M.leather });
    for (const x of [-0.06, 0, 0.06]) P.add(ball(0.0055, 6, 4), { at: [x, 0.846 + (x ? 0 : 0.004), 0.474], ...chrome });
  }
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI * 2 * 3.25; pts.push([s * 0.05 + Math.cos(a) * 0.017, 0.772 + (i / 20) * 0.05, 0.435 + Math.sin(a) * 0.017]); }
    P.add(tube(pts, 0.0035, 3, 1), chrome);
    P.add(rod([s * 0.05, 0.768, 0.435], [s * 0.012, 0.79, 0.30], 0.0035, 0.0035, 4, false), chrome);
  }

  // ---- drivetrain: cranks and block pedals ----
  const [, by, bz] = BIKE.bb;
  P.add(rod([-0.1, by, bz], [0.1, by, bz], 0.0115, 0.0115, 8), { ...chrome, bone: CR });
  P.add(rod([0.1, by, bz], [0.1, by - BIKE.crankLen, bz], 0.012, 0.0095, 8), { ...chrome, bone: CR });
  P.add(rod([-0.1, by, bz], [-0.1, by + BIKE.crankLen, bz], 0.012, 0.0095, 8), { ...chrome, bone: CR });
  for (const [s, y, bone] of [[1, by - BIKE.crankLen, PR], [-1, by + BIKE.crankLen, PL]]) {
    P.add(rod([s * 0.1, y, bz], [s * 0.195, y, bz], 0.005, 0.005, 6), { ...chrome, bone });
    P.add(box(0.092, 0.024, 0.072, 0.007), { at: [s * 0.15, y, bz], bone, c: '#35373a', mat: M.rubber });
    for (const dz of [-0.037, 0.037]) P.add(box(0.05, 0.012, 0.004), { at: [s * 0.15, y, bz + dz], bone, c: '#e08a1e', mat: M.lens });
  }
  // kick stand (deployed in the rest pose so a parked bicycle is the very same mesh)
  P.add(rod([-0.045, 0.265, 0.20], [-0.215, 0.036, 0.25], 0.0085, 0.0075, 6), { ...black, bone: SD });
  P.add(box(0.05, 0.012, 0.03, 0.004), { at: [-0.222, 0.03, 0.252], rot: [0, 0, 0.15], ...black, bone: SD });

  addBikeWheel(P, BIKE.frontZ, WF, false);
  addBikeWheel(P, BIKE.rearZ, WR, true);

  // ---- marigold garland round the basket (unlockable: last in the buffer) ----
  const gar = { list: 'garland', bone: ST, mat: M.petal };
  const gc = ['#f08a1c', '#f5bd2a', '#ee7d14'];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const sag = 0.012 * Math.sin(a * 4 + 0.6);
    P.add(new THREE.IcosahedronGeometry(0.0215, 0), { ...gar, at: [Math.cos(a) * 0.187, 1.108 + sag, -0.578 + Math.sin(a) * 0.187 * 0.84], rot: [a, a * 2.1, 0], c: gc[i % 3] });
  }
  for (const [a0, a1, drop] of [[-150, -30, 0.085], [-112, -68, 0.14]]) {
    for (let i = 1; i < 8; i++) {
      const t = i / 8, a = (a0 + (a1 - a0) * t) * DEG;
      const d = drop * Math.sin(Math.PI * t);
      const rr = 0.187 - d * 0.16;
      P.add(new THREE.IcosahedronGeometry(0.019, 0), { ...gar, at: [Math.cos(a) * rr, 1.105 - d, -0.578 + Math.sin(a) * rr * 0.84], rot: [t * 3, a, 0], c: gc[(i + 1) % 3] });
    }
  }
  return { ...P.build(), def: BIKE };
}

// ===================================================================================================================
// Electric Garden Cart (4 seats)
// ===================================================================================================================
const SW_TILT = 58 * DEG;
export const CART = {
  wheelBase: 1.68, wheelR: 0.23, rearZ: 0.84, frontZ: -0.84, track: 0.98,
  bones: [
    { name: 'body', pos: [0, 0, 0] },
    { name: 'wheelFL', pos: [-0.49, 0.23, -0.84], order: 'YXZ' },
    { name: 'wheelFR', pos: [0.49, 0.23, -0.84], order: 'YXZ' },
    { name: 'wheelRL', pos: [-0.49, 0.23, 0.84] },
    { name: 'wheelRR', pos: [0.49, 0.23, 0.84] },
    { name: 'steerWheel', parent: 'body', pos: [0.30, 1.085, -0.33], rot: [SW_TILT, 0, 0], order: 'XYZ' },
  ],
  anchors: {
    riderRoot: { bone: 'body', pos: [0.30, 0.325, 0.03] },
    hands: { bone: 'body', pos: [0.30, 1.085, -0.33], rot: [SW_TILT, 0, 0] },   // grips ride on this (it turns less than the wheel)
    fpEye: { bone: 'body', pos: [0.30, 1.50, -0.05] },
    headLight: { bone: 'body', pos: [0, 0.55, -3.0] },
  },
  gripLocal: [0.132, 0.012, -0.08],
  mount: [1.06, 0, 0.02], dismount: [[1.06, 0, 0.02], [-1.06, 0, 0.02], [0, 0, 1.95]],
};

function addCartWheel(P, x, z, bone) {
  const side = x > 0 ? 1 : -1;
  const y = CART.wheelR;
  const lathe = (pts, seg = 16) => {
    const g = new THREE.LatheGeometry(pts.map(([r, a]) => new THREE.Vector2(r, a)), seg);
    g.rotateZ(-side * Math.PI / 2);          // lathe axis -> wheel axle, +axial = outboard
    return g;
  };
  const o = { at: [x, y, z], bone };
  P.add(lathe([[0.105, -0.072], [0.16, -0.093], [0.212, -0.076], [0.23, 0], [0.212, 0.076], [0.16, 0.093], [0.105, 0.072]]), { ...o, c: '#2f3134', mat: M.rubber });
  P.add(lathe([[0.19, 0.0935], [0.128, 0.0855]]), { ...o, c: '#ece7da', mat: M.cream });                    // whitewall
  P.add(lathe([[0.105, 0.072], [0.094, 0.05], [0.06, 0.06], [0.0, 0.074]]), { ...o, c: '#e2e6ea', mat: M.chrome });   // hub cap
  P.add(lathe([[0.0, -0.05], [0.105, -0.072]], 8), { ...o, c: '#3a3c40', mat: M.steel });
}

export function buildCartModel() {
  const P = new Parts();
  const WFL = 1, WFR = 2, WRL = 3, WRR = 4, SW = 5;
  const paint = { list: 'paint', c: '#ebe5d8', mat: M.paint };
  const accent = { list: 'accent', c: '#9db39c', mat: [0.62, 0.02] };
  const chrome = { c: '#e2e6ea', mat: M.chrome };
  const alu = { c: '#d6d2c8', mat: [0.3, 0.85] };
  const dark = { c: '#3a3c40', mat: M.plastic };
  const tan = { c: '#a6724a', mat: M.leather };
  const wood = { c: '#80522e', mat: M.wood };

  // ---- pearl body: cowl, sills, seat plinths, rear deck, fender arches ----
  P.add(extrudeX([[-1.34, 0.36], [-1.405, 0.46], [-1.405, 0.585], [-1.35, 0.68], [-1.2, 0.775], [-0.98, 0.85], [-0.8, 0.895], [-0.735, 0.9], [-0.715, 0.86], [-0.715, 0.36]], -0.56, 0.56, 0.04, 2), paint);
  for (const s of [-1, 1]) P.add(box(0.07, 0.17, 1.52, 0.03), { ...paint, at: [s * 0.565, 0.345, 0.02] });
  P.add(box(1.14, 0.3, 0.56, 0.04), { ...paint, at: [0, 0.48, 0.04] });
  P.add(extrudeX([[0.36, 0.33], [0.36, 0.66], [1.22, 0.66], [1.3, 0.6], [1.31, 0.42], [1.27, 0.33]], -0.585, 0.585, 0.04, 2), paint);
  for (const [x, z] of [[-0.49, -0.84], [0.49, -0.84], [-0.49, 0.84], [0.49, 0.84]]) {
    P.add(arcBand(CART.wheelR, z, 0.268, 0.125, -96 * DEG, 96 * DEG, 9, 0.014, 0.012, x), paint);
  }
  // ---- sage canopy ----
  P.add(box(1.27, 0.055, 2.36, 0.027), { ...accent, at: [0, 1.845, 0.13] });
  P.add(ball(1, 12, 5), { ...accent, at: [0, 1.862, 0.13], scale: [0.6, 0.05, 1.14] });
  P.add(tube([[-0.615, 1.812, -1.02], [0.615, 1.812, -1.02], [0.615, 1.812, 1.28], [-0.615, 1.812, 1.28]], 0.013, 4, 3, true), { c: '#ece6d8', mat: M.cloth });   // piping
  for (const x of [-0.3, 0.3]) P.add(box(0.03, 0.02, 2.2, 0.008), { at: [x, 1.808, 0.13], ...alu });

  // ---- chassis, floor, bumpers ----
  P.add(box(1.1, 0.06, 2.2, 0.02), { at: [0, 0.3, -0.06], ...dark });
  for (let i = 0; i < 7; i++) P.add(box(1.0, 0.008, 0.035), { at: [0, 0.334, -0.66 + i * 0.07], c: '#2f3134', mat: M.rubber });
  P.add(box(0.9, 0.12, 1.5), { at: [0, 0.24, 0], c: '#2b2d30', mat: M.plastic });
  P.add(tube([[-0.5, 0.33, -1.33], [-0.46, 0.33, -1.445], [0, 0.33, -1.46], [0.46, 0.33, -1.445], [0.5, 0.33, -1.33]], 0.023, 6, 3), chrome);
  P.add(tube([[-0.52, 0.34, 1.26], [-0.47, 0.34, 1.36], [0, 0.34, 1.375], [0.47, 0.34, 1.36], [0.52, 0.34, 1.26]], 0.021, 6, 3), chrome);

  // ---- nose: LED headlamps, grille strip, crest ----
  for (const s of [-1, 1]) {
    const bez = new THREE.TorusGeometry(0.074, 0.012, 5, 14);
    P.add(bez, { at: [s * 0.36, 0.525, -1.408], ...chrome });
    P.add(ball(0.07, 10, 6), { at: [s * 0.36, 0.525, -1.4], scale: [1, 1, 0.34], c: '#fff4d6', mat: M.lens, lamp: 1 });
    P.add(ball(0.026, 6, 4), { at: [s * 0.36, 0.525, -1.424], scale: [1, 1, 0.5], c: '#ffffff', mat: M.lens, lamp: 1 });
    P.add(ball(0.03, 6, 4), { at: [s * 0.5, 0.6, -1.33], scale: [0.5, 0.7, 1], c: '#e69a2a', mat: M.lens });           // amber markers
    P.add(box(0.1, 0.07, 0.02, 0.008), { at: [s * 0.46, 0.5, 1.318], c: '#c8201c', mat: M.lens, lamp: 2 });            // tail lamps
  }
  P.add(box(0.36, 0.012, 0.012, 0.004), { at: [0, 0.455, -1.412], ...chrome });
  P.add(box(0.36, 0.012, 0.012, 0.004), { at: [0, 0.485, -1.412], ...chrome });
  P.add(ball(0.03, 10, 6), { at: [0, 0.6, -1.397], scale: [1, 1.3, 0.3], c: '#c9a04e', mat: M.brass });
  P.add(box(0.016, 0.006, 0.46, 0.002), { at: [0, 0.812, -1.09], rot: [-0.36, 0, 0], ...chrome });                     // hood spear

  // ---- slim posts and the small windscreen frame ----
  for (const s of [-1, 1]) {
    P.add(rod([s * 0.545, 0.87, -0.8], [s * 0.565, 1.815, -0.71], 0.0165, 0.0155, 8), alu);
    P.add(rod([s * 0.555, 0.64, 1.2], [s * 0.565, 1.815, 1.21], 0.0165, 0.0155, 8), alu);
    P.add(rod([s * 0.556, 1.36, -0.754], [s * 0.565, 1.38, -0.45], 0.008, 0.008, 5, false), alu);                      // side stay
  }
  P.add(rod([-0.545, 0.925, -0.796], [0.545, 0.925, -0.796], 0.013, 0.013, 6), alu);
  P.add(rod([-0.556, 1.455, -0.744], [0.556, 1.455, -0.744], 0.011, 0.011, 6), alu);
  {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.535, 0.94, -0.795, 0.535, 0.94, -0.795, 0.545, 1.445, -0.745, -0.545, 1.445, -0.745], 3));
    g.setIndex([0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    P.add(g, { list: 'glass', c: '#9fb6bd', mat: M.lens });
  }

  // ---- dash: wood trim, dial, key, steering column and wheel ----
  P.add(box(1.06, 0.1, 0.03, 0.01), { at: [0, 0.8, -0.708], ...wood });
  P.add(box(1.08, 0.03, 0.09, 0.012), { at: [0, 0.895, -0.75], c: '#40342a', mat: M.leather });
  const dial = new THREE.TorusGeometry(0.034, 0.006, 4, 12);
  P.add(dial, { at: [0.3, 0.805, -0.69], ...chrome });
  P.add(new THREE.CircleGeometry(0.031, 12), { at: [0.3, 0.805, -0.691], c: '#f3ecd9', mat: M.lens });
  P.add(rod([0.05, 0.8, -0.695], [0.05, 0.8, -0.672], 0.012, 0.01, 8), chrome);
  for (const x of [-0.36, -0.2]) { const g = new THREE.TorusGeometry(0.04, 0.006, 4, 10); g.rotateX(Math.PI / 2); P.add(g, { at: [x, 0.86, -0.66], ...chrome }); }
  P.add(rod([0.3, 0.83, -0.705], [0.3, 1.072, -0.35], 0.019, 0.017, 8), dark);
  {
    const frame = new THREE.Matrix4().compose(new THREE.Vector3(0.30, 1.085, -0.33), new THREE.Quaternion().setFromEuler(new THREE.Euler(SW_TILT, 0, 0)), new THREE.Vector3(1, 1, 1));
    const put = (g, o) => { g.applyMatrix4(frame); P.add(g, { ...o, bone: SW }); };
    const rim = new THREE.TorusGeometry(0.155, 0.0135, 6, 20);
    rim.rotateX(Math.PI / 2);
    put(rim, { c: '#7a4e2c', mat: M.wood });
    put(rod([0, -0.012, 0], [0, 0.02, 0], 0.036, 0.03, 8), chrome);
    for (const a of [-90, 30, 150]) put(rod([0, 0.004, 0], [Math.cos(a * DEG) * 0.15, 0, -Math.sin(a * DEG) * 0.15], 0.0075, 0.006, 5, false), chrome);
  }
  // accelerator and brake
  P.add(box(0.055, 0.012, 0.11, 0.004), { at: [0.4, 0.365, -0.6], rot: [0.5, 0, 0], ...dark });
  P.add(box(0.07, 0.012, 0.07, 0.004), { at: [0.24, 0.372, -0.6], rot: [0.5, 0, 0], ...dark });

  // ---- tan leather benches ----
  for (const [zc, yc, zb] of [[0.03, 0.69, 0.315], [0.68, 0.715, 0.985]]) {
    P.add(box(1.08, 0.125, 0.48, 0.05, 2), { at: [0, yc, zc], ...tan });
    P.add(box(1.08, 0.38, 0.105, 0.045, 2), { at: [0, yc + 0.315, zb], rot: [0.16, 0, 0], ...tan });
    P.add(box(1.0, 0.012, 0.012), { at: [0, yc + 0.064, zc - 0.03], c: '#8c5d3a', mat: M.leather });                  // stitched seam
    for (const s of [-1, 1]) {
      P.add(rod([s * 0.4, yc - 0.05, zb + 0.035], [s * 0.4, yc + 0.36, zb + 0.085], 0.012, 0.012, 6), alu);
      const hoop = new THREE.TorusGeometry(0.1, 0.011, 4, 8, Math.PI);
      hoop.rotateY(Math.PI / 2);
      P.add(hoop, { at: [s * 0.565, yc + 0.03, zc + 0.02], ...chrome });                                               // hip rails
    }
  }
  P.add(box(1.14, 0.045, 0.5, 0.02), { ...paint, at: [0, 0.64, 0.68] });

  // ---- rear flower shelf: slatted deck, rail, wicker basket of blooms, terracotta pot ----
  for (let i = 0; i < 5; i++) P.add(box(1.02, 0.02, 0.066, 0.006), { at: [0, 0.675, 1.085 + i * 0.078], c: i % 2 ? '#94633a' : '#9f6e42', mat: M.wood });
  for (const s of [-1, 1]) P.add(box(0.03, 0.03, 0.4, 0.008), { at: [s * 0.4, 0.652, 1.24], ...alu });
  P.add(tube([[-0.52, 0.76, 1.06], [-0.52, 0.76, 1.42], [-0.44, 0.76, 1.455], [0.44, 0.76, 1.455], [0.52, 0.76, 1.42], [0.52, 0.76, 1.06]], 0.009, 5, 3), chrome);
  for (const [x, z] of [[-0.52, 1.1], [0.52, 1.1], [-0.5, 1.44], [0.5, 1.44], [0, 1.455]]) P.add(rod([x, 0.685, z], [x, 0.76, z], 0.006, 0.006, 5, false), chrome);
  addBasket(P, [-0.2, 0.686, 1.25], 0.19, 0.15, 0.17, 0.8, {}, { stakes: 12, bands: 3 });
  const blooms = [['#e9879c', 0.05], ['#f5bd2a', 0.042], ['#f3ede2', 0.04], ['#f08a1c', 0.045], ['#d9627c', 0.046], ['#f7d86a', 0.038], ['#ebe5f0', 0.04], ['#e9879c', 0.043], ['#f08a1c', 0.04]];
  blooms.forEach(([c, r], i) => {
    const a = i * 2.4, rr = 0.03 + (i % 4) * 0.032;
    P.add(new THREE.IcosahedronGeometry(r, 1), { at: [-0.2 + Math.cos(a) * rr, 0.875 + (i % 3) * 0.022 + r * 0.3, 1.25 + Math.sin(a) * rr * 0.8], scale: [1, 0.78, 1], rot: [a, a * 1.7, 0], c, mat: M.petal });
  });
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9 + 0.3;
    P.add(ball(0.05, 6, 4), { at: [-0.2 + Math.cos(a) * 0.15, 0.862, 1.25 + Math.sin(a) * 0.12], scale: [1, 0.32, 0.62], rot: [0.3, -a, 0.5], c: '#4f7a3e', mat: M.petal });
  }
  P.add(new THREE.CylinderGeometry(0.105, 0.075, 0.15, 12), { at: [0.27, 0.761, 1.24], c: '#b0603c', mat: [0.82, 0] });
  P.add(new THREE.TorusGeometry(0.106, 0.012, 5, 12).rotateX(Math.PI / 2), { at: [0.27, 0.834, 1.24], c: '#b96a44', mat: [0.82, 0] });
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996, rr = 0.012 + 0.02 * (i % 4);
    P.add(new THREE.IcosahedronGeometry(0.05 + (i % 3) * 0.012, 0), { at: [0.27 + Math.cos(a) * rr * 2, 0.9 + (i % 4) * 0.035, 1.24 + Math.sin(a) * rr * 2], scale: [1, 0.86, 1], c: i % 4 === 0 ? '#5d8a48' : (i % 2 ? '#3f6d37' : '#4c7b40'), mat: M.petal });
  }
  for (const [dx, dz, c] of [[0.05, 0.03, '#f3ede2'], [-0.06, -0.02, '#f3ede2'], [0.0, -0.07, '#f7d86a'], [-0.03, 0.07, '#f3ede2']]) {
    P.add(new THREE.IcosahedronGeometry(0.02, 0), { at: [0.27 + dx, 0.99 + dz * 0.5, 1.24 + dz], c, mat: M.petal });
  }

  addCartWheel(P, -0.49, CART.frontZ, WFL);
  addCartWheel(P, 0.49, CART.frontZ, WFR);
  addCartWheel(P, -0.49, CART.rearZ, WRL);
  addCartWheel(P, 0.49, CART.rearZ, WRR);

  const glass = P.build(['glass']);
  return { ...P.build(['paint', 'accent', 'body']), glassGeo: glass.geo, def: CART };
}
