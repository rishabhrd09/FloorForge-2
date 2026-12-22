// Dream Lake City — the residents' head (used by ./cast.js in place of the people kit's head).
//
// A parametric human head, built in the kit's rest space (metres, y up, face towards -z, eyes near y 1.667):
//   - the skin is ONE structured grid (azimuth x rings) cast onto a sculpted implicit surface: the kit's own cranium
//     (so every kit hair mesh still sits on it) smoothly joined to a face built from anatomical masses (brow ridge,
//     cheekbones, cheek pads, muzzle, lips, nose bridge / tip / alae, chin, mandible) and to the body's own neck;
//   - separate eyeballs with a corneal bulge (on the kit's eye bones: gaze), upper / lower lids with a real margin
//     (the upper on the lid bones: blinks), tear line, a lash strip, modelled ears;
//   - every grid vertex keeps a canonical (u, v): features land on the same texels for everybody, so ONE small shared
//     face-detail texture (./cast-head-tex.js) carries creases, lip border and pores for all residents;
//   - per resident, a smooth rest-space deformation (proportions, nose, lips, jaw, cheeks, age) is applied to a
//     canonical head of their class (sex x age band), so no two residents share a face.
import * as THREE from 'three';

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const G = (d, s) => Math.exp(-((d / s) ** 2));

// polynomial smooth min / max (k = blend width, metres)
function smin(a, b, k) { const h = clamp01(0.5 + (0.5 * (b - a)) / k); return lerp(b, a, h) - k * h * (1 - h); }
function smax(a, b, k) { return -smin(-a, -b, k); }
// ellipsoid distance (approximate, good near the surface)
function sdEll(x, y, z, cx, cy, cz, rx, ry, rz) {
  const qx = (x - cx) / rx, qy = (y - cy) / ry, qz = (z - cz) / rz;
  const k0 = Math.hypot(qx, qy, qz), k1 = Math.hypot(qx / rx, qy / ry, qz / rz);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}
// round cone between two points (radii ra, rb)
function sdCone(x, y, z, ax, ay, az, bx, by, bz, ra, rb) {
  const px = x - ax, py = y - ay, pz = z - az, ux = bx - ax, uy = by - ay, uz = bz - az;
  const l2 = ux * ux + uy * uy + uz * uz, t = clamp01((px * ux + py * uy + pz * uz) / l2);
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t);
}

export const HC = [0, 1.655, -0.05];          // the centre the skin rays start from (inside the skull)

// ---------------------------------------------------------------------------------------------------------------------
// The kit's cranium as a radial map about HC (max radius per cell; face, ears and neck left out, holes filled).
// ---------------------------------------------------------------------------------------------------------------------
const SK = { nt: 24, np: 36 };
const _skullCache = new WeakMap();
export function skullMap(geo) {
  if (_skullCache.has(geo)) return _skullCache.get(geo);
  const P = geo.attributes.position.array, C = (geo.attributes.aPartMask || geo.attributes.color).array;
  const n = P.length / 3, map = new Float32Array(SK.nt * SK.np), has = new Uint8Array(SK.nt * SK.np);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    if (y < 1.6 || C[i * 3] < 200) continue;
    if (z < -0.085 && y < 1.73) continue;                                          // the face
    if (Math.abs(x) > 0.062 && y > 1.59 && y < 1.71 && z > -0.085 && z < 0.012) continue;   // the ears
    const dx = x - HC[0], dy = y - HC[1], dz = z - HC[2], r = Math.hypot(dx, dy, dz);
    const th = Math.acos(dy / r), ph = Math.atan2(dx, -dz);
    const ti = Math.min(SK.nt - 1, Math.floor((th / Math.PI) * SK.nt));
    const pi = ((Math.floor(((ph + Math.PI) / (2 * Math.PI)) * SK.np) % SK.np) + SK.np) % SK.np;
    const c = ti * SK.np + pi;
    if (r > map[c]) { map[c] = r; has[c] = 1; }
  }
  // fill the holes by diffusion, then two passes of smoothing (a cell max is a little lumpy)
  for (let it = 0; it < 200; it++) {
    for (let t = 0; t < SK.nt; t++) for (let p = 0; p < SK.np; p++) {
      const c = t * SK.np + p;
      if (has[c] === 1) continue;
      let s = 0, w = 0;
      for (const [dt, dp] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const tt = t + dt;
        if (tt < 0 || tt >= SK.nt) continue;
        const cc = tt * SK.np + ((p + dp + SK.np) % SK.np);
        if (has[cc] || it > 0) { s += map[cc]; w++; }
      }
      if (w) { map[c] = s / w; if (!has[c]) has[c] = 2; }
    }
  }
  for (let it = 0; it < 2; it++) {
    const src = map.slice();
    for (let t = 0; t < SK.nt; t++) for (let p = 0; p < SK.np; p++) {
      let s = src[t * SK.np + p] * 2, w = 2;
      for (const [dt, dp] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const tt = t + dt;
        if (tt < 0 || tt >= SK.nt) continue;
        s += src[tt * SK.np + ((p + dp + SK.np) % SK.np)]; w++;
      }
      map[t * SK.np + p] = s / w;
    }
  }
  const look = (th, ph) => {
    const ft = clamp01(th / Math.PI) * SK.nt - 0.5, fp = ((ph + Math.PI) / (2 * Math.PI)) * SK.np - 0.5;
    const t0 = Math.max(0, Math.min(SK.nt - 1, Math.floor(ft))), t1 = Math.min(SK.nt - 1, t0 + 1), wt = clamp01(ft - t0);
    const p0 = ((Math.floor(fp) % SK.np) + SK.np) % SK.np, p1 = (p0 + 1) % SK.np, wp = fp - Math.floor(fp);
    return lerp(lerp(map[t0 * SK.np + p0], map[t0 * SK.np + p1], wp), lerp(map[t1 * SK.np + p0], map[t1 * SK.np + p1], wp), wt);
  };
  const out = { look };
  _skullCache.set(geo, out);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Canonical classes. A class fixes the masses of the face; the resident's own proportions come later (deform()).
