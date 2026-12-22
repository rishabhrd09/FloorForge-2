// Dream Lake City — Gokul: the cows and calves of Nand Baba's gaushala (spec dream.gokul.gaushala.cows), sculpted as
// gentle Indian zebu (Gir / Sahiwal / Tharparkar types): hump, deep dewlap, long folding ears, curved horns, big dark
// eyes with lashes, jointed legs on cloven hooves, a tasselled tail, a bead necklace with a brass bell. Poses: standing,
// lying, calves. One cattle draw; idle life (head turns, ear flicks, tail swishes, chewing, a calf nuzzling) runs in
// the vertex shader from per-vertex rig data (Bucket.rig: part id + pivot), see gokul.js.
import { lin, mulc, mixc, fbm, clamp, TAU } from './gokul-kit.js';
import { Sculpt } from './gokul-sdf.js';

const COATS = {
  white: { base: lin('#e9e4d8'), shade: lin('#a9a397'), belly: lin('#f4f0e6'), patch: null },
  grey: { base: lin('#bdb8ae'), shade: lin('#6f6a63'), belly: lin('#d8d3c9'), patch: null },
  fawn: { base: lin('#c89a68'), shade: lin('#8a6240'), belly: lin('#e2c9a4'), patch: null },
  red: { base: lin('#9a4a26'), shade: lin('#5e2a14'), belly: lin('#c98a5e'), patch: lin('#f0e6d6') },
};
const HORN = lin('#3a332c'), HOOF = lin('#2a2420'), MUZZLE = lin('#2e2826'), EYE = lin('#0c0908'), EYERIM = lin('#2a201a'), PINK = lin('#c89488'), LASH = lin('#15110e'), LIP = lin('#8a7a72');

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

const RIG = { none: 0, head: 1, earL: 2, earR: 3, tail: 4, chew: 5 };

