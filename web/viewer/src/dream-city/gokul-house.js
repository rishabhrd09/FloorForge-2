// Dream Lake City — Gokul: Nand Bhavan, the courtyard house of Nand Baba and Yashoda Maiya (spec: dream.gokul.house).
//
// The building shell only (rooms are furnished by ./gokul-props.js): thick lime-washed mud walls on a raised plinth with a
// geru band, softly uneven (each face is a fine grid displaced by noise, crisp only at door and window reveals); flat
// mud roofs on round timber joists (visible inside, their ends in a rhythm outside) with soft parapets; a verandah
// (osara) round the courtyard on carved timber pillars and two-armed brackets under country clay-tile pent roofs
// (half-round covers and channels, course lips, valleys); post-and-lintel door frames with plank doors and brass
// bosses; one upper room over the gateway with a timber balcony and a hipped tile roof. No rounded-head openings.
import { Frame, lin, mulc, mixc, fbm, noise2, sstep, clamp, TAU } from './gokul-kit.js';
import { cellAt } from './gokul-atlas.js';

export const COL = {
  lime: lin('#efe6d0'), limeWarm: lin('#eadcc0'), limeShade: lin('#d9ccb0'), geru: lin('#9a4b2f'), geruDark: lin('#7d3a24'),
  mud: lin('#a8896a'), mudDark: lin('#7f644b'), lipai: lin('#a58d6c'), lipaiDark: lin('#8a7356'), soot: lin('#3c342d'),
  teak: lin('#7a5234'), teakDark: lin('#4e3220'), teakLight: lin('#9a6c45'), oldWood: lin('#6d5a45'), bamboo: lin('#b8a06c'),
  tile: lin('#b25a37'), tileDark: lin('#8a3f26'), tileLight: lin('#c9744a'), stone: lin('#c9b08a'), stoneDark: lin('#9c8566'),
  brass: lin('#c8963c'), iron: lin('#2c2a28'), earth: lin('#9c8263'), earthDark: lin('#7e6649'), thatch: lin('#b39a6a'),
};

// per-vertex wall tone: lime-wash with soft blotches, darker towards the foot, geru plinth band outside
function wallTone(x, y, w, side) {
  const n = fbm(x * 0.35 + y * 0.21, w * 0.45 + x * 0.05);
  let c = mixc(COL.lime, COL.limeWarm, clamp(n * 1.3 - 0.2, 0, 1));
  c = mulc(c, 0.95 + 0.07 * fbm(x * 2.1 + y * 1.7, w * 2.3));
  if (side.mud) c = mixc(c, mixc(COL.mud, COL.mudDark, clamp(n * 1.4 - 0.2, 0, 1)), side.mud);
  if (side.band != null && w < side.band) c = mixc(COL.geru, COL.geruDark, clamp(fbm(x * 1.3 + y, w * 3) - 0.35, 0, 1));
  else if (side.band != null && w < side.band + 0.05) c = COL.lime;
  if (side.dado != null && w < side.dado) c = mixc(COL.lipai, COL.lipaiDark, fbm(x * 0.9 + y * 0.8, w * 2.2) * 0.7);
  const foot = w - (side.foot ?? 0);
  c = mulc(c, 0.8 + 0.2 * sstep(-0.05, 0.6, foot));
  if (side.soot) {
    const d = Math.hypot(x - side.soot[0], y - side.soot[1]);
    const k = sstep(2.6, 0.2, d) * sstep(0.5, 2.6, w);
    c = mixc(c, COL.soot, k * 0.75);
  }
  return c;
}

/**
 * One mud wall in a frame F (house frame, w = 0 at the floor): segment a -> b ([u, v]), thickness t, base w0, top w1,
 * openings [{ at, w, sill, head, kind }], sides { left, right } tone settings (left = the side to the left of a -> b).
 * Faces are gridded (<= 0.5 m) and displaced along the normal by noise; jambs, heads and sills stay crisp.
 */
