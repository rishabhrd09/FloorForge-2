// Dream Lake City — Gokul: the hamlet round Nand Bhavan (spec dream.gokul): the packed-earth lane with cart ruts,
// six neighbours' huts with thatch or clay-tile roofs and fenced kitchen gardens, the well with its pulley frame, the
// banyan with its stone chaupal, the lotus pond, the potter's wheel and drying pots, haystacks, the gaushala (shed,
// yard, troughs, dung cakes on the yard wall, bullock cart), the ghat with a kadamba and a moored boat, and peacocks.
import { Frame, lin, mulc, mixc, fbm, noise2, clamp, TAU } from './gokul-kit.js';
import { cellAt, cellUV } from './gokul-atlas.js';
import { COL, mudWall, doorFrame, windowFrame, roofPlane } from './gokul-house.js';
import { vessel, diya, hangingLamp, charpai } from './gokul-props.js';
import { toran } from './gokul-nandbhavan.js';

const C = {
  earth: lin('#9a7f5e'), earthLight: lin('#b39a76'), rut: lin('#6f5a42'), grassDry: lin('#8d8a52'), stone: lin('#b9a283'), stoneDark: lin('#8c7a62'),
  wood: lin('#7a5234'), woodDark: lin('#4e3220'), woodGrey: lin('#7a6e60'), bamboo: lin('#b8a06c'), rope: lin('#b59a6a'), hay: lin('#c4a960'),
  clay: lin('#a5583a'), clayLight: lin('#c27a55'), brass: lin('#c99a42'), dung: lin('#6a5640'), water: lin('#36584c'), lotusPad: lin('#3f6e32'),
  bark: lin('#4f4438'), barkLight: lin('#7a6c5a'),
};
const LAMP = 0xffb36a;
const UV = (name) => { const r = cellUV(name); return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; };

