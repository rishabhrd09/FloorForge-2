// Shared procedural geometry & 2D spatial helpers for Villa Lago (Bungalow Lake City).
// Converts FloorForge Z-up plan metres (x East, y North, z Up) -> Three.js Y-up (x, z, -y).
import * as THREE from 'three';

export const s2t = (x, y, z) => new THREE.Vector3(x, z, -y);
export const t2s = (v) => [v.x, -v.z, v.y];

export function makeBucket() {
  return { pos: [], nor: [], uv: [], col: [] };
}

export function buildBucketGeo(b, { withColor = true } = {}) {
  const g = new THREE.BufferGeometry();
  // Guarantee every vertex normal is finite & non-zero (a single [0,0,0] normal on a normalMapped PBR mesh
  // produces NaN in fragment shading, which poisons HalfFloat UnrealBloomPass to solid black!)
  for (let i = 0; i < b.nor.length; i += 3) {
    const nx = b.nor[i], ny = b.nor[i + 1], nz = b.nor[i + 2];
    const l2 = nx * nx + ny * ny + nz * nz;
    if (!Number.isFinite(l2) || l2 < 1e-8) {
      b.nor[i] = 0;
      b.nor[i + 1] = 1;
      b.nor[i + 2] = 0;
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  if (withColor && b.col.length === b.pos.length) {
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  }
  g.computeBoundingSphere();
  return g;
}

const _c = new THREE.Color();
export function rgb(hexOrArr, mul = 1.0) {
  if (Array.isArray(hexOrArr)) return [hexOrArr[0] * mul, hexOrArr[1] * mul, hexOrArr[2] * mul];
  _c.set(hexOrArr);
  return [_c.r * mul, _c.g * mul, _c.b * mul];
}

export function pushTri(out, a, b, c, n, uva, uvb, uvc, ca, cb = ca, cc = ca) {
  out.pos.push(a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1]);
  out.nor.push(n[0], n[2], -n[1], n[0], n[2], -n[1], n[0], n[2], -n[1]);
  out.uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
  out.col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
}

export function pushQuad(out, a, b, c, d, n, uva, uvb, uvc, uvd, ca, cb = ca, cc = ca, cd = ca) {
  pushTri(out, a, b, c, n, uva, uvb, uvc, ca, cb, cc);
  pushTri(out, a, c, d, n, uva, uvc, uvd, ca, cc, cd);
}

export function faceNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (!Number.isFinite(len) || len < 1e-8) return [0, 0, 1];
  return [nx / len, ny / len, nz / len];
}

