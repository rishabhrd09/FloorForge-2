// Dream Lake City — Gokul: furnishing Nand Bhavan room by room (spec dream.gokul.house.props / rooms).
// Yashoda Maiya's kitchen, the churning room, the child's room with the palna, Nand Baba's baithak, the puja room, the
// sleeping rooms, the grain store with kothis and loft, the fodder room, and the courtyard's tulsi chaura, ukhal, trees
// and jhula. Everything is plain geometry into the shared buckets (no new draws); flames, lamps and smoke are recorded
// on K for gokul.js. Vegetarian kitchen; no deity figures in the puja room (lamp, bell, flowers, conch only).
import { lin, mulc, mixc, fbm, TAU } from './gokul-kit.js';
import { cellAt, cellUV } from './gokul-atlas.js';
import { COL } from './gokul-house.js';

const C = {
  clay: lin('#a5583a'), clayDark: lin('#7a3f2a'), clayLight: lin('#c27a55'), clayBlack: lin('#3b302b'), mud: lin('#a88b6b'),
  brass: lin('#c99a42'), copper: lin('#b06a43'), white: lin('#f1ece0'), red: lin('#b3242a'), green: lin('#2f7a4a'),
  yellow: lin('#e4b23a'), blue: lin('#2d5c9a'), rope: lin('#b59a6a'), butter: lin('#f6efcf'), curd: lin('#f3f0e6'),
  onion: lin('#a2483d'), corn: lin('#e1a83a'), husk: lin('#cdb37e'), hay: lin('#c4a960'), wood: lin('#7a5234'), woodDark: lin('#4e3220'),
  stone: lin('#8d8579'), flame: lin('#ffb060'), glowWarm: lin('#ffb36a'),
};
const LAMP = 0xffb36a;
const UV = (name) => { const r = cellUV(name); return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]]; };