export function buildVillage(K, gk) {
  const S = K.sampler;
  const gh = (x, y) => (S?.terrainMeshHeight ? S.terrainMeshHeight(x, y) : S?.landHeight ? S.landHeight(x, y) : gk.z);
  const out = { boat: null };

  // ---- the lane: a packed-earth ribbon with two cart ruts and a grassy crown --------------------------------------------
  const ribbon = (pts, width, colFn, { lift = 0.025, step = 1.2, B = K.earth } = {}) => {
    // resample the polyline
    const P = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(L / step));
      for (let k = 0; k < n; k++) P.push([x0 + (x1 - x0) * (k / n), y0 + (y1 - y0) * (k / n)]);
    }
    P.push(pts[pts.length - 1]);
    const across = [-1, -0.62, -0.42, -0.25, 0, 0.25, 0.42, 0.62, 1];
    let acc = 0;
    const rows = P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      if (i) acc += Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]);
      const nx = -dy / l, ny = dx / l;
      const wob = 1 + 0.12 * noise2(acc * 0.15, 3.3);
      return across.map((t) => {
        const x = p[0] + nx * t * width / 2 * wob, y = p[1] + ny * t * width / 2 * wob;
        const edge = Math.abs(t) > 0.95;
        return { p: [x, y, gh(x, y) + (edge ? 0.0 : lift)], c: colFn(t, acc, x, y) };
      });
    });
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < across.length - 1; j++) {
      const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j + 1], d = rows[i + 1][j];
      B.quad(a.p, b.p, c.p, d.p, [a.c, b.c, c.c, d.c], [0, 0, 1]);
    }
  };
  const laneCol = (t, s, x, y) => {
    const n = fbm(x * 0.4, y * 0.4);
    let c = mixc(C.earth, C.earthLight, clamp(n * 1.2 - 0.1, 0, 1));
    if (Math.abs(Math.abs(t) - 0.42) < 0.01) c = mixc(C.rut, c, 0.25 + 0.3 * n);          // the ruts
    if (Math.abs(t) < 0.01) c = mixc(c, C.grassDry, 0.55 * n);                          // grassy crown
    if (Math.abs(t) > 0.95) c = mixc(c, C.grassDry, 0.7);
    return c;
  };
  // lane.soft: the ground under the village already paints the lane and the path to the ghat (krishna-world/terrain.js)
  if (!gk.lane.soft) ribbon(gk.lane.points, gk.lane.width, laneCol);
  if (!gk.lane.soft) ribbon(gk.ghat.path, 2.4, (t, s, x, y) => mixc(laneCol(t * 0.5, s, x, y), C.earthLight, 0.15), { step: 1.0 });
  // little paths from the lane to the huts and the well
  const paths = gk.footpaths || [[[229.5, 103.8], [229.5, 110]], [[244, 104.4], [244, 98.6]], [[268.5, 104.6], [268.5, 99.2]], [[252, 104.2], [252, 108.4]], [[226, 103.8], [225.8, 112], [227, 117.6]], [[231, 133], [231.2, 140.5]], [[257, 141.4], [258, 148.4]], [[286, 106], [286, 114], [284, 120]], [[286, 140], [287, 146]]];
  for (const pth of paths) ribbon(pth, 1.6, (t, s, x, y) => mixc(laneCol(0.2, s, x, y), C.grassDry, Math.abs(t) * 0.5), { step: 1.0 });

  // ---- huts -------------------------------------------------------------------------------------------------------------
  for (const h of gk.huts) hut(K, gk, h, gh);

  // ---- well ---------------------------------------------------------------------------------------------------------------
  {
    const w = gk.well, [x, y] = w.pos, z = gh(x, y), r = w.r;
    // platform, coping ring, inner water
    K.stone.lathe(x, y, z - 0.05, [[2.0, 0], [2.0, 0.15], [1.85, 0.2], [r + 0.2, 0.2]], 16, mulc(C.stone, 0.92));
    for (let j = 0; j < 16; j++) { const a0 = (j / 16) * TAU, a1 = ((j + 1) / 16) * TAU; K.walk.tri([x, y, z + 0.15], [x + Math.cos(a0) * 1.95, y + Math.sin(a0) * 1.95, z + 0.15], [x + Math.cos(a1) * 1.95, y + Math.sin(a1) * 1.95, z + 0.15]); }
    const ring = [[r + 0.35, 0.18], [r + 0.38, w.copingH - 0.05], [r + 0.3, w.copingH], [r, w.copingH], [r, w.copingH - 0.25]];
    K.stone.lathe(x, y, z, ring, 20, (t, a) => mixc(C.stoneDark, C.stone, 0.4 + 0.6 * fbm(a * 3, t * 4)));
    // the water stands just above the ground outside, so the lawn never shows inside the ring; the lining darkens towards it
    K.water.lathe(x, y, z + 0.17, [[0, 0], [r, 0]], 16, mulc(C.water, 0.4));
    K.stone.lathe(x, y, z + 0.16, [[r, 0], [r, w.copingH - 0.38]], 16, (t) => mulc(C.stoneDark, 0.25 + t * 0.6), { capBottom: false });
    // timber frame: two posts, a cross beam, the pulley wheel, rope and a brass pot on the coping
    for (const s of [-1, 1]) {
      K.timber.beam([x + s * (r + 0.25), y, z + 0.1], [x + s * (r + 0.15), y, z + w.frameH], 0.075, C.woodGrey, 6);
      K.obst.cyl(x + s * (r + 0.22), y, z, z + w.frameH, 0.1, 6);
    }
    K.timber.beam([x - r - 0.45, y, z + w.frameH], [x + r + 0.45, y, z + w.frameH], 0.07, C.woodDark, 6, 0.07, true);
    const pz = z + w.frameH - 0.2;
    for (let j = 0; j < 12; j++) {
      const a0 = (j / 12) * TAU, a1 = ((j + 1) / 12) * TAU, R = 0.17;
      K.timber.beam([x + 0.04, y + Math.cos(a0) * R, pz + Math.sin(a0) * R], [x + 0.04, y + Math.cos(a1) * R, pz + Math.sin(a1) * R], 0.025, C.wood, 4);
      K.timber.beam([x - 0.04, y + Math.cos(a0) * R, pz + Math.sin(a0) * R], [x - 0.04, y + Math.cos(a1) * R, pz + Math.sin(a1) * R], 0.025, C.wood, 4);
    }
    K.timber.beam([x, y, pz], [x, y, z + w.frameH], 0.02, C.woodDark, 4);
    K.timber.beam([x, y - 0.17, pz], [x, y - 0.17, z + 0.1], 0.008, C.rope, 4);
    K.timber.beam([x, y + 0.17, pz], [x + 0.4, y + 0.55, z + w.copingH + 0.15], 0.008, C.rope, 4);
    vessel(K, [x + 0.5, y + 0.6, z + w.copingH], 'gagri', C.brass, 1.3);
    vessel(K, [x - 0.6, y + 0.85, z + 0.2], 'matki', C.clay, 1.1);
    vessel(K, [x - 1.1, y - 0.9, z + 0.2], 'lota', C.brass, 1.0);
    K.obst.cyl(x, y, z, z + w.copingH, r + 0.38, 12);
    diya(K, [x + r + 0.3, y - 0.2, z + w.copingH], { light: 5 });
  }

  // ---- banyan with its stone chaupal ---------------------------------------------------------------------------------------
  {
    const b = gk.banyan, [x, y] = b.pos, R = b.platformR, Hh = b.platformH;
    // octagonal stone platform with a step and a lime band
    // a round chabutra (24 dressed stones to the ring)
    const NS = 24;
    const oct = (r) => [...Array(NS)].map((_, i) => [x + Math.cos(i * TAU / NS + TAU / (2 * NS)) * r, y + Math.sin(i * TAU / NS + TAU / (2 * NS)) * r]);
    // set from the lowest ground round its foot, so every rise from the lane is a single easy step
    const z = Math.min(gh(x, y), ...oct(R + 0.6).map(([px, py]) => gh(px, py)));
    const prism = (rTop, rBot, z0, z1, col, topCol) => {
      const A = oct(rBot), T = oct(rTop);
      for (let i = 0; i < NS; i++) {
        const j = (i + 1) % NS;
        K.stone.quad([A[i][0], A[i][1], z0], [A[j][0], A[j][1], z0], [T[j][0], T[j][1], z1], [T[i][0], T[i][1], z1], mulc(col, 0.94 + 0.08 * ((i * 7) % 3) / 2), [Math.cos((i + 0.5) * TAU / NS + TAU / (2 * NS)), Math.sin((i + 0.5) * TAU / NS + TAU / (2 * NS)), 0]);
        K.stone.tri([x, y, z1], [T[i][0], T[i][1], z1], [T[j][0], T[j][1], z1], topCol, [0, 0, 1]);
      }
    };
    // three easy steps up all round (each rise under a fifth of a metre)
    prism(R + 0.58, R + 0.62, z - 0.1, z + Hh / 3, mulc(C.stone, 0.86), mixc(C.stone, C.earthLight, 0.2));
    prism(R + 0.29, R + 0.31, z + Hh / 3, z + (2 * Hh) / 3, mulc(C.stone, 0.92), mixc(C.stone, C.earthLight, 0.28));
    prism(R, R + 0.02, z + (2 * Hh) / 3, z + Hh, C.stone, mixc(C.stone, C.earthLight, 0.35));
    for (let i = 0; i < NS; i++) {
      const A = oct(R + 0.01), j = (i + 1) % NS;
      K.decal.quad([A[i][0], A[i][1], z + Hh - 0.16], [A[j][0], A[j][1], z + Hh - 0.16], [A[j][0], A[j][1], z + Hh - 0.04], [A[i][0], A[i][1], z + Hh - 0.04], [1, 1, 1], [Math.cos((i + 0.5) * TAU / NS + TAU / (2 * NS)), Math.sin((i + 0.5) * TAU / NS + TAU / (2 * NS)), 0], UV('dots'));
    }
    // walkable: the step ring and the top
    const T8 = oct(R), M8 = oct(R + 0.3), S8 = oct(R + 0.6);
    for (let i = 0; i < NS; i++) {
      const j = (i + 1) % NS;
      K.walk.tri([x, y, z + Hh], [T8[i][0], T8[i][1], z + Hh], [T8[j][0], T8[j][1], z + Hh]);
      K.walk.quad([M8[i][0], M8[i][1], z + (2 * Hh) / 3], [M8[j][0], M8[j][1], z + (2 * Hh) / 3], [T8[j][0], T8[j][1], z + (2 * Hh) / 3], [T8[i][0], T8[i][1], z + (2 * Hh) / 3]);
      K.walk.quad([S8[i][0], S8[i][1], z + Hh / 3], [S8[j][0], S8[j][1], z + Hh / 3], [M8[j][0], M8[j][1], z + Hh / 3], [M8[i][0], M8[i][1], z + Hh / 3]);
    }
    // trunk: a fluted mass of fused stems, five great limbs, aerial prop roots
    const tz = z + Hh;
    const barkCol = (t, ph) => mixc(C.bark, C.barkLight, 0.45 + 0.35 * Math.sin(ph * 5 + t * 7) + 0.2 * noise2(ph * 3, t * 9));
    K.bark.tube([[x, y, tz - 0.3], [x + 0.1, y, tz + 1.5], [x + 0.05, y + 0.1, tz + 3.2]], (t) => 1.05 - t * 0.35, { seg: 20, rings: 10, col: barkCol, shape: (t, ph) => 1 + 0.2 * Math.sin(ph * 7) * (1 - t * 0.5) + 0.08 * Math.sin(ph * 13 + t * 4) + 0.3 * Math.max(0, 0.25 - t) * 4 });
    // fused stems climbing the bole (old aerial roots that grew into the trunk)
    for (let k = 0; k < 7; k++) {
      const a = k * TAU / 7 + 0.3, r0 = 1.05;
      K.bark.tube([[x + Math.cos(a) * r0 * 1.25, y + Math.sin(a) * r0 * 1.25, tz - 0.05], [x + Math.cos(a + 0.15) * r0 * 0.98, y + Math.sin(a + 0.15) * r0 * 0.98, tz + 1.4], [x + Math.cos(a + 0.3) * r0 * 0.7, y + Math.sin(a + 0.3) * r0 * 0.7, tz + 3.0]], (t) => 0.2 - t * 0.08, { seg: 7, rings: 7, col: barkCol });
    }
    K.obst.cyl(x, y, tz, tz + 4, 1.2, 10);
    const limbs = [];
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6 + 0.35, L = 5.0 + (i % 2) * 0.9;
      const p0 = [x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, tz + 2.3 + (i % 3) * 0.35];
      const p1 = [x + Math.cos(a + 0.1) * L * 0.5, y + Math.sin(a + 0.1) * L * 0.5, tz + 3.7 + (i % 2) * 0.4];
      const p2 = [x + Math.cos(a + 0.18) * L, y + Math.sin(a + 0.18) * L, tz + 4.3 + (i % 3) * 0.3];
      K.bark.tube([p0, p1, p2], (t) => 0.36 - t * 0.24, { seg: 8, rings: 8, col: barkCol });
      // secondary branches up into the crown
      for (const f of [0.45, 0.8]) {
        const q = [p0[0] + (p2[0] - p0[0]) * f, p0[1] + (p2[1] - p0[1]) * f, p0[2] + (p2[2] - p0[2]) * f + 0.2];
        K.bark.tube([q, [q[0] + Math.cos(a + 1.2) * 0.8, q[1] + Math.sin(a + 1.2) * 0.8, q[2] + 1.0], [q[0] + Math.cos(a + 1.0) * 1.3, q[1] + Math.sin(a + 1.0) * 1.3, q[2] + 1.7]], (t) => 0.13 - t * 0.09, { seg: 6, rings: 5, col: barkCol });
      }
      limbs.push({ a, L, p1, p2 });
      // prop roots dropping from the limb, thickened where they have reached the ground
      const q = [x + Math.cos(a + 0.1) * L * 0.62, y + Math.sin(a + 0.1) * L * 0.62, tz + 3.9];
      const gz = gh(q[0], q[1]);
      const onPlat = Math.hypot(q[0] - x, q[1] - y) < R + 0.6;
      const qz = onPlat ? tz : gz - 0.1;
      K.bark.tube([q, [q[0] + 0.06, q[1] - 0.04, (q[2] + qz) / 2], [q[0] + 0.02, q[1] + 0.03, qz]], (t) => [0.1 + t * 0.06, 0.1 + t * 0.06], { seg: 7, rings: 5, col: barkCol });
      if (!onPlat) K.obst.cyl(q[0], q[1], gz, q[2], 0.2, 6);
      // curtains of hanging aerial roots: thin ones swaying short, a few long ones nearly reaching the platform
      for (let k = 0; k < 9; k++) {
        const f = 0.08 + k * 0.105, r0 = [p0[0] + (p2[0] - p0[0]) * f, p0[1] + (p2[1] - p0[1]) * f, p0[2] + (p2[2] - p0[2]) * f - 0.12];
        const long = k % 3 === 1, len = long ? Math.max(0.6, r0[2] - tz - 0.5) : 0.7 + (k % 4) * 0.45;
        K.bark.beam(r0, [r0[0] + Math.sin(k * 3.1 + i) * 0.08, r0[1] + Math.cos(k * 2.3 + i) * 0.08, r0[2] - len], long ? 0.022 : 0.012, mixc(C.barkLight, C.bark, long ? 0.4 : 0), 4, long ? 0.012 : 0.004);
      }
    }
    // canopy: Dream shade trees round the limb tips (their stems read as the banyan's columnar roots) and over the trunk
    // canopy: one massive Dream crown over the whole spread (no satellite trunks, so the chaupal is open from every side)
    K.plants.push({ species: 'dream_oak', x: x + 0.1, y: y + 0.1, z: tz - 0.1, scale: 1.55, curated: true });
    void limbs;
    // a red thread and marigolds wound round the trunk, small lamps on the platform, a charpai in the shade
    for (let i = 0; i < 3; i++) K.cloth.lathe(x + 0.1, y, tz + 0.9 + i * 0.12, [[1.12, 0], [1.13, 0.02]], 16, lin('#c0281e'));
    for (let i = 0; i < 18; i++) { const a = i * TAU / 18; K.flower([x + 0.1 + Math.cos(a) * 1.15, y + Math.sin(a) * 1.15, tz + 1.15], 0.04, i % 2 ? 'marigold' : 'yellow'); }
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.6; diya(K, [x + Math.cos(a) * 1.6, y + Math.sin(a) * 1.6, tz], { light: i === 0 ? 6 : 0 }); }
    charpai(K, new Frame(x, y, z), 4.8, 6.0, 0.4, { quilt: 'durrie' });
    charpai(K, new Frame(x, y, tz), -2.6, 1.8, 1.9, {});
  }

  // ---- pond with lotus -------------------------------------------------------------------------------------------------------
  {
    const p = gk.pond, [cx, cy] = p.center;
    const N = 28, dressed = Boolean(p.dressed);   // dressed: water, steps, lotus and reeds are ./vrindavan-sanctuary.js's
    const pt = (a, k) => [cx + Math.cos(a) * p.rx * k * (1 + 0.05 * Math.sin(a * 3)), cy + Math.sin(a) * p.ry * k * (1 + 0.05 * Math.sin(a * 3))];
    for (let i = 0; i < N && !dressed; i++) {
      const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU;
      const w0 = pt(a0, 1), w1 = pt(a1, 1);
      K.water.tri([cx, cy, p.waterZ], [w0[0], w0[1], p.waterZ], [w1[0], w1[1], p.waterZ], C.water, [0, 0, 1]);
      // muddy bank between the water and the ground, a ring of stones at the waterline
      const o0 = pt(a0, 1.3), o1 = pt(a1, 1.3), b0 = pt(a0, 0.92), b1 = pt(a1, 0.92);
      K.earth.quad([o0[0], o0[1], gh(o0[0], o0[1]) + 0.02], [o1[0], o1[1], gh(o1[0], o1[1]) + 0.02], [b1[0], b1[1], p.waterZ - 0.15], [b0[0], b0[1], p.waterZ - 0.15],
        [mixc(C.earth, C.grassDry, 0.4), mixc(C.earth, C.grassDry, 0.4), mulc(C.rut, 0.7), mulc(C.rut, 0.7)], [0, 0, 1]);
      if (i % 2 === 0) K.stone.blob([w0[0], w0[1], p.waterZ + 0.02], [0.32, 0.22, 0.14], mixc(C.stoneDark, C.stone, (i % 3) / 2), { seg: 6, ring: 4, yaw: a0 });
    }
    // lotus pads (cards on the water) and flowers
    let s = 11;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < p.lotus * 2 && !dressed; i++) {
      const a = rnd() * TAU, k = Math.sqrt(rnd()) * 0.82, q = pt(a, k), r = 0.22 + rnd() * 0.18, yaw = rnd() * TAU;
      const z = p.waterZ + 0.01 + (i % 5) * 0.002;
      const c = Math.cos(yaw) * r, sn = Math.sin(yaw) * r;
      K.decal.quad([q[0] - c + sn, q[1] - sn - c, z], [q[0] + c + sn, q[1] + sn - c, z], [q[0] + c - sn, q[1] + sn + c, z], [q[0] - c - sn, q[1] - sn + c, z], mixc(C.lotusPad, lin('#6a8a3a'), rnd() * 0.5), [0, 0, 1], UV('lotusPad'));
      if (i < p.lotus) K.flower([q[0] + 0.05, q[1], z + 0.08 + rnd() * 0.1], 0.07 + rnd() * 0.03, rnd() < 0.75 ? 'lotus' : 'white');
    }
    // reeds at one end
    for (let i = 0; i < 40 && !dressed; i++) {
      const a = 2.6 + rnd() * 1.1, q = pt(a, 0.95 + rnd() * 0.1);
      K.cloth.beam([q[0], q[1], p.waterZ - 0.1], [q[0] + (rnd() - 0.5) * 0.2, q[1] + (rnd() - 0.5) * 0.2, p.waterZ + 0.9 + rnd() * 0.7], 0.01, mixc(lin('#5b7a2a'), lin('#9a9a4a'), rnd()), 3);
    }
    K.grassObstacles.push({ kind: 'circle', cx, cy, r: Math.max(p.rx, p.ry) * 1.25 });
    // the pond keeps the walker out: a low earth ring is obstacle-free, the water edge is a fence of obstacle quads
    for (let i = 0; i < N; i++) {
      const a0 = (i / N) * TAU, a1 = ((i + 1) / N) * TAU, w0 = pt(a0, 1.05), w1 = pt(a1, 1.05);
      K.obst.quad([w0[0], w0[1], p.waterZ - 0.5], [w1[0], w1[1], p.waterZ - 0.5], [w1[0], w1[1], gk.z + 1.2], [w0[0], w0[1], gk.z + 1.2]);
    }
  }

  // ---- ghat: sandstone steps down to the lake, low side walls with lamp posts, the kadamba, the boat ---------------------
  {
    const g = gk.ghat, [gx] = g.center, W = g.width, n = g.steps;
    const yTop = g.top[1], zTop = g.top[0], yBot = g.bottomY, zBot = g.waterZ - 0.25;
    const dy = (yTop - yBot) / n, dz = (zTop - zBot) / n;
    for (let i = 0; i < n; i++) {
      const y1 = yTop - i * dy, y0 = y1 - dy, z1 = zTop - i * dz;
      const F = new Frame(gx, (y0 + y1) / 2, 0);
      const wet = clamp((g.waterZ + 0.5 - z1) / 0.5, 0, 1);
      const tread = mixc(mixc(C.stone, C.stoneDark, (i % 2) * 0.25), lin('#5c6a4a'), wet * 0.55);
      // slabs: each tread laid as three stones with slightly different tones; darker risers
      for (let k = 0; k < 4; k++) {
        const u0 = -W / 2 + (k * W) / 4, u1 = u0 + W / 4;
        const tone = mulc(tread, 0.92 + 0.12 * fbm(i * 3.1 + k * 1.7, k));
        K.stone.fbox(F, u0 + 0.01, -dy / 2, z1 - dz - 0.6, u1 - 0.01, dy / 2, z1, mulc(tone, 0.95), { shade: 0.6, top: tone });
      }
      K.walk.rect(F, -W / 2, -dy / 2, W / 2, dy / 2, z1);
      // worn treads: a rounded darker nosing, a paler hollow worn down the middle by bare feet
      K.stone.beam([gx - W / 2 + 0.02, y0 + 0.02, z1 - 0.03], [gx + W / 2 - 0.02, y0 + 0.02, z1 - 0.03], 0.035, mulc(tread, 0.8), 6);
      K.decal.quad([gx - W * 0.22, y0 + 0.08, z1 + 0.004], [gx + W * 0.22, y0 + 0.08, z1 + 0.004], [gx + W * 0.18, y1 - 0.05, z1 + 0.004], [gx - W * 0.18, y1 - 0.05, z1 + 0.004], mixc(lin('#e8d7b4'), tread, wet), [0, 0, 1], UV('white'));
      // wet line near the water
      if (z1 < g.waterZ + 0.3) K.decal.quad([gx - W / 2, y0, z1 + 0.005], [gx + W / 2, y0, z1 + 0.005], [gx + W / 2, y1, z1 + 0.005], [gx - W / 2, y1, z1 + 0.005], [0.45, 0.42, 0.36], [0, 0, 1], UV('white'));
    }
    // side walls (chhatri-free: plain stepped parapets with lamp pedestals)
    for (const s of [-1, 1]) {
      const x0 = gx + s * (W / 2), x1 = gx + s * (W / 2 + 0.7);
      for (let i = 0; i < n; i++) {
        const y1 = yTop - i * dy, y0 = y1 - dy, z1 = zTop - i * dz + 0.55;
        const F = new Frame(0, 0, 0);
        K.plaster.fbox(F, Math.min(x0, x1), y0, z1 - dz - 1.0, Math.max(x0, x1), y1, z1, mixc(lin('#e6dcc6'), C.stone, 0.25), { shade: 0.8, top: lin('#d9cdb4') });
        K.plaster.fbox(F, Math.min(x0, x1) - 0.005, y0 - 0.005, z1 - dz - 1.0, Math.max(x0, x1) + 0.005, y1 + 0.005, z1 - 0.62, mixc(COL.geru, C.stoneDark, 0.3), { shade: 0.85, top: COL.geru });
        K.obst.box(F, Math.min(x0, x1), y0, z1 - 1.6, Math.max(x0, x1), y1, z1 + 0.3);
        if (i % 2 === 0) diya(K, [(x0 + x1) / 2, (y0 + y1) / 2, z1], { light: i === 2 ? 6 : 0 });
      }
    }
    // the steps carry on down under the water, darkening and greening
    for (let i = n; i < n + 4; i++) {
      const y1 = yTop - i * dy, y0 = y1 - dy, z1 = zTop - i * dz;
      const tone = mixc(lin('#4e5a40'), lin('#3a4436'), (i - n) / 4);
      K.stone.fbox(new Frame(gx, (y0 + y1) / 2, 0), -W / 2, -dy / 2, z1 - dz - 0.5, W / 2, dy / 2, z1, mulc(tone, 0.9), { shade: 0.6, top: tone });
    }
    // carved sandstone railing posts along both parapets, and two brass deep-stambh lamp stands at the head of the steps
    for (const s of [-1, 1]) {
      const xm = gx + s * (W / 2 + 0.35);
      for (let i = 0; i <= n; i += 1) {
        const yy = yTop - i * dy - (i === n ? 0.2 : 0), zz = zTop - Math.min(i, n - 1) * dz + 0.55;
        K.stone.lathe(xm, yy, zz, [[0.11, 0], [0.11, 0.06], [0.075, 0.1], [0.09, 0.22], [0.06, 0.34], [0.085, 0.42], [0.1, 0.48], [0.1, 0.52], [0.05, 0.6], [0.0, 0.64]], 8, (t, an) => mulc(C.stone, 0.9 + 0.1 * Math.abs(Math.sin(an * 4)) - t * 0.06), { yaw: TAU / 16 });
      }
      const lx = gx + s * (W / 2 - 0.45), ly = yTop - 0.35, lz = zTop;
      K.brass.lathe(lx, ly, lz, [[0.17, 0], [0.16, 0.05], [0.07, 0.1], [0.045, 0.3], [0.06, 0.34], [0.04, 0.4], [0.035, 0.95], [0.06, 1.0], [0.16, 1.05], [0.17, 1.08]], 10, (t) => mulc(C.brassL ?? lin('#c99a42'), 0.85 + 0.25 * t));
      for (let k = 0; k < 5; k++) { const a = k * TAU / 5; K.flame([lx + Math.cos(a) * 0.12, ly + Math.sin(a) * 0.12, lz + 1.12], 0.6); }
      K.light([lx, ly, lz + 1.3], LAMP, 6, 5, { priority: 3 });
      K.obst.cyl(lx, ly, lz, lz + 1.1, 0.18, 8);
      // leaf cups (donas) of marigolds and a diya left as offerings on the steps
      for (let k = 0; k < 3; k++) {
        const yy = yTop - (2 + k * 2) * dy - dy * 0.4, zz = zTop - (2 + k * 2) * dz, xx = gx + s * (W / 2 - 0.5 - k * 0.3);
        if (2 + k * 2 >= n) continue;
        K.clay.lathe(xx, yy, zz, [[0.05, 0], [0.11, 0.04], [0.13, 0.06]], 9, lin('#5f7a3a'));
        for (let f = 0; f < 5; f++) K.flower([xx + Math.cos(f * 1.3) * 0.06, yy + Math.sin(f * 1.3) * 0.06, zz + 0.07], 0.035, f % 2 ? 'marigold' : 'yellow');
        diya(K, [xx + 0.18 * s, yy, zz]);
      }
    }
    // diyas floating near the steps, flowers on the lowest steps
    for (let i = 0; i < 7; i++) diya(K, [gx - 2.5 + i * 0.8 + Math.sin(i) * 0.2, yBot - 0.8 - (i % 3) * 0.5, g.waterZ + 0.005], { s: 1.1 });
    for (let i = 0; i < 12; i++) K.flower([gx - 3 + i * 0.5, yBot + dy * 0.5 + (i % 2) * 0.1, zBot + dz + 0.03], 0.04, i % 3 ? 'marigold' : 'rose');
    K.light([gx, yBot - 0.5, g.waterZ + 0.4], LAMP, 7, 6, { priority: 3 });
    // the kadamba by the ghat
    K.plants.push({ species: 'dream_kadamba', x: g.kadamba[0], y: g.kadamba[1], scale: 0.95, curated: true });
    K.obst.cyl(g.kadamba[0], g.kadamba[1], gh(...g.kadamba), gh(...g.kadamba) + 3, 0.35, 8);
    // mooring post and the boat
    const bt = g.boat, [bx, by] = bt.pos;
    const mp = [gx + W / 2 - 0.4, yBot + 0.2];
    K.timber.beam([mp[0], mp[1], zBot - 0.3], [mp[0], mp[1], zBot + dz + 0.9], 0.08, C.woodGrey, 6, 0.08, true);
    const bz = g.waterZ;
    out.boat = { pivot: [bx, by, bz] };
    boat(K.boat, bx, by, bz, bt.yaw, bt.length);
    const bow = [bx + Math.cos(bt.yaw + Math.PI / 2) * bt.length * 0.48, by + Math.sin(bt.yaw + Math.PI / 2) * bt.length * 0.48, bz + 0.5];
    K.timber.tube([[mp[0], mp[1], zBot + dz + 0.75], [(mp[0] + bow[0]) / 2, (mp[1] + bow[1]) / 2, bz + 0.15], bow], 0.012, { seg: 4, rings: 8, col: C.rope });
  }

  // ---- potter: wheel, pots drying in rows, a heap of clay -----------------------------------------------------------------
  {
    const [wx, wy] = gk.potter.wheel, z = gh(wx, wy);
    K.stone.cyl(wx, wy, z, z + 0.1, 0.62, 0.6, 18, C.stoneDark);
    K.clay.lathe(wx, wy, z + 0.1, [[0.1, 0], [0.14, 0.05], [0.16, 0.14], [0.1, 0.22], [0.07, 0.25], [0.08, 0.26]], 12, lin('#9c6a4c'));
    K.timber.beam([wx + 0.45, wy, z + 0.1], [wx + 0.6, wy + 0.1, z + 0.75], 0.02, C.woodDark, 4);
    K.timber.fbox(new Frame(wx - 0.95, wy, z), -0.25, -0.2, 0, 0.25, 0.2, 0.18, C.wood);
    K.obst.cyl(wx, wy, z, z + 0.4, 0.65, 10);
    let s = 5;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (const [px, py] of gk.potter.pots) {
      for (let i = 0; i < 9; i++) {
        const x = px + (i % 3 - 1) * 0.5, y = py + (Math.floor(i / 3) - 1) * 0.5;
        const kind = ['matki', 'handi', 'gagri', 'kulhad'][Math.floor(rnd() * 4)];
        vessel(K, [x, y, gh(x, y)], kind, mixc(lin('#a9755a'), lin('#c79a76'), rnd()), kind === 'kulhad' ? 1.6 : 0.95);
      }
      K.obst.box(new Frame(px, py, gh(px, py)), -0.9, -0.9, 0, 0.9, 0.9, 0.6);
    }
    K.earth.blob([wx + 1.6, wy - 1.4, z], [0.7, 0.55, 0.35], lin('#8a6248'), { seg: 9, ring: 5 });
    K.obst.cyl(wx + 1.6, wy - 1.4, z, z + 0.4, 0.7, 8);
  }

  // ---- haystacks -------------------------------------------------------------------------------------------------------------
  for (const [x, y] of gk.haystacks) {
    const z = gh(x, y);
    K.thatch.lathe(x, y, z - 0.05, [[1.5, 0], [1.65, 0.5], [1.55, 1.4], [1.1, 2.4], [0.45, 3.0], [0.08, 3.25], [0, 3.3]], 14, (t, a) => mixc(mulc(C.hay, 0.75), C.hay, clamp(0.5 + 0.5 * Math.sin(a * 7 + t * 30) * 0.4 + t * 0.3, 0, 1)));
    K.timber.beam([x, y, z + 3.0], [x + 0.05, y, z + 3.7], 0.035, C.woodGrey, 4);
    K.obst.cyl(x, y, z, z + 3, 1.6, 10);
    K.grassObstacles.push({ kind: 'circle', cx: x, cy: y, r: 1.7 });
  }

  // ---- gaushala: shed, yard, troughs, dung cakes, cart ----------------------------------------------------------------------
  gaushala(K, gk, gh);

  // ---- peacocks ----------------------------------------------------------------------------------------------------------------
  for (const [x, y, zr, yaw] of gk.livingBirds ? [] : gk.peacocks) {
    if (zr > 1) peacock(K, x, gk.house.center[1] + gk.house.half[1] - 0.25, gk.house.floorZ + gk.house.parapet + 0.08, yaw, true);
    else peacock(K, x, y, gh(x, y) + zr, yaw, false);
  }

  // ---- trees along the lane and round the hamlet (Dream species) --------------------------------------------------------------
  for (const [sp, x, y, sc] of gk.trees || [['neem', 222.5, 108.5, 0.9], ['tree_shade', 262.0, 108.6, 0.85], ['neem', 279.5, 101.0, 0.95], ['neem', 236.5, 145.0, 0.9],
    ['neem', 291.0, 128.0, 0.85], ['tree_shade', 270.5, 146.5, 0.8], ['tree_shade', 224.0, 155.5, 0.85], ['neem', 296.0, 101.5, 0.8], ['dream_kadamba', 280.0, 158.0, 0.8]]) {
    K.plants.push({ species: sp, x, y, scale: sc, curated: true });
    K.obst.cyl(x, y, gh(x, y), gh(x, y) + 3, 0.35, 8);
    K.grassObstacles.push({ kind: 'circle', cx: x, cy: y, r: 0.6 });
  }
  return out;
}