export function mudWall(K, F, wl, { w0 = 0, w1 = wl.h, left = {}, right = {}, coping = false, collide = true } = {}) {
  const [au, av] = wl.a, [bu, bv] = wl.b;
  const L = Math.hypot(bu - au, bv - av);
  const du = (bu - au) / L, dv = (bv - av) / L;
  const nu = -dv, nv = du;                  // left normal (local)
  const t2 = wl.t / 2;
  const ops = (wl.openings || []).map((o) => ({ s0: o.at - o.w / 2, s1: o.at + o.w / 2, b: Math.max(w0, o.sill ?? 0), h: Math.min(w1, o.head), kind: o.kind }));
  const sBr = new Set([0, L]), wBr = new Set([w0, w1]);
  for (const o of ops) { sBr.add(o.s0); sBr.add(o.s1); wBr.add(o.b); wBr.add(o.h); }
  for (const sd of [left, right]) { if (sd.band != null && sd.band > w0 && sd.band < w1) { wBr.add(sd.band); wBr.add(sd.band + 0.05); } if (sd.dado != null && sd.dado > w0 && sd.dado < w1) wBr.add(sd.dado); }
  const split = (arr, step) => {
    const a = [...arr].sort((x, y) => x - y), out = [];
    for (let i = 0; i < a.length - 1; i++) {
      const n = Math.max(1, Math.ceil((a[i + 1] - a[i]) / step - 1e-6));
      for (let k = 0; k < n; k++) out.push(a[i] + ((a[i + 1] - a[i]) * k) / n);
    }
    out.push(a[a.length - 1]);
    return out.filter((x, i, arr2) => i === 0 || x - arr2[i - 1] > 1e-4);
  };
  const S = split(sBr, 0.5), Wv = split(wBr, 0.5);
  const inOp = (s, w) => ops.some((o) => s > o.s0 + 1e-4 && s < o.s1 - 1e-4 && w > o.b + 1e-4 && w < o.h - 1e-4);
  // displacement fades to zero at openings and at the wall's ends (clean junctions / reveals)
  const edgeD = (s, w) => {
    let d = Math.min(s, L - s, (w - w0) * 3 + 0.4, (w1 - w) * 3 + 0.25);
    for (const o of ops) {
      const ds = s < o.s0 ? o.s0 - s : s > o.s1 ? s - o.s1 : 0, dw = w < o.b ? o.b - w : w > o.h ? w - o.h : 0;
      d = Math.min(d, Math.hypot(ds, dw));
    }
    return sstep(0.0, 0.35, d);
  };
  const seed = au * 3.1 + av * 1.7;
  const disp = (s, w, sgn) => {
    const e = edgeD(s, w);
    const n = (fbm(s * 0.9 + seed + sgn * 7.3, w * 0.9) - 0.5) * 0.045 + (noise2(s * 3.1 + sgn, w * 3.3) - 0.5) * 0.008;
    const batter = 0.02 * (1 - clamp((w - w0) / Math.max(0.5, w1 - w0), 0, 1));
    return (n + batter) * e;
  };
  const P = (s, w, sgn) => {
    const o = t2 + disp(s, w, sgn);
    return F.p(au + du * s + nu * o * sgn, av + dv * s + nv * o * sgn, w);
  };
  const toneAt = (s, w, side) => { const q = F.p(au + du * s, av + dv * s, 0); return wallTone(q[0], q[1], w, side); };
  const B = K.plaster;
  for (let i = 0; i < S.length - 1; i++) {
    for (let j = 0; j < Wv.length - 1; j++) {
      const s0 = S[i], s1 = S[i + 1], wa = Wv[j], wb = Wv[j + 1];
      if (inOp((s0 + s1) / 2, (wa + wb) / 2)) continue;
      for (const [sgn, side] of [[1, left], [-1, right]]) {
        if (side.skip) continue;
        const a = P(s0, wa, sgn), b = P(s1, wa, sgn), c = P(s1, wb, sgn), d = P(s0, wb, sgn);
        const col = [toneAt(s0, wa, side), toneAt(s1, wa, side), toneAt(s1, wb, side), toneAt(s0, wb, side)];
        B.quad(a, b, c, d, col, F.d(nu * sgn, nv * sgn, 0));
      }
    }
  }
  // reveals: jambs, heads, sills (plain lime, slightly shaded)
  const rev = mulc(COL.lime, 0.9);
  for (const o of ops) {
    const jamb = (s, dir) => B.quad(P(s, o.b, 1), P(s, o.b, -1), P(s, o.h, -1), P(s, o.h, 1), rev, F.d(du * dir, dv * dir, 0));
    jamb(o.s0, 1); jamb(o.s1, -1);
    if (o.h < w1 - 1e-4) B.quad(P(o.s0, o.h, 1), P(o.s1, o.h, 1), P(o.s1, o.h, -1), P(o.s0, o.h, -1), mulc(rev, 0.85), [0, 0, -1]);
    if (o.b > w0 + 1e-4) B.quad(P(o.s0, o.b, 1), P(o.s1, o.b, 1), P(o.s1, o.b, -1), P(o.s0, o.b, -1), rev, [0, 0, 1]);
  }
  // ends
  for (const [s, dir] of [[0, -1], [L, 1]]) B.quad(P(s, w0, 1), P(s, w0, -1), P(s, w1, -1), P(s, w1, 1), mulc(COL.lime, 0.92), F.d(du * dir, dv * dir, 0));
  // top: a soft rounded coping (parapets) or a flat top
  if (coping) {
    const nSeg = 4;
    for (let i = 0; i < S.length - 1; i++) {
      const s0 = S[i], s1 = S[i + 1];
      for (let k = 0; k < nSeg; k++) {
        const a0 = (k / nSeg) * Math.PI, a1 = ((k + 1) / nSeg) * Math.PI;
        const pt = (s, a) => { const o = Math.cos(a) * (t2 + 0.005), h = Math.sin(a) * 0.09; return F.p(au + du * s + nu * o, av + dv * s + nv * o, w1 + h); };
        const nA = F.d(nu * Math.cos(a0), nv * Math.cos(a0), Math.sin(a0)), nB = F.d(nu * Math.cos(a1), nv * Math.cos(a1), Math.sin(a1));
        const cc = mulc(COL.lime, 0.97 + 0.04 * noise2(s0 * 2, k));
        B.quadN(pt(s0, a0), pt(s1, a0), pt(s1, a1), pt(s0, a1), nA, nA, nB, nB, cc);
      }
    }
  } else B.quad(P(0, w1, 1), P(L, w1, 1), P(L, w1, -1), P(0, w1, -1), COL.lime, [0, 0, 1]);
  // collision: solid between door-like openings (windows stay solid)
  if (collide && K.obst) {
    const gaps = ops.filter((o) => o.kind === 'door' || o.kind === 'gate' || o.kind === 'passage').sort((x, y) => x.s0 - y.s0);
    let s = 0;
    const seg = (sa, sb) => {
      if (sb - sa < 0.02) return;
      const c0 = [au + du * sa, av + dv * sa], c1 = [au + du * sb, av + dv * sb];
      const p = (cc, o, w) => F.p(cc[0] + nu * o, cc[1] + nv * o, w);
      const T = t2 + 0.02;
      const Pts = [p(c0, -T, w0 - 0.2), p(c1, -T, w0 - 0.2), p(c1, T, w0 - 0.2), p(c0, T, w0 - 0.2), p(c0, -T, w1), p(c1, -T, w1), p(c1, T, w1), p(c0, T, w1)];
      const f = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]];
      for (const [a, b, c, d] of f) K.obst.quad(Pts[a], Pts[b], Pts[c], Pts[d]);
    };
    for (const o of gaps) { seg(s, o.s0); s = o.s1; if (o.h < w1) { /* above a door: solid lintel band */ const c0 = [au + du * o.s0, av + dv * o.s0], c1 = [au + du * o.s1, av + dv * o.s1]; const p = (cc, oo, w) => F.p(cc[0] + nu * oo, cc[1] + nv * oo, w); K.obst.quad(p(c0, -t2, o.h), p(c1, -t2, o.h), p(c1, -t2, w1), p(c0, -t2, w1)); K.obst.quad(p(c1, t2, o.h), p(c0, t2, o.h), p(c0, t2, w1), p(c1, t2, w1)); } }
    seg(s, L);
  }
  return { L, du, dv, nu, nv, ops };
}