// Axis-aligned box in FloorForge Z-up coords with optional subtle bottom contact AO.
export function addBox(out, x0, y0, z0, x1, y1, z1, col = [1, 1, 1], tile = 2.4, aoBot = 1.0) {
  if (x1 <= x0 + 1e-5 || y1 <= y0 + 1e-5 || z1 <= z0 + 1e-5) return;
  const cTop = col;
  const cBot = aoBot < 0.999 ? [col[0] * aoBot, col[1] * aoBot, col[2] * aoBot] : col;
  const P = [
    [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
    [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1],
  ];
  const C = [cBot, cBot, cBot, cBot, cTop, cTop, cTop, cTop];
  const faces = [
    [0, 1, 5, 4, [0, -1, 0]], [1, 2, 6, 5, [1, 0, 0]],
    [2, 3, 7, 6, [0, 1, 0]], [3, 0, 4, 7, [-1, 0, 0]],
    [4, 5, 6, 7, [0, 0, 1]], [3, 2, 1, 0, [0, 0, -1]],
  ];
  const inv = 1 / tile;
  for (const [i0, i1, i2, i3, n] of faces) {
    const uvOf = (p) => (n[2] !== 0 ? [p[0] * inv, p[1] * inv]
      : Math.abs(n[0]) > Math.abs(n[1]) ? [p[1] * inv, p[2] * inv] : [p[0] * inv, p[2] * inv]);
    pushQuad(out, P[i0], P[i1], P[i2], P[i3], n,
      uvOf(P[i0]), uvOf(P[i1]), uvOf(P[i2]), uvOf(P[i3]),
      C[i0], C[i1], C[i2], C[i3]);
  }
}

// Rotated box centered at (cx, cy, cz) with size (sx, sy, sz) and plan rotation yaw (rad around Z).
export function addRotBox(out, cx, cy, cz, sx, sy, sz, yaw = 0, col = [1, 1, 1], tile = 2.4, aoBot = 1.0, tiltX = 0, tiltY = 0) {
  if (sx <= 1e-5 || sy <= 1e-5 || sz <= 1e-5) return;
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const czY = Math.cos(yaw), szY = Math.sin(yaw);
  const cxT = Math.cos(tiltX), sxT = Math.sin(tiltX);
  const cyT = Math.cos(tiltY), syT = Math.sin(tiltY);

  const xform = (lx, ly, lz) => {
    // Tilt X, then Tilt Y, then Yaw Z
    let y1 = ly * cxT - lz * sxT;
    let z1 = ly * sxT + lz * cxT;
    let x2 = lx * cyT + z1 * syT;
    let z2 = -lx * syT + z1 * cyT;
    return [cx + x2 * czY - y1 * szY, cy + x2 * szY + y1 * czY, cz + z2];
  };
  const xnorm = (nx, ny, nz) => {
    let y1 = ny * cxT - nz * sxT;
    let z1 = ny * sxT + nz * cxT;
    let x2 = nx * cyT + z1 * syT;
    let z2 = -nx * syT + z1 * cyT;
    return [x2 * czY - y1 * szY, x2 * szY + y1 * czY, z2];
  };

  const L = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz],
  ];
  const P = L.map(([x, y, z]) => xform(x, y, z));
  const cTop = col;
  const cBot = aoBot < 0.999 ? [col[0] * aoBot, col[1] * aoBot, col[2] * aoBot] : col;
  const C = [cBot, cBot, cBot, cBot, cTop, cTop, cTop, cTop];
  const faces = [
    [0, 1, 5, 4, [0, -1, 0], sx, sz],
    [1, 2, 6, 5, [1, 0, 0], sy, sz],
    [2, 3, 7, 6, [0, 1, 0], sx, sz],
    [3, 0, 4, 7, [-1, 0, 0], sy, sz],
    [4, 5, 6, 7, [0, 0, 1], sx, sy],
    [3, 2, 1, 0, [0, 0, -1], sx, sy],
  ];
  const inv = 1 / tile;
  for (const [i0, i1, i2, i3, ln, uw, vh] of faces) {
    const n = xnorm(ln[0], ln[1], ln[2]);
    pushQuad(out, P[i0], P[i1], P[i2], P[i3], n,
      [0, 0], [uw * inv, 0], [uw * inv, vh * inv], [0, vh * inv],
      C[i0], C[i1], C[i2], C[i3]);
  }
}