// ---- one hut: plinth, mud walls (some lime-washed), door and window frames, thatch hip or clay-tile gable roof, verandah --
/** A shaggy straw fringe hanging from thatch eaves e[0..3] (ragged, two layers, uneven lengths). */
function thatchFringe(K, e, seed) {
  for (let i = 0; i < 4; i++) {
    const a = e[i], b = e[(i + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.11);
    const ox = (b[1] - a[1]) / L, oy = -(b[0] - a[0]) / L;            // outward (the eaves run anticlockwise)
    for (const layer of [0, 1]) for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n, tm = (t0 + t1) / 2;
      const P = (t, out, dz) => [a[0] + (b[0] - a[0]) * t + ox * out, a[1] + (b[1] - a[1]) * t + oy * out, a[2] + dz];
      const len = 0.16 + 0.14 * noise2(seed + k * 0.7 + i * 13, layer * 3) + layer * 0.06;
      const col = mixc(mulc(COL.thatch, 0.62), mulc(COL.thatch, 0.95), noise2(k * 1.3 + seed, i + layer));
      const o = layer ? 0.03 : 0.07;
      K.thatch.tri(P(t0, o, 0.04), P(t1, o, 0.04), P(tm + 0.15 / n * Math.sin(k * 5.1), o + 0.06, -len), col, [ox, oy, 0.3]);
      K.thatch.tri(P(t1, o, 0.04), P(t0, o, 0.04), P(tm + 0.15 / n * Math.sin(k * 5.1), o + 0.06, -len), mulc(col, 0.7), [-ox, -oy, -0.3]);
    }
  }
}

