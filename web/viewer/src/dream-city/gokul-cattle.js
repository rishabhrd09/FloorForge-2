// Dream Lake City — Gokul: the cows and calves of Nand Baba's gaushala (spec dream.gokul.gaushala.cows), sculpted as
// gentle Indian zebu (Gir / Sahiwal / Tharparkar types): hump, deep dewlap, long folding ears, curved horns, big dark
// kohl-rimmed eyes, a tasselled tail, a bead necklace with a brass bell. Static poses (standing, lying, calves), all in
// the one cattle draw.
import { lin, mulc, mixc, fbm, clamp, TAU } from './gokul-kit.js';

const COATS = {
  white: { base: lin('#e9e4d8'), shade: lin('#a9a397'), belly: lin('#f4f0e6'), patch: null },
  grey: { base: lin('#bdb8ae'), shade: lin('#6f6a63'), belly: lin('#d8d3c9'), patch: null },
  fawn: { base: lin('#c89a68'), shade: lin('#8a6240'), belly: lin('#e2c9a4'), patch: null },
  red: { base: lin('#9a4a26'), shade: lin('#5e2a14'), belly: lin('#c98a5e'), patch: lin('#f0e6d6') },
};
const HORN = lin('#3a332c'), HOOF = lin('#2a2420'), MUZZLE = lin('#2e2826'), EYE = lin('#100c0a'), EYERIM = lin('#2a201a'), PINK = lin('#c89488');

export function buildCattle(K, gk) {
  const S = K.sampler;
  const gh = (x, y) => (S?.terrainMeshHeight ? S.terrainMeshHeight(x, y) : S?.landHeight ? S.landHeight(x, y) : gk.z);
  for (const [i, c] of gk.gaushala.cows.entries()) {
    const calf = c.pose.startsWith('calf');
    const lying = c.pose.includes('lying');
    cow(K, c.pos[0], c.pos[1], gh(c.pos[0], c.pos[1]) + 0.03, c.yaw, { coat: COATS[c.coat] || COATS.white, calf, lying, seed: i * 7.3, bell: !calf, garland: i === 1 });
    K.obst.cyl(c.pos[0], c.pos[1], gh(c.pos[0], c.pos[1]), gh(c.pos[0], c.pos[1]) + (lying ? 0.9 : 1.5), calf ? 0.45 : lying ? 0.75 : 0.65, 8);
  }
}