//   sex 0 female / 1 male; age band 0 child, 1 teen / young adult, 2 adult, 3 middle-aged, 4 elder.
// ---------------------------------------------------------------------------------------------------------------------
export function classParams(sex, band) {
  const m = sex ? 1 : 0, ch = band === 0 ? 1 : 0, el = band === 4 ? 1 : band === 3 ? 0.4 : 0;
  return {
    sex: m, band, child: ch, elder: el,
    brow: (0.0035 + 0.003 * m) * (1 - 0.7 * ch),             // brow ridge projection
    jawW: 0.050 + 0.006 * m - 0.006 * ch,                      // gonion half width
    jawY: 1.585 + 0.004 * ch,
    chin: 0.017 + 0.004 * m - 0.004 * ch,
    cheekPad: 1 + 0.6 * ch + 0.15 * (1 - m),
    noseLen: 1 - 0.45 * ch, noseW: 1 + 0.06 * m - 0.12 * ch, bridge: 1 + 0.15 * m - 0.6 * ch,
    lipU: 1 + 0.1 * (1 - m) - 0.25 * el, lipL: 1 + 0.12 * (1 - m) - 0.2 * el,
  };
}

export function makeField(cp, skull) {
  const m = cp.sex;
  const eyeX = 0.0315, eyeY = 1.667, eyeZ = -0.128;
  const nl = cp.noseLen, nw = cp.noseW, br = cp.bridge;
  const tipY = 1.6745 - 0.046 * nl, tipZ = -0.1505 - 0.0225 * (0.55 + 0.45 * nl);
  return (x, y, z) => {
    const ax = Math.abs(x);
    // ---- cranium (the kit's: the hair meshes fit it), pulled in where the face is built ------------------------
    const dx = x - HC[0], dy = y - HC[1], dz = z - HC[2], r = Math.hypot(dx, dy, dz) || 1e-6;
    const th = Math.acos(Math.max(-1, Math.min(1, dy / r))), ph = Math.atan2(dx, -dz);
    const faceDir = smooth(-0.35, 0.05, -dz / r) * smooth(0.55, 0.15, dy / r);
    let f = r - (skull.look(th, ph) - 0.028 * faceDir);
    // ---- face masses ----------------------------------------------------------------------------------------------
    // the facial mask: forehead to chin
    let face = sdEll(ax, y, z, 0, 1.652, -0.090, 0.063, 0.088, 0.060);
    // mandible: the lower face's sides, flat beneath, the angle of the jaw
    const jaw = sdEll(ax, y, z, 0, cp.jawY + 0.003, -0.068, cp.jawW + 0.004, 0.036, 0.074);
    face = smin(face, smax(jaw, cp.jawY - 0.03 - y + 0.02 * smooth(-0.14, -0.04, z), 0.008), 0.014);
    // muzzle (the dental arch under the lips)
    face = smin(face, sdEll(ax, y, z, 0, 1.597, -0.112, 0.034, 0.03, 0.034), 0.012);
    // chin
    face = smin(face, sdEll(ax, y, z, 0, 1.568, -0.128, cp.chin + 0.004, 0.017, 0.019), 0.010);
    // cheekbones and cheek pads
    face = smin(face, sdEll(ax, y, z, 0.047, 1.650, -0.108, 0.022, 0.013, 0.021), 0.012);
    face = smin(face, sdEll(ax, y, z, 0.036, 1.617, -0.118, 0.021, 0.023, 0.020 * cp.cheekPad), 0.012);
    // brow ridge
    face = smin(face, sdEll(ax, y, z, 0.026, 1.690, -0.131 - cp.brow, 0.026, 0.009, 0.012), 0.010);
    // eye sockets (the eyeballs and lids are separate geometry: the skin here only has to stay behind them)
    face = smax(face, -sdEll(ax, y, z, eyeX, eyeY + 0.001, eyeZ - 0.004, 0.0205, 0.0165, 0.016), 0.006);
    // ---- nose ---------------------------------------------------------------------------------------------------
    let nose = sdCone(ax * (1.15 / nw), y, z, 0, 1.672, -0.140 - 0.004 * br, 0, tipY + 0.004, tipZ + 0.0055, 0.0042, 0.0062);
    nose = smin(nose, sdEll(ax, y, z, 0, tipY, tipZ + 0.0075, 0.0078 * nw, 0.0072, 0.0078), 0.004);
    nose = smin(nose, sdEll(ax, y, z, 0.0122 * nw, tipY - 0.0095, -0.1505, 0.0066 * nw, 0.0056, 0.0074), 0.004);
    nose = smin(nose, sdCone(ax, y, z, 0, tipY - 0.004, tipZ + 0.006, 0, tipY - 0.0135, -0.149, 0.0032, 0.0032), 0.003);
    face = smin(face, nose, 0.005);
    // ---- lips ---------------------------------------------------------------------------------------------------
    const bow = 0.0012 * G(ax - 0.006, 0.004) - 0.0006 * G(ax, 0.0025);     // Cupid's bow
    const up = sdEll(ax, y - bow, z, 0, 1.6002, -0.1445 - 0.0018 * cp.lipU, 0.0255, 0.0058 * cp.lipU, 0.0085);
    const lo = sdEll(ax, y, z, 0, 1.5852, -0.1435 - 0.002 * cp.lipL, 0.0215, 0.0068 * cp.lipL, 0.0092);
    face = smin(face, smin(up, lo, 0.002), 0.004);
    // the mouth line (stomion), the corners tucked in
    const slit = Math.max(Math.abs(y - 1.5918 - 0.0012 * smooth(0.012, 0.025, ax)) - 0.0004, ax - 0.0245, -0.1 - z);
    face = smax(face, -slit, 0.0016);
    face = smax(face, -sdEll(ax, y, z, 0.0262, 1.5925, -0.137, 0.0035, 0.004, 0.006), 0.003);
    // ---- neck ---------------------------------------------------------------------------------------------------
    const neck = Math.max(Math.hypot(x / 0.056, (z + 0.036) / 0.058) - 1, 0) * 0.056 + Math.max(0, 0 * y) + (y > 1.64 ? (y - 1.64) : 0);
    // ---- together -----------------------------------------------------------------------------------------------
    f = smin(f, face, 0.012);
    const kn = lerp(0.006, 0.026, smooth(-0.09, -0.02, z));
    f = smin(f, neck, kn);
    return f;
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// The skin grid: NU around (dense at the face), NA rings from the crown down to the jaw (rays from HC), NB rings down
// the neck (level rays from the neck's axis). Canonical uv = grid position.
// ---------------------------------------------------------------------------------------------------------------------
export const GRID = { nu: 72, na: 42, nb: 6, yBot: 1.515 };
const azOf = (j) => { const t = (j / GRID.nu) * 2 - 1, c = 1.25; return (Math.PI * (t + c * t * t * t)) / (1 + c); };
// polar density: most rings between the hairline and the chin
const POLAR = (() => {
  const N = 400, acc = new Float32Array(N + 1);
  for (let i = 1; i <= N; i++) { const x = (i - 0.5) / N; acc[i] = acc[i - 1] + 0.35 + 1.9 * smooth(0.2, 0.33, x) * smooth(1.0, 0.9, x); }
  const tot = acc[N];
  return (s) => { const v = s * tot; let lo = 0, hi = N; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (acc[md] < v) lo = md; else hi = md; } return (lo + (v - acc[lo]) / Math.max(1e-9, acc[hi] - acc[lo])) / N; };
})();
const thetaEnd = (ph) => lerp(1.95, 2.72, ((1 + Math.cos(ph)) / 2) ** 1.6);

function rayHit(F, ox, oy, oz, dx, dy, dz, tMax) {
  let t = tMax, prev = F(ox + dx * t, oy + dy * t, oz + dz * t);
  const step = 0.003;
  while (t > 0) {
    const t2 = t - step, v = F(ox + dx * t2, oy + dy * t2, oz + dz * t2);
    if (v < 0 && prev >= 0) { let a = t2, b = t; for (let k = 0; k < 14; k++) { const md = (a + b) / 2; if (F(ox + dx * md, oy + dy * md, oz + dz * md) < 0) a = md; else b = md; } return (a + b) / 2; }
    prev = v; t = t2;
  }
  return 0.05;
}
function gradN(F, x, y, z, out) {
  const e = 0.0006;
  const gx = F(x + e, y, z) - F(x - e, y, z), gy = F(x, y + e, z) - F(x, y - e, z), gz = F(x, y, z + e) - F(x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
}

// Canonical skin of one class: positions, normals, uv; ring-major (ring i, column j) plus the crown pole at the end.
export function buildSkin(F) {
  const { nu, na, nb } = GRID, nv = na + nb;
  const pos = new Float32Array((nu * nv + 1) * 3), nrm = new Float32Array((nu * nv + 1) * 3), uv = new Float32Array((nu * nv + 1) * 2);
  const n = [0, 0, 0];
  const put = (k, x, y, z, u, v) => {
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
    gradN(F, x, y, z, n); nrm[k * 3] = n[0]; nrm[k * 3 + 1] = n[1]; nrm[k * 3 + 2] = n[2];
    uv[k * 2] = u; uv[k * 2 + 1] = v;
  };
  for (let j = 0; j < nu; j++) {
    const ph = azOf(j), sp = Math.sin(ph), cp = Math.cos(ph), te = thetaEnd(ph);
    let ys = 0;
    for (let i = 0; i < na; i++) {
      const th = te * POLAR((i + 1) / na);
      const dx = Math.sin(th) * sp, dy = Math.cos(th), dz = -Math.sin(th) * cp;
      const t = rayHit(F, HC[0], HC[1], HC[2], dx, dy, dz, 0.2);
      const y = HC[1] + dy * t;
      put(i * nu + j, HC[0] + dx * t, y, HC[2] + dz * t, j / nu, (i + 1) / nv);
      ys = y;
    }
    for (let i = 0; i < nb; i++) {
      const y = lerp(ys, GRID.yBot, (i + 1) / nb), oz = -0.036;
      const t = rayHit(F, 0, y, oz, sp, 0, -cp, 0.12);
      put((na + i) * nu + j, sp * t, y, oz - cp * t, j / nu, (na + i + 1) / nv);
    }
  }
  const top = nu * nv;
  const tt = rayHit(F, HC[0], HC[1], HC[2], 0, 1, 0, 0.2);
  put(top, HC[0], HC[1] + tt, HC[2], 0.5, 0);
  return { pos, nrm, uv, nu, nv, top };
}

// triangle list of the skin grid, every `s`-th ring and column (LODs share the vertices)
export function skinIndex(sk, s = 1) {
  const { nu, nv, top } = sk, out = [];
  const cols = []; for (let j = 0; j < nu; j += s) cols.push(j);
  const rows = []; for (let i = 0; i < nv; i += s) rows.push(i);
  if (rows[rows.length - 1] !== nv - 1) rows.push(nv - 1);
  const id = (i, j) => i * nu + j;
  for (let c = 0; c < cols.length; c++) out.push(top, id(rows[0], cols[(c + 1) % cols.length]), id(rows[0], cols[c]));
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < cols.length; c++) {
    const j0 = cols[c], j1 = cols[(c + 1) % cols.length], a = id(rows[r], j0), b = id(rows[r], j1), cc = id(rows[r + 1], j0), d = id(rows[r + 1], j1);
    out.push(a, b, d, a, d, cc);
  }
  return out;
}