/** The one room of a walk-in hut: a bed, the hearth corner, pots in a sling, a niche lamp, a grain bin, quilts. */
function hutInterior(K, F, hu, hv, t, WH, du) {
  const iu0 = -hu + t / 2, iu1 = hu - t / 2, iv0 = -hv + t / 2, iv1 = hv - t / 2;
  // a small mud chulha in the corner away from the door, soot above it
  const cu = du < 0 ? iu1 - 0.45 : iu0 + 0.45, cv = iv1 - 0.4;
  const cp = F.p(cu, cv, 0);
  K.plaster.lathe(cp[0], cp[1], cp[2], [[0.36, 0], [0.34, 0.2], [0.28, 0.26], [0.2, 0.27]], 9, mixc(COL.mud, COL.soot, 0.35));
  K.glow.blob([cp[0], cp[1], cp[2] + 0.22], [0.12, 0.12, 0.04], lin('#ff8a3a'), { seg: 7, ring: 3 });
  K.sootAt([cp[0], cp[1], cp[2] + 1.2], 1.0);
  K.obst.cyl(cp[0], cp[1], cp[2], cp[2] + 0.4, 0.4, 8);
  for (let i = 0; i < 3; i++) { const q = F.p(cu + (du < 0 ? -0.75 : 0.75) - i * 0.0, cv - 0.05 - i * 0.0, 0); vessel(K, [q[0] + (i - 1) * 0.22, q[1], q[2]], i === 1 ? 'gagri' : 'matki', i === 1 ? lin('#7a3f2a') : lin('#a5583a'), 1.0 + (i % 2) * 0.2); }
  // a charpai along the back wall with a folded quilt, a sandook at its foot
  const bu = du < 0 ? iu0 + 1.1 : iu1 - 1.1;
  charpai(K, F, bu, iv1 - 0.6, 0, { L: 1.8, W: 0.85, quilt: true, pillow: true });
  // pots in a rope sling from the rafters, a lamp niche by the door
  const sp = F.p(0, 0.3, 0);
  K.timber.beam([sp[0], sp[1], F.z + WH - 0.05], [sp[0], sp[1], F.z + WH - 0.9], 0.006, lin('#b59a6a'), 4);
  vessel(K, [sp[0], sp[1], F.z + WH - 1.15], 'handi', lin('#a5583a'), 1.0);
  const lp = F.p(du + 0.85, iv0 + 0.02, 1.15);
  K.plaster.box([lp[0], lp[1], lp[2] - 0.02], [0.2, 0.06, 0.02], F.yaw, mixc(COL.lime, COL.limeShade, 0.4));
  diya(K, [lp[0], lp[1] + 0.0, lp[2]], { light: 4 });
  K.sootAt([lp[0], lp[1], lp[2] + 0.2], 0.3);
  // a grain kothi and a basket by the side wall
  const ku = du < 0 ? iu0 + 0.4 : iu1 - 0.4, kp = F.p(ku, iv0 + 0.9, 0);
  K.plaster.lathe(kp[0], kp[1], kp[2], [[0.3, 0], [0.34, 0.3], [0.33, 0.9], [0.22, 1.05], [0.12, 1.1]], 10, mixc(COL.mud, COL.lime, 0.3));
  K.obst.cyl(kp[0], kp[1], kp[2], kp[2] + 1.1, 0.36, 8);
  // a rolled durrie and a hanging cloth on a peg
  const rg = F.p(0, 0, 0.013);
  K.decal.quad([rg[0] - 0.7, rg[1] - 0.45, rg[2]], [rg[0] + 0.7, rg[1] - 0.45, rg[2]], [rg[0] + 0.7, rg[1] + 0.45, rg[2]], [rg[0] - 0.7, rg[1] + 0.45, rg[2]], [1, 1, 1], [0, 0, 1], UV('durrie'));
}