// Local 2D frame helper for clean multi-part villas, gazebos, bridges & districts.
export class Frame2D {
  constructor(ox, oy, oz = 0, yaw = 0) {
    this.ox = ox; this.oy = oy; this.oz = oz; this.yaw = yaw;
    this.c = Math.cos(yaw); this.s = Math.sin(yaw);
  }
  pt(u, v, w = 0) {
    return [this.ox + u * this.c - v * this.s, this.oy + u * this.s + v * this.c, this.oz + w];
  }
  box(out, u0, v0, w0, u1, v1, w1, col = [1, 1, 1], tile = 2.4, aoBot = 1.0) {
    if (u1 <= u0 + 1e-5 || v1 <= v0 + 1e-5 || w1 <= w0 + 1e-5) return;
    const p = this.pt((u0 + u1) * 0.5, (v0 + v1) * 0.5, (w0 + w1) * 0.5);
    addRotBox(out, p[0], p[1], p[2], u1 - u0, v1 - v0, w1 - w0, this.yaw, col, tile, aoBot);
  }
  cyl(out, u, v, w0, w1, rBot, rTop = rBot, segs = 12, col = [1, 1, 1], tile = 1.6, capped = true, aoBot = 1.0) {
    const p = this.pt(u, v, 0);
    addCyl(out, p[0], p[1], this.oz + w0, this.oz + w1, rBot, rTop, segs, col, tile, capped, aoBot);
  }
  // True sculpted round/segmental limestone arch header spanning [u0..u1] at v center, bottom spring z=wSpring, crown z=wCrown, top flat z=wTop.
  arch(out, u0, u1, v0, v1, wSpring, wCrown, wTop, segs = 10, col = [1, 1, 1], tile = 2.0) {
    const span = u1 - u0;
    const mid = (u0 + u1) * 0.5;
    const rx = span * 0.5;
    const rz = Math.max(0.05, wCrown - wSpring);
    for (let i = 0; i < segs; i++) {
      const a0 = Math.PI * (1 - i / segs);
      const a1 = Math.PI * (1 - (i + 1) / segs);
      const x0 = mid + Math.cos(a0) * rx;
      const x1 = mid + Math.cos(a1) * rx;
      const z0 = wSpring + Math.sin(a0) * rz;
      const z1 = wSpring + Math.sin(a1) * rz;
      const fb0 = this.pt(x0, v0, z0), fb1 = this.pt(x1, v0, z1);
      const ft0 = this.pt(x0, v0, wTop), ft1 = this.pt(x1, v0, wTop);
      const bb0 = this.pt(x0, v1, z0), bb1 = this.pt(x1, v1, z1);
      const bt0 = this.pt(x0, v1, wTop), bt1 = this.pt(x1, v1, wTop);
      const inv = 1 / tile;
      // Front spandrel
      const nf = [this.s, -this.c, 0];
      pushQuad(out, fb0, fb1, ft1, ft0, nf,
        [x0 * inv, z0 * inv], [x1 * inv, z1 * inv], [x1 * inv, wTop * inv], [x0 * inv, wTop * inv], col);
      // Back spandrel
      const nb = [-this.s, this.c, 0];
      pushQuad(out, bb1, bb0, bt0, bt1, nb,
        [x1 * inv, z1 * inv], [x0 * inv, z0 * inv], [x0 * inv, wTop * inv], [x1 * inv, wTop * inv], col);
      // Top cap
      pushQuad(out, ft0, ft1, bt1, bt0, [0, 0, 1],
        [x0 * inv, v0 * inv], [x1 * inv, v0 * inv], [x1 * inv, v1 * inv], [x0 * inv, v1 * inv], col);
      // Curved soffit underside
      const ns = faceNormal(bb0, bb1, fb1);
      const cSof = [col[0] * 0.86, col[1] * 0.86, col[2] * 0.86];
      pushQuad(out, bb0, bb1, fb1, fb0, ns,
        [i / segs, 0], [(i + 1) / segs, 0], [(i + 1) / segs, (v1 - v0) * inv], [i / segs, (v1 - v0) * inv], cSof);
    }
  }
  // Pitched gable prism running along U (ridge centered at vMid, sloping down to v0 & v1)
  gableRoof(out, u0, u1, v0, v1, wEave, wRidge, col = [1, 1, 1], tile = 1.8) {
    const vm = (v0 + v1) * 0.5;
    const inv = 1 / tile;
    const e00 = this.pt(u0, v0, wEave), e10 = this.pt(u1, v0, wEave);
    const e01 = this.pt(u0, v1, wEave), e11 = this.pt(u1, v1, wEave);
    const r0 = this.pt(u0, vm, wRidge), r1 = this.pt(u1, vm, wRidge);
    const slopeL = Math.hypot((v1 - v0) * 0.5, wRidge - wEave);
    const ns = faceNormal(e00, e10, r1);
    pushQuad(out, e00, e10, r1, r0, ns, [0, 0], [(u1 - u0) * inv, 0], [(u1 - u0) * inv, slopeL * inv], [0, slopeL * inv], col);
    const nn = faceNormal(e11, e01, r0);
    pushQuad(out, e11, e01, r0, r1, nn, [0, 0], [(u1 - u0) * inv, 0], [(u1 - u0) * inv, slopeL * inv], [0, slopeL * inv], col);
    // Underside eaves closure
    const cDark = [col[0] * 0.72, col[1] * 0.72, col[2] * 0.72];
    pushQuad(out, e10, e00, r0, r1, [-ns[0], -ns[1], -ns[2]], [0, 0], [1, 0], [1, 1], [0, 1], cDark);
    pushQuad(out, e01, e11, r1, r0, [-nn[0], -nn[1], -nn[2]], [0, 0], [1, 0], [1, 1], [0, 1], cDark);
  }
  // Gable triangle wall filling U face
  gableWall(out, u, v0, v1, wEave, wRidge, facingPosU = true, col = [1, 1, 1], tile = 2.4) {
    const vm = (v0 + v1) * 0.5;
    const a = this.pt(u, v0, wEave), b = this.pt(u, v1, wEave), c = this.pt(u, vm, wRidge);
    const inv = 1 / tile;
    if (facingPosU) {
      pushTri(out, a, b, c, [this.c, this.s, 0], [0, 0], [(v1 - v0) * inv, 0], [(v1 - v0) * 0.5 * inv, (wRidge - wEave) * inv], col);
    } else {
      pushTri(out, b, a, c, [-this.c, -this.s, 0], [0, 0], [(v1 - v0) * inv, 0], [(v1 - v0) * 0.5 * inv, (wRidge - wEave) * inv], col);
    }
  }
}

