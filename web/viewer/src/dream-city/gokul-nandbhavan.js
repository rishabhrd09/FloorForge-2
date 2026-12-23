// Dream Lake City — Gokul: assembles Nand Bhavan from its spec (dream.gokul.house; floorforge/dream_gokul.py):
// walls with their door and window frames, floors and steps, joisted ceilings and mud roofs, the verandah of carved
// pillars under clay-tile pent roofs, the gateway with its chabutra, canopy and upper room, mandana and torans.
// Walk surfaces and obstacles are emitted alongside (K.walk / K.obst).
import { Frame, lin, mulc, mixc, fbm, noise2, clamp, sstep } from './gokul-kit.js';
import { cellAt } from './gokul-atlas.js';
import { COL, mudWall, doorFrame, windowFrame, pillar, roofPlane } from './gokul-house.js';

/** Mandana border decal: a strip from p0 to p1 (plan points on a wall face), width w, offset along normal n. */
export function decalStrip(K, p0, p1, n, w, cell = 'border', repeat = 1) {
  const up = [0, 0, 1];
  const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const L = Math.hypot(d[0], d[1], d[2]);
  // across direction: perpendicular to d within the wall plane
  let a = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]];
  const la = Math.hypot(a[0], a[1], a[2]) || 1; a = [a[0] / la * w / 2, a[1] / la * w / 2, a[2] / la * w / 2];
  const o = 0.014;
  const q = (p, s) => [p[0] + a[0] * s + n[0] * o, p[1] + a[1] * s + n[1] * o, p[2] + a[2] * s + n[2] * o];
  const segs = Math.max(1, Math.round(L / (w * 8 / repeat)));
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const P0 = [p0[0] + d[0] * t0, p0[1] + d[1] * t0, p0[2] + d[2] * t0], P1 = [p0[0] + d[0] * t1, p0[1] + d[1] * t1, p0[2] + d[2] * t1];
    K.decal.quad(q(P0, -1), q(P1, -1), q(P1, 1), q(P0, 1), [1, 1, 1], n, [cellAt(cell, 0, 0), cellAt(cell, 1, 0), cellAt(cell, 1, 1), cellAt(cell, 0, 1)]);
  }
  void up;
}

/** A toran: a cord with hanging mango leaves (cloth cards, wind-swayed) and marigold tufts, from p0 to p1. */
export function toran(K, p0, p1, nrm, { sag = 0.06, leafEvery = 0.085 } = {}) {
  const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const n = Math.max(4, Math.round(L / leafEvery));
  const C = K.cloth;
  K.timber.beam([p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]], 0.006, lin('#c9a46a'), 4);
  const along = [(p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t;
    const z = p0[2] + (p1[2] - p0[2]) * t - sag * 4 * t * (1 - t);
    const len = 0.15 + 0.03 * Math.sin(i * 2.7), wd = 0.055;
    const tw = Math.sin(i * 1.9) * 0.35;
    const ax = along[0] * Math.cos(tw) + nrm[0] * Math.sin(tw) * 0.4, ay = along[1] * Math.cos(tw) + nrm[1] * Math.sin(tw) * 0.4;
    const off = 0.012;
    const top0 = [x - ax * wd / 2 + nrm[0] * off, y - ay * wd / 2 + nrm[1] * off, z], top1 = [x + ax * wd / 2 + nrm[0] * off, y + ay * wd / 2 + nrm[1] * off, z];
    const lean = 0.03;
    const bot1 = [top1[0] + nrm[0] * lean, top1[1] + nrm[1] * lean, z - len], bot0 = [top0[0] + nrm[0] * lean, top0[1] + nrm[1] * lean, z - len];
    const c = mixc(lin('#ffffff'), lin('#d6e8a8'), (i % 3) * 0.2);
    C.sway = 0; C.v(top0, nrm, c, ...cellAt('leaf', 0, 1)); C.v(top1, nrm, c, ...cellAt('leaf', 1, 1)); C.sway = 1; C.v(bot1, nrm, c, ...cellAt('leaf', 1, 0));
    C.sway = 0; C.v(top0, nrm, c, ...cellAt('leaf', 0, 1)); C.sway = 1; C.v(bot1, nrm, c, ...cellAt('leaf', 1, 0)); C.v(bot0, nrm, c, ...cellAt('leaf', 0, 0));
    C.sway = 0;
    if (i % 4 === 2) K.flower([x + nrm[0] * 0.03, y + nrm[1] * 0.03, z - 0.025], 0.03, i % 8 === 2 ? 'marigold' : 'yellow');
  }
  // marigold strings hanging at both ends
  for (const t of [0, 1]) {
    const x = p0[0] + (p1[0] - p0[0]) * t, y = p0[1] + (p1[1] - p0[1]) * t, z = p0[2] + (p1[2] - p0[2]) * t;
    for (let k = 0; k < 9; k++) K.flower([x + nrm[0] * 0.04, y + nrm[1] * 0.04, z - 0.04 - k * 0.045], 0.028, k % 3 === 1 ? 'yellow' : 'marigold');
  }
}