function hut(K, gk, h, gh) {
  const [x, y] = h.center, [L, Wd] = h.size, z = gk.z, yaw = h.yaw;
  const F = new Frame(x, y, z + h.plinth, yaw);     // u along the front, v back (front faces -v)
  const hu = L / 2, hv = Wd / 2, WH = h.wallH, t = 0.4;
  const washed = h.roof === 'tile';
  const lime = { band: 0.45, foot: -h.plinth, mud: washed ? 0 : 0.75 };
  const inside = { foot: 0, mud: 0.4 };
  const ver = h.verandah || 0;
  // plinth (with the verandah apron in front)
  K.plaster.fbox(F, -hu - 0.25, -hv - 0.25 - ver, -h.plinth - 0.05, hu + 0.25, hv + 0.25, 0, mixc(COL.mud, COL.mudDark, 0.3), { shade: 0.82, top: mixc(COL.lipai, COL.earth, 0.4) });
  K.walk.rect(F, -hu - 0.25, -hv - 0.25 - ver, hu + 0.25, -hv + 0.25, 0);
  K.walk.rect(F, -hu + t / 2, -hv + t / 2, hu - t / 2, hv - t / 2, 0);
  const door = { at: L / 2 - 0.6, w: 1.0, sill: 0, head: 2.05, kind: 'door' };
  const walls = [
    { a: [-hu, -hv], b: [hu, -hv], t, h: WH, openings: [door, { at: L / 2 + 1.5, w: 0.7, sill: 1.0, head: 1.7, kind: 'window' }] },
    { a: [hu, -hv], b: [hu, hv], t, h: WH, openings: [{ at: Wd / 2, w: 0.6, sill: 1.1, head: 1.7, kind: 'window' }] },
    { a: [hu, hv], b: [-hu, hv], t, h: WH, openings: [] },
    { a: [-hu, hv], b: [-hu, -hv], t, h: WH, openings: [] },
  ];
  for (const wl of walls) {
    const info = mudWall(K, F, wl, { w0: -h.plinth, left: inside, right: lime });
    for (const o of info.ops) {
      const sm = (o.s0 + o.s1) / 2, u = wl.a[0] + info.du * sm, v = wl.a[1] + info.dv * sm;
      const common = { u, v, dirU: info.du, dirV: info.dv, nU: info.nu, nV: info.nv, w: o.s1 - o.s0, t };
      if (o.kind === 'door') {
        doorFrame(K, F, { ...common, h: o.h, open: 1.2, leaves: 2 });
        toran(K, F.p(u - 0.55, v - t / 2 - 0.02, o.h + 0.1), F.p(u + 0.55, v - t / 2 - 0.02, o.h + 0.1), F.d(0, -1), { sag: 0.04 });
        diya(K, F.p(u - 0.75, v - t / 2 - 0.25, 0), { light: 4 });
        diya(K, F.p(u + 0.75, v - t / 2 - 0.25, 0));
        // a dark interior beyond the door (a back panel so the hut reads lived-in, not hollow); open huts are furnished
        if (!h.open) K.plaster.fbox(F, u - 0.8, v + 1.2, 0, u + 0.8, v + 1.3, 2.2, mulc(COL.lipaiDark, 0.35));
      } else windowFrame(K, F, { ...common, sill: o.b, head: o.h });
    }
  }
  if (!h.open) K.obst.box(F, -hu - 0.2, -hv - 0.2, -0.3, hu + 0.2, hv + 0.2, WH);
  else {
    // walk-in: four wall colliders leaving the doorway, a lipai floor, and one lived-in room
    const du = -hu + door.at, dw = door.w / 2 + 0.02;
    K.obst.box(F, -hu - 0.2, -hv - 0.2, -0.3, du - dw, -hv + 0.2, WH);
    K.obst.box(F, du + dw, -hv - 0.2, -0.3, hu + 0.2, -hv + 0.2, WH);
    K.obst.box(F, -hu - 0.2, hv - 0.2, -0.3, hu + 0.2, hv + 0.2, WH);
    K.obst.box(F, -hu - 0.2, -hv - 0.2, -0.3, -hu + 0.2, hv + 0.2, WH);
    K.obst.box(F, hu - 0.2, -hv - 0.2, -0.3, hu + 0.2, hv + 0.2, WH);
    K.floor.quad(F.p(-hu + t / 2, -hv + t / 2, 0.012), F.p(hu - t / 2, -hv + t / 2, 0.012), F.p(hu - t / 2, hv - t / 2, 0.012), F.p(-hu + t / 2, hv - t / 2, 0.012), mixc(COL.lipai, COL.earth, 0.2), [0, 0, 1]);
    hutInterior(K, F, hu, hv, t, WH, du);
  }
  // ceiling inside (dark) so the open door does not show the sky
  K.timber.quad(F.p(-hu, -hv, WH - 0.05), F.p(hu, -hv, WH - 0.05), F.p(hu, hv, WH - 0.05), F.p(-hu, hv, WH - 0.05), mulc(COL.oldWood, 0.5), [0, 0, -1]);
  // roof
  const ov = 0.55, top = WH + (h.roof === 'thatch' ? 1.9 : 1.55);
  const e = [F.p(-hu - ov, -hv - ov, WH - 0.15), F.p(hu + ov, -hv - ov, WH - 0.15), F.p(hu + ov, hv + ov, WH - 0.15), F.p(-hu - ov, hv + ov, WH - 0.15)];
  if (h.roof === 'thatch') {
    const rh = Math.max(0.2, hu - hv);
    const r0 = F.p(-rh, 0, top), r1 = F.p(rh, 0, top);
    roofPlane(K, e[0], e[1], r0, r1, { thatch: true, seed: x });
    roofPlane(K, e[2], e[3], r1, r0, { thatch: true, seed: x + 1 });
    roofPlane(K, e[3], e[0], r0, r0, { thatch: true, seed: x + 2 });
    roofPlane(K, e[1], e[2], r1, r1, { thatch: true, seed: x + 3 });
    K.thatch.beam([r0[0], r0[1], r0[2] + 0.25], [r1[0], r1[1], r1[2] + 0.25], 0.16, mulc(COL.thatch, 0.7), 6, 0.16, true);
    thatchFringe(K, e, x);
    K.thatch.lathe(r0[0], r0[1], r0[2] + 0.2, [[0.2, 0], [0.12, 0.25], [0, 0.4]], 6, mulc(COL.thatch, 0.65));
    K.thatch.lathe(r1[0], r1[1], r1[2] + 0.2, [[0.2, 0], [0.12, 0.25], [0, 0.4]], 6, mulc(COL.thatch, 0.65));
  } else {
    const r0 = F.p(-hu - ov, 0, top), r1 = F.p(hu + ov, 0, top);
    roofPlane(K, e[0], e[1], r0, r1, { seed: x });
    roofPlane(K, e[2], e[3], r1, r0, { seed: x + 1 });
    K.tile.beam([r0[0], r0[1], r0[2] + 0.06], [r1[0], r1[1], r1[2] + 0.06], 0.09, COL.tileDark, 6, 0.09, true);
    // gable ends: lime triangles with a vent
    for (const s of [-1, 1]) {
      const g0 = F.p(s * hu, -hv - 0.02, WH), g1 = F.p(s * hu, hv + 0.02, WH), g2 = F.p(s * hu, 0, top - 0.1);
      K.plaster.tri(g0, g1, g2, mixc(COL.lime, COL.limeWarm, 0.5), F.d(s, 0));
      K.timber.box(F.p(s * (hu + 0.01), 0, WH + 0.75), [0.02, 0.18, 0.12], yaw, COL.teakDark);
    }
  }
  // verandah: posts and a lean-to on the front
  if (ver) {
    const vz = WH - 0.35;
    const posts = [-hu + 0.2, 0, hu - 0.2];
    for (const pu of posts) {
      const p = F.p(pu, -hv - ver + 0.15, 0);
      K.timber.lathe(p[0], p[1], p[2], [[0.11, 0], [0.11, 0.12], [0.07, 0.16], [0.065, vz - 0.15], [0.09, vz - 0.05], [0.1, vz]], 6, mixc(COL.teak, COL.oldWood, 0.4));
      K.obst.cyl(p[0], p[1], p[2], p[2] + vz, 0.1, 6);
    }
    K.timber.beam(F.p(-hu - 0.2, -hv - ver + 0.15, vz + 0.06), F.p(hu + 0.2, -hv - ver + 0.15, vz + 0.06), 0.07, COL.teakDark, 4);
    const opts = h.roof === 'thatch' ? { thatch: true, thick: 0.22, seed: x + 7 } : { seed: x + 7 };
    roofPlane(K, F.p(-hu - 0.3, -hv - ver - 0.25, vz + 0.02), F.p(hu + 0.3, -hv - ver - 0.25, vz + 0.02), F.p(-hu - 0.3, -hv - 0.1, WH - 0.2), F.p(hu + 0.3, -hv - 0.1, WH - 0.2), opts);
    charpai(K, F, -hu + 1.25, -hv - ver / 2 - 0.05, 0, { L: 1.7, W: 0.8, quilt: (x | 0) % 2 ? 'durrie' : false });
  }
  // a hanging lantern by the door
  hangingLamp(K, F.p(L / 2 - 0.6 - 0.9 - hu + hu, -hv - 0.35, 2.3), 0.3, { light: 0 });
  // fenced kitchen garden
  if (h.garden) {
    const [[gx0, gy0], [gx1, gy1]] = h.garden, gz = gh((gx0 + gx1) / 2, (gy0 + gy1) / 2);
    const Fg = new Frame(0, 0, gz);
    // beds of dark tilled earth with rows of vegetables (blobs), a fence of sticks with a gap
    K.earth.quad([gx0, gy0, gz + 0.04], [gx1, gy0, gz + 0.04], [gx1, gy1, gz + 0.04], [gx0, gy1, gz + 0.04], mixc(C.rut, C.earth, 0.3), [0, 0, 1]);
    for (let yy = gy0 + 0.45; yy < gy1 - 0.3; yy += 0.6) {
      for (let xx = gx0 + 0.35; xx < gx1 - 0.3; xx += 0.42) {
        const k = noise2(xx * 3, yy * 3);
        K.cloth.blob([xx, yy, gz + 0.12], [0.16, 0.16, 0.12 + k * 0.1], mixc(lin('#3f7a2c'), lin('#7aa040'), k), { seg: 6, ring: 4, bump: (a, b, c) => 1 + 0.18 * Math.sin(a * 9 + b * 7) });
        if ((xx * 7 + yy * 3) % 1 < 0.15) K.flower([xx, yy + 0.05, gz + 0.28], 0.045, (xx | 0) % 2 ? 'red' : 'yellow');
      }
    }
    const fence = (p0, p1) => {
      const Lf = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.ceil(Lf / 0.18);
      for (let i = 0; i <= n; i++) {
        const t = i / n, px = p0[0] + (p1[0] - p0[0]) * t, py = p0[1] + (p1[1] - p0[1]) * t;
        K.timber.beam([px, py, gz - 0.05], [px + Math.sin(i * 7) * 0.02, py, gz + 0.85 + Math.sin(i * 3.3) * 0.12], 0.018, mixc(C.woodGrey, C.bamboo, (i % 3) / 2), 4);
      }
      for (const hz of [0.3, 0.65]) K.timber.beam([p0[0], p0[1], gz + hz], [p1[0], p1[1], gz + hz], 0.015, C.bamboo, 4);
      K.obst.quad([p0[0], p0[1], gz - 0.2], [p1[0], p1[1], gz - 0.2], [p1[0], p1[1], gz + 1.0], [p0[0], p0[1], gz + 1.0]);
    };
    const gap = 0.9, mx = (gx0 + gx1) / 2;
    fence([gx0, gy0], [mx - gap / 2, gy0]); fence([mx + gap / 2, gy0], [gx1, gy0]);
    fence([gx1, gy0], [gx1, gy1]); fence([gx1, gy1], [gx0, gy1]); fence([gx0, gy1], [gx0, gy0]);
    K.grassObstacles.push({ kind: 'obb', cx: mx, cy: (gy0 + gy1) / 2, hx: (gx1 - gx0) / 2, hy: (gy1 - gy0) / 2, yaw: 0 });
    void Fg;
  }
  K.grassObstacles.push({ kind: 'obb', cx: x, cy: y, hx: (yaw % Math.PI === 0 ? hu : hv) + 0.4, hy: (yaw % Math.PI === 0 ? hv : hu) + 0.4 + ver, yaw: 0 });
}