export function addCyl(out, cx, cy, z0, z1, rBot, rTop = rBot, segs = 12, col = [1, 1, 1], tile = 1.6, capped = true, aoBot = 1.0) {
  if (z1 <= z0 + 1e-5) return;
  const h = z1 - z0;
  const dr = rBot - rTop;
  const sl = Math.hypot(h, dr) || 1;
  const nz = dr / sl;
  const nr = h / sl;
  const cTop = col;
  const cBot = aoBot < 0.999 ? [col[0] * aoBot, col[1] * aoBot, col[2] * aoBot] : col;
  const inv = 1 / tile;
  const circ = Math.PI * (rBot + rTop);
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const ca0 = Math.cos(a0), sa0 = Math.sin(a0);
    const ca1 = Math.cos(a1), sa1 = Math.sin(a1);
    const p0 = [cx + ca0 * rBot, cy + sa0 * rBot, z0];
    const p1 = [cx + ca1 * rBot, cy + sa1 * rBot, z0];
    const p2 = [cx + ca1 * rTop, cy + sa1 * rTop, z1];
    const p3 = [cx + ca0 * rTop, cy + sa0 * rTop, z1];
    const n = [Math.cos(am) * nr, Math.sin(am) * nr, nz];
    const u0 = (i / segs) * circ * inv;
    const u1 = ((i + 1) / segs) * circ * inv;
    if (rTop < 1e-4) {
      pushTri(out, p0, p1, [cx, cy, z1], n, [u0, 0], [u1, 0], [(u0 + u1) * 0.5, sl * inv], cBot, cBot, cTop);
    } else if (rBot < 1e-4) {
      pushTri(out, [cx, cy, z0], p2, p3, n, [(u0 + u1) * 0.5, 0], [u1, sl * inv], [u0, sl * inv], cBot, cTop, cTop);
    } else {
      pushQuad(out, p0, p1, p2, p3, n, [u0, 0], [u1, 0], [u1, sl * inv], [u0, sl * inv], cBot, cBot, cTop, cTop);
    }
    if (capped && rTop > 1e-4) {
      pushTri(out, [cx, cy, z1], p3, p2, [0, 0, 1], [0, 0], [ca0 * rTop * inv, sa0 * rTop * inv], [ca1 * rTop * inv, sa1 * rTop * inv], cTop);
    }
    if (capped && rBot > 1e-4) {
      pushTri(out, [cx, cy, z0], p1, p0, [0, 0, -1], [0, 0], [ca1 * rBot * inv, sa1 * rBot * inv], [ca0 * rBot * inv, sa0 * rBot * inv], cBot);
    }
  }
}

export function addSphere(out, cx, cy, cz, rx, ry = rx, rz = rx, segU = 10, segV = 6, col = [1, 1, 1]) {
  const pushSmoothTri = (a, b, c, na, nb, nc, uva, uvb, uvc) => {
    out.pos.push(a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1]);
    out.nor.push(na[0], na[2], -na[1], nb[0], nb[2], -nb[1], nc[0], nc[2], -nc[1]);
    out.uv.push(uva[0], uva[1], uvb[0], uvb[1], uvc[0], uvc[1]);
    out.col.push(col[0], col[1], col[2], col[0], col[1], col[2], col[0], col[1], col[2]);
  };
  const invX = 1 / Math.max(1e-5, rx), invY = 1 / Math.max(1e-5, ry), invZ = 1 / Math.max(1e-5, rz);
  const sNorm = (dx, dy, dz) => {
    const nx = dx * invX, ny = dy * invY, nz = dz * invZ;
    const l = Math.hypot(nx, ny, nz) || 1;
    return [nx / l, ny / l, nz / l];
  };
  for (let iv = 0; iv < segV; iv++) {
    const phi0 = -Math.PI * 0.5 + (iv / segV) * Math.PI;
    const phi1 = -Math.PI * 0.5 + ((iv + 1) / segV) * Math.PI;
    const cp0 = Math.cos(phi0), sp0 = Math.sin(phi0);
    const cp1 = Math.cos(phi1), sp1 = Math.sin(phi1);
    for (let iu = 0; iu < segU; iu++) {
      const th0 = (iu / segU) * Math.PI * 2;
      const th1 = ((iu + 1) / segU) * Math.PI * 2;
      const ct0 = Math.cos(th0), st0 = Math.sin(th0);
      const ct1 = Math.cos(th1), st1 = Math.sin(th1);
      const p00 = [cx + ct0 * cp0 * rx, cy + st0 * cp0 * ry, cz + sp0 * rz];
      const p10 = [cx + ct1 * cp0 * rx, cy + st1 * cp0 * ry, cz + sp0 * rz];
      const p11 = [cx + ct1 * cp1 * rx, cy + st1 * cp1 * ry, cz + sp1 * rz];
      const p01 = [cx + ct0 * cp1 * rx, cy + st0 * cp1 * ry, cz + sp1 * rz];
      const n00 = sNorm(ct0 * cp0, st0 * cp0, sp0);
      const n10 = sNorm(ct1 * cp0, st1 * cp0, sp0);
      const n11 = sNorm(ct1 * cp1, st1 * cp1, sp1);
      const n01 = sNorm(ct0 * cp1, st0 * cp1, sp1);
      const u0 = iu / segU, u1 = (iu + 1) / segU, v0 = iv / segV, v1 = (iv + 1) / segV;
      if (iv === 0) {
        pushSmoothTri(p00, p11, p01, n00, n11, n01, [u0, v0], [u1, v1], [u0, v1]);
      } else if (iv === segV - 1) {
        pushSmoothTri(p00, p10, p01, n00, n10, n01, [u0, v0], [u1, v0], [u0, v1]);
      } else {
        pushSmoothTri(p00, p10, p11, n00, n10, n11, [u0, v0], [u1, v0], [u1, v1]);
        pushSmoothTri(p00, p11, p01, n00, n11, n01, [u0, v0], [u1, v1], [u0, v1]);
      }
    }
  }
}