function cow(K, x, y, z, yaw, { coat, calf, lying, seed, bell, garland }) {
  const B = K.cattle;
  const s = calf ? 0.58 : 1;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  // local (u forward, v left, w up) -> plan
  const P = (u, v, w) => [x + (u * cy - v * sy) * s, y + (u * sy + v * cy) * s, z + w * s];
  const lowB = lying ? -0.52 : 0;                     // the body drops when lying
  const headUp = lying ? 0.1 : 0;
  const phase = (seed * 0.137) % 1;
  const rig = (part, pv) => B.rig(part, pv, yaw, phase, calf ? 1 : lying ? 2 : 0);
  rig(RIG.none, [x, y, z]);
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
    { seg: opts.seg || 8, rings: opts.rings || 6, col: typeof col === 'function' ? col : () => col, up: opts.up || [0, 0, 1], shape: opts.shape });

  // ---- the skin: one smooth signed-distance sculpt (barrel, rump, hip and pin bones, hump, brisket, dewlap, neck,
  // head, legs with knee / hock / fetlock, udder) polygonised once; colour from the coat, rig weight fades in up the neck
  const bw = 1.0 + lowB;
  const L = calf ? 0.9 : 1;                                      // calves are short in the barrel
  const nb = [0.62 * L, 0, bw + 0.08], hd = [1.0 * L + (calf ? 0.02 : 0), 0, bw + 0.3 + headUp];
  const hk = calf ? 1.22 : 1;                                     // calves: a bigger head for their size, bigger eyes
  const hdir = lying ? [0.8, -0.6] : [0.5, -0.866];               // down the face (u, w)
  const fl = calf ? 0.32 : 0.46;                                   // face length
  const muz = [hd[0] + hdir[0] * fl, 0, hd[2] + hdir[1] * fl];
  const lg = calf ? 1.2 : 1;                                       // calves stand tall on their legs
  const S = new Sculpt();
  const TAG = { body: 0, head: 1, muzzle: 2, leg: 3, belly: 4 };
  {
    const spine = (t) => { // rump (t=0) to withers (t=1)
      const u = (-0.86 + 1.5 * t) * L, w = bw + 0.05 - 0.07 * Math.sin(t * Math.PI) + (t > 0.85 ? 0.02 : 0);
      return [u, 0, w];
    };
    const R = (t) => { const k = [[0.16, 0.21], [0.26, 0.3], [0.3, 0.36], [0.27, 0.35], [0.2, 0.27]], f = Math.min(3.999, t * 4), i0 = Math.floor(f), w = f - i0, sm = w * w * (3 - 2 * w); return [k[i0][0] + (k[i0 + 1][0] - k[i0][0]) * sm, k[i0][1] + (k[i0 + 1][1] - k[i0][1]) * sm]; };
    for (let i = 0; i <= 8; i++) {
      const t = i / 8, c = spine(t), r = R(t);
      S.ellipsoid([c[0], 0, c[2] - 0.04 * Math.sin(t * Math.PI)], [0.24, r[0] * (calf ? 0.86 : 1), r[1]], 0.12, TAG.body);
    }
    S.ellipsoid([-0.82 * L, 0, bw + 0.03], [0.17, 0.17, 0.23], 0.1, TAG.body);                         // rump
    for (const sd of [-1, 1]) {
      S.ellipsoid([-0.56 * L, sd * 0.19, bw + 0.1], [0.08, 0.06, 0.06], 0.05, TAG.body);                // hook bones
      S.ellipsoid([-0.88 * L, sd * 0.08, bw + 0.11], [0.05, 0.045, 0.045], 0.04, TAG.body);             // pin bones
      S.ellipsoid([0.42 * L, sd * 0.16, bw - 0.02], [0.16, 0.08, 0.2], 0.08, TAG.body);                 // shoulder
      S.ellipsoid([-0.62 * L, sd * 0.13, bw - 0.12], [0.2, 0.09, 0.24], 0.08, TAG.body);                // thigh
    }
    S.ellipsoid([0.6 * L, 0, bw - 0.14], [0.17, 0.17, 0.24], 0.1, TAG.body);                            // brisket
    if (!calf) {
      S.ellipsoid([0.4, 0, bw + 0.25], [0.19, 0.12, 0.16], 0.09, TAG.body);                            // zebu hump
      // the deep dewlap in soft folds from the throat to the brisket
      for (let i = 0; i <= 5; i++) { const t = i / 5; S.ellipsoid([0.98 - t * 0.42, 0, bw - 0.02 + headUp * (1 - t) - 0.36 * Math.sin(t * 2.2) ], [0.07, 0.04, 0.09 + 0.05 * Math.sin(t * Math.PI)], 0.06, TAG.body); }
    } else S.ellipsoid([0.42, 0, bw + 0.18], [0.12, 0.08, 0.06], 0.06, TAG.body);
    // neck
    S.cone(nb, [hd[0] - 0.06, 0, hd[2] - 0.05], 0.23, 0.12, 0.1, TAG.body);
    S.cone([nb[0] - 0.05, 0, nb[2] - 0.12], [hd[0] - 0.05, 0, hd[2] - 0.12], 0.18, 0.09, 0.1, TAG.body);
    // head: poll, rounded bulging forehead, long face, cheeks, jaw, broad muzzle
    const H = (f) => [hd[0] + hdir[0] * f, 0, hd[2] + hdir[1] * f];
    S.ellipsoid([hd[0], 0, hd[2] + 0.02], [0.1 * hk, 0.1 * hk, 0.09 * hk], 0.05, TAG.head);
    S.ellipsoid(H(0.1), [0.09 * hk, 0.105 * hk, 0.1 * hk], 0.06, TAG.head);                              // the bulging Gir forehead
    S.cone(H(0.08), H(fl * 0.85), 0.085 * hk, 0.06 * hk, 0.05, TAG.head);
    for (const sd of [-1, 1]) S.ellipsoid([hd[0] + hdir[0] * 0.16 - 0.03, sd * 0.06 * hk, hd[2] + hdir[1] * 0.16 - 0.03], [0.08, 0.045, 0.07], 0.05, TAG.head);   // cheeks
    S.ellipsoid([muz[0] - hdir[0] * 0.02 - 0.03, 0, muz[2] - hdir[1] * 0.02 - 0.04], [0.09, 0.05, 0.04], 0.04, TAG.head);   // jaw
    S.ellipsoid([muz[0] + hdir[0] * 0.012, 0, muz[2] + hdir[1] * 0.012], [0.06 * hk, 0.072 * hk, 0.055 * hk], 0.04, TAG.muzzle);
    for (const sd of [-1, 1]) S.ellipsoid([hd[0] + hdir[0] * 0.07 - 0.005, sd * 0.085 * hk, hd[2] + hdir[1] * 0.07 + 0.065], [0.05, 0.03, 0.02], 0.03, TAG.head);   // brows
    // legs: upper limb, elbow / stifle, knee / hock, slim cannon, fetlock, sloped pastern
    const Lw = (w) => (w < 0.95 ? w * lg : w);
    if (!lying) for (const sd of [-1, 1]) {
      const fv = sd * 0.14, hv = sd * 0.15;
      const fore = [[0.46 * L, fv, bw - 0.12], [0.47 * L, fv, Lw(0.74)], [0.49 * L, fv, Lw(0.42)], [0.5 * L, fv, Lw(0.13)], [0.53 * L, fv, 0.05]];
      S.chain(fore, [0.12, 0.085, 0.05, 0.04, 0.036], 0.05, TAG.leg);
      S.ellipsoid([0.49 * L + 0.01, fv, Lw(0.42)], [0.06, 0.055, 0.065], 0.03, TAG.leg);               // knee
      S.ellipsoid([0.5 * L + 0.01, fv, Lw(0.13)], [0.05, 0.045, 0.05], 0.025, TAG.leg);                // fetlock
      const hind = [[-0.62 * L, hv, bw - 0.12], [-0.5 * L, hv, Lw(0.66)], [-0.7 * L, hv, Lw(0.44)], [-0.66 * L, hv, Lw(0.13)], [-0.63 * L, hv, 0.05]];
      S.chain(hind, [0.17, 0.1, 0.055, 0.04, 0.036], 0.06, TAG.leg);
      S.ellipsoid([-0.71 * L, hv, Lw(0.45)], [0.065, 0.045, 0.06], 0.03, TAG.leg);                      // point of the hock
      S.ellipsoid([-0.66 * L + 0.01, hv, Lw(0.13)], [0.05, 0.045, 0.05], 0.025, TAG.leg);
    } else {
      for (const sd of [-1, 1]) S.chain([[0.5, sd * 0.14, 0.24], [0.26, sd * 0.2, 0.1], [0.46, sd * 0.22, 0.07]], [0.08, 0.06, 0.045], 0.05, TAG.leg);
      S.ellipsoid([-0.45, 0.2, 0.3], [0.26, 0.13, 0.17], 0.08, TAG.body);
      S.chain([[-0.5, 0.3, 0.2], [-0.2, 0.38, 0.1], [0.05, 0.37, 0.07]], [0.1, 0.06, 0.045], 0.05, TAG.leg);
      S.chain([[-0.55, -0.2, 0.25], [-0.35, -0.3, 0.1], [-0.05, -0.3, 0.07]], [0.08, 0.06, 0.045], 0.05, TAG.leg);
    }
    if (!calf && !lying) {
      S.ellipsoid([-0.34, 0, bw - 0.36], [0.1, 0.09, 0.07], 0.05, TAG.belly);                         // udder
      for (const a of [-1, 1]) for (const b of [-1, 1]) S.cone([-0.34 + a * 0.04, b * 0.04, bw - 0.4], [-0.34 + a * 0.045, b * 0.045, bw - 0.46], 0.014, 0.01, 0.01, TAG.belly);
    }
  }
  const pivot = P(hd[0] - 0.08, 0, hd[2] - 0.04);
  {
    const nd = [hd[0] - nb[0], 0, hd[2] - nb[2]], ndl = Math.hypot(nd[0], nd[2]);
    const pl = [hd[0] - 0.08, 0, hd[2] - 0.04];
    const mzc = [muz[0], 0, muz[2]];
    const vox = 0.027 / s;
    const prevAnim = B.anim.slice();
    S.mesh(vox, (q, n, tag) => {
      // coat: darker along the top line, paler belly, mottled; dark muzzle with a paler lip; legs darken to the feet
      const wp = P(q[0], q[1], q[2]);
      let c = coatAt(wp[0], wp[1], wp[2], n[2] * 0.55 + (q[0] > 0.6 ? 0.1 : 0));
      if (tag === TAG.leg) c = mixc(c, coat.shade, clamp((0.75 - q[2]) * 0.5, 0, 0.45));
      if (tag === TAG.belly) c = mixc(c, PINK, 0.55);
      const dm = Math.hypot(q[0] - mzc[0], q[1], q[2] - mzc[2]);
      if (dm < 0.085 * hk) c = mixc(MUZZLE, LIP, clamp(-n[2], 0, 1) * 0.8 + clamp(n[2], 0, 1) * 0.3);
      else if (dm < 0.12 * hk) c = mixc(c, coat.shade, 0.5);
      // rig: weight fades in along the neck towards the head; the muzzle chews
      const along = ((q[0] - pl[0]) * nd[0] + (q[2] - pl[2]) * nd[2]) / ndl;
      const w = clamp((along + 0.12) / 0.2, 0, 1) * (q[2] > bw - 0.5 ? 1 : 0);
      B.anim[0] = pivot[0]; B.anim[1] = pivot[2]; B.anim[2] = -pivot[1];
      B.anim[3] = w > 0 ? (dm < 0.09 * hk ? 5 : 1) : 0; B.anim[4] = yaw; B.anim[5] = phase; B.anim[6] = calf ? 1 : lying ? 2 : 0; B.anim[7] = w * w * (3 - 2 * w);
      const cy2 = Math.cos(yaw), sy2 = Math.sin(yaw);
      B.v(wp, [n[0] * cy2 - n[1] * sy2, n[0] * sy2 + n[1] * cy2, n[2]], c);
    });
    for (let k = 0; k < 8; k++) B.anim[k] = prevAnim[k];
  }
  // ---- head details (rigged): nostrils, mouth line, eyes with lashes, folded ears, horns -------------------------------
  rig(RIG.chew, pivot);
  const mz = [muz[0] + hdir[0] * 0.012, 0, muz[2] + hdir[1] * 0.012];
  for (const sd of [-1, 1]) B.tube([P(mz[0] + hdir[0] * 0.055, sd * 0.022, mz[2] + hdir[1] * 0.055 + 0.012), P(mz[0] + hdir[0] * 0.05, sd * 0.045, mz[2] + hdir[1] * 0.05 - 0.006)], 0.008 * s, { seg: 5, rings: 1, col: lin('#060505') });
  B.tube([P(mz[0] + 0.025, -0.05, mz[2] - 0.048), P(mz[0] + 0.04, 0, mz[2] - 0.053), P(mz[0] + 0.025, 0.05, mz[2] - 0.048)], 0.005 * s, { seg: 4, rings: 4, col: lin('#1a1412') });
  rig(RIG.head, pivot);
  for (const sd of [-1, 1]) {
    // big gentle eyes on the sides of the broad forehead: brow, kohl-dark rim, a deep brown eye, a catch-light, lashes
    const e = [hd[0] + hdir[0] * 0.075, sd * 0.09 * hk, hd[2] + hdir[1] * 0.075 + 0.035];
    const er = calf ? 1.25 : 1;
    B.blob(P(e[0], e[1], e[2]), [0.042 * s * er, 0.024 * s * er, 0.034 * s * er], () => EYERIM, { seg: 12, ring: 7, yaw });
    B.blob(P(e[0] + 0.004, e[1] + sd * 0.012, e[2]), [0.034 * s * er, 0.018 * s * er, 0.028 * s * er], (nx, ny, nz) => mixc(EYE, lin('#3a2416'), Math.max(0, -nz) * 0.6), { seg: 12, ring: 7, yaw });
    B.blob(P(e[0] + 0.013, e[1] + sd * 0.028, e[2] + 0.011), [0.008 * s * er, 0.003 * s, 0.007 * s * er], () => [0.95, 0.95, 0.92], { seg: 5, ring: 3, yaw });
    for (let i = 0; i < 6; i++) {
      const t = (i - 2.5) / 2.5, ra = [e[0] + t * 0.03, e[1] + sd * 0.018, e[2] + 0.028 - t * t * 0.008];
      B.beam(P(...ra), P(ra[0] + t * 0.012 + 0.012, ra[1] + sd * 0.022, ra[2] + 0.02), 0.0028 * s, LASH, 3);
    }
    // long pendulous ears folding down beside the face (Gir), pink inside; they flick
    rig(sd > 0 ? RIG.earL : RIG.earR, pivot);
    const eb = [hd[0] - 0.03, sd * 0.1 * hk, hd[2] + 0.05];
    const ear = calf ? 0.2 : 0.25;
    tubeC([eb, [eb[0] + 0.03, sd * 0.17 * hk, eb[2] - 0.03], [eb[0] + 0.08, sd * 0.18 * hk, eb[2] - ear * 0.55], [eb[0] + 0.13, sd * 0.15 * hk, eb[2] - ear], [eb[0] + 0.12, sd * 0.12 * hk, eb[2] - ear * 1.06]],
      (t) => [0.04 * Math.sin(0.25 + t * 2.4) + 0.012, 0.012], (t, ph) => (Math.cos(ph) * sd < -0.3 ? PINK : coatAt(eb[0], eb[1], eb[2], 0.45)), { seg: 8, rings: 9, up: [0, sd, 0] });
    rig(RIG.head, pivot);
    // horns curving out, up and back (adults); little buds on calves
    const hb = [hd[0] - 0.05, sd * 0.075, hd[2] + 0.11];
    if (!calf) tubeC([hb, [hb[0] - 0.02, sd * 0.15, hb[2] + 0.06], [hb[0] - 0.07, sd * 0.19, hb[2] + 0.17], [hb[0] - 0.14, sd * 0.15, hb[2] + 0.23]], (t) => 0.036 - t * 0.03, (t) => mixc(HORN, lin('#8a7a62'), t * 0.7), { seg: 8, rings: 8 });
    else B.blob(P(hb[0], hb[1], hb[2] + 0.02), [0.02 * s, 0.02 * s, 0.025 * s], () => mixc(HORN, coat.base, 0.4), { seg: 6, ring: 4, yaw });
  }
  if (garland) B.blob(P(hd[0] + hdir[0] * 0.13 + 0.035, 0, hd[2] + hdir[1] * 0.13 + 0.095), [0.012, 0.028, 0.03], () => lin('#c0201a'), { seg: 5, ring: 4, yaw });   // tilak
  rig(RIG.none, null);
  // ---- cloven hooves and dew claws --------------------------------------------------------------------------------------
  const hoof = (u, v, w, toe = 0) => {
    for (const k of [-1, 1]) B.blob(P(u + 0.025 + toe, v + k * 0.022, w + 0.035), [0.058 * s, 0.026 * s, 0.04 * s], (nx, ny, nz) => mixc(HOOF, lin('#4a3e34'), Math.max(0, nz) * 0.4), { seg: 8, ring: 5, yaw });
    for (const k of [-1, 1]) B.blob(P(u - 0.04, v + k * 0.025, w + 0.1), [0.012 * s, 0.01 * s, 0.012 * s], () => HOOF, { seg: 4, ring: 3, yaw });
  };
  if (!lying) for (const sd of [-1, 1]) { hoof(0.53 * L, sd * 0.14, 0.0); hoof(-0.63 * L, sd * 0.15, 0.0); }
  else { for (const sd of [-1, 1]) hoof(0.46, sd * 0.22, 0.0, 0.02); hoof(0.06, 0.37, 0.0); }
  // ---- tail with its switch (rigged: swishes) ---------------------------------------------------------------------------
  const tl = lying ? [[-0.86, 0, bw + 0.14], [-0.97, 0.15, 0.32], [-0.72, 0.4, 0.06]] : [[-0.86, 0, bw + 0.16], [-0.93, 0.03, bw - 0.2], [-0.9, 0.06, 0.42]];
  rig(RIG.tail, P(...tl[0]));
  tubeC(tl, (t) => 0.036 - t * 0.022, (t, ph, p) => coatAt(p[0], p[1], p[2], 0.3), { seg: 6, rings: 8 });
  const te = tl[2];
  B.blob(P(te[0], te[1], te[2] - (lying ? 0 : 0.09)), [0.045 * s, 0.045 * s, lying ? 0.05 * s : 0.13 * s], () => lin('#1e1a16'), { seg: 7, ring: 5, yaw, bump: (nx, ny, nz) => 1 + 0.15 * Math.sin(nx * 9 + ny * 7) * (nz < 0 ? 1 : 0.3) });
  rig(RIG.none, null);
  // ---- adornment: bead necklace with a brass bell, a marigold garland on the favourite ----------------------------------
  if (bell) {
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const p = P(0.74 + Math.sin(a) * 0.02, Math.cos(a) * 0.16, bw + 0.08 + Math.sin(a) * 0.15 - 0.05 + headUp * 0.4);
      B.blob(p, [0.015 * s, 0.015 * s, 0.015 * s], () => (i % 2 ? lin('#c02a1e') : lin('#1d5fa8')), { seg: 4, ring: 3 });
    }
    const bp = P(0.8, 0, bw - 0.16 + headUp * 0.4);
    K.brass.lathe(bp[0], bp[1], bp[2] - 0.07 * s, [[0.042 * s, 0], [0.037 * s, 0.03 * s], [0.02 * s, 0.075 * s], [0.0, 0.085 * s]], 8, lin('#c99a42'));
  }
  if (garland) {
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      K.flower(P(0.7 + Math.sin(a) * 0.04, Math.cos(a) * 0.21, bw + 0.12 + Math.sin(a) * 0.21 - 0.1), 0.036 * s, i % 3 === 0 ? 'yellow' : 'marigold');
    }
  }
}