// ---- a wooden river boat: planked hull (two curved sides), thwarts, an oar ---------------------------------------------
function boat(B, x, y, z, yaw, L) {
  const c = Math.cos(yaw + Math.PI / 2), s = Math.sin(yaw + Math.PI / 2);
  const P = (u, v, w) => [x + u * c - v * s, y + u * s + v * c, z + w];
  const half = L / 2, n = 12;
  const prof = (t) => { const k = 1 - Math.pow(Math.abs(t), 2.2); return { w: 0.72 * Math.max(0.04, k), keel: -0.32 * Math.max(0, k) + 0.0, gun: 0.32 + 0.22 * Math.pow(Math.abs(t), 3) }; };
  for (let i = 0; i < n; i++) {
    const t0 = -1 + (2 * i) / n, t1 = -1 + (2 * (i + 1)) / n, a = prof(t0), b = prof(t1);
    for (const sd of [-1, 1]) {
      const strakes = 4;
      for (let k = 0; k < strakes; k++) {
        const f0 = k / strakes, f1 = (k + 1) / strakes;
        const pt = (p, t, f) => P(t * half, sd * p.w * Math.sin(f * Math.PI / 2), p.keel + (p.gun - p.keel) * f);
        const col = mixc(lin('#5a4030'), lin('#7a5a40'), (k % 2) * 0.5 + 0.2 * Math.sin(i));
        B.quad(pt(a, t0, f0), pt(b, t1, f0), pt(b, t1, f1), pt(a, t0, f1), col, [sd * -s * 0 + (sd * -s), sd * c, 0.2]);
        B.quad(pt(a, t0, f1), pt(b, t1, f1), pt(b, t1, f0), pt(a, t0, f0), mulc(col, 0.6), [sd * s, -sd * c, 0.3]);
      }
      // gunwale rail
      B.beam(P(t0 * half, sd * a.w, a.gun), P(t1 * half, sd * b.w, b.gun), 0.03, lin('#4a3424'), 4);
    }
  }
  for (const u of [-0.9, 0.2, 1.3]) B.fbox(new Frame(...P(u, 0, 0)).sub(0, 0, 0, yaw + Math.PI / 2), -0.1, -0.62, 0.14, 0.1, 0.62, 0.18, lin('#6a4c34'));
  B.beam(P(-0.4, 0.4, 0.2), P(1.9, -0.2, 0.25), 0.025, lin('#8a6a48'), 4);
  B.beam(P(1.9, -0.2, 0.25), P(2.3, -0.3, 0.27), 0.08, lin('#8a6a48'), 4);
}