// Craggy, stratified, fractured alpine granite boulder with weathered ledges, mossy crowns & stitched normals.
// Uses 3D-continuous ridge/strata harmonics on unit sphere directions (zero pole pinching, zero Play-Doh eggs!).
export function addGraniteBoulder(out, cx, cy, cz, rx, ry, rz, seed, col, waterZ = null, segU = 18, segV = 12) {
  const cols = segU + 1, rows = segV + 1;
  const pts = new Array(rows * cols);
  const norms = new Array(rows * cols);
  const crev = new Float32Array(rows * cols);

  const disp = (dx, dy, dz) => {
    // 3D-continuous angular cleavage planes & ridge folds (identical at poles & wrap seam!)
    const a1 = Math.sin(dx * 2.4 + dy * 1.9 + dz * 1.6 + seed * 1.7);
    const a2 = Math.cos(dx * 3.8 - dy * 3.1 + dz * 2.5 - seed * 2.3);
    const a3 = Math.sin(dx * 6.2 + dy * 5.4 - dz * 4.8 + seed * 3.1);
    const ridge1 = 1.0 - Math.abs(a1);
    const ridge2 = 1.0 - Math.abs(a2);
    // Horizontal alpine granite bedding strata ledges
    const strata = Math.sin(dz * 9.5 + a1 * 1.8 + seed * 1.3);
    const stepLedge = strata * 0.055 + Math.max(0, Math.abs(strata) - 0.65) * 0.09;
    // Slight angular cleavage flattening on 2 natural fracture axes
    const cleave = Math.max(0, dx * Math.cos(seed) + dy * Math.sin(seed) + dz * 0.35 - 0.55) * 0.24;
    const r = 0.86 + ridge1 * 0.24 + ridge2 * 0.14 + a3 * 0.055 + stepLedge - cleave;
    const cVal = Math.max(0, 1.0 - ridge1 * 0.55 - ridge2 * 0.45);
    return [r, cVal];
  };

  for (let iv = 0; iv <= segV; iv++) {
    const ph = -Math.PI * 0.5 + (iv / segV) * Math.PI;
    const sp = Math.sin(ph), cp = Math.cos(ph);
    // Broad natural granite shoulder / slightly terraced crown
    const zScale = sp > 0.30 ? (0.86 - (sp - 0.30) * 0.14) : 1.0;
    for (let iu = 0; iu <= segU; iu++) {
      const th = (iu === segU ? 0 : iu / segU) * Math.PI * 2;
      const dx = Math.cos(th) * cp, dy = Math.sin(th) * cp, dz = sp;
      const [r, cVal] = disp(dx, dy, dz);
      const idx = iv * cols + iu;
      pts[idx] = [cx + dx * rx * r, cy + dy * ry * r, cz + dz * rz * r * zScale];
      norms[idx] = [0, 0, 0];
      crev[idx] = cVal;
    }
  }
  const accumFace = (i0, i1, i2) => {
    const a = pts[i0], b = pts[i1], c = pts[i2];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [i0, i1, i2]) {
      norms[k][0] += nx; norms[k][1] += ny; norms[k][2] += nz;
    }
  };
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const i00 = iv * cols + iu;
      const i10 = iv * cols + iu + 1;
      const i11 = (iv + 1) * cols + iu + 1;
      const i01 = (iv + 1) * cols + iu;
      if (iv === 0) accumFace(i00, i11, i01);
      else if (iv === segV - 1) accumFace(i00, i10, i01);
      else { accumFace(i00, i10, i11); accumFace(i00, i11, i01); }
    }
  }
  for (let iv = 0; iv <= segV; iv++) {
    const a = norms[iv * cols], b = norms[iv * cols + segU];
    const sx = a[0] + b[0], sy = a[1] + b[1], sz = a[2] + b[2];
    a[0] = b[0] = sx; a[1] = b[1] = sy; a[2] = b[2] = sz;
  }
  for (let k = 0; k < norms.length; k++) {
    const n = norms[k];
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    n[0] /= nl; n[1] /= nl; n[2] /= nl;
  }
  const vCol = new Array(rows * cols);
  for (let iv = 0; iv <= segV; iv++) {
    for (let iu = 0; iu <= segU; iu++) {
      const idx = iv * cols + iu;
      const p = pts[idx], n = norms[idx];
      const nz = n[2];
      const moss = Math.max(0, nz - 0.44) * 0.62;
      const strataVar = 0.86 + 0.18 * Math.sin(p[2] * 4.6 + seed * 1.4);
      const crevAO = 1.0 - crev[idx] * 0.24;
      const wetBase = waterZ !== null ? (1.0 - Math.max(0, Math.min(1, (p[2] - waterZ) / 0.68))) * 0.22 : 0.0;
      const shade = (0.78 + 0.28 * Math.max(0, nz)) * strataVar * crevAO * (1.0 - wetBase);
      vCol[idx] = [
        Math.max(0.042, col[0] * shade * (1 - moss * 0.40)),
        Math.max(0.046, col[1] * shade * (1 + moss * 0.24)),
        Math.max(0.040, col[2] * shade * (1 - moss * 0.48)),
      ];
    }
  }
  const emitSmoothTri = (i0, i1, i2, uv0, uv1, uv2) => {
    const a = pts[i0], b = pts[i1], c = pts[i2];
    const na = norms[i0], nb = norms[i1], nc = norms[i2];
    const ca = vCol[i0], cb = vCol[i1], cc = vCol[i2];
    out.pos.push(a[0], a[2], -a[1], b[0], b[2], -b[1], c[0], c[2], -c[1]);
    out.nor.push(na[0], na[2], -na[1], nb[0], nb[2], -nb[1], nc[0], nc[2], -nc[1]);
    out.uv.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    out.col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
  };
  const uvTileU = Math.max(2.0, (rx + ry) * 1.15);
  const uvTileV = Math.max(1.5, rz * 1.35);
  for (let iv = 0; iv < segV; iv++) {
    const v0 = (iv / segV) * uvTileV, v1 = ((iv + 1) / segV) * uvTileV;
    for (let iu = 0; iu < segU; iu++) {
      const u0 = (iu / segU) * uvTileU, u1 = ((iu + 1) / segU) * uvTileU;
      const i00 = iv * cols + iu;
      const i10 = iv * cols + iu + 1;
      const i11 = (iv + 1) * cols + iu + 1;
      const i01 = (iv + 1) * cols + iu;
      if (iv === 0) {
        emitSmoothTri(i00, i11, i01, [u0, v0], [u1, v1], [u0, v1]);
      } else if (iv === segV - 1) {
        emitSmoothTri(i00, i10, i01, [u0, v0], [u1, v0], [u0, v1]);
      } else {
        emitSmoothTri(i00, i10, i11, [u0, v0], [u1, v0], [u1, v1]);
        emitSmoothTri(i00, i11, i01, [u0, v0], [u1, v1], [u0, v1]);
      }
    }
  }
}