export function buildNandBhavan(K, gk) {
  const H = gk.house;
  const [cx, cy] = H.center;
  const fz = H.floorZ, cz = H.courtZ;
  const F = new Frame(cx, cy, fz, H.yaw || 0);
  const PL = fz - gk.z;                                   // plinth height (0.6)
  const [HU, HV] = H.half;
  const RH = H.roomH, WT = H.wallTop, PA = H.parapet;
  const [cu0, cv0, cu1, cv1] = H.court, [vu0, vv0, vu1, vv1] = H.verandah;
  const chulha = H.props?.chulha ? F.p(H.props.chulha[0], H.props.chulha[1]) : null;

  // ---- walls -----------------------------------------------------------------------------------------------------
  for (const wl of H.walls) {
    const [au, av] = wl.a, [bu, bv] = wl.b;
    const mu = (au + bu) / 2, mv = (av + bv) / 2;
    const L = Math.hypot(bu - au, bv - av), nu = -(bv - av) / L, nv = (bu - au) / L;
    const leftOut = nu * mu + nv * mv > 0;                 // the left face looks away from the house centre
    let left, right, w0 = 0;
    const room = { dado: 0.42, foot: 0 }, kitchenSoot = chulha ? { soot: chulha } : {};
    if (wl.role === 'outer') {
      w0 = -PL - 0.06;
      const ext = { band: 0.32, foot: -PL };
      const inn = { ...room, ...kitchenSoot };
      left = leftOut ? ext : inn; right = leftOut ? inn : ext;
    } else if (Math.abs(mu) < 1e-3 || Math.abs(mv) < 1e-3 || wl.h >= PA - 1e-3) {
      // courtyard walls: the side facing the centre looks onto the verandah (geru dado), the other into rooms
      const ver = { band: 0.5, foot: 0 };
      const inn = { ...room, ...kitchenSoot };
      left = leftOut ? inn : ver; right = leftOut ? ver : inn;
    } else { left = { ...room, ...kitchenSoot }; right = { ...room, ...kitchenSoot }; }
    const info = mudWall(K, F, wl, { w0, w1: wl.h, left, right, coping: wl.h >= PA - 1e-3 });
    // frames in the openings
    for (const o of info.ops) {
      const sm = (o.s0 + o.s1) / 2, ow = o.s1 - o.s0;
      const u = au + info.du * sm, v = av + info.dv * sm;
      // leaves open away from the verandah / street: outer walls inwards, courtyard walls into the rooms
      let inU = leftOut ? -info.nu : info.nu, inV = leftOut ? -info.nv : info.nv;
      if (wl.role !== 'outer') { inU = -inU; inV = -inV; }
      const common = { u, v, dirU: info.du, dirV: info.dv, nU: inU, nV: inV, w: ow, t: wl.t };
      if (o.kind === 'door' || o.kind === 'gate') {
        doorFrame(K, F, { ...common, h: o.h, gate: o.kind === 'gate', open: o.kind === 'gate' ? 1.62 : 1.85, inside: 1 });
        // mandana border round the door on its verandah / street face, and a toran over it
        const outN = F.d(-inU, -inV);
        const face = wl.t / 2 + 0.01;
        const P = (s, w) => F.p(u + info.du * s - inU * face, v + info.dv * s - inV * face, w);
        const bw = o.kind === 'gate' ? 0.2 : 0.13, g = (o.kind === 'gate' ? 0.34 : 0.22);
        if (wl.role === 'outer' || Math.abs(mu) < 12 && Math.abs(mv) < 10.5) {
          decalStrip(K, P(-ow / 2 - g, 0.05), P(-ow / 2 - g, o.h + 0.05), outN, bw);
          decalStrip(K, P(ow / 2 + g, 0.05), P(ow / 2 + g, o.h + 0.05), outN, bw);
          decalStrip(K, P(-ow / 2 - g, o.h + 0.3), P(ow / 2 + g, o.h + 0.3), outN, bw);
          toran(K, P(-ow / 2 - 0.05, o.h + 0.12 + (o.kind === 'gate' ? 0.08 : 0)), P(ow / 2 + 0.05, o.h + 0.12 + (o.kind === 'gate' ? 0.08 : 0)), F.d(-inU, -inV),
            { sag: o.kind === 'gate' ? 0.1 : 0.05 });
        }
      } else if (o.kind === 'window' || o.kind === 'vent') {
        windowFrame(K, F, { ...common, sill: o.b, head: o.h, vent: o.kind === 'vent' });
      } else if (o.kind === 'passage') {
        // a plain heavy lintel and posts (the deodhi's inner mouth)
        doorFrame(K, F, { ...common, h: o.h, leaves: 0 });
      }
    }
  }

  // ---- floors, steps, courtyard ----------------------------------------------------------------------------------
  const inRect = (u, v, r) => u > r[0] + 1e-4 && u < r[2] - 1e-4 && v > r[1] + 1e-4 && v < r[3] - 1e-4;
  const floorCol = (x, y, verandah) => {
    const n = fbm(x * 0.6, y * 0.6), sw = Math.sin(Math.hypot(x - cx, y - cy) * 5.0 + n * 6) * 0.5 + 0.5;
    const c = mixc(COL.lipai, COL.lipaiDark, n * 0.6 + sw * 0.12);
    return verandah ? mulc(mixc(c, COL.earth, 0.3), 1.06) : c;
  };
  const step = 0.75;
  for (let u = -HU + 0.5; u < HU - 0.5 - 1e-4; u += step) {
    for (let v = -HV + 0.5; v < HV - 0.5 - 1e-4; v += step) {
      const u1 = Math.min(HU - 0.5, u + step), v1 = Math.min(HV - 0.5, v + step);
      if (inRect((u + u1) / 2, (v + v1) / 2, [cu0, cv0, cu1, cv1])) continue;
      const ver = inRect((u + u1) / 2, (v + v1) / 2, [vu0, vv0, vu1, vv1]);
      const c = [F.p(u, v), F.p(u1, v), F.p(u1, v1), F.p(u, v1)].map((p) => floorCol(p[0], p[1], ver));
      K.floor.quad(F.p(u, v, 0), F.p(u1, v, 0), F.p(u1, v1, 0), F.p(u, v1, 0), c, [0, 0, 1]);
    }
  }
  // floor walk: four bands round the court + the thresholds in the gate and the cattle door
  K.walk.rect(F, -HU + 0.5, -HV + 0.5, HU - 0.5, cv0, 0); K.walk.rect(F, -HU + 0.5, cv1, HU - 0.5, HV - 0.5, 0);
  K.walk.rect(F, -HU + 0.5, cv0, cu0, cv1, 0); K.walk.rect(F, cu1, cv0, HU - 0.5, cv1, 0);
  K.walk.rect(F, -1.3, -HV - 0.02, 1.3, -HV + 0.52, 0);
  K.walk.rect(F, HU - 0.52, 3.2, HU + 0.02, 4.8, 0);
  // two treads down into the courtyard all round (sandstone), then the courtyard floor
  const st1 = 0.38, rise = (fz - cz) / 2;
  const ring = (r0, r1, w, col, B) => {
    // rectangle ring between r0 (outer) and r1 (inner), top at w
    B.quad(F.p(r0[0], r0[1], w), F.p(r0[2], r0[1], w), F.p(r1[2], r1[1], w), F.p(r1[0], r1[1], w), col, [0, 0, 1]);
    B.quad(F.p(r0[2], r0[1], w), F.p(r0[2], r0[3], w), F.p(r1[2], r1[3], w), F.p(r1[2], r1[1], w), col, [0, 0, 1]);
    B.quad(F.p(r0[2], r0[3], w), F.p(r0[0], r0[3], w), F.p(r1[0], r1[3], w), F.p(r1[2], r1[3], w), col, [0, 0, 1]);
    B.quad(F.p(r0[0], r0[3], w), F.p(r0[0], r0[1], w), F.p(r1[0], r1[1], w), F.p(r1[0], r1[3], w), col, [0, 0, 1]);
  };
  const riser = (r, wa, wb, col, B) => {
    const pts = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    for (let i = 0; i < 4; i++) { const a = pts[i], b = pts[(i + 1) % 4]; B.quad(F.p(a[0], a[1], wa), F.p(b[0], b[1], wa), F.p(b[0], b[1], wb), F.p(a[0], a[1], wb), col, F.d(-(a[0] + b[0]), -(a[1] + b[1]))); }
  };
  const c0 = [cu0, cv0, cu1, cv1], c1 = [cu0 + st1, cv0 + st1, cu1 - st1, cv1 - st1];
  ring(c0, c1, -rise, COL.stone, K.stone);
  riser(c0, -rise, 0, mulc(COL.stone, 0.86), K.stone);
  riser(c1, -2 * rise, -rise, mulc(COL.stone, 0.82), K.stone);
  // (four strips, not one sheet: the tread stops at the courtyard, whose own floor lies one riser lower)
  K.walk.rect(F, c0[0], c0[1], c0[2], c1[1], -rise); K.walk.rect(F, c0[0], c1[3], c0[2], c0[3], -rise);
  K.walk.rect(F, c0[0], c1[1], c1[0], c1[3], -rise); K.walk.rect(F, c1[2], c1[1], c0[2], c1[3], -rise);
  // the courtyard: cow-dung plastered earth, darker under the trees and along the drain
  const cw = 0.6;
  for (let u = c1[0]; u < c1[2] - 1e-4; u += cw) for (let v = c1[1]; v < c1[3] - 1e-4; v += cw) {
    const u1 = Math.min(c1[2], u + cw), v1 = Math.min(c1[3], v + cw);
    const col = [[u, v], [u1, v], [u1, v1], [u, v1]].map(([a, b]) => {
      const n = fbm(a * 0.7 + 3, b * 0.7);
      let c = mixc(COL.earth, COL.earthDark, n * 0.8);
      const tr = Math.min(Math.hypot(a - H.courtyard.kadamba[0], b - H.courtyard.kadamba[1]), Math.hypot(a - H.courtyard.arjuna[0][0], b - H.courtyard.arjuna[0][1]));
      c = mulc(c, 0.88 + 0.12 * sstep(0.8, 3.0, tr));
      return c;
    });
    K.earth.quad(F.p(u, v, -2 * rise), F.p(u1, v, -2 * rise), F.p(u1, v1, -2 * rise), F.p(u, v1, -2 * rise), col, [0, 0, 1]);
  }
  K.walk.rect(F, c1[0], c1[1], c1[2], c1[3], -2 * rise);
  // the lotus mandana round the tulsi chaura and lime border dots along the treads
  const mc = H.courtyard.mandana.center, mr = H.courtyard.mandana.radius;
  K.decal.quad(F.p(mc[0] - mr, mc[1] - mr, -2 * rise + 0.012), F.p(mc[0] + mr, mc[1] - mr, -2 * rise + 0.012), F.p(mc[0] + mr, mc[1] + mr, -2 * rise + 0.012), F.p(mc[0] - mr, mc[1] + mr, -2 * rise + 0.012),
    [1, 1, 1], [0, 0, 1], [cellAt('rosette', 0, 0), cellAt('rosette', 1, 0), cellAt('rosette', 1, 1), cellAt('rosette', 0, 1)]);
  const dz = -2 * rise + 0.012;
  for (const [a, b] of [[[c1[0] + 0.15, c1[1] + 0.2], [c1[2] - 0.15, c1[1] + 0.2]], [[c1[2] - 0.15, c1[3] - 0.2], [c1[0] + 0.15, c1[3] - 0.2]], [[c1[0] + 0.2, c1[3] - 0.15], [c1[0] + 0.2, c1[1] + 0.15]], [[c1[2] - 0.2, c1[1] + 0.15], [c1[2] - 0.2, c1[3] - 0.15]]]) {
    const A = F.p(a[0], a[1], dz), Bp = F.p(b[0], b[1], dz);
    // flat strip on the floor: across = z-up x along
    const d = [Bp[0] - A[0], Bp[1] - A[1]], L = Math.hypot(d[0], d[1]), ax = [-d[1] / L * 0.09, d[0] / L * 0.09];
    const segs = Math.max(1, Math.round(L / 0.9));
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const P0 = [A[0] + d[0] * t0, A[1] + d[1] * t0], P1 = [A[0] + d[0] * t1, A[1] + d[1] * t1];
      K.decal.quad([P0[0] - ax[0], P0[1] - ax[1], dz], [P1[0] - ax[0], P1[1] - ax[1], dz], [P1[0] + ax[0], P1[1] + ax[1], dz], [P0[0] + ax[0], P0[1] + ax[1], dz], [1, 1, 1], [0, 0, 1],
        [cellAt('border', 0, 0), cellAt('border', 1, 0), cellAt('border', 1, 1), cellAt('border', 0, 1)]);
    }
  }

  // ---- ceilings, joists, roofs ---------------------------------------------------------------------------------------
  const iu = 12.1, iv = 10.1, ou = HU - 0.5, ov = HV - 0.5;
  const plank = (u0, v0, u1, v1, alongU) => {
    const n = Math.max(1, Math.round((alongU ? v1 - v0 : u1 - u0) / 0.24));
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const c = mulc(COL.oldWood, 0.75 + 0.25 * Math.abs(Math.sin(i * 7.7 + u0 + v0)));
      if (alongU) K.timber.quad(F.p(u0, v0 + (v1 - v0) * t0, RH + 0.12), F.p(u1, v0 + (v1 - v0) * t0, RH + 0.12), F.p(u1, v0 + (v1 - v0) * t1, RH + 0.12), F.p(u0, v0 + (v1 - v0) * t1, RH + 0.12), c, [0, 0, -1]);
      else K.timber.quad(F.p(u0 + (u1 - u0) * t0, v0, RH + 0.12), F.p(u0 + (u1 - u0) * t1, v0, RH + 0.12), F.p(u0 + (u1 - u0) * t1, v1, RH + 0.12), F.p(u0 + (u1 - u0) * t0, v1, RH + 0.12), c, [0, 0, -1]);
    }
  };
  // S / N ranges: joists run across (along v), planks along u; W / E ranges between them: joists along u
  plank(-ou, -ov, ou, -iv, true); plank(-ou, iv, ou, ov, true);
  plank(-ou, -iv, -iu, iv, false); plank(iu, -iv, ou, iv, false);
  const jr = 0.065, jz = RH + 0.05;
  for (let u = -ou + 0.25; u <= ou - 0.2; u += 0.58) {
    for (const [va, vb] of [[-HV - 0.2, -iv], [iv, HV + 0.2]]) {
      const c = mulc(COL.teakDark, 0.9 + 0.2 * Math.abs(Math.sin(u * 3.3)));
      K.timber.beam(F.p(u, va, jz), F.p(u, vb, jz), jr, c, 6, jr, true);
    }
  }
  for (let v = -iv + 0.3; v <= iv - 0.2; v += 0.58) {
    for (const [ua, ub] of [[-HU - 0.2, -iu], [iu, HU + 0.2]]) {
      const c = mulc(COL.teakDark, 0.9 + 0.2 * Math.abs(Math.sin(v * 3.3)));
      K.timber.beam(F.p(ua, v, jz), F.p(ub, v, jz), jr, c, 6, jr, true);
    }
  }
  // flat mud roof (top), with a gentle fall to clay spouts on the outer walls
  const roofTop = (u0, v0, u1, v1) => {
    const g = 1.0;
    for (let u = u0; u < u1 - 1e-4; u += g) for (let v = v0; v < v1 - 1e-4; v += g) {
      const a = Math.min(u1, u + g), b = Math.min(v1, v + g);
      const col = [[u, v], [a, v], [a, b], [u, b]].map(([x, y]) => mixc(lin('#a99272'), lin('#8b765a'), fbm(x * 0.5 + 9, y * 0.5)));
      K.earth.quad(F.p(u, v, WT), F.p(a, v, WT), F.p(a, b, WT), F.p(u, b, WT), col, [0, 0, 1]);
    }
  };
  roofTop(-ou, -ov, ou, -iv); roofTop(-ou, iv, ou, ov); roofTop(-ou, -iv, -iu, iv); roofTop(iu, -iv, ou, iv);
  for (const [u, v, du, dv] of [[-8, -HV, 0, -1], [8, -HV, 0, -1], [-6, HV, 0, 1], [6, HV, 0, 1], [-HU, -5, -1, 0], [-HU, 6, -1, 0], [HU, -6, 1, 0], [HU, 7, 1, 0]]) {
    const a = F.p(u - du * 0.1, v - dv * 0.1, WT + 0.04), b = F.p(u + du * 0.55, v + dv * 0.55, WT - 0.04);
    K.clay.beam(a, b, 0.07, lin('#9e5434'), 4);
  }

  // ---- verandah: pillars, eave beam, rafters and clay-tile pent roofs ------------------------------------------------
  const BEAM = H.verandahBeam, TOPW = H.pentTop;
  const pu = cu1 + 0.2, pv = cv1 + 0.2;                    // pillar line
  const run = vu1 - (cu1 - 0.55);                          // inner wall -> eave edge (3.15 m)
  const eu = vu1 - run, ev = vv1 - run;                    // eave rectangle (8.45, 6.45)
  const eaveW = TOPW - (TOPW - (BEAM + 0.2)) * run / (vu1 - pu);
  const us = [], vs = [];
  for (let i = 0; i <= 7; i++) us.push(-pu + (2 * pu * i) / 7);
  for (let i = 0; i <= 5; i++) vs.push(-pv + (2 * pv * i) / 5);
  const pillars = [];
  for (const u of us) { pillars.push([u, -pv, 0]); pillars.push([u, pv, 0]); }
  for (const v of vs.slice(1, -1)) { pillars.push([-pu, v, Math.PI / 2]); pillars.push([pu, v, Math.PI / 2]); }
  for (const [u, v, yawB] of pillars) { const p = F.p(u, v, 0); pillar(K, p[0], p[1], fz, BEAM, F.yaw + yawB); }
  const beamRect = [[-pu, -pv], [pu, -pv], [pu, pv], [-pu, pv]];
  for (let i = 0; i < 4; i++) {
    const a = beamRect[i], b = beamRect[(i + 1) % 4];
    const da = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(da[0], da[1]);
    const ext = 0.25;
    K.timber.box(F.p((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, BEAM + 0.11), [L / 2 + ext, 0.11, 0.11], F.yaw + Math.atan2(da[1], da[0]), COL.teak, { shade: 0.8 });
  }
  const slopeW = (d) => TOPW - (TOPW - eaveW) * clamp(d / run, 0, 1.3);      // tile plane height at distance d from the inner wall
  // rafters (under the tiles), clipped at the valleys
  const rafter = (p0, p1) => K.timber.beam(p0, p1, 0.035, mulc(COL.teakDark, 1.1), 4);
  for (let u = -vu1 + 0.3; u <= vu1 - 0.3; u += 0.5) {
    const dmax = Math.min(run, vu1 - Math.abs(u));
    for (const sg of [-1, 1]) rafter(F.p(u, sg * vv1, slopeW(0) - 0.08), F.p(u, sg * (vv1 - dmax), slopeW(dmax) - 0.08));
  }
  for (let v = -vv1 + 0.3; v <= vv1 - 0.3; v += 0.5) {
    const dmax = Math.min(run, vv1 - Math.abs(v));
    for (const sg of [-1, 1]) rafter(F.p(sg * vu1, v, slopeW(0) - 0.08), F.p(sg * (vu1 - dmax), v, slopeW(dmax) - 0.08));
  }
  const T = (u, v, w) => F.p(u, v, w);
  roofPlane(K, T(-eu, -ev, eaveW), T(eu, -ev, eaveW), T(-vu1, -vv1, TOPW), T(vu1, -vv1, TOPW), { seed: 1 });
  roofPlane(K, T(eu, ev, eaveW), T(-eu, ev, eaveW), T(vu1, vv1, TOPW), T(-vu1, vv1, TOPW), { seed: 2 });
  roofPlane(K, T(-eu, ev, eaveW), T(-eu, -ev, eaveW), T(-vu1, vv1, TOPW), T(-vu1, -vv1, TOPW), { seed: 3 });
  roofPlane(K, T(eu, -ev, eaveW), T(eu, ev, eaveW), T(vu1, -vv1, TOPW), T(vu1, vv1, TOPW), { seed: 4 });
  for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.tile.beam(T(su * vu1, sv * vv1, TOPW + 0.05), T(su * eu, sv * ev, eaveW + 0.05), 0.075, COL.tileDark, 6);

  // ---- gateway: chabutra, side seats, canopy, upper room with its balcony and hipped roof ------------------------------
  const g = H.gate;
  const [gu0, gv0, gu1, gv1] = g.chabutra;
  const chabZ = -PL + 0.42, stepZ = -PL + 0.21;
  const limeTop = lin('#e6dcc6');
  K.plaster.fbox(F, gu0, gv0 + 0.6, -PL - 0.05, gu1, gv1, chabZ, limeTop, { shade: 0.86, top: mixc(limeTop, COL.earth, 0.25) });
  K.plaster.fbox(F, gu0 + 0.5, gv0, -PL - 0.05, gu1 - 0.5, gv0 + 0.62, stepZ, limeTop, { shade: 0.84, top: mixc(limeTop, COL.earth, 0.3) });
  // geru skirting on the chabutra
  K.plaster.fbox(F, gu0 - 0.005, gv0 + 0.595, -PL - 0.05, gu1 + 0.005, gv1, -PL + 0.16, COL.geru, { shade: 0.86 });
  K.walk.rect(F, gu0, gv0 + 0.6, gu1, gv1, chabZ); K.walk.rect(F, gu0 + 0.5, gv0, gu1 - 0.5, gv0 + 0.62, stepZ);
  for (const sg of [-1, 1]) {
    const a = Math.min(sg * 1.5, sg * (gu1 - 0.15)), b = Math.max(sg * 1.5, sg * (gu1 - 0.15));
    K.plaster.fbox(F, a, gv1 - 1.15, chabZ, b, gv1 - 0.02, chabZ + 0.45, lin('#ece2cc'), { shade: 0.85, top: lin('#f2ead6') });
    K.obst.box(F, a, gv1 - 1.15, chabZ, b, gv1, chabZ + 0.45);
    decalStrip(K, F.p(a + 0.1, gv1 - 1.16, chabZ + 0.22), F.p(b - 0.1, gv1 - 1.16, chabZ + 0.22), F.d(0, -1), 0.16, 'dots');
  }
  // canopy over the gate (timber brackets, a small clay-tile pent)
  for (const s of [-1.75, -0.6, 0.6, 1.75]) {
    K.timber.box(F.p(s, -HV - 0.42, 2.98), [0.06, 0.42, 0.07], F.yaw, COL.teak, { shade: 0.8 });
    K.timber.beam(F.p(s, -HV - 0.02, 2.55), F.p(s, -HV - 0.7, 2.93), 0.04, COL.teakDark, 4);
  }
  roofPlane(K, T(-2.1, -HV - 1.0, 2.98), T(2.1, -HV - 1.0, 2.98), T(-2.1, -HV - 0.02, 3.36), T(2.1, -HV - 0.02, 3.36), { seed: 7 });
  // the upper room (atari) over the gateway
  const ur = H.upperRoom, [ru0, rv0, ru1, rv1] = ur.rect, UW = ur.wallH;
  const uTop = WT + UW;
  mudWall(K, F, { a: [ru0, rv0 + 0.25], b: [ru1, rv0 + 0.25], t: 0.5, h: uTop, openings: [{ at: (ru1 - ru0) / 2, w: 1.5, sill: PA, head: WT + 2.1, kind: 'window' }] },
    { w0: PA, w1: uTop, left: { foot: WT }, right: { band: null, foot: PA } });
  mudWall(K, F, { a: [ru0 + 0.15, rv0 + 0.5], b: [ru0 + 0.15, rv1], t: 0.3, h: uTop, openings: [{ at: 2.3, w: 0.7, sill: WT + 0.9, head: WT + 1.7, kind: 'window' }] }, { w0: WT, w1: uTop, collide: false });
  mudWall(K, F, { a: [ru1 - 0.15, rv0 + 0.5], b: [ru1 - 0.15, rv1], t: 0.3, h: uTop, openings: [{ at: 2.3, w: 0.7, sill: WT + 0.9, head: WT + 1.7, kind: 'window' }] }, { w0: WT, w1: uTop, collide: false });
  mudWall(K, F, { a: [ru0, rv1 - 0.15], b: [ru1, rv1 - 0.15], t: 0.3, h: uTop, openings: [{ at: 3.0, w: 0.95, sill: WT, head: WT + 1.95, kind: 'door' }] }, { w0: WT, w1: uTop, collide: false });
  windowFrame(K, F, { u: ru0 + 0.15, v: rv0 + 0.5 + 2.3, dirU: 0, dirV: 1, nU: 1, nV: 0, w: 0.7, sill: WT + 0.9, head: WT + 1.7, t: 0.3 });
  windowFrame(K, F, { u: ru1 - 0.15, v: rv0 + 0.5 + 2.3, dirU: 0, dirV: 1, nU: -1, nV: 0, w: 0.7, sill: WT + 0.9, head: WT + 1.7, t: 0.3 });
  doorFrame(K, F.sub(0, 0, WT), { u: 0, v: rv1 - 0.15, dirU: 1, dirV: 0, nU: 0, nV: -1, w: 0.95, h: 1.95, t: 0.3, leaves: 2, open: 1.7 });
  // balcony (rectilinear timber jharokha): floor on brackets, turned posts, rail and a small tiled pent
  const bd = ur.balcony;
  K.timber.fbox(F, -1.1, rv0 - bd, PA - 0.08, 1.1, rv0, PA, COL.teak, { shade: 0.82 });
  for (const s of [-0.9, -0.3, 0.3, 0.9]) K.timber.beam(F.p(s, rv0 - 0.05, PA - 0.5), F.p(s, rv0 - bd + 0.08, PA - 0.1), 0.045, COL.teakDark, 4);
  for (const s of [-1.02, -0.34, 0.34, 1.02]) K.timber.lathe(...F.p(s, rv0 - bd + 0.08, PA), [[0.045, 0], [0.05, 0.05], [0.032, 0.2], [0.045, 0.35], [0.03, 0.55], [0.032, 1.2], [0.05, 1.28], [0.04, 1.33]], 6, COL.teakLight);
  K.timber.fbox(F, -1.1, rv0 - bd + 0.02, PA + 0.62, 1.1, rv0 - bd + 0.12, PA + 0.68, COL.teak);
  for (let s = -1.0; s <= 1.0; s += 0.12) K.timber.beam(F.p(s, rv0 - bd + 0.07, PA + 0.05), F.p(s, rv0 - bd + 0.07, PA + 0.62), 0.014, COL.teakDark, 4);
  roofPlane(K, T(-1.35, rv0 - bd - 0.3, PA + 1.33), T(1.35, rv0 - bd - 0.3, PA + 1.33), T(-1.35, rv0 + 0.25, PA + 1.65), T(1.35, rv0 + 0.25, PA + 1.65), { seed: 9 });
  toran(K, F.p(-0.85, rv0 - bd + 0.05, PA + 1.28), F.p(0.85, rv0 - bd + 0.05, PA + 1.28), F.d(0, -1), { sag: 0.06 });
  // hipped clay-tile roof over the upper room
  const ex = 0.55, rz = uTop + 1.35;
  const r0u = ru0 - ex, r1u = ru1 + ex, r0v = rv0 - ex + 0.1, r1v = rv1 + ex;
  const mvv = (r0v + r1v) / 2, ridgeH = (r1u - r0u) / 2 - (r1v - r0v) / 2;
  roofPlane(K, T(r0u, r0v, uTop + 0.05), T(r1u, r0v, uTop + 0.05), T(-ridgeH, mvv, rz), T(ridgeH, mvv, rz), { seed: 11 });
  roofPlane(K, T(r1u, r1v, uTop + 0.05), T(r0u, r1v, uTop + 0.05), T(ridgeH, mvv, rz), T(-ridgeH, mvv, rz), { seed: 12 });
  roofPlane(K, T(r0u, r1v, uTop + 0.05), T(r0u, r0v, uTop + 0.05), T(-ridgeH, mvv, rz), T(-ridgeH, mvv, rz), { seed: 13 });
  roofPlane(K, T(r1u, r0v, uTop + 0.05), T(r1u, r1v, uTop + 0.05), T(ridgeH, mvv, rz), T(ridgeH, mvv, rz), { seed: 14 });
  K.tile.beam(T(-ridgeH - 0.05, mvv, rz + 0.06), T(ridgeH + 0.05, mvv, rz + 0.06), 0.08, COL.tileDark, 6, 0.08, true);
  for (const [a, b] of [[[r0u, r0v], [-ridgeH, mvv]], [[r1u, r0v], [ridgeH, mvv]], [[r1u, r1v], [ridgeH, mvv]], [[r0u, r1v], [-ridgeH, mvv]]]) K.tile.beam(T(a[0], a[1], uTop + 0.1), T(b[0], b[1], rz + 0.06), 0.07, COL.tileDark, 6);
  K.brass.lathe(...T(0, mvv, rz + 0.1), [[0.06, 0], [0.09, 0.08], [0.05, 0.18], [0.03, 0.26], [0.0, 0.42]], 8, COL.brass);
  return { F, fz, cz, pillars, eaveW, run };
}