// ---- gaushala ----------------------------------------------------------------------------------------------------------------
function gaushala(K, gk, gh) {
  const H = gk.house, G = gk.gaushala, [hx, hy] = H.center;
  const z = gk.z;
  const sx0 = hx + G.shed[0], sy0 = hy + G.shed[1], sx1 = hx + G.shed[2], sy1 = hy + G.shed[3];
  const yx1 = hx + G.yard[2];
  const F0 = new Frame(0, 0, z);
  // floor: trampled earth with straw litter in the shed
  for (let xx = sx0; xx < yx1 - 1e-3; xx += 1.5) for (let yy = sy0; yy < sy1 - 1e-3; yy += 1.5) {
    const x1 = Math.min(yx1, xx + 1.5), y1 = Math.min(sy1, yy + 1.5);
    const col = [[xx, yy], [x1, yy], [x1, y1], [xx, y1]].map(([a, b]) => {
      const inShed = a < sx1;
      return mixc(mixc(C.earth, C.rut, fbm(a * 0.5, b * 0.5)), C.hay, inShed ? 0.35 * fbm(a * 1.3 + 4, b * 1.3) : 0.08);
    });
    K.earth.quad([xx, yy, z + 0.03], [x1, yy, z + 0.03], [x1, y1, z + 0.03], [xx, y1, z + 0.03], col, [0, 0, 1]);
  }
  // shed: timber posts on stone pads, beams, a thatched lean-to from the house wall down to the post line
  const postH = G.postH, hiZ = z + 3.6, loZ = z + postH + 0.25;
  const ys = []; for (let yy = sy0 + 0.4; yy <= sy1 - 0.39; yy += (sy1 - sy0 - 0.8) / 6) ys.push(yy);
  for (const yy of ys) {
    for (const [xx, hh] of [[sx1 - 0.2, postH], [(sx0 + sx1) / 2 + 0.6, (postH + 3.4) / 2]]) {
      K.stone.cyl(xx, yy, z, z + 0.15, 0.16, 0.14, 6, C.stoneDark);
      K.timber.beam([xx, yy, z + 0.12], [xx + 0.03 * Math.sin(yy), yy, z + hh + 0.12], 0.085, mixc(C.woodGrey, C.wood, 0.3), 6);
      K.obst.cyl(xx, yy, z, z + hh, 0.12, 6);
      // khunta (tethering peg) and rope
      K.timber.beam([xx - 1.4, yy + 0.4, z], [xx - 1.4, yy + 0.4, z + 0.55], 0.04, C.woodDark, 5);
    }
  }
  for (const xx of [sx1 - 0.2, (sx0 + sx1) / 2 + 0.6]) {
    const hh = xx > sx1 - 1 ? postH : (postH + 3.4) / 2;
    K.timber.beam([xx, sy0 - 0.3, z + hh + 0.17], [xx, sy1 + 0.3, z + hh + 0.17], 0.09, C.woodDark, 6);
  }
  for (let yy = sy0 - 0.3; yy <= sy1 + 0.3; yy += 0.7) K.timber.beam([sx0 - 0.1, yy, hiZ - 0.1], [sx1 + 0.75, yy, loZ - 0.25], 0.04, mixc(C.bamboo, C.woodGrey, 0.4), 5);
  roofPlane(K, [sx1 + 0.9, sy1 + 0.4, loZ - 0.28], [sx1 + 0.9, sy0 - 0.4, loZ - 0.28], [sx0 - 0.1, sy1 + 0.4, hiZ], [sx0 - 0.1, sy0 - 0.4, hiZ], { thatch: true, thick: 0.3, seed: 17 });
  // gable-end thatch skirts at both ends (keep rain out) – low mud walls at the shed ends
  for (const [y0, y1] of [[sy0 - 0.25, sy0 + 0.15], [sy1 - 0.15, sy1 + 0.25]]) {
    K.plaster.fbox(F0, sx0, y0, -0.05, sx1 - 0.4, y1, 1.2, mixc(COL.mud, COL.mudDark, 0.3), { shade: 0.85 });
    K.obst.box(F0, sx0, y0, -0.1, sx1 - 0.4, y1, 1.2);
  }
  // troughs (mud-lined, with fodder) along the house wall
  for (const [x0, y0, x1, y1] of G.troughs) {
    const segs = [[y0, hy + 2.6], [hy + 5.4, y1]];   // a gap opposite the cattle door
    for (const [a, b] of segs) {
      K.plaster.fbox(F0, x0 - 0.45, a, 0, x0 + 0.45, b, 0.6, mixc(COL.mud, COL.lime, 0.2), { shade: 0.82, top: mixc(COL.mud, COL.lime, 0.4) });
      K.earth.quad([x0 - 0.33, a + 0.1, z + 0.56], [x0 + 0.33, a + 0.1, z + 0.56], [x0 + 0.33, b - 0.1, z + 0.56], [x0 - 0.33, b - 0.1, z + 0.56], C.hay, [0, 0, 1]);
      for (let yy = a + 0.3; yy < b - 0.2; yy += 0.35) K.thatch.blob([x0 + Math.sin(yy * 3) * 0.12, yy, z + 0.6], [0.22, 0.2, 0.08], mixc(C.hay, lin('#7a8a3a'), 0.3 + 0.3 * Math.sin(yy * 5)), { seg: 6, ring: 3 });
      K.obst.box(F0, x0 - 0.45, a, -0.1, x0 + 0.45, b, 0.6);
    }
  }
  // the yard: a bamboo fence with a gate gap, a low mud wall on the south with dung cakes drying on it, water trough, hay
  const yx0 = hx + G.yard[0];
  const rail = (p0, p1) => {
    const Lf = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.max(1, Math.ceil(Lf / 2.0));
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = p0[0] + (p1[0] - p0[0]) * t, py = p0[1] + (p1[1] - p0[1]) * t;
      K.timber.beam([px, py, z - 0.1], [px, py, z + 1.25], 0.06, C.woodGrey, 5, 0.05, true);
    }
    for (const hz of [0.55, 1.05]) K.timber.beam([p0[0], p0[1], z + hz], [p1[0], p1[1], z + hz], 0.035, mixc(C.bamboo, C.woodGrey, 0.3), 5);
    K.obst.quad([p0[0], p0[1], z - 0.2], [p1[0], p1[1], z - 0.2], [p1[0], p1[1], z + 1.3], [p0[0], p0[1], z + 1.3]);
  };
  rail([yx1, sy0], [yx1, hy - 1.6]); rail([yx1, hy + 1], [yx1, sy1]);          // east side, a gap for the gate
  rail([sx1, sy1 + 0.2], [yx1, sy1 + 0.2]);
  // south: mud wall with dung cakes (the lane side), a gap by the cart
  {
    const wy = sy0 - 0.2;
    for (const [a, b] of [[sx1 + 0.4, hx + 27.8], [hx + 29.4, yx1]]) {
      K.plaster.fbox(F0, a, wy - 0.2, -0.05, b, wy + 0.2, 1.45, mixc(COL.mud, COL.mudDark, 0.25), { shade: 0.85, top: mixc(COL.mud, COL.lipai, 0.3) });
      K.obst.box(F0, a, wy - 0.2, -0.1, b, wy + 0.2, 1.45);
      for (let xx = a + 0.25; xx < b - 0.2; xx += 0.36) for (const zz of [0.45, 0.85, 1.22]) {
        const q = [xx + Math.sin(zz * 9 + xx) * 0.05, wy - 0.2, z + zz + Math.cos(xx * 5) * 0.03];
        const col = mixc(C.dung, lin('#8a7458'), ((xx * 3 + zz) % 1) * 0.5), r = 0.14 + 0.02 * Math.sin(xx * 7 + zz);
        // a dung cake pressed onto the wall: a low mound with the hand-print, facing south
        const rim = [];
        for (let j = 0; j < 8; j++) { const a = (j / 8) * TAU; rim.push([q[0] + Math.cos(a) * r, q[1] - 0.01, q[2] + Math.sin(a) * r]); }
        const tip = [q[0], q[1] - 0.045, q[2]];
        for (let j = 0; j < 8; j++) K.earth.tri(tip, rim[(j + 1) % 8], rim[j], mulc(col, 0.85 + 0.15 * Math.cos(j)), [0, -1, 0]);
      }
    }
  }
  // water trough (stone), hay stacks in the yard
  {
    const [wx, wy] = G.waterTrough;
    K.stone.fbox(F0, wx - 1.0, wy - 0.4, 0, wx + 1.0, wy + 0.4, 0.55, C.stone, { shade: 0.82 });
    K.water.quad([wx - 0.88, wy - 0.28, z + 0.5], [wx + 0.88, wy - 0.28, z + 0.5], [wx + 0.88, wy + 0.28, z + 0.5], [wx - 0.88, wy + 0.28, z + 0.5], C.water, [0, 0, 1]);
    K.obst.box(F0, wx - 1.0, wy - 0.4, -0.1, wx + 1.0, wy + 0.4, 0.55);
  }
  for (const [hx2, hy2] of G.hay) {
    K.thatch.blob([hx2, hy2, z + 0.4], [1.3, 1.5, 0.9], (a, b, c) => mixc(mulc(C.hay, 0.8), C.hay, 0.5 + 0.5 * Math.sin(a * 11 + b * 7 + c * 5)), { seg: 12, ring: 7, bump: (a, b, c) => (c < -0.4 ? 0.55 : 1 + 0.04 * Math.sin(a * 17 + b * 13)) });
    K.obst.cyl(hx2, hy2, z, z + 1.2, 1.3, 8);
  }
  // bullock cart: two big spoked wheels, the bed, the long shaft resting on a prop
  {
    const { pos: [cx, cy], yaw } = G.cart;
    const Fc = new Frame(cx, cy, z, yaw);
    const R = 0.72;
    for (const s of [-1, 1]) {
      const c = Fc.p(0, s * 0.85, R);
      const ax = Fc.d(0, 1);
      const ring = [];
      for (let j = 0; j < 16; j++) { const a = (j / 16) * TAU; const d = Fc.d(Math.cos(a) * R, 0); ring.push([c[0] + d[0], c[1] + d[1], c[2] + Math.sin(a) * R]); }
      for (let j = 0; j < 16; j++) K.timber.beam(ring[j], ring[(j + 1) % 16], 0.05, C.woodDark, 4);
      for (let j = 0; j < 8; j++) K.timber.beam(c, ring[j * 2], 0.022, C.wood, 4);
      K.timber.lathe(c[0] - ax[0] * 0.12, c[1] - ax[1] * 0.12, c[2] - 0.0, [[0.1, -0.0], [0.1, 0.01]], 8, C.woodDark);
      K.timber.beam([c[0] - ax[0] * 0.15, c[1] - ax[1] * 0.15, c[2]], [c[0] + ax[0] * 0.15, c[1] + ax[1] * 0.15, c[2]], 0.09, C.woodDark, 8, 0.09, true);
    }
    K.timber.beam(Fc.p(0, -1.0, R), Fc.p(0, 1.0, R), 0.05, C.woodDark, 6);
    K.timber.fbox(Fc, -1.4, -0.65, R + 0.05, 1.0, 0.65, R + 0.14, C.wood, { shade: 0.8 });
    for (const s of [-0.62, 0.62]) for (let i = 0; i < 6; i++) K.timber.beam(Fc.p(-1.3 + i * 0.45, s, R + 0.1), Fc.p(-1.3 + i * 0.45, s, R + 0.6), 0.02, C.woodGrey, 4);
    for (const s of [-0.62, 0.62]) K.timber.beam(Fc.p(-1.35, s, R + 0.6), Fc.p(0.95, s, R + 0.6), 0.025, C.woodGrey, 4);
    for (const s of [-0.18, 0.18]) K.timber.beam(Fc.p(0.9, s, R + 0.1), Fc.p(3.3, s * 0.3, 0.55), 0.045, C.wood, 6);
    K.timber.beam(Fc.p(3.0, -0.6, 0.62), Fc.p(3.0, 0.6, 0.62), 0.04, C.woodDark, 6);
    K.timber.beam(Fc.p(3.2, 0, 0.0), Fc.p(3.2, 0, 0.55), 0.035, C.woodGrey, 4);
    for (let i = 0; i < 6; i++) K.thatch.blob(Fc.p(-0.8 + i * 0.3, (i % 2) * 0.2 - 0.1, R + 0.3), [0.3, 0.35, 0.18], C.hay, { seg: 6, ring: 4 });
    K.obst.box(Fc, -1.45, -1.05, 0, 3.4, 1.05, 1.4);
  }
  // lantern under the shed eave, a hay fork and baskets
  hangingLamp(K, [sx1 - 0.2, (sy0 + sy1) / 2 + 1.5, z + postH + 0.05], 0.5, { light: 7, dist: 9 });
  K.timber.beam([sx1 + 0.3, sy0 + 1.0, z], [sx1 - 0.1, sy0 + 1.3, z + 1.7], 0.02, C.woodGrey, 4);
}