/**
 * Country clay tiles over a planar trapezoid in frame F: eave edge from (xa0 .. xa1) at y = 0, top edge (xb0 .. xb1)
 * at y = H, in the plane's own coordinates mapped by `map(x, y, h)` -> plan point (h = height above the plane).
 * Half-round covers and channels at pitch p, courses of length cl with a lip at each lower edge.
 */
export function tilePlane(K, map, nrm, { xa0, xa1, xb0, xb1, H, p = 0.27, cl = 0.42, seed = 0 }) {
  const B = K.tile;
  const xmin = Math.min(xa0, xb0), xmax = Math.max(xa1, xb1);
  const yLo = (x) => {   // where the left / right sloping edges clip the rib
    let y0 = 0, y1 = H;
    if (x < xa0) y0 = Math.max(y0, H * (xa0 - x) / Math.max(1e-6, xa0 - xb0));
    if (x < xb0) y1 = Math.min(y1, H * (x - xa0) / Math.max(1e-6, xb0 - xa0));
    if (x > xa1) y0 = Math.max(y0, H * (x - xa1) / Math.max(1e-6, xb1 - xa1));
    if (x > xb1) y1 = Math.min(y1, H * (xa1 - x) / Math.max(1e-6, xa1 - xb1));
    return [y0, y1];
  };
  // profile across one pitch: cover (3 segs) + channel (1 seg)
  const PX = [0, 0.18, 0.5, 0.82, 1.0], PH = [0.0, 0.042, 0.058, 0.042, 0.0];
  const k0 = Math.floor(xmin / p), k1 = Math.ceil(xmax / p);
  const nCourse = Math.ceil(H / cl);
  for (let k = k0; k < k1; k++) {
    const xL = k * p, xR = (k + 1) * p, xm = (xL + xR) / 2;
    const [ry0, ry1] = yLo(xm);
    if (ry1 - ry0 < 0.05) continue;
    const hsh = Math.abs(Math.sin(k * 91.7 + seed * 13.1));
    for (let c = 0; c < nCourse; c++) {
      const ya = Math.max(ry0, c * cl), yb = Math.min(ry1, (c + 1) * cl);
      if (yb - ya < 0.03) continue;
      const tv = Math.abs(Math.sin(k * 12.9898 + c * 78.233 + seed) * 43758.5453) % 1;
      let base = mixc(COL.tileDark, COL.tileLight, 0.35 + 0.5 * tv);
      base = mixc(base, lin('#6f6a4c'), sstep(0.75, 1.0, fbm(xm * 0.4 + seed, ya * 0.5)) * 0.4);   // a little lichen
      if (hsh > 0.93) base = mulc(base, 0.82);
      const lipA = 0.028 * (ya === c * cl ? 1 : 0);
      // cover tile: sx over [xL, xm + small]; channel tile beneath [xm, xR]
      const cw = p * 0.62;   // cover width
      for (let s = 0; s < PX.length - 1; s++) {
        const x0 = xL + PX[s] * cw, x1 = xL + PX[s + 1] * cw;
        const h0 = PH[s] + 0.02, h1 = PH[s + 1] + 0.02;
        const sl = (h1 - h0) / (x1 - x0);
        const n0 = nrm(-sl * 0.9, 0), n1 = nrm(-sl * 0.9, 0);
        const lipB = 0;
        const uvs = [cellAt('tile', (s / 4), 0.05), cellAt('tile', ((s + 1) / 4), 0.05), cellAt('tile', ((s + 1) / 4), 0.95), cellAt('tile', (s / 4), 0.95)];
        B.quadN(map(x0, ya, h0 + lipA), map(x1, ya, h1 + lipA), map(x1, yb, h1 + lipB), map(x0, yb, h0 + lipB), n0, n1, n1, n0, [base, base, mulc(base, 1.05), mulc(base, 1.05)], uvs);
        if (lipA > 0) B.quad(map(x0, ya, -0.005), map(x1, ya, -0.005), map(x1, ya, h1 + lipA), map(x0, ya, h0 + lipA), mulc(base, 0.55), null, [cellAt('tile', 0, 0), cellAt('tile', 1, 0), cellAt('tile', 1, 0.1), cellAt('tile', 0, 0.1)]);
      }
      // channel (concave, darker)
      const chc = mulc(base, 0.72);
      const x0 = xL + cw * 0.92, x1 = xR;
      B.quadN(map(x0, ya, lipA * 0.6), map(x1, ya, lipA * 0.6), map(x1, yb, 0), map(x0, yb, 0), nrm(0.15, 0), nrm(-0.15, 0), nrm(-0.15, 0), nrm(0.15, 0), chc,
        [cellAt('tile', 0.1, 0.1), cellAt('tile', 0.9, 0.1), cellAt('tile', 0.9, 0.9), cellAt('tile', 0.1, 0.9)]);
    }
  }
}