function cow(K, x, y, z, yaw, { coat, calf, lying, seed, bell, garland }) {
  const B = K.cattle;
  const s = calf ? 0.58 : 1;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  // local (u forward, v left, w up) -> plan
  const P = (u, v, w) => [x + (u * cy - v * sy) * s, y + (u * sy + v * cy) * s, z + w * s];
  const lowB = lying ? -0.52 : 0;                     // the body drops when lying
  const headUp = lying ? 0.1 : 0;
  const coatAt = (px, py, pz, k = 0) => {
    // darker over the hump/neck/rump top, lighter belly, soft mottling, patches on red coats
    const n = fbm(px * 2.3 + seed, py * 2.3 + pz * 1.7);
    let c = mixc(coat.base, coat.belly, clamp(0.5 - k * 0.9, 0, 1));
    c = mixc(c, coat.shade, clamp(k * 0.6 + (n - 0.5) * 0.4, 0, 0.75));
    if (coat.patch && fbm(px * 1.3 + seed * 2, py * 1.1 + pz * 1.4) > 0.62) c = mixc(c, coat.patch, 0.85);
    return c;
  };
  const blobC = (u, v, w, r, kTop = 0.3, opts = {}) => {
    const c = P(u, v, w);
    B.blob(c, [r[0] * s, r[1] * s, r[2] * s], (nx, ny, nz) => coatAt(c[0] + nx, c[1] + ny, c[2] + nz, nz * kTop + (opts.k || 0)), { seg: opts.seg || 12, ring: opts.ring || 8, yaw, bump: opts.bump });
  };
  const tubeC = (pts, r, col, opts = {}) => B.tube(pts.map(([u, v, w]) => P(u, v, w)), typeof r === 'function' ? (t) => { const q = r(t); return Array.isArray(q) ? [q[0] * s, q[1] * s] : q * s; } : r * s,
    { seg: opts.seg || 8, rings: opts.rings || 6, col: typeof col === 'function' ? col : () => col, up: opts.up || [0, 0, 1] });

  // ---- body: one lofted barrel along the spine (rump -> withers), a rounded rump, the hump, the dewlap ----------------------
  const bw = 1.0 + lowB;
  const L = calf ? 0.92 : 1;                                     // calves are short in the barrel
  const spine = [[-0.86 * L, 0, bw + 0.06], [-0.55 * L, 0, bw + 0.04], [-0.05 * L, 0, bw - 0.02], [0.45 * L, 0, bw + 0.03], [0.74 * L, 0, bw + 0.05]];
  const R = (t) => {
    // [half-width, half-height] along the spine: rump, flank, belly (deepest), chest, neck root
    const k = [[0.17, 0.22], [0.27, 0.31], [0.3, 0.36], [0.27, 0.35], [0.19, 0.26]];
    const f = t * 4, i0 = Math.min(3, Math.floor(f)), w = f - i0, sm = w * w * (3 - 2 * w);
    return [k[i0][0] + (k[i0 + 1][0] - k[i0][0]) * sm, k[i0][1] + (k[i0 + 1][1] - k[i0][1]) * sm];
  };
  B.tube(spine.map(([u, v, w]) => P(u, v, w)), (t) => { const r = R(t); return [r[0] * s * (calf ? 0.88 : 1), r[1] * s]; },
    { seg: 16, rings: 16, caps: false, col: (t, ph, p) => coatAt(p[0], p[1], p[2], Math.sin(ph) * 0.55 + (t > 0.7 ? 0.15 : 0)),
      shape: (t, ph) => 1 + 0.1 * Math.max(0, -Math.sin(ph)) * Math.sin(Math.min(1, t * 1.25) * Math.PI) - 0.04 * Math.max(0, Math.sin(ph)) * Math.abs(Math.cos(ph)) });
  blobC(-0.84 * L, 0, bw + 0.05, [0.12, 0.18, 0.23], 0.6, { seg: 12, ring: 8 });                     // rump end, closes the loft

  if (!calf) {
    blobC(0.42, 0, bw + 0.27, [0.16, 0.12, 0.13], 1.0, { k: 0.35, seg: 12, ring: 8 });             // zebu hump
    tubeC([[0.98, 0, bw + 0.02 + headUp], [0.84, 0, bw - 0.2], [0.62, 0, bw - 0.33]], (t) => [0.028, 0.05 + 0.07 * Math.sin(t * Math.PI)], (t, ph, p) => coatAt(p[0], p[1], p[2], -0.2), { seg: 8, rings: 8 });   // dewlap
  }
  // ---- neck and head ----------------------------------------------------------------------------------------------------
  const nb = [0.66 * L, 0, bw + 0.08], hd = [1.0 * L + (calf ? 0.02 : 0), 0, bw + 0.3 + headUp];
  tubeC([nb, [0.84 * L, 0, bw + 0.2 + headUp * 0.5], hd], (t) => [0.17 - t * 0.075, 0.24 - t * 0.12], (t, ph, p) => coatAt(p[0], p[1], p[2], 0.3 + Math.sin(ph) * 0.35), { seg: 12, rings: 7 });
  const hdir = lying ? [0.8, -0.6] : [0.5, -0.866];               // down the face (u, w)
  const fl = calf ? 0.3 : 0.4;                                     // face length
  const muz = [hd[0] + hdir[0] * fl, 0, hd[2] + hdir[1] * fl];
  // the long zebu face: a loft from the poll to the muzzle, broad at the eyes, narrow at the nose
  tubeC([[hd[0] - hdir[0] * 0.05, 0, hd[2] - hdir[1] * 0.05], [hd[0] + hdir[0] * fl * 0.45, 0, hd[2] + hdir[1] * fl * 0.45], muz],
    (t) => [0.1 - t * 0.03, 0.095 - t * 0.03], (t, ph, p) => mixc(coatAt(p[0], p[1], p[2], 0.15), coat.shade, Math.max(0, t - 0.7) * 1.2), { seg: 12, rings: 8, up: [-hdir[1], 0, hdir[0]] });
  blobC(hd[0], 0, hd[2] + 0.03, [0.1, 0.105, 0.09], 0.25, { seg: 12, ring: 8 });                    // poll and forehead
  B.blob(P(muz[0] + hdir[0] * 0.015, 0, muz[2] + hdir[1] * 0.015), [0.055 * s, 0.062 * s, 0.05 * s], (nx, ny, nz) => mixc(MUZZLE, lin('#7a6a62'), Math.max(0, nz) * 0.7 + 0.1), { seg: 10, ring: 7, yaw });
  for (const sd of [-1, 1]) {
    B.blob(P(muz[0] + hdir[0] * 0.07, sd * 0.03, muz[2] + hdir[1] * 0.07 + 0.01), [0.014 * s, 0.01 * s, 0.012 * s], () => lin('#0a0808'), { seg: 6, ring: 4, yaw });
    // big gentle eyes, set on the sides of the broad forehead, with a dark kohl rim and a catch-light
    const e = [hd[0] + hdir[0] * 0.07, sd * 0.088, hd[2] + hdir[1] * 0.07 + 0.035];
    B.blob(P(e[0], e[1], e[2]), [0.04 * s, 0.024 * s, 0.032 * s], () => EYERIM, { seg: 10, ring: 6, yaw });
    B.blob(P(e[0] + 0.004, e[1] + sd * 0.012, e[2]), [0.032 * s, 0.017 * s, 0.026 * s], () => EYE, { seg: 10, ring: 6, yaw });
    B.blob(P(e[0] + 0.012, e[1] + sd * 0.026, e[2] + 0.01), [0.007 * s, 0.003 * s, 0.006 * s], () => [0.95, 0.95, 0.92], { seg: 5, ring: 3, yaw });
    // long pendulous ears folding down beside the face (Gir), pink inside
    const eb = [hd[0] - 0.03, sd * 0.09, hd[2] + 0.06];
    const ear = calf ? 0.16 : 0.22;
    tubeC([eb, [eb[0] + 0.03, sd * 0.15, eb[2] - 0.04], [eb[0] + 0.07, sd * 0.155, eb[2] - ear * 0.6], [eb[0] + 0.11, sd * 0.13, eb[2] - ear]], (t) => [0.036 * Math.sin(0.25 + t * 2.4) + 0.01, 0.011], (t, ph) => (Math.cos(ph) * sd < -0.3 ? PINK : coatAt(eb[0], eb[1], eb[2], 0.45)), { seg: 8, rings: 7, up: [0, sd, 0] });
    // horns curving out, up and back (adults)
    if (!calf) {
      const hb = [hd[0] - 0.05, sd * 0.07, hd[2] + 0.11];
      tubeC([hb, [hb[0] - 0.02, sd * 0.15, hb[2] + 0.06], [hb[0] - 0.07, sd * 0.18, hb[2] + 0.16], [hb[0] - 0.13, sd * 0.14, hb[2] + 0.21]], (t) => 0.034 - t * 0.028, (t) => mixc(HORN, lin('#8a7a62'), t * 0.7), { seg: 8, rings: 7 });
    }
  }
  // ---- legs ---------------------------------------------------------------------------------------------------------------
  const legCol = (t, ph, p) => mixc(coatAt(p[0], p[1], p[2], 0.2), coat.shade, t * 0.3);
  const hoof = (p) => { B.blob(P(p[0] + 0.02, p[1], p[2] + 0.035), [0.06 * s, 0.05 * s, 0.045 * s], () => HOOF, { seg: 8, ring: 5, yaw }); };
  const lg = calf ? 1.18 : 1;                                       // calves stand tall on their legs
  if (!lying) {
    const leg = (pts, r0, r1) => tubeC(pts.map(([u, v, w]) => [u, v, w < 0.95 ? w * lg : w]), (t) => (t < 0.4 ? r0 - (r0 - r1) * Math.sin((t / 0.4) * Math.PI / 2) : r1 - (t - 0.4) * 0.02 + 0.01 * Math.exp(-((t - 0.62) ** 2) / 0.003)), legCol, { seg: 10, rings: 14 });
    for (const sd of [-1, 1]) {
      const fv = sd * 0.14, hv = sd * 0.15;
      leg([[0.46 * L, fv, bw - 0.2], [0.5 * L, fv, 0.62], [0.47 * L, fv, 0.36], [0.49 * L, fv, 0.06]], 0.1, 0.045);
      hoof([0.5 * L, fv, 0.0]);
      leg([[-0.6 * L, hv, bw - 0.22], [-0.52 * L, hv, 0.62], [-0.66 * L, hv, 0.4], [-0.61 * L, hv, 0.06]], 0.15, 0.045);
      hoof([-0.61 * L, hv, 0.0]);
    }
    if (!calf) B.blob(P(-0.32, 0, bw - 0.36), [0.09 * s, 0.08 * s, 0.06 * s], (nx, ny, nz) => mixc(PINK, coat.belly, Math.max(0, nz) * 0.7), { seg: 8, ring: 5, yaw });
  } else {
    // folded: forelegs tucked under the chest, hind legs folded along one side
    for (const sd of [-1, 1]) {
      tubeC([[0.5, sd * 0.14, 0.22], [0.26, sd * 0.2, 0.1], [0.46, sd * 0.22, 0.07]], 0.065, legCol, { seg: 10, rings: 8 });
      hoof([0.48, sd * 0.22, 0.02]);
    }
    blobC(-0.45, 0.2, 0.3, [0.26, 0.11, 0.17], 0.3, { seg: 12, ring: 8 });
    tubeC([[-0.5, 0.3, 0.2], [-0.2, 0.38, 0.1], [0.05, 0.37, 0.07]], (t) => 0.1 - t * 0.045, legCol, { seg: 10, rings: 8 });
    hoof([0.08, 0.37, 0.03]);
    tubeC([[-0.55, -0.2, 0.25], [-0.35, -0.3, 0.1], [-0.05, -0.3, 0.07]], 0.07, legCol, { seg: 10, rings: 8 });
  }
  // ---- tail with its switch -------------------------------------------------------------------------------------------------
  const tl = lying ? [[-0.82, 0, bw + 0.15], [-0.95, 0.15, 0.3], [-0.7, 0.4, 0.06]] : [[-0.82, 0, bw + 0.18], [-0.9, 0.03, bw - 0.2], [-0.88, 0.06, 0.45]];
  tubeC(tl, (t) => 0.035 - t * 0.02, (t, ph, p) => coatAt(p[0], p[1], p[2], 0.3), { seg: 6, rings: 6 });
  const te = tl[2];
  B.blob(P(te[0], te[1], te[2] - (lying ? 0 : 0.08)), [0.04 * s, 0.04 * s, lying ? 0.04 * s : 0.12 * s], () => lin('#1e1a16'), { seg: 6, ring: 5, yaw });
  // ---- adornment: bead necklace with a brass bell, a marigold garland on the favourite ----------------------------------
  if (bell) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const p = P(0.74 + Math.sin(a) * 0.02, Math.cos(a) * 0.15, bw + 0.08 + Math.sin(a) * 0.14 - 0.05 + headUp * 0.4);
      B.blob(p, [0.014 * s, 0.014 * s, 0.014 * s], () => (i % 2 ? lin('#c02a1e') : lin('#1d5fa8')), { seg: 4, ring: 3 });
    }
    const bp = P(0.8, 0, bw - 0.14 + headUp * 0.4);
    K.brass.lathe(bp[0], bp[1], bp[2] - 0.07 * s, [[0.04 * s, 0], [0.035 * s, 0.03 * s], [0.02 * s, 0.07 * s], [0.0, 0.08 * s]], 8, lin('#c99a42'));
  }
  if (garland) {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * TAU;
      K.flower(P(0.7 + Math.sin(a) * 0.04, Math.cos(a) * 0.2, bw + 0.12 + Math.sin(a) * 0.2 - 0.1), 0.035 * s, i % 3 === 0 ? 'yellow' : 'marigold');
    }
    // a red tilak spot on the forehead
    B.blob(P(hd[0] + hdir[0] * 0.05 + 0.08, 0, hd[2] + 0.12), [0.012, 0.03, 0.03], () => lin('#c0201a'), { seg: 5, ring: 4, yaw });
  }
}