// ---- small vessels and lamps (absolute plan coords) --------------------------------------------------------------------
const PROFILES = {
  matki: [[0.0, 0], [0.09, 0.004], [0.165, 0.05], [0.2, 0.14], [0.19, 0.22], [0.13, 0.29], [0.085, 0.315], [0.098, 0.335], [0.092, 0.345]],
  gagri: [[0.0, 0], [0.07, 0.004], [0.14, 0.05], [0.16, 0.12], [0.13, 0.19], [0.06, 0.24], [0.05, 0.27], [0.075, 0.3], [0.07, 0.305]],
  lota: [[0.0, 0], [0.045, 0.002], [0.072, 0.035], [0.078, 0.07], [0.058, 0.105], [0.034, 0.128], [0.04, 0.148], [0.05, 0.158]],
  handi: [[0.0, 0], [0.1, 0.01], [0.16, 0.06], [0.17, 0.12], [0.14, 0.17], [0.12, 0.19], [0.13, 0.2]],
  kulhad: [[0.0, 0], [0.03, 0], [0.04, 0.07], [0.042, 0.075]],
  bowl: [[0.0, 0], [0.05, 0.002], [0.09, 0.03], [0.1, 0.055]],
  diya: [[0.0, 0], [0.025, 0.002], [0.042, 0.016], [0.05, 0.028]],
};
export function vessel(K, p, kind, col, s = 1, B = null) {
  const pr = PROFILES[kind].map(([r, h]) => [r * s, h * s]);
  const bucket = B || (col === C.brass || col === C.copper ? K.brass : K.clay);
  bucket.lathe(p[0], p[1], p[2], pr, kind === 'kulhad' || kind === 'diya' ? 8 : 12, (t) => mulc(col, 0.8 + 0.25 * t));
  // dark mouth disc so open pots do not read hollow-through
  const top = pr[pr.length - 1], mouth = pr[pr.length - 2];
  if (kind !== 'bowl' && kind !== 'diya') {
    const r = Math.min(top[0], mouth[0]) * 0.95, z = p[2] + mouth[1] + (top[1] - mouth[1]) * 0.3;
    for (let j = 0; j < 8; j++) {
      const a0 = (j / 8) * TAU, a1 = ((j + 1) / 8) * TAU;
      bucket.tri([p[0], p[1], z - 0.01], [p[0] + r * Math.cos(a0), p[1] + r * Math.sin(a0), z], [p[0] + r * Math.cos(a1), p[1] + r * Math.sin(a1), z], mulc(col, 0.18), [0, 0, 1]);
    }
  } else {
    // shallow inside face (oil / curd) for bowls and diyas
    const r = top[0] * 0.85, z = p[2] + top[1] * 0.75;
    for (let j = 0; j < 8; j++) {
      const a0 = (j / 8) * TAU, a1 = ((j + 1) / 8) * TAU;
      bucket.tri([p[0], p[1], z], [p[0] + r * Math.cos(a0), p[1] + r * Math.sin(a0), z], [p[0] + r * Math.cos(a1), p[1] + r * Math.sin(a1), z], kind === 'diya' ? lin('#5a3a12') : C.curd, [0, 0, 1]);
    }
  }
  return p[2] + top[1];
}
/** A clay diya with its flame (and optionally a pool light). */
export function diya(K, p, { light = 0, s = 1 } = {}) {
  vessel(K, p, 'diya', C.clayLight, s);
  K.flame([p[0] + 0.03 * s, p[1], p[2] + 0.03 * s], 0.9 * s);
  if (light) K.light([p[0], p[1], p[2] + 0.25], LAMP, 4.5, light, { priority: 3 });
}
/** A brass hanging lamp (chain from a hook, bowl, glowing glass chimney, flame). */
export function hangingLamp(K, p, hang, { light = 9, dist = 7 } = {}) {
  const [x, y, z] = p;     // z = hook height
  const bz = z - hang;
  K.brass.beam([x, y, z], [x, y, bz + 0.3], 0.008, mulc(C.brass, 0.6), 4);
  K.brass.lathe(x, y, bz, [[0.0, 0], [0.06, 0.01], [0.085, 0.04], [0.06, 0.06], [0.05, 0.065]], 10, C.brass);
  K.glow.lathe(x, y, bz + 0.06, [[0.045, 0], [0.06, 0.06], [0.055, 0.15], [0.035, 0.2]], 10, C.glowWarm);
  K.brass.lathe(x, y, bz + 0.25, [[0.05, 0], [0.07, 0.02], [0.03, 0.06], [0.01, 0.08]], 8, C.brass);
  K.flame([x, y, bz + 0.085], 1.1);
  if (light) K.light([x, y, bz + 0.12], LAMP, dist, light, { priority: 4 });
}
/** A lamp on a wall bracket (deep wall shelf) at plan p facing n. */
export function wallLamp(K, p, n, { light = 6 } = {}) {
  K.timber.box([p[0] + n[0] * 0.08, p[1] + n[1] * 0.08, p[2] - 0.03], [0.1, 0.09, 0.025], Math.atan2(n[1], n[0]), C.woodDark);
  diya(K, [p[0] + n[0] * 0.1, p[1] + n[1] * 0.1, p[2]]);
  // soot plume on the wall above the lamp
  const o = 0.012;
  K.decal.quad([p[0] - n[1] * 0.12 + n[0] * o, p[1] + n[0] * 0.12 + n[1] * o, p[2] + 0.1], [p[0] + n[1] * 0.12 + n[0] * o, p[1] - n[0] * 0.12 + n[1] * o, p[2] + 0.1],
    [p[0] + n[1] * 0.12 + n[0] * o, p[1] - n[0] * 0.12 + n[1] * o, p[2] + 0.55], [p[0] - n[1] * 0.12 + n[0] * o, p[1] + n[0] * 0.12 + n[1] * o, p[2] + 0.55],
    [0.25, 0.22, 0.2], n, [cellAt('smoke', 0.1, 0.0), cellAt('smoke', 0.9, 0.0), cellAt('smoke', 0.9, 0.7), cellAt('smoke', 0.1, 0.7)]);
  if (light) K.light([p[0] + n[0] * 0.4, p[1] + n[1] * 0.4, p[2] + 0.2], LAMP, 5.5, light, { priority: 3 });
}
/** Charpai (rope cot): turned legs, frame, rope weave (atlas). */
export function charpai(K, F, u, v, yaw, { L = 1.9, W = 0.95, H = 0.45, quilt = false, pillow = false } = {}) {
  const G = F.sub(u, v, 0, yaw);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const p = G.p(a * (L / 2 - 0.04), b * (W / 2 - 0.04), 0);
    K.timber.lathe(p[0], p[1], p[2], [[0.035, 0], [0.05, 0.06], [0.04, 0.15], [0.055, 0.22], [0.04, 0.3], [0.045, H - 0.02], [0.04, H + 0.03]], 6, C.wood);
  }
  for (const s of [-1, 1]) {
    K.timber.beam(G.p(-L / 2, s * (W / 2 - 0.04), H - 0.04), G.p(L / 2, s * (W / 2 - 0.04), H - 0.04), 0.03, C.wood, 6);
    K.timber.beam(G.p(s * (L / 2 - 0.04), -W / 2, H - 0.04), G.p(s * (L / 2 - 0.04), W / 2, H - 0.04), 0.03, C.wood, 6);
  }
  const z = H - 0.045;
  K.cloth.quad(G.p(-L / 2 + 0.05, -W / 2 + 0.05, z), G.p(L / 2 - 0.05, -W / 2 + 0.05, z), G.p(L / 2 - 0.05, W / 2 - 0.05, z), G.p(-L / 2 + 0.05, W / 2 - 0.05, z), C.rope, [0, 0, 1], UV('rope'));
  if (quilt) {
    const q = quilt === true ? 'quilt' : quilt, zq = z + 0.05, h = 0.1;
    const P = (a, b, w) => G.p(a, b, w);
    K.cloth.quad(P(-L / 2 + 0.25, -W / 2 - 0.02, zq), P(L / 2 - 0.02, -W / 2 - 0.02, zq), P(L / 2 - 0.02, W / 2 + 0.02, zq), P(-L / 2 + 0.25, W / 2 + 0.02, zq), [1, 1, 1], [0, 0, 1], UV(q));
    // drape over the sides
    for (const s of [-1, 1]) K.cloth.quad(P(-L / 2 + 0.25, s * (W / 2 + 0.02), zq), P(L / 2 - 0.02, s * (W / 2 + 0.02), zq), P(L / 2 - 0.02, s * (W / 2 + 0.06), zq - h * 1.6), P(-L / 2 + 0.25, s * (W / 2 + 0.06), zq - h * 1.6), [0.85, 0.85, 0.85], [0, s, 0.2], UV(q));
  }
  if (pillow) K.cloth.blob(G.p(-L / 2 + 0.2, 0, z + 0.07), [0.16, 0.3, 0.06], C.white, { yaw: G.yaw, seg: 8, ring: 5 });
  K.obst.box(G, -L / 2, -W / 2, 0, L / 2, W / 2, H + 0.1);
}
/** Wooden chest (sandook) with brass corners. */
export function sandook(K, F, u, v, yaw, s = 1) {
  const G = F.sub(u, v, 0, yaw);
  K.timber.fbox(G, -0.45 * s, -0.28 * s, 0.08, 0.45 * s, 0.28 * s, 0.58 * s, mulc(C.wood, 1.05), { shade: 0.75 });
  K.timber.fbox(G, -0.47 * s, -0.3 * s, 0.56 * s, 0.47 * s, 0.3 * s, 0.62 * s, C.woodDark);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.timber.fbox(G, a * 0.43 * s - 0.03, b * 0.27 * s - 0.03, 0, a * 0.43 * s + 0.03, b * 0.27 * s + 0.03, 0.1, C.woodDark);
  for (const a of [-0.3, 0, 0.3]) K.brass.fbox(G, a * s - 0.04, -0.29 * s, 0.25, a * s + 0.04, -0.28 * s, 0.5 * s, C.brass);
  K.obst.box(G, -0.47 * s, -0.3 * s, 0, 0.47 * s, 0.3 * s, 0.62 * s);
}
/** Durrie / rug on the floor (atlas cell). */
export function rug(K, F, u0, v0, u1, v1, cell = 'durrie', w = 0.012) {
  K.cloth.quad(F.p(u0, v0, w), F.p(u1, v0, w), F.p(u1, v1, w), F.p(u0, v1, w), [1, 1, 1], [0, 0, 1], UV(cell));
}
/** Rope sling (sikka) from the ceiling holding a pot (butter / curd). */
export function sikka(K, x, y, ceil, z, pot = 'handi', col = C.clay) {
  const n = 4, r = 0.17;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.4;
    const q = [x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.08];
    K.timber.beam([x, y, ceil], q, 0.006, C.rope, 4);
    K.timber.beam(q, [x, y, z - 0.03], 0.006, C.rope, 4);
  }
  K.timber.lathe(x, y, z - 0.035, [[0.12, 0], [0.13, 0.02], [0.12, 0.04]], 10, C.rope);
  const top = vessel(K, [x, y, z - 0.02], pot, col, 0.9);
  // a lump of white butter showing at the mouth, a cloth tied over others
  if (pot === 'handi') K.clay.blob([x, y, top - 0.005], [0.085, 0.085, 0.035], C.butter, { seg: 8, ring: 4 });
  else K.cloth.blob([x, y, top], [0.09, 0.09, 0.025], lin('#d8cfb8'), { seg: 8, ring: 4 });
}
/** A string of onions or corn hung from a beam. */
export function hangingString(K, x, y, top, len, kind) {
  K.timber.beam([x, y, top], [x, y, top - len], 0.005, C.rope, 4);
  const n = Math.round(len / (kind === 'corn' ? 0.12 : 0.075));
  for (let i = 1; i <= n; i++) {
    const z = top - (i / n) * len + 0.02, a = i * 2.39;
    if (kind === 'corn') {
      const px = x + Math.cos(a) * 0.05, py = y + Math.sin(a) * 0.05;
      K.clay.blob([px, py, z - 0.06], [0.03, 0.03, 0.08], C.corn, { seg: 6, ring: 5 });
      K.clay.blob([px + Math.cos(a) * 0.03, py + Math.sin(a) * 0.03, z - 0.02], [0.025, 0.012, 0.07], C.husk, { seg: 5, ring: 4, yaw: a });
    } else {
      K.clay.blob([x + Math.cos(a) * 0.04, y + Math.sin(a) * 0.04, z], [0.034, 0.034, 0.03], mixc(C.onion, lin('#c78a5a'), (i % 3) * 0.3), { seg: 6, ring: 4 });
    }
  }
}
/** A tall clay kothi (grain bin): rounded-square body on feet, a lid and an outlet plug, relief band. */
function kothi(K, x, y, z, h, r, yaw) {
  const prof = [[r * 0.8, 0], [r, 0.25], [r * 1.02, h * 0.55], [r * 0.95, h - 0.2], [r * 0.6, h - 0.05], [r * 0.4, h]];
  K.plaster.lathe(x, y, z + 0.12, prof, 8, (t) => mixc(C.mud, mulc(C.mud, 0.82), fbm(x * 3 + t * 4, y * 3)), { yaw });
  for (const a of [0.8, 2.4, 3.9, 5.5]) K.plaster.box([x + Math.cos(a + yaw) * r * 0.6, y + Math.sin(a + yaw) * r * 0.6, z + 0.06], [0.08, 0.08, 0.06], a + yaw, mulc(C.mud, 0.8));
  K.clay.lathe(x, y, z + 0.12 + h, [[r * 0.42, 0], [r * 0.45, 0.04], [r * 0.2, 0.1], [0.03, 0.14], [0, 0.15]], 8, C.clayDark);
  const ox = x + Math.cos(yaw) * r * 0.98, oy = y + Math.sin(yaw) * r * 0.98;
  K.timber.beam([ox, oy, z + 0.4], [ox + Math.cos(yaw) * 0.08, oy + Math.sin(yaw) * 0.08, z + 0.4], 0.04, C.woodDark, 6, 0.035, true);
  // lime relief dots band
  for (let i = 0; i < 12; i++) {
    const a = yaw + (i / 12) * TAU;
    K.plaster.blob([x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02, z + 0.12 + h * 0.62], [0.025, 0.025, 0.025], C.white, { seg: 5, ring: 3 });
  }
  K.obst.cyl(x, y, z, z + h + 0.2, r + 0.05, 8);
}