// Smooth beam segment between two 3D Z-up points.
export function addBeam(out, p0, p1, radius, col = [1, 1, 1], sides = 6) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const tx = dx / len, ty = dy / len, tz = dz / len;
  const ux0 = Math.abs(tz) < 0.9 ? 0 : 1, uy0 = 0, uz0 = Math.abs(tz) < 0.9 ? 1 : 0;
  let bx = ty * uz0 - tz * uy0, by = tz * ux0 - tx * uz0, bz = tx * uy0 - ty * ux0;
  const bl = Math.hypot(bx, by, bz) || 1;
  bx /= bl; by /= bl; bz /= bl;
  const nx = by * tz - bz * ty, ny = bz * tx - bx * tz, nz = bx * ty - by * tx;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const ox0 = (bx * c0 + nx * s0) * radius, oy0 = (by * c0 + ny * s0) * radius, oz0 = (bz * c0 + nz * s0) * radius;
    const ox1 = (bx * c1 + nx * s1) * radius, oy1 = (by * c1 + ny * s1) * radius, oz1 = (bz * c1 + nz * s1) * radius;
    const q0 = [p0[0] + ox0, p0[1] + oy0, p0[2] + oz0];
    const q1 = [p0[0] + ox1, p0[1] + oy1, p0[2] + oz1];
    const q2 = [p1[0] + ox1, p1[1] + oy1, p1[2] + oz1];
    const q3 = [p1[0] + ox0, p1[1] + oy0, p1[2] + oz0];
    pushQuad(out, q0, q1, q2, q3, faceNormal(q0, q1, q2), [0, 0], [1, 0], [1, len], [0, len], col);
  }
}