/** Planar roof helper: eave line E0 -> E1 (plan points), up-slope unit (plan vector) and top line. */
export function roofPlane(K, E0, E1, T0, T1, opts = {}) {
  // in-plane axes: X along the eave, Y up the slope
  const ex = [E1[0] - E0[0], E1[1] - E0[1], E1[2] - E0[2]];
  const Lx = Math.hypot(ex[0], ex[1], ex[2]);
  const X = [ex[0] / Lx, ex[1] / Lx, ex[2] / Lx];
  const mid = [(T0[0] + T1[0]) / 2 - (E0[0] + E1[0]) / 2, (T0[1] + T1[1]) / 2 - (E0[1] + E1[1]) / 2, (T0[2] + T1[2]) / 2 - (E0[2] + E1[2]) / 2];
  const dx = mid[0] * X[0] + mid[1] * X[1] + mid[2] * X[2];
  const yv = [mid[0] - X[0] * dx, mid[1] - X[1] * dx, mid[2] - X[2] * dx];
  const H = Math.hypot(yv[0], yv[1], yv[2]);
  const Y = [yv[0] / H, yv[1] / H, yv[2] / H];
  let N = [X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]];
  if (N[2] < 0) N = [-N[0], -N[1], -N[2]];
  const proj = (P) => { const d = [P[0] - E0[0], P[1] - E0[1], P[2] - E0[2]]; return [d[0] * X[0] + d[1] * X[1] + d[2] * X[2], d[0] * Y[0] + d[1] * Y[1] + d[2] * Y[2]]; };
  const [xb0] = proj(T0), [xb1] = proj(T1);
  const map = (x, y, h) => [E0[0] + X[0] * x + Y[0] * y + N[0] * h, E0[1] + X[1] * x + Y[1] * y + N[1] * h, E0[2] + X[2] * x + Y[2] * y + N[2] * h];
  const nrm = (a, b) => { const v = [N[0] + X[0] * a + Y[0] * b, N[1] + X[1] * a + Y[1] * b, N[2] + X[2] * a + Y[2] * b]; const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
  if (opts.thatch) thatchPlane(K, map, N, { xa0: 0, xa1: Lx, xb0, xb1, H, ...opts });
  else tilePlane(K, map, nrm, { xa0: 0, xa1: Lx, xb0, xb1, H, ...opts });
  // underside (reed mat / planks) so the roof reads solid from below
  if (opts.under !== false) {
    const u = opts.underCol || mulc(COL.bamboo, 0.8);
    const B = opts.thatch ? K.thatch : K.timber;
    const lo = -0.02;
    B.quad(map(0, 0, lo), map(xb0, H, lo), map(xb1, H, lo), map(Lx, 0, lo), u, [-N[0], -N[1], -N[2]],
      opts.thatch ? [cellAt('thatch', 0, 0), cellAt('thatch', 0, 1), cellAt('thatch', 1, 1), cellAt('thatch', 1, 0)] : null);
    // (the boards under the tiles, seen from above: no daylight between two courses at a low angle)
    if (!opts.thatch) B.quad(map(0, 0, -0.012), map(Lx, 0, -0.012), map(xb1, H, -0.012), map(xb0, H, -0.012), mulc(COL.tileDark, 0.5), N);
  }
  return { map, N, X, Y, H, Lx, xb0, xb1 };
}