// ---- a peacock: body, neck, crest, a long folded train of feather cards (the atlas feather) ----------------------------------
function peacock(K, x, y, z, yaw, drape) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (u, v, w) => [x + u * c - v * s, y + u * s + v * c, z + w];
  const blue = lin('#1d4fa0'), teal = lin('#1d7a6a'), brown = lin('#7a5a38');
  K.cattle.blob(P(0, 0, 0.42), [0.2, 0.11, 0.12], (a, b, cc) => mixc(teal, blue, 0.5 + cc * 0.5), { seg: 8, ring: 6, yaw });
  K.cattle.tube([P(0.14, 0, 0.45), P(0.2, 0, 0.6), P(0.23, 0, 0.74)], (t) => 0.055 - t * 0.02, { seg: 6, rings: 5, col: blue });
  K.cattle.blob(P(0.25, 0, 0.77), [0.045, 0.035, 0.04], blue, { seg: 6, ring: 4, yaw });
  K.cattle.beam(P(0.29, 0, 0.765), P(0.335, 0, 0.755), 0.012, lin('#8a8070'), 4, 0.004);
  for (let i = 0; i < 5; i++) { const a = -0.4 + i * 0.2; K.cattle.beam(P(0.24, 0, 0.8), P(0.22 + Math.sin(a) * 0.02, Math.sin(a) * 0.04, 0.88), 0.003, blue, 3); K.cattle.blob(P(0.22, Math.sin(a) * 0.04, 0.885), [0.01, 0.01, 0.01], blue, { seg: 4, ring: 3 }); }
  for (const sd of [-1, 1]) {
    K.cattle.beam(P(0.0, sd * 0.05, 0.32), P(0.02, sd * 0.05, 0.04), 0.012, lin('#8a8070'), 4);
    K.cattle.blob(P(-0.02, sd * 0.1, 0.44), [0.13, 0.03, 0.07], brown, { seg: 6, ring: 4, yaw });
  }
  // train: drooping feather cards fanning slightly
  const n = 9;
  for (let i = 0; i < n; i++) {
    const v = (i - (n - 1) / 2) * 0.045, L = 1.05 + 0.15 * Math.cos(i);
    const a = P(-0.15, v * 0.5, 0.42), b = drape ? P(-0.35 - L * 0.3, v * 2.2, 0.3 - L * 0.95) : P(-0.15 - L, v * 2.2, 0.03);
    const wv = 0.08;
    K.cloth.quad([a[0] - s * wv * 0.3, a[1] + c * wv * 0.3, a[2]], [a[0] + s * wv * 0.3, a[1] - c * wv * 0.3, a[2]], [b[0] + s * wv, b[1] - c * wv, b[2]], [b[0] - s * wv, b[1] + c * wv, b[2]], [1, 1, 1], [0, 0, 1],
      [cellAt('feather', 0.3, 0), cellAt('feather', 0.7, 0), cellAt('feather', 1, 1), cellAt('feather', 0, 1)]);
  }
}