// Raised curved path ribbon following terrain height function zFn(x, y).
// walkOut: a bucket that also gets the ribbon's walkable tops (the paving and its curbs), the very triangles that
// are drawn, so feet stand on the paving rather than on the land under it.
export function addPathRibbon(out, pts, width, zFn, {
  zOffset = 0.042, skirt = 0.09, col = [1, 1, 1], tileU = 1.6, tileV = 1.6,
  curbOut = null, curbW = 0.16, curbH = 0.03, curbCol = [0.88, 0.84, 0.77], walkOut = null,
} = {}) {
  if (!pts || pts.length < 2) return;
  const hw = width * 0.5;
  let dist = 0;
  const left = [], right = [], normals = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    if (i > 0) dist += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    let tx = next[0] - prev[0], ty = next[1] - prev[1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl; ty /= tl;
    const nx = -ty, ny = tx;
    normals.push([nx, ny, dist]);
    const lx = p[0] + nx * hw, ly = p[1] + ny * hw;
    const rx = p[0] - nx * hw, ry = p[1] - ny * hw;
    const zc = zFn(p[0], p[1]);
    const zl = Math.max(zc - 0.06, zFn(lx, ly));
    const zr = Math.max(zc - 0.06, zFn(rx, ry));
    const zTop = Math.max(zc, (zl + zr) * 0.5) + zOffset;
    left.push([lx, ly, zTop]);
    right.push([rx, ry, zTop]);
  }
  const cEdge = [col[0] * 0.90, col[1] * 0.90, col[2] * 0.90];
  for (let i = 0; i < pts.length - 1; i++) {
    const l0 = left[i], l1 = left[i + 1], r0 = right[i], r1 = right[i + 1];
    const d0 = normals[i][2] / tileV, d1 = normals[i + 1][2] / tileV;
    const uw = width / tileU;
    const nTop = faceNormal(r0, r1, l1);
    pushQuad(out, r0, r1, l1, l0, nTop, [0, d0], [0, d1], [uw, d1], [uw, d0], col);
    if (walkOut) pushQuad(walkOut, r0, r1, l1, l0, nTop, [0, d0], [0, d1], [uw, d1], [uw, d0], col);
    if (skirt > 0) {
      const lb0 = [l0[0], l0[1], l0[2] - skirt], lb1 = [l1[0], l1[1], l1[2] - skirt];
      const rb0 = [r0[0], r0[1], r0[2] - skirt], rb1 = [r1[0], r1[1], r1[2] - skirt];
      pushQuad(out, l0, l1, lb1, lb0, faceNormal(l0, l1, lb1), [0, d0], [0, d1], [0.2, d1], [0.2, d0], cEdge);
      pushQuad(out, r1, r0, rb0, rb1, faceNormal(r1, r0, rb0), [0, d1], [0, d0], [0.2, d0], [0.2, d1], cEdge);
    }
    if (curbOut && curbW > 0) {
      const [nx0, ny0] = normals[i];
      const [nx1, ny1] = normals[i + 1];
      for (const side of [-1, 1]) {
        const a0 = side > 0 ? l0 : r0;
        const a1 = side > 0 ? l1 : r1;
        const i0 = [a0[0], a0[1], a0[2] + curbH];
        const i1 = [a1[0], a1[1], a1[2] + curbH];
        const o0 = [a0[0] + side * nx0 * curbW, a0[1] + side * ny0 * curbW, a0[2] + curbH];
        const o1 = [a1[0] + side * nx1 * curbW, a1[1] + side * ny1 * curbW, a1[2] + curbH];
        const ob0 = [o0[0], o0[1], o0[2] - skirt - curbH];
        const ob1 = [o1[0], o1[1], o1[2] - skirt - curbH];
        if (walkOut) pushQuad(walkOut, i0, i1, o1, o0, [0, 0, 1], [0, d0], [0, d1], [0.25, d1], [0.25, d0], curbCol);
        if (side > 0) {
          pushQuad(curbOut, i0, i1, o1, o0, [0, 0, 1], [0, d0], [0, d1], [0.25, d1], [0.25, d0], curbCol);
          pushQuad(curbOut, o0, o1, ob1, ob0, [nx0, ny0, 0], [0, d0], [0, d1], [0.25, d1], [0.25, d0], curbCol);
        } else {
          pushQuad(curbOut, o0, o1, i1, i0, [0, 0, 1], [0, d0], [0, d1], [0.25, d1], [0.25, d0], curbCol);
          pushQuad(curbOut, o1, o0, ob0, ob1, [-nx0, -ny0, 0], [0, d1], [0, d0], [0.25, d0], [0.25, d1], curbCol);
        }
      }
    }
  }
}