/** Thatch over a planar trapezoid: lumpy layered straw with a thick ragged eave. */
export function thatchPlane(K, map, N, { xa0, xa1, xb0, xb1, H, thick = 0.32, seed = 0 }) {
  const B = K.thatch;
  const nx = Math.max(2, Math.ceil(Math.max(xa1 - xa0, xb1 - xb0) / 0.55)), ny = Math.max(2, Math.ceil(H / 0.5));
  const at = (i, j) => {
    const t = j / ny, xl = xa0 + (xb0 - xa0) * t, xr = xa1 + (xb1 - xa1) * t;
    const x = xl + (xr - xl) * (i / nx), y = H * t;
    const lump = (fbm(x * 0.8 + seed, y * 1.1) - 0.5) * 0.12 + Math.sin(y * 9.0 + x * 0.6) * 0.012;
    return { x, y, h: thick + lump, c: mixc(mulc(COL.thatch, 0.62), COL.thatch, clamp(0.35 + fbm(x * 1.7 + seed, y * 2.3) * 0.9 - (1 - t) * 0.15, 0, 1.15)) };
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      const uv = [cellAt('thatch', (i % 2) * 0.5, (j % 2) * 0.5), cellAt('thatch', (i % 2) * 0.5 + 0.5, (j % 2) * 0.5), cellAt('thatch', (i % 2) * 0.5 + 0.5, (j % 2) * 0.5 + 0.5), cellAt('thatch', (i % 2) * 0.5, (j % 2) * 0.5 + 0.5)];
      B.quad(map(a.x, a.y, a.h), map(b.x, b.y, b.h), map(c.x, c.y, c.h), map(d.x, d.y, d.h), [a.c, b.c, c.c, d.c], N, uv);
    }
  }
  // ragged eave: the cut straw ends (a thick band with a saw-tooth hem)
  for (let i = 0; i < nx * 3; i++) {
    const x0 = xa0 + (xa1 - xa0) * (i / (nx * 3)), x1 = xa0 + (xa1 - xa0) * ((i + 1) / (nx * 3));
    const hang = 0.05 + 0.06 * Math.abs(Math.sin(i * 7.31 + seed));
    const c = mulc(COL.thatch, 0.55 + 0.2 * Math.abs(Math.sin(i * 3.7)));
    const a = at(0, 0).h;
    B.quad(map(x0, -hang * 0.3, -0.02 - hang), map(x1, -hang * 0.3, -0.02 - hang), map(x1, 0, a), map(x0, 0, a), c, null,
      [cellAt('thatch', 0.1, 0.0), cellAt('thatch', 0.3, 0.0), cellAt('thatch', 0.3, 0.25), cellAt('thatch', 0.1, 0.25)]);
  }
}