export function furnishNandBhavan(K, gk, house) {
  const H = gk.house, P = H.props, F = house.F, RH = H.roomH;
  const ceil = RH + 0.12 - 0.07;                     // underside of the joists
  const out = { swing: null };
  const at = (u, v, w = 0) => F.p(u, v, w);

  // ---- Yashoda Maiya's kitchen (rasoi) -------------------------------------------------------------------------------
  {
    const [cu, cv] = P.chulha;
    // chulha: U-shaped mud hearth, two pot rests, ash and embers, a handi of milk simmering
    const G = F.sub(cu, cv, 0, Math.PI / 2);
    const mud = mixc(C.mud, lin('#c9b394'), 0.25);
    K.plaster.fbox(G, -0.55, -0.38, 0, 0.55, 0.38, 0.06, mulc(mud, 0.9));
    for (const s of [-1, 0, 1]) K.plaster.fbox(G, s * 0.42 - 0.08, -0.3, 0.06, s * 0.42 + 0.08, 0.3, 0.32, mud, { shade: 0.85 });
    K.plaster.fbox(G, -0.5, 0.18, 0.06, 0.5, 0.3, 0.32, mud, { shade: 0.85 });
    K.glow.fbox(G, -0.34, -0.25, 0.065, -0.06, 0.12, 0.1, lin('#ff6a20'));
    K.glow.fbox(G, 0.06, -0.25, 0.065, 0.34, 0.12, 0.09, lin('#ff7a2a'));
    for (const s of [-0.2, 0.2]) { K.flame(G.p(s, -0.05, 0.11), 2.2); K.flame(G.p(s + 0.06, 0.02, 0.1), 1.6); }
    const pz = vessel(K, G.p(-0.2, 0, 0.32), 'handi', C.clayBlack, 1.05);
    K.clay.blob(G.p(-0.2, 0, pz - 0.02), [0.12, 0.12, 0.02], lin('#f8f3e4'), { seg: 8, ring: 3 });
    vessel(K, G.p(0.2, 0, 0.32), 'handi', C.copper, 0.9);
    // firewood and cow-dung cakes stacked beside, an iron tawa, tongs
    for (let i = 0; i < 6; i++) K.bark.beam(G.p(0.7, -0.35 + i * 0.07, 0.03 + (i % 2) * 0.05), G.p(1.25, -0.3 + i * 0.07, 0.04 + (i % 2) * 0.05), 0.03, mixc(lin('#6b5a48'), lin('#8a7058'), (i % 3) / 3), 5);
    for (let i = 0; i < 5; i++) { const q = G.p(-0.85, -0.15 + (i % 2) * 0.03, 0); K.plaster.cyl(q[0], q[1], q[2] + 0.03 * i, q[2] + 0.03 * i + 0.026, 0.11, 0.1, 7, mixc(lin('#6d5b47'), lin('#8a765c'), (i % 2) * 0.5)); }
    { const q = G.p(0.5, 0.45, 0.0); K.brass.cyl(q[0], q[1], q[2], q[2] + 0.012, 0.16, 0.16, 10, lin('#2b2826')); }
    K.smoke.push(...G.p(-0.2, 0, 0.55), 1.1, 0.4);
    K.light(G.p(0, -0.2, 0.5), 0xff8a3c, 5.5, 7, { priority: 4 });
    // soot on the wall and ceiling above: decal already on the wall (mudWall soot); a darker smoke-hole in the roof
    const hole = at(cu + 0.4, cv, 0);
    K.smoke.push(hole[0], hole[1], H.wallTop + 0.15 + gk.house.floorZ, 3.2, 1.2);
    K.clay.cyl(hole[0], hole[1], H.wallTop + gk.house.floorZ - 0.05, H.wallTop + gk.house.floorZ + 0.35, 0.2, 0.17, 8, C.clayDark, { top: false });
    K.obst.box(G, -0.6, -0.4, 0, 0.6, 0.4, 0.4);

    // the patra: a long timber shelf on the west wall with brass and clay ware, and a low one with water pots
    const wu = -16.5 + 0.02;
    for (const [w, items] of [[1.55, ['thali', 'lota', 'thali', 'gagri', 'lota', 'thali', 'lota', 'bowl', 'thali', 'lota']], [2.15, ['matki', 'handi', 'matki', 'kulhad', 'kulhad', 'handi', 'matki']]]) {
      K.timber.fbox(F, wu, -5.4, w - 0.04, wu + 0.32, -1.0, w, C.woodDark, { shade: 0.7 });
      for (const v of [-5.2, -3.2, -1.2]) K.timber.beam(at(wu, v, w - 0.28), at(wu + 0.28, v, w - 0.04), 0.025, C.woodDark, 4);
      items.forEach((it, i) => {
        const v = -5.2 + (i + 0.5) * (4.2 / items.length), u = wu + 0.16;
        if (it === 'thali') { // standing on edge, leaning on the wall
          const c0 = at(wu + 0.03, v, w + 0.01);
          for (let j = 0; j < 12; j++) {
            const a0 = (j / 12) * TAU, a1 = ((j + 1) / 12) * TAU, r = 0.15;
            K.brass.tri([c0[0] + 0.03, c0[1], c0[2] + r], [c0[0] + 0.06, c0[1] + Math.cos(a0) * r, c0[2] + r + Math.sin(a0) * r], [c0[0] + 0.06, c0[1] + Math.cos(a1) * r, c0[2] + r + Math.sin(a1) * r], mulc(C.brass, 0.95 + 0.1 * Math.sin(j)), [1, 0, 0.1]);
          }
        } else if (it === 'kulhad') vessel(K, at(u, v, w), 'kulhad', C.clayLight);
        else vessel(K, at(u, v, w), it, it === 'lota' || it === 'gagri' && i % 2 ? C.brass : it === 'bowl' ? C.copper : C.clay, it === 'matki' ? 0.8 : 1);
      });
    }
    // ghadonchi: a stand of water pots with a brass lota on top
    const gS = F.sub(-13.0, -9.15, 0);
    K.timber.fbox(gS, -0.6, -0.2, 0, 0.6, 0.2, 0.32, C.woodDark, { shade: 0.75 });
    for (const s of [-0.35, 0.35]) { const z = vessel(K, gS.p(s, 0, 0.32), 'matki', C.clayDark, 1.15); vessel(K, gS.p(s, 0, z), 'lota', C.brass, 0.9); }
    K.obst.box(gS, -0.62, -0.22, 0, 0.62, 0.22, 0.8);
    // chakki (grinding stones) and sil-batta, rolling board and pin on a low patla, a basket of vegetables
    const ch = at(-13.5, -3.4, 0);
    K.stone.cyl(ch[0], ch[1], ch[2], ch[2] + 0.09, 0.32, 0.31, 14, C.stone);
    K.stone.cyl(ch[0], ch[1], ch[2] + 0.095, ch[2] + 0.18, 0.3, 0.29, 14, mulc(C.stone, 1.08));
    K.timber.beam([ch[0] + 0.2, ch[1], ch[2] + 0.18], [ch[0] + 0.2, ch[1], ch[2] + 0.38], 0.02, C.woodDark, 6);
    K.stone.fbox(F, -15.9, -1.6, 0, -15.3, -1.25, 0.06, mulc(C.stone, 0.95));
    K.stone.beam(at(-15.75, -1.42, 0.09), at(-15.45, -1.44, 0.09), 0.035, C.stone, 8);
    const pt = F.sub(-14.6, -4.6, 0, 0.3);
    K.timber.fbox(pt, -0.3, -0.2, 0, 0.3, 0.2, 0.1, C.wood);
    { const q = pt.p(0.0, 0, 0.1); K.timber.cyl(q[0], q[1], q[2], q[2] + 0.03, 0.16, 0.16, 12, mixc(C.wood, lin('#c8a070'), 0.5)); }
    K.timber.beam(pt.p(-0.16, 0.12, 0.15), pt.p(0.16, 0.18, 0.15), 0.015, C.woodDark, 6);
    const bk = at(-14.8, -2.4, 0);
    K.timber.lathe(bk[0], bk[1], bk[2], [[0.14, 0], [0.2, 0.04], [0.24, 0.14]], 10, C.husk);
    for (let i = 0; i < 9; i++) K.clay.blob([bk[0] + Math.cos(i * 2.4) * 0.12 * (i % 3) / 2, bk[1] + Math.sin(i * 2.4) * 0.12 * (i % 3) / 2, bk[2] + 0.13 + (i % 2) * 0.03], [0.05, 0.05, 0.045],
      [C.green, lin('#7a2f52'), lin('#e09a2a'), lin('#3d7a2a')][i % 4], { seg: 6, ring: 4 });
    // onions and corn hung from the joists
    for (const [u, v, k] of [[-15.6, -2.2, 'onion'], [-15.3, -1.7, 'corn'], [-15.9, -2.7, 'onion'], [-15.1, -2.6, 'corn']]) { const p = at(u, v, 0); hangingString(K, p[0], p[1], F.z + ceil, 0.9, k); }
    wallLamp(K, at(-12.4, -6.2, 1.6), F.d(-1, 0), { light: 5 });
  }

  // ---- the churning room (dahi-manthan) ------------------------------------------------------------------------------
  {
    const [cu, cv] = P.churn;
    const base = at(cu, cv, 0);
    // a ring of rope on the floor, the tall churning matki, the madhani staff through a rope loop on a post
    K.timber.lathe(base[0], base[1], base[2], [[0.2, 0], [0.24, 0.03], [0.2, 0.06]], 12, C.rope);
    const top = vessel(K, [base[0], base[1], base[2] + 0.02], 'matki', C.clay, 1.9);
    K.clay.cyl(base[0], base[1], top - 0.06, top - 0.055, 0.17, 0.17, 12, C.curd);
    const post = at(cu - 0.42, cv, 0);
    K.timber.lathe(post[0], post[1], post[2], [[0.09, 0], [0.1, 0.1], [0.075, 0.25], [0.07, ceil - 0.1], [0.11, ceil]], 8, C.wood);
    K.obst.cyl(post[0], post[1], post[2], post[2] + ceil, 0.1, 8);
    const staff0 = [base[0] + 0.02, base[1], base[2] + 0.15], staff1 = [base[0] - 0.05, base[1], base[2] + 1.85];
    K.timber.beam(staff0, staff1, 0.025, mixc(C.wood, lin('#b88a5a'), 0.4), 6);
    // the churning head (a four-blade dasher) inside, the top knob
    K.timber.lathe(staff1[0], staff1[1], staff1[2] - 0.02, [[0.03, 0], [0.04, 0.03], [0.0, 0.07]], 6, C.wood);
    // rope loops: one ties the staff to the post, the churning rope is wound round the staff, its ends hanging
    for (const z of [1.25, 1.5]) {
      K.timber.beam([post[0] + 0.08, post[1], post[2] + z], [staff0[0] - 0.02, staff0[1], staff0[2] + z - 0.15], 0.009, C.rope, 4);
    }
    for (let i = 0; i < 6; i++) K.timber.lathe(staff0[0] - 0.005 * i, staff0[1], staff0[2] + 0.62 + i * 0.022, [[0.03, 0], [0.034, 0.011], [0.03, 0.022]], 6, C.rope);
    for (const s of [-1, 1]) K.timber.tube([[staff0[0], staff0[1] + s * 0.03, staff0[2] + 0.66], [staff0[0] + 0.25, staff0[1] + s * 0.18, staff0[2] + 0.5], [staff0[0] + 0.35, staff0[1] + s * 0.25, staff0[2] + 0.15]], 0.008, { seg: 4, rings: 6, col: C.rope });
    K.obst.cyl(base[0], base[1], base[2], base[2] + 0.7, 0.4, 8);
    // a low patla for the one churning; brass pots of fresh butter
    K.timber.fbox(F.sub(cu + 0.8, cv, 0), -0.25, -0.18, 0, 0.25, 0.18, 0.12, C.wood);
    vessel(K, at(cu + 0.6, cv + 0.6, 0), 'bowl', C.brass, 1.3);
    K.clay.blob(at(cu + 0.6, cv + 0.6, 0.06), [0.09, 0.09, 0.05], C.butter, { seg: 8, ring: 4 });
    // rows of matkis on a raised mud ledge along the north and west walls
    const led = (u0, v0, u1, v1) => {
      K.plaster.fbox(F, u0, v0, 0, u1, v1, 0.35, mixc(C.mud, C.white, 0.3), { shade: 0.85, top: mixc(C.mud, C.white, 0.15) });
      K.obst.box(F, u0, v0, 0, u1, v1, 0.9);
    };
    led(-16.5, 8.85, -12.15, 9.6);
    for (let i = 0; i < 9; i++) {
      const u = -16.2 + i * 0.47, z = vessel(K, at(u, 9.22, 0.35), 'matki', i % 3 === 1 ? C.clayDark : C.clay, 1.05 + (i % 2) * 0.12);
      if (i % 2 === 0) vessel(K, at(u, 9.22, z - 0.01), 'kulhad', C.clayLight, 1.6);
      else K.cloth.blob(at(u, 9.22, z), [0.1, 0.1, 0.022], lin('#e6dcc4'), { seg: 8, ring: 4 });
    }
    led(-16.5, 0.6, -15.75, 2.6);
    for (let i = 0; i < 4; i++) vessel(K, at(-16.12, 0.9 + i * 0.5, 0.35), i % 2 ? 'gagri' : 'handi', i % 2 ? C.clay : C.clayDark, 1.2);
    // sikkas with butter pots hung high (2.2 - 2.5 m) from the joists
    for (const [u, v, z, pot] of [[-13.2, 6.6, 2.25, 'handi'], [-14.6, 7.6, 2.4, 'handi'], [-15.6, 6.1, 2.3, 'matki'], [-12.8, 2.0, 2.35, 'handi'], [-15.0, 1.6, 2.45, 'gagri']]) {
      const p = at(u, v, 0); sikka(K, p[0], p[1], F.z + ceil, F.z + z, pot, pot === 'gagri' ? C.clayDark : C.clay);
    }
    // the sun shaft through the west window and the lamp
    K.shaftDef = { origin: at(-16.48, 3.3, 1.48), across: F.d(0, 1), inward: F.d(1, 0), w: 0.95, h: 1.0, len: 5.5 };
    hangingLamp(K, at(-14.0, 5.2, ceil), 0.75, { light: 7, dist: 6 });
  }

  // ---- the child's room: palna, bed with a patchwork godri, toys -------------------------------------------------------
  {
    const [pu, pv] = P.cradle;
    const G = F.sub(pu, pv, 0, 0);
    // stand: two turned posts and a cross beam (post-and-lintel), feet
    for (const s of [-1, 1]) {
      const p = G.p(s * 0.75, 0, 0);
      K.timber.fbox(G, s * 0.75 - 0.08, -0.35, 0, s * 0.75 + 0.08, 0.35, 0.08, C.woodDark);
      K.timber.lathe(p[0], p[1], p[2] + 0.08, [[0.05, 0], [0.065, 0.06], [0.04, 0.18], [0.06, 0.3], [0.04, 0.45], [0.042, 1.2], [0.06, 1.28], [0.045, 1.38], [0.07, 1.42]], 8, (t) => (t > 0.25 && t < 0.4 ? C.red : t > 0.85 ? C.yellow : mixc(C.red, C.wood, 0.4)));
    }
    K.timber.beam(G.p(-0.86, 0, 1.49), G.p(0.86, 0, 1.49), 0.04, C.red, 6, 0.04, true);
    // the cradle: painted panel box hung on four cords
    const cz = 0.62;
    const pan = (a, b, c, d, n) => K.cloth.quad(a, b, c, d, [1, 1, 1], n, UV('cradle'));
    const L = 0.95, W = 0.5, Hh = 0.32;
    pan(G.p(-L / 2, -W / 2, cz), G.p(L / 2, -W / 2, cz), G.p(L / 2, -W / 2, cz + Hh), G.p(-L / 2, -W / 2, cz + Hh), F.d(0, -1));
    pan(G.p(L / 2, W / 2, cz), G.p(-L / 2, W / 2, cz), G.p(-L / 2, W / 2, cz + Hh), G.p(L / 2, W / 2, cz + Hh), F.d(0, 1));
    K.timber.fbox(G, -L / 2, -W / 2, cz - 0.04, L / 2, W / 2, cz + 0.02, C.red);
    for (const s of [-1, 1]) K.timber.fbox(G, s * L / 2 - 0.03, -W / 2, cz, s * L / 2 + 0.03, W / 2, cz + Hh + 0.1, C.green, { top: C.yellow });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = G.p(a * L / 2, b * W / 2, cz + Hh + 0.1);
      K.timber.lathe(p[0], p[1], p[2], [[0.03, 0], [0.04, 0.04], [0.0, 0.09]], 6, C.yellow);
      K.timber.beam(G.p(a * L / 2, b * W / 2, cz + Hh + 0.15), G.p(a * 0.12, 0, 1.47), 0.007, C.red, 4);
    }
    // mattress and a tiny quilt, a soft pillow
    K.cloth.quad(G.p(-L / 2 + 0.03, -W / 2 + 0.03, cz + 0.08), G.p(L / 2 - 0.03, -W / 2 + 0.03, cz + 0.08), G.p(L / 2 - 0.03, W / 2 - 0.03, cz + 0.08), G.p(-L / 2 + 0.03, W / 2 - 0.03, cz + 0.08), [1, 1, 1], [0, 0, 1], UV('quilt'));
    K.cloth.blob(G.p(-0.33, 0, cz + 0.11), [0.09, 0.16, 0.04], lin('#f4e9d2'), { seg: 8, ring: 4 });
    // peacock feathers tucked into the beam, a string of little brass bells and a toy parrot hanging over the cradle
    for (let i = 0; i < 5; i++) {
      const s = -0.75 + i * 0.05, a = -0.35 + i * 0.17;
      const b = G.p(s, 0, 1.49), t = G.p(s - 0.05 + Math.sin(a) * 0.35, 0, 1.49 + Math.cos(a) * 0.42);
      const n = F.d(0, -1);
      K.cloth.quad([b[0] - 0.018, b[1], b[2]], [b[0] + 0.018, b[1], b[2]], [t[0] + 0.05, t[1], t[2]], [t[0] - 0.05, t[1], t[2]], [1, 1, 1], n, [cellAt('feather', 0.3, 0), cellAt('feather', 0.7, 0), cellAt('feather', 1, 1), cellAt('feather', 0, 1)]);
    }
    for (let i = 0; i < 7; i++) {
      const s = -0.3 + i * 0.1;
      const p = G.p(s, 0, 1.18 - Math.sin((i / 6) * Math.PI) * 0.08);
      K.brass.beam(G.p(s, 0, 1.47), p, 0.003, C.red, 4);
      K.brass.lathe(p[0], p[1], p[2] - 0.035, [[0.02, 0], [0.018, 0.02], [0.008, 0.035], [0.0, 0.04]], 6, C.brass);
    }
    K.cloth.blob(G.p(0.36, 0, 1.08), [0.035, 0.05, 0.035], C.green, { seg: 6, ring: 4 });
    K.obst.box(G, -0.9, -0.38, 0, 0.9, 0.38, 1.5);
    // the low bed with the patchwork quilt
    const [bu, bv] = P.bed;
    charpai(K, F, bu, bv, Math.PI / 2, { L: 1.85, W: 1.0, H: 0.4, quilt: 'quilt', pillow: true });
    rug(K, F, -13.6, 11.0, -10.0, 13.9, 'durrie');
    // toys: horse on wheels, tops, bansuri, a cloth ball, a peacock-feather fan
    {
      const T = F.sub(-9.6, 12.3, 0, 0.6);
      K.timber.blob(T.p(0, 0, 0.22), [0.16, 0.06, 0.07], C.white, { yaw: T.yaw, seg: 8, ring: 5 });
      K.timber.blob(T.p(0.17, 0, 0.33), [0.06, 0.04, 0.1], C.white, { yaw: T.yaw, seg: 6, ring: 5 });
      K.timber.box(T.p(0.22, 0, 0.4), [0.07, 0.03, 0.035], T.yaw, C.white);
      K.timber.box(T.p(0.12, 0, 0.36), [0.02, 0.035, 0.08], T.yaw, C.red);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.timber.box(T.p(a * 0.11, b * 0.04, 0.12), [0.015, 0.015, 0.06], T.yaw, C.white);
      K.timber.fbox(T, -0.17, -0.08, 0.05, 0.17, 0.08, 0.07, C.red);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const c = T.p(a * 0.13, b * 0.1, 0.045);
        const n = T.d(0, 1);
        for (let j = 0; j < 8; j++) {
          const a0 = (j / 8) * TAU, a1 = ((j + 1) / 8) * TAU, r = 0.045;
          const d = T.d(1, 0);
          K.timber.tri(c, [c[0] + d[0] * Math.cos(a0) * r, c[1] + d[1] * Math.cos(a0) * r, c[2] + Math.sin(a0) * r], [c[0] + d[0] * Math.cos(a1) * r, c[1] + d[1] * Math.cos(a1) * r, c[2] + Math.sin(a1) * r], C.yellow, [n[0] * b, n[1] * b, 0]);
        }
      }
      for (const [u, v, col] of [[-9.0, 11.6, C.red], [-8.8, 11.9, C.green], [-9.2, 11.3, C.blue]]) {
        const p = at(u, v, 0.0);
        K.timber.lathe(p[0], p[1], p[2] + 0.01, [[0.0, 0], [0.04, 0.05], [0.05, 0.075], [0.012, 0.09], [0.008, 0.12]], 8, (t) => (t < 0.5 ? col : C.yellow));
      }
      K.timber.beam(at(-10.1, 11.4, 0.02), at(-9.7, 11.2, 0.02), 0.012, mixc(C.husk, C.wood, 0.3), 6);
      for (const s of [0.15, 0.45, 0.75]) { const p0 = at(-10.1 + 0.4 * s, 11.4 - 0.2 * s, 0.02); K.timber.lathe(p0[0], p0[1], p0[2] - 0.012, [[0.0135, 0], [0.0135, 0.024]], 6, C.red); }
      K.cloth.blob(at(-8.4, 12.6, 0.07), [0.07, 0.07, 0.07], C.red, { seg: 8, ring: 6, bump: (x, y, z) => 1 + 0.06 * Math.sign(Math.sin(x * 9) * Math.sin(y * 9 + z * 6)) });
      const fanC = at(-5.3, 13.9, 0.95);
      K.timber.beam(at(-5.3, 13.9, 0.45), fanC, 0.01, C.woodDark, 4);
      for (let i = 0; i < 9; i++) {
        const a = -0.8 + i * 0.2, t = [fanC[0] + Math.sin(a) * 0.36, fanC[1] - 0.03, fanC[2] + Math.cos(a) * 0.36];
        K.cloth.quad([fanC[0] - 0.01, fanC[1], fanC[2]], [fanC[0] + 0.01, fanC[1], fanC[2]], [t[0] + 0.05, t[1], t[2]], [t[0] - 0.05, t[1], t[2]], [1, 1, 1], F.d(0, -1), [cellAt('feather', 0.3, 0), cellAt('feather', 0.7, 0), cellAt('feather', 1, 1), cellAt('feather', 0, 1)]);
      }
    }
    sandook(K, F, -6.0, 13.9, 0, 0.9);
    hangingLamp(K, at(-11.0, 11.0, ceil), 0.8, { light: 6, dist: 6 });
    wallLamp(K, at(-16.5, 13.0, 1.55), F.d(1, 0), { light: 0 });
  }

  // ---- Nand Baba's baithak --------------------------------------------------------------------------------------------
  {
    const [gu, gv] = P.gaddi;
    // a long gaddi (white-sheeted floor mattress) along the outer wall, bolsters, a second along the west partition
    const gaddi = (u0, v0, u1, v1, bolsters, dir) => {
      K.cloth.fbox(F, u0, v0, 0, u1, v1, 0.14, lin('#f3efe4'), { shade: 0.85, uvs: UV('sheet') });
      K.obst.box(F, u0, v0, 0, u1, v1, 0.14);
      for (const t of bolsters) {
        const a = dir === 'v' ? at(u0 + 0.14, t - 0.36, 0.27) : at(t - 0.36, v0 + 0.14, 0.27), b = dir === 'v' ? at(u0 + 0.14, t + 0.36, 0.27) : at(t + 0.36, v0 + 0.14, 0.27);
        K.cloth.tube([a, b], 0.13, { seg: 10, rings: 1, col: lin('#c83c2a') });
        for (const e of [a, b]) K.cloth.blob(e, [0.13, 0.13, 0.13], lin('#e0a83a'), { seg: 8, ring: 5 });
      }
    };
    gaddi(gu - 3.6, -14.5, gu + 3.6, gu === 0 ? 0 : gv + 0.15, [gu - 2.4, gu - 0.8, gu + 0.8, gu + 2.4], 'u');
    gaddi(-10.25, -13.3, -9.35, -10.7, [-12.0, -11.3], 'v');
    rug(K, F, gu - 3.4, -13.2, gu + 3.4, -10.9, 'durrie');
    // a low chowki with a brass lota, a lamp stand (deepdan), a bowl of fruit
    const ck = F.sub(gu, -12.2, 0);
    K.timber.fbox(ck, -0.45, -0.3, 0.18, 0.45, 0.3, 0.24, C.wood);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.timber.lathe(...ck.p(a * 0.4, b * 0.25, 0), [[0.03, 0], [0.04, 0.06], [0.03, 0.12], [0.035, 0.18]], 6, C.woodDark);
    vessel(K, ck.p(-0.22, 0.05, 0.24), 'lota', C.brass, 1.1);
    vessel(K, ck.p(0.18, -0.05, 0.24), 'bowl', C.brass, 1.6);
    for (let i = 0; i < 5; i++) K.clay.blob(ck.p(0.18 + Math.cos(i * 1.3) * 0.06, -0.05 + Math.sin(i * 1.3) * 0.06, 0.32), [0.04, 0.04, 0.04], i % 2 ? lin('#e6a020') : lin('#8a2a1a'), { seg: 6, ring: 4 });
    K.obst.box(ck, -0.45, -0.3, 0, 0.45, 0.3, 0.3);
    for (const u of [gu - 3.8, gu + 3.8]) {
      const p = at(u, -13.9, 0);
      K.brass.lathe(p[0], p[1], p[2], [[0.12, 0], [0.12, 0.03], [0.03, 0.06], [0.02, 0.9], [0.05, 0.95], [0.12, 1.0], [0.11, 1.02]], 10, C.brass);
      for (let j = 0; j < 5; j++) { const a = (j / 5) * TAU; diya(K, [p[0] + Math.cos(a) * 0.08, p[1] + Math.sin(a) * 0.08, p[2] + 1.0], { s: 0.6 }); }
      K.obst.cyl(p[0], p[1], p[2], p[2] + 1.1, 0.14, 6);
    }
    K.light(at(gu, -13.0, 1.4), LAMP, 6.5, 6, { priority: 3 });
    wallLamp(K, at(-2.3, -12.4, 1.6), F.d(-1, 0), { light: 0 });
    // a hanging cloth punkha (fan) on a beam, a rope to pull it
    const pk = at(gu, -12.4, 2.3);
    K.timber.beam([pk[0] - 1.0, pk[1], pk[2]], [pk[0] + 1.0, pk[1], pk[2]], 0.03, C.woodDark, 6);
    K.cloth.quad([pk[0] - 1.0, pk[1], pk[2]], [pk[0] + 1.0, pk[1], pk[2]], [pk[0] + 1.0, pk[1], pk[2] - 0.5], [pk[0] - 1.0, pk[1], pk[2] - 0.5], [1, 1, 1], [0, -1, 0], UV('border'));
    for (const s of [-0.8, 0.8]) K.timber.beam([pk[0] + s, pk[1], pk[2]], [pk[0] + s, pk[1], F.z + ceil], 0.005, C.rope, 4);
  }

  // ---- puja room: a raised lime platform with a lamp, bell, conch, flowers and a kalash; no figures -----------------
  {
    const [pu, pv] = P.puja;
    const G = F.sub(pu, -14.2, 0);
    K.plaster.fbox(G, -1.2, -0.28, 0, 1.2, 0.3, 0.75, lin('#efe6d2'), { shade: 0.85 });
    K.plaster.fbox(G, -0.9, -0.28, 0.75, 0.9, 0.12, 1.05, lin('#efe6d2'), { shade: 0.85 });
    decalStripH(K, G, -1.2, 1.2, -0.3, 0.38, 'border');
    K.obst.box(G, -1.2, -0.3, 0, 1.2, 0.32, 1.05);
    // lotus mandanas painted on the wall either side of the little window above the platform
    for (const sx of [-0.85, 0.85]) {
      const wz = 1.3;
      K.decal.quad(G.p(sx - 0.3, -0.29, wz), G.p(sx + 0.3, -0.29, wz), G.p(sx + 0.3, -0.29, wz + 0.6), G.p(sx - 0.3, -0.29, wz + 0.6), [1, 1, 1], F.d(0, 1), UV('rosette'));
    }
    // kalash with mango leaves, bell, conch, flower plate, lamps
    const k = G.p(0, -0.05, 1.05);
    const kz = vessel(K, k, 'lota', C.copper, 1.6);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      K.cloth.quad([k[0], k[1], kz - 0.02], [k[0] + 0.02, k[1], kz - 0.02], [k[0] + Math.cos(a) * 0.14, k[1] + Math.sin(a) * 0.14, kz + 0.06], [k[0] + Math.cos(a + 0.3) * 0.12, k[1] + Math.sin(a + 0.3) * 0.12, kz + 0.05], [1, 1, 1], [0, 0, 1], [cellAt('leaf', 0, 1), cellAt('leaf', 1, 1), cellAt('leaf', 1, 0), cellAt('leaf', 0, 0)]);
    }
    K.clay.blob([k[0], k[1], kz + 0.06], [0.06, 0.06, 0.07], lin('#8a5a2a'), { seg: 8, ring: 5 });
    const bell = G.p(0.5, 0.0, 1.05);
    K.brass.lathe(bell[0], bell[1], bell[2], [[0.045, 0], [0.04, 0.02], [0.03, 0.07], [0.02, 0.1], [0.01, 0.12], [0.012, 0.2], [0.02, 0.22]], 10, C.brass);
    K.clay.blob(G.p(-0.5, 0.05, 1.09), [0.09, 0.045, 0.04], C.white, { seg: 8, ring: 5, yaw: 0.4 });
    for (const s of [-0.3, 0.3]) diya(K, G.p(s, -0.1, 1.05), { s: 1.1 });
    diya(K, G.p(0, 0.05, 0.75), { s: 1.0 });
    vessel(K, G.p(0.75, 0.15, 0.75), 'bowl', C.brass, 1.7);
    for (let i = 0; i < 10; i++) K.flower(G.p(0.75 + Math.cos(i * 2.4) * 0.07 * (i % 3) / 2, 0.15 + Math.sin(i * 2.4) * 0.07 * (i % 3) / 2, 0.83), 0.035, i % 3 ? 'marigold' : 'rose');
    for (let i = 0; i < 16; i++) K.flower(G.p(-1.1 + i * 0.147, 0.31, 0.72 - Math.sin((i / 15) * Math.PI) * 0.12), 0.03, i % 2 ? 'marigold' : 'yellow');
    rug(K, F, pu - 1.0, -13.5, pu + 1.0, -12.3, 'durrie');
    K.light(G.p(0, 0.6, 1.4), 0xffa860, 4.5, 6, { priority: 3 });
  }

  // ---- sleeping rooms, inner room: charpais, a sandook, folded quilts on a rack ---------------------------------------
  charpai(K, F, -13.6, -12.6, 0, { quilt: 'quilt', pillow: true });
  sandook(K, F, -15.9, -11.0, Math.PI / 2, 1);
  charpai(K, F, 11.2, -13.2, 0, { L: 2.0, W: 1.4, quilt: 'quilt', pillow: true });
  charpai(K, F, 14.6, -11.6, Math.PI / 2, { quilt: 'sheet' });
  sandook(K, F, 8.0, -14.0, 0, 1.1);
  rug(K, F, 9.0, -12.0, 13.0, -10.6, 'durrie');
  wallLamp(K, at(6.6, -12.0, 1.55), F.d(1, 0), { light: 4 });
  // the inner room: quilt rack and stacked bedding, sandooks
  {
    const G = F.sub(0, 14.2, 0);
    K.timber.fbox(G, -2.2, -0.25, 1.3, 2.2, 0.25, 1.36, C.woodDark);
    for (let i = 0; i < 6; i++) {
      const col = [C.red, lin('#e3c062'), C.green, lin('#e6dcc8'), C.blue, lin('#c86a2a')][i];
      K.cloth.fbox(G, -2.0, -0.22, 1.36 + i * 0.09, -0.6, 0.22, 1.36 + (i + 1) * 0.09 - 0.01, col, { shade: 0.82, uvs: UV('white') });
      K.cloth.fbox(G, 0.4, -0.22, 1.36 + (i % 4) * 0.09, 1.9, 0.22, 1.36 + ((i % 4) + 1) * 0.09 - 0.01, mixc(col, C.white, 0.3), { shade: 0.82, uvs: UV('white') });
    }
    for (const s of [-2.15, 2.15]) K.timber.fbox(G, s - 0.05, -0.25, 0, s + 0.05, 0.25, 1.36, C.woodDark);
    sandook(K, F, -3.2, 13.6, 0, 1.0);
    sandook(K, F, 3.2, 13.6, 0, 0.9);
    K.obst.box(G, -2.25, -0.3, 0, 2.25, 0.3, 2.0);
  }

  // ---- grain store: kothis, sacks, the loft and its ladder -------------------------------------------------------------
  {
    P.kothis.forEach(([u, v], i) => { const p = at(u, v, 0); kothi(K, p[0], p[1], p[2], 1.55 + (i % 2) * 0.2, 0.48 + (i === 3 ? 0.06 : 0), i * 0.7); });
    for (let i = 0; i < 5; i++) {
      const p = at(13.0 + (i % 3) * 0.75, 10.9 + Math.floor(i / 3) * 0.7, 0);
      K.cloth.blob([p[0], p[1], p[2] + 0.28], [0.32, 0.24, 0.3], mixc(lin('#c9b48a'), lin('#a89064'), (i % 3) / 2), { seg: 8, ring: 6, bump: (x, y, z) => (z < -0.6 ? 0.9 : 1) });
    }
    K.obst.box(F, 12.6, 10.5, 0, 15.2, 11.9, 0.7);
    // loft (tand) along the north wall: joists on wall pegs, a plank floor, baskets and pots on it
    const lz = 2.05, [lu] = P.loft;
    K.timber.fbox(F, lu - 2.9, 13.3, lz - 0.05, lu + 1.7, 14.5, lz, COL.oldWood, { shade: 0.7 });
    for (let u = lu - 2.8; u <= lu + 1.7; u += 0.6) K.timber.fbox(F, u - 0.05, 13.25, lz - 0.17, u + 0.05, 14.5, lz - 0.05, C.woodDark);
    K.timber.fbox(F, lu - 2.9, 13.25, lz - 0.17, lu + 1.7, 13.35, lz - 0.05, C.woodDark);
    for (const u of [lu - 2.9, lu + 1.65]) { K.timber.fbox(F, u, 13.25, 0, u + 0.1, 13.35, lz, C.woodDark); K.obst.box(F, u, 13.2, 0, u + 0.1, 13.4, lz); }
    for (let i = 0; i < 5; i++) {
      const p = at(lu - 2.5 + i * 0.85, 13.95, lz);
      if (i % 2) vessel(K, p, 'matki', C.clay, 1.3);
      else K.timber.lathe(p[0], p[1], p[2], [[0.18, 0], [0.24, 0.05], [0.28, 0.22], [0.27, 0.24]], 10, C.husk);
    }
    // ladder (sidhi) leaning on the loft edge
    const l0 = at(lu - 0.5, 11.9, 0), l1 = at(lu - 0.5, 13.3, lz + 0.35);
    for (const s of [-0.22, 0.22]) K.timber.beam([l0[0] + s, l0[1], l0[2]], [l1[0] + s, l1[1], l1[2]], 0.03, mixc(C.husk, C.wood, 0.5), 6);
    for (let i = 1; i < 8; i++) { const t = i / 8; K.timber.beam([l0[0] - 0.22, l0[1] + (l1[1] - l0[1]) * t, l0[2] + (l1[2] - l0[2]) * t], [l0[0] + 0.22, l0[1] + (l1[1] - l0[1]) * t, l0[2] + (l1[2] - l0[2]) * t], 0.018, C.woodDark, 5); }
    K.obst.box(F, lu - 0.8, 11.9, 0, lu - 0.2, 13.3, 1.2);
    wallLamp(K, at(4.8, 12.3, 1.6), F.d(1, 0), { light: 3 });
  }

  // ---- fodder room by the cattle door: hay, chaff baskets, rope coils, a lantern ---------------------------------------
  {
    for (let i = 0; i < 3; i++) {
      const p = at(15.4, -7.6 + i * 2.3, 0);
      K.thatch.blob([p[0], p[1], p[2] + 0.2], [0.85, 0.9, 0.55], (x, y, z) => mixc(C.hay, mulc(C.hay, 0.8), 0.5 + 0.5 * Math.sin(x * 9 + y * 7 + z * 5)), { seg: 10, ring: 6, bump: (x, y, z) => (z < -0.35 ? 0.4 + 0.6 * (1 + z) : 1 + 0.05 * Math.sin(x * 13 + y * 11)) });
      K.obst.box(F, 14.6, -8.4 + i * 2.3, 0, 16.4, -6.8 + i * 2.3, 0.8);
    }
    for (const [u, v] of [[13.0, -8.6], [13.7, -8.9]]) { const p = at(u, v, 0); K.timber.lathe(p[0], p[1], p[2], [[0.16, 0], [0.22, 0.05], [0.26, 0.3], [0.25, 0.32]], 10, C.husk); }
    for (let i = 0; i < 3; i++) { const p = at(12.4, -2.0 + i * 0.3, 1.7 - i * 0.05); K.timber.lathe(p[0], p[1], p[2] - 0.35, [[0.04, 0], [0.12, 0.05], [0.14, 0.2], [0.1, 0.35]], 8, C.rope); }
    hangingLamp(K, at(13.6, 4.0, ceil), 0.9, { light: 4, dist: 6 });
  }

  // ---- deodhi (gateway hall): mud benches either side, a lamp ----------------------------------------------------------
  for (const s of [-1, 1]) {
    K.plaster.fbox(F, s > 0 ? 1.15 : -1.75, -13.8, 0, s > 0 ? 1.75 : -1.15, -10.6, 0.45, lin('#e6dccb'), { shade: 0.85, top: lin('#d8c8ae') });
    K.obst.box(F, s > 0 ? 1.15 : -1.75, -13.8, 0, s > 0 ? 1.75 : -1.15, -10.6, 0.45);
  }
  hangingLamp(K, at(0, -12.3, ceil), 0.8, { light: 6, dist: 6 });

  // ---- the courtyard (aangan) -------------------------------------------------------------------------------------------
  {
    const cz = H.courtZ - H.floorZ;                                // courtyard floor in F
    const Cy = H.courtyard;
    // tulsi chaura: stepped lime plinth, geru panels, a lamp ledge, the tulsi plant on top
    const [tu, tv] = Cy.tulsi, tp = at(tu, tv, cz);
    const T = F.sub(tu, tv, cz);
    K.plaster.fbox(T, -0.62, -0.62, 0, 0.62, 0.62, 0.18, lin('#efe6d2'), { shade: 0.86 });
    K.plaster.fbox(T, -0.42, -0.42, 0.18, 0.42, 0.42, 0.95, lin('#f4ecda'), { shade: 0.86 });
    K.plaster.fbox(T, -0.5, -0.5, 0.95, 0.5, 0.5, 1.05, lin('#efe6d2'), { shade: 0.84 });
    for (const [nx, ny] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const n = F.d(nx, ny), c = T.p(nx * 0.425, ny * 0.425, 0.56), a = F.d(-ny, nx);
      K.decal.quad([c[0] - a[0] * 0.3, c[1] - a[1] * 0.3, c[2] - 0.32], [c[0] + a[0] * 0.3, c[1] + a[1] * 0.3, c[2] - 0.32], [c[0] + a[0] * 0.3, c[1] + a[1] * 0.3, c[2] + 0.32], [c[0] - a[0] * 0.3, c[1] - a[1] * 0.3, c[2] + 0.32], [1, 1, 1], n, UV('rosette'));
    }
    K.plaster.fbox(T, -0.22, -0.62, 0.18, 0.22, -0.42, 0.3, lin('#efe6d2'));
    diya(K, T.p(0, -0.53, 0.3), { s: 1.2 });
    K.light(T.p(0, -1.6, 1.4), 0xffb36a, 5.5, 4, { priority: 3 });
    K.earth.lathe(tp[0], tp[1], tp[2] + 1.05, [[0.36, 0], [0.38, 0.04]], 10, lin('#5a4632'));
    K.plants.push({ species: 'shrub_flowering', x: tp[0], y: tp[1], z: tp[2] + 1.07, scale: 0.4, curated: true });
    K.obst.box(T, -0.62, -0.62, 0, 0.62, 0.62, 1.1);
    for (let i = 0; i < 12; i++) K.flower(T.p(-0.5 + (i % 6) * 0.2, i < 6 ? -0.62 : 0.62, 0.15), 0.03, i % 2 ? 'marigold' : 'yellow');
    // ukhal (wooden mortar) and musal near the arjuna trees
    const [uu, uv] = Cy.ukhal, U = at(uu, uv, cz);
    K.timber.lathe(U[0], U[1], U[2], [[0.2, 0], [0.22, 0.04], [0.16, 0.18], [0.14, 0.28], [0.17, 0.42], [0.19, 0.5], [0.13, 0.5], [0.1, 0.45]], 12, (t) => mixc(C.woodDark, C.wood, t));
    K.timber.beam([U[0] + 0.35, U[1] - 0.1, U[2] + 0.02], [U[0] + 0.12, U[1] - 0.02, U[2] + 1.45], 0.035, mixc(C.wood, lin('#b88a5a'), 0.3), 8, 0.035, true);
    K.obst.cyl(U[0], U[1], U[2], U[2] + 0.5, 0.24, 8);
    // arjuna trees (Dream shade trees) and the kadamba with the jhula
    for (const [au, av] of Cy.arjuna) { const p = at(au, av, cz); K.plants.push({ species: 'tree_shade', x: p[0], y: p[1], z: p[2], scale: 0.62, curated: true }); K.obst.cyl(p[0], p[1], p[2], p[2] + 3, 0.3, 8); K.grassObstacles.push({ kind: 'circle', cx: p[0], cy: p[1], r: 0.5 }); }
    const [ku, kv] = Cy.kadamba, kp = at(ku, kv, cz);
    K.plants.push({ species: 'dream_kadamba', x: kp[0], y: kp[1], z: kp[2], scale: 0.72, curated: true });
    K.obst.cyl(kp[0], kp[1], kp[2], kp[2] + 3, 0.35, 8);
    // the swing branch: a strong limb from the trunk out over the swing
    const sw = Cy.swing, bz = sw.branchZ;
    const sp = at(sw.pos[0], sw.pos[1], cz);
    const limb = [[kp[0], kp[1], kp[2] + 2.0], [kp[0] + 0.6, kp[1] - 0.2, kp[2] + 2.75], [sp[0] - 0.2, sp[1] - 0.05, kp[2] + bz + 0.12], [sp[0] + 1.3, sp[1] + 0.1, kp[2] + bz + 0.45]];
    K.bark.tube(limb, (t) => 0.16 - t * 0.1, { seg: 8, rings: 10, col: (t, ph) => mixc(lin('#5a4a3c'), lin('#7a6a58'), 0.5 + 0.5 * Math.sin(ph * 3 + t * 20)) });
    // jhula: two ropes wound with marigold garlands, a carved plank seat
    const pv = [sp[0], sp[1], kp[2] + bz];
    out.swing = { pivot: pv, axis: 0 };
    const seatZ = cz + 0.55 + F.z, half = 0.42;
    K.swing.fbox(F.sub(sw.pos[0], sw.pos[1], cz), -half - 0.08, -0.2, 0.5, half + 0.08, 0.2, 0.56, C.wood, { top: mixc(C.wood, C.red, 0.25) });
    for (const s of [-1, 1]) {
      const r0 = [sp[0] + s * half, sp[1], seatZ + 0.06], r1 = [sp[0] + s * half * 0.9, sp[1], pv[2]];
      K.swing.beam(r0, r1, 0.014, C.rope, 5);
      const n = 26;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, p = [r0[0] + (r1[0] - r0[0]) * t, r0[1] + (r1[1] - r0[1]) * t, r0[2] + (r1[2] - r0[2]) * t];
        K.swing.blob(p, [0.035, 0.035, 0.035], i % 3 === 1 ? lin('#f2b21c') : lin('#ff6a08'), { seg: 5, ring: 3 });
      }
      for (let i = 0; i < 4; i++) K.swing.beam([r0[0] + s * 0.03, r0[1] + (i - 1.5) * 0.08, r0[2] - 0.03], [r0[0] + s * 0.02, r0[1] + (i - 1.5) * 0.08, r0[2] - 0.22 - (i % 2) * 0.05], 0.012, lin('#ff7a10'), 4);
    }
    // a charpai in the shade, brass vessels by the drain corner, a clothesline with a dupatta and dhotis
    charpai(K, F, 4.4, -4.2, 0.1, { quilt: 'sheet' });
    const dr = at(-7.8, -5.8, cz);
    K.stone.fbox(F.sub(-7.8, -5.8, cz), -0.7, -0.5, 0, 0.7, 0.5, 0.04, mulc(C.stone, 0.9));
    for (let i = 0; i < 4; i++) vessel(K, [dr[0] - 0.45 + i * 0.3, dr[1] + (i % 2) * 0.15, dr[2] + 0.04], i === 2 ? 'matki' : 'lota', i === 2 ? C.clay : C.brass, i === 2 ? 0.9 : 1.2);
    const cl0 = at(-8.6, 6.2, cz + 2.0), cl1 = at(-2.0, 6.5, cz + 2.0);
    for (const e of [cl0, cl1]) K.timber.beam([e[0], e[1], e[2] - 2.0], [e[0], e[1], e[2] + 0.1], 0.04, C.woodDark, 6);
    K.obst.cyl(cl0[0], cl0[1], cl0[2] - 2, cl0[2], 0.06, 6); K.obst.cyl(cl1[0], cl1[1], cl1[2] - 2, cl1[2], 0.06, 6);
    K.timber.beam(cl0, cl1, 0.005, C.rope, 4);
    for (const [t0, t1, col] of [[0.08, 0.3, lin('#f0e8d6')], [0.38, 0.56, lin('#e6a01c')], [0.64, 0.9, lin('#c0382a')]]) {
      const a = [cl0[0] + (cl1[0] - cl0[0]) * t0, cl0[1] + (cl1[1] - cl0[1]) * t0, cl0[2]], b = [cl0[0] + (cl1[0] - cl0[0]) * t1, cl0[1] + (cl1[1] - cl0[1]) * t1, cl0[2]];
      K.cloth.sway = 0;
      const n = F.d(0, -1), drop = 0.95;
      const c = K.cloth;
      const uvs = UV('sheet');
      c.v(a, n, col, ...uvs[3]); c.v(b, n, col, ...uvs[2]); c.sway = 1; c.v([b[0], b[1], b[2] - drop], n, col, ...uvs[1]);
      c.sway = 0; c.v(a, n, col, ...uvs[3]); c.sway = 1; c.v([b[0], b[1], b[2] - drop], n, col, ...uvs[1]); c.v([a[0], a[1], a[2] - drop], n, col, ...uvs[0]);
      c.sway = 0;
    }
    // footprints of small feet in the courtyard dust, leading from the ukhal to the swing
    for (let i = 0; i < 14; i++) {
      const t = i / 13, u = uu - 0.4 + (sw.pos[0] + 0.6 - (uu - 0.4)) * t, v = uv - 0.3 + (sw.pos[1] - 0.6 - (uv - 0.3)) * t + Math.sin(t * 5) * 0.3;
      const side = i % 2 ? 0.07 : -0.07, p = at(u, v + side, cz + 0.013);
      const yaw = Math.atan2(sw.pos[1] - uv, sw.pos[0] - uu);
      const c = Math.cos(yaw), s = Math.sin(yaw), L = 0.07, W = 0.035;
      K.decal.quad([p[0] - c * L + s * W, p[1] - s * L - c * W, p[2]], [p[0] + c * L + s * W, p[1] + s * L - c * W, p[2]], [p[0] + c * L - s * W, p[1] + s * L + c * W, p[2]], [p[0] - c * L - s * W, p[1] - s * L + c * W, p[2]],
        [0.55, 0.45, 0.35], [0, 0, 1], [cellAt('smoke', 0.25, 0.2), cellAt('smoke', 0.75, 0.2), cellAt('smoke', 0.75, 0.8), cellAt('smoke', 0.25, 0.8)]);
    }
  }

  // ---- verandah lanterns on the eave beams, lamps on the chabutra ---------------------------------------------------------
  {
    const pu = H.court[2] + 0.2, pv = H.court[3] + 0.2, z = H.verandahBeam;
    for (const [u, v] of [[0, -pv], [0, pv], [-pu, 0], [pu, 0], [-6.2, -pv], [6.2, pv]]) hangingLamp(K, at(u, v, z), 0.55, { light: u === 0 || v === 0 ? 8 : 0, dist: 8 });
    const g = H.gate.chabutra;
    for (const s of [-1, 1]) {
      const p = at(s * 1.65, -15.05, 2.2);
      K.timber.beam(p, [p[0], p[1] - 0.25, p[2]], 0.02, C.woodDark, 4);
      hangingLamp(K, [p[0], p[1] - 0.25, p[2]], 0.35, { light: s > 0 ? 8 : 0, dist: 8 });
    }
    for (let i = 0; i < 7; i++) diya(K, at(g[0] + 0.5 + i * ((g[2] - g[0] - 1.0) / 6), g[1] + 0.75, -H.floorZ + gk.z + 0.42 - 0.0));
  }
  return out;
}

function decalStripH(K, G, u0, u1, v, w, cell) {
  const n = G.d(0, -1);
  const segs = Math.max(1, Math.round((u1 - u0) / 0.8));
  for (let i = 0; i < segs; i++) {
    const a = u0 + ((u1 - u0) * i) / segs, b = u0 + ((u1 - u0) * (i + 1)) / segs;
    K.decal.quad(G.p(a, v - 0.012, w - 0.08), G.p(b, v - 0.012, w - 0.08), G.p(b, v - 0.012, w + 0.08), G.p(a, v - 0.012, w + 0.08), [1, 1, 1], n,
      [cellAt(cell, 0, 0), cellAt(cell, 1, 0), cellAt(cell, 1, 1), cellAt(cell, 0, 1)]);
  }
}