// Resample polyline to evenly spaced points with tangent & distance.
export function samplePolyline(pts, step) {
  const out = [];
  if (!pts || pts.length < 2) return out;
  let accum = 0;
  let nextAt = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const segLen = Math.hypot(dx, dy);
    if (segLen < 1e-5) continue;
    const tx = dx / segLen, ty = dy / segLen;
    while (nextAt <= accum + segLen) {
      const f = (nextAt - accum) / segLen;
      out.push({ x: a[0] + dx * f, y: a[1] + dy * f, tx, ty, nx: -ty, ny: tx, d: nextAt });
      nextAt += step;
    }
    accum += segLen;
  }
  return out;
}

// Fast 2D polygon / polyline distance helpers for terrain SDF carving & planting exclusion.
export function polyBounds(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const x = poly[i][0], y = poly[i][1];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return [x0, y0, x1, y1];
}

export function pointInPoly(x, y, poly, bb = null) {
  if (bb && (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3])) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) {
      inside = !inside;
    }
  }
  return inside;
}

export function distSqToSeg(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-10) return (x - ax) ** 2 + (y - ay) ** 2;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
  const px = ax + t * dx, py = ay + t * dy;
  return (x - px) ** 2 + (y - py) ** 2;
}

export function signedDistPoly(x, y, poly, bb = null, maxR = Infinity) {
  if (bb && maxR < Infinity) {
    if (x < bb[0] - maxR || x > bb[2] + maxR || y < bb[1] - maxR || y > bb[3] + maxR) return maxR;
  }
  const checkInside = !bb || (x >= bb[0] && x <= bb[2] && y >= bb[1] && y <= bb[3]);
  let best = Infinity;
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const dx = xi - xj, dy = yi - yj;
    const l2 = dx * dx + dy * dy;
    let d2;
    if (l2 < 1e-10) {
      const ex = x - xj, ey = y - yj;
      d2 = ex * ex + ey * ey;
    } else {
      let t = ((x - xj) * dx + (y - yj) * dy) / l2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const px = x - (xj + t * dx), py = y - (yj + t * dy);
      d2 = px * px + py * py;
    }
    if (d2 < best) best = d2;
    if (checkInside && ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-12) + xi)) {
      inside = !inside;
    }
  }
  const d = Math.sqrt(best);
  return inside ? -d : d;
}

export function distToPolyline(x, y, pts, bb = null, maxR = Infinity) {
  if (bb && maxR < Infinity) {
    if (x < bb[0] - maxR || x > bb[2] + maxR || y < bb[1] - maxR || y > bb[3] + maxR) return maxR;
  }
  let best = Infinity;
  const last = pts.length - 1;
  for (let i = 0; i < last; i++) {
    const ax = pts[i][0], ay = pts[i][1];
    const dx = pts[i + 1][0] - ax, dy = pts[i + 1][1] - ay;
    const l2 = dx * dx + dy * dy;
    let d2;
    if (l2 < 1e-10) {
      const ex = x - ax, ey = y - ay;
      d2 = ex * ex + ey * ey;
    } else {
      let t = ((x - ax) * dx + (y - ay) * dy) / l2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const px = x - (ax + t * dx), py = y - (ay + t * dy);
      d2 = px * px + py * py;
    }
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

export function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / ((b - a) || 1e-6)));
  return t * t * (3 - 2 * t);
}

// Deterministic 2D value noise for terrain, mountains, pebbles & foliage variation.
export function hash2(ix, iy) {
  let n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy), b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

export function fbm2(x, y, oct = 4) {
  let v = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < oct; i++) {
    v += noise2(x * freq, y * freq) * amp;
    freq *= 2.03; amp *= 0.5;
  }
  return v;
}