/** Timber door frame (chaukhat) with a carved lintel, threshold and two plank leaves opened inwards. */
export function doorFrame(K, F, { u, v, dirU, dirV, nU, nV, w, h, t, leaves = 2, open = 1.75, gate = false, inside = 1 }) {
  // frame axes: along the wall (dirU, dirV), across it (nU, nV) pointing "inside" (where the leaves open)
  const T = K.timber;
  const at = (s, o, z) => F.p(u + dirU * s + nU * o, v + dirV * s + nV * o, z);
  const fw = gate ? 0.24 : 0.15, fd = t + 0.04;
  const col = gate ? COL.teakDark : COL.teak;
  // posts (slightly proud of the wall faces)
  for (const s of [-w / 2 - fw / 2 + 0.03, w / 2 + fw / 2 - 0.03]) {
    T.box(at(s, 0, h / 2), [fw / 2, fd / 2, h / 2], F.yaw + Math.atan2(dirV, dirU), col, { shade: 0.85 });
    // a little carved capital block
    T.box(at(s, 0, h - 0.12), [fw / 2 + 0.025, fd / 2 + 0.02, 0.06], F.yaw + Math.atan2(dirV, dirU), COL.teakLight, { shade: 0.8 });
  }
  // lintel beam running past the opening, threshold (dehri)
  T.box(at(0, 0, h + 0.09), [w / 2 + fw + 0.22, fd / 2 + 0.01, 0.09], F.yaw + Math.atan2(dirV, dirU), col, { shade: 0.8 });
  T.box(at(0, 0, 0.035), [w / 2 + fw * 0.5, fd / 2, 0.035], F.yaw + Math.atan2(dirV, dirU), COL.teakDark, { shade: 0.8 });
  if (gate) {
    // a carved band on the lintel face: small blocks (dentils)
    for (let s = -w / 2 - 0.2; s <= w / 2 + 0.2; s += 0.16) T.box(at(s, -fd / 2 - 0.02, h + 0.03), [0.04, 0.02, 0.04], F.yaw + Math.atan2(dirV, dirU), COL.teakLight);
  }
  // leaves, hinged at the jambs, opened `open` rad inwards
  const lw = leaves === 2 ? w / 2 - 0.02 : w - 0.04, th = gate ? 0.07 : 0.05;
  for (let k = 0; k < leaves; k++) {
    const side = leaves === 2 ? (k === 0 ? -1 : 1) : -1;
    const hingeS = side * (w / 2 - 0.02);
    const ang = Math.atan2(dirV, dirU) + (side < 0 ? -open * inside : Math.PI + open * inside);
    // leaf direction from hinge (plan) and its normal
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const hp = at(hingeS, (fd / 2 - 0.03) * inside, 0);
    const ldir = F.d(ca, sa), lc = [hp[0] + ldir[0] * lw / 2, hp[1] + ldir[1] * lw / 2];
    const yawL = F.yaw + ang;
    const planks = gate ? 5 : 4;
    for (let p = 0; p < planks; p++) {
      const off = -lw / 2 + (lw / planks) * (p + 0.5);
      const pc = [lc[0] + ldir[0] * off, lc[1] + ldir[1] * off, F.z + (h - 0.04) / 2 + 0.03];
      T.box(pc, [lw / planks / 2 - 0.004, th / 2, (h - 0.06) / 2], yawL, mulc(col, 0.88 + 0.12 * Math.abs(Math.sin(p * 4.1 + k))), { shade: 0.9 });
    }
    // battens on the inner face and brass bosses on the outer
    for (const z of [0.35, h / 2, h - 0.35]) T.box([lc[0] - Math.sin(yawL) * th * 0.9 * inside, lc[1] + Math.cos(yawL) * th * 0.9 * inside, F.z + z], [lw / 2 - 0.03, 0.02, 0.05], yawL, COL.teakDark);
    const rows = gate ? 7 : 4, cols = gate ? 4 : 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const off = -lw / 2 + (lw / (cols + 1)) * (c + 1), z = 0.3 + ((h - 0.6) / (rows - 1)) * r;
      const q = [lc[0] + ldir[0] * off + Math.sin(yawL) * (th / 2 + 0.01) * inside, lc[1] + ldir[1] * off - Math.cos(yawL) * (th / 2 + 0.01) * inside, F.z + z];
      K.brass.blob(q, [0.022, 0.022, 0.022], COL.brass, { seg: 6, ring: 3 });
    }
    if (gate) K.brass.tube([[lc[0] + Math.sin(yawL) * 0.06 * inside + ldir[0] * (lw / 2 - 0.25), lc[1] - Math.cos(yawL) * 0.06 * inside + ldir[1] * (lw / 2 - 0.25), F.z + 1.15 + 0.07],
      [lc[0] + Math.sin(yawL) * 0.06 * inside + ldir[0] * (lw / 2 - 0.25), lc[1] - Math.cos(yawL) * 0.06 * inside + ldir[1] * (lw / 2 - 0.25), F.z + 1.15 - 0.07]], 0.012, { seg: 5, rings: 1, col: COL.iron });
  }
}

/** Window: timber frame, vertical bars and two small shutters opened outwards/inwards. */
export function windowFrame(K, F, { u, v, dirU, dirV, nU, nV, w, sill, head, t, vent = false }) {
  const T = K.timber;
  const yaw = F.yaw + Math.atan2(dirV, dirU);
  const at = (s, o, z) => F.p(u + dirU * s + nU * o, v + dirV * s + nV * o, z);
  const hh = head - sill;
  for (const s of [-w / 2, w / 2]) T.box(at(s, 0, sill + hh / 2), [0.05, t / 2 + 0.02, hh / 2 + 0.05], yaw, COL.teak, { shade: 0.85 });
  T.box(at(0, 0, head + 0.05), [w / 2 + 0.2, t / 2 + 0.03, 0.06], yaw, COL.teak, { shade: 0.8 });
  T.box(at(0, 0, sill - 0.03), [w / 2 + 0.08, t / 2 + 0.05, 0.035], yaw, COL.teakDark, { shade: 0.8 });
  const nb = Math.max(2, Math.round(w / 0.12));
  for (let i = 1; i < nb; i++) T.beam(at(-w / 2 + (w * i) / nb, 0, sill), at(-w / 2 + (w * i) / nb, 0, head), vent ? 0.012 : 0.016, vent ? COL.teakDark : COL.iron, 5);
  if (!vent) {
    // shutters swung open against the inside face (the outside stays a clean lime reveal)
    for (const side of [-1, 1]) {
      const hinge = at(side * w / 2, -t / 2 - 0.03, 0);
      const ang = yaw + (side < 0 ? Math.PI : 0) - side * 0.25;
      const lw = w / 2;
      const c = [hinge[0] + Math.cos(yaw) * side * lw / 2 + Math.cos(ang - yaw) * 0, hinge[1] + Math.sin(yaw) * side * lw / 2, F.z + sill + hh / 2];
      const inward = F.d(-nU, -nV);
      T.box([c[0] + inward[0] * 0.02, c[1] + inward[1] * 0.02, c[2]], [lw / 2, 0.022, hh / 2 - 0.02], yaw, COL.teak);
    }
  }
}

/** A carved timber pillar on a stone base with a two-armed bracket (toda) under the eave beam. */
export function pillar(K, x, y, z, h, yawBracket, { both = true } = {}) {
  K.stone.box([x, y, z + 0.09], [0.2, 0.2, 0.09], 0, COL.stone, { shade: 0.82 });
  K.stone.box([x, y, z + 0.21], [0.16, 0.16, 0.03], 0, mulc(COL.stone, 1.04), { shade: 0.85 });
  // shaft: square foot, octagonal turned body with rings, a vase-and-lotus capital
  const T = K.timber;
  T.box([x, y, z + 0.24 + 0.22], [0.11, 0.11, 0.22], 0, COL.teak, { shade: 0.85 });
  const prof = [[0.1, 0], [0.105, 0.04], [0.085, 0.1], [0.11, 0.2], [0.122, 0.3], [0.108, 0.41], [0.085, 0.49], [0.085, 0.55], [0.098, 0.6], [0.098, 0.66], [0.08, 0.7], [0.076, 1.25], [0.09, 1.31], [0.09, 1.36], [0.074, 1.4],
    [0.074, h - 0.24 - 0.44 - 0.42], [0.1, h - 0.24 - 0.44 - 0.3], [0.12, h - 0.24 - 0.44 - 0.2], [0.1, h - 0.24 - 0.44 - 0.12], [0.13, h - 0.24 - 0.44 - 0.06], [0.13, h - 0.24 - 0.44]];
  T.lathe(x, y, z + 0.68, prof, 8, (t, a) => mulc(COL.teak, 0.92 + 0.12 * Math.abs(Math.sin(a * 4)) - (t > 0.82 ? 0.05 : 0)), { yaw: Math.PI / 8 });
  // a ring of carved lotus petals under the capital, and a bead band at the pot's neck
  const top = z + h;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    K.timber.blob([x + Math.cos(a) * 0.105, y + Math.sin(a) * 0.105, top - 0.42], [0.035, 0.035, 0.06], COL.teakLight, { seg: 5, ring: 4, yaw: a });
    K.timber.blob([x + Math.cos(a) * 0.1, y + Math.sin(a) * 0.1, z + 0.68 + 0.5], [0.022, 0.022, 0.022], COL.teakDark, { seg: 4, ring: 3 });
  }
  // capital block and bracket arms
  T.box([x, y, top - 0.15], [0.14, 0.14, 0.05], 0, COL.teakDark);
  const c = Math.cos(yawBracket), s = Math.sin(yawBracket);
  for (const sg of both ? [-1, 1] : [1]) {
    for (let k = 0; k < 3; k++) {
      const len = 0.18 + k * 0.12, hz = 0.05, zc = top - 0.1 + k * 0.035;
      T.box([x + c * sg * len / 2, y + s * sg * len / 2, zc], [len / 2, 0.075, hz / 2 + 0.012], yawBracket, k === 2 ? COL.teakLight : COL.teak, { shade: 0.8 });
    }
    // the curled tip of the arm (a lotus bud)
    K.timber.blob([x + c * sg * 0.43, y + s * sg * 0.43, top - 0.07], [0.04, 0.04, 0.045], COL.teakLight, { seg: 6, ring: 4 });
  }
  if (K.obst) K.obst.cyl(x, y, z, z + h, 0.14, 6);
}
