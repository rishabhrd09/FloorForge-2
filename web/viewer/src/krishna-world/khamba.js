// Gokul's set pieces around Nand Bhavan: the Chaurasi Khamba (84 carved pillars round an open court, with the tulsi
// chaura, the ukhal between the twin Arjuna trees and a flower-hung jhula), the churning set and the hanging makhan pots
// in the aangan, and the three village ponds.
import { C, PAL, TAU, banana, chhatri, column, creeper, cuspArch, diya, flowers, garland, hash3, kalash, lampPost, mix, mul, niche, pave, slimColumn, udgama, amalaka } from '../dream-city/vrindavan-kit.js';
import { lotusTalab, ringPave } from '../dream-city/vrindavan-sanctuary.js';
import { definePlace } from './place.js';

const ROPE = C('#a8895a'), CURD = C('#f4ecd8'), BUTTER = C('#fbeeb4'), CLAYD = C('#7d4426'), CLAY = C('#b5673a');

/** A round-bellied clay pot with a painted band; returns the height of its lip. */
export function matki(K, x, y, z, r = 0.16, { col = CLAY, fill = null, band = true } = {}) {
  const R = K.R; R.kind = 'clay'; const h = r * 1.62;
  R.lathe(x, y, [[r * 0.3, z], [r * 0.72, z + h * 0.1], [r, z + h * 0.4], [r * 0.97, z + h * 0.52], [r * 0.7, z + h * 0.76], [r * 0.5, z + h * 0.84], [r * 0.5, z + h * 0.9], [r * 0.62, z + h], [r * 0.5, z + h], [r * 0.42, z + h * 0.86]], 14, (i) => (band && i === 3 ? C('#efe2c4') : i > 7 ? mul(col, 0.5) : col), { smooth: true });
  if (fill) { R.kind = 'plain'; R.lathe(x, y, [[r * 0.46, z + h * 0.93], [r * 0.3, z + h * 1.03], [0.001, z + h * 1.06]], 12, fill, { smooth: true }); }
  return z + h;
}

/** The churn: a tall matki on a rope ring, the madhani through it, a post to hold the staff and the cord round it. */
export function churnSet(K, x, y, z, dir) {
  const R = K.R, c = Math.cos(dir), s = Math.sin(dir), px = x + c * 0.5, py = y + s * 0.5;
  R.kind = 'plain'; R.lathe(x, y, [[0.24, z], [0.29, z + 0.035], [0.24, z + 0.07]], 16, ROPE, { smooth: true });
  const top = matki(K, x, y, z + 0.05, 0.32, { col: CLAY, fill: null }); R.kind = 'plain'; R.disc(x, y, top - 0.07, 0.17, 14, CURD);
  R.kind = 'timber'; R.lathe(px, py, [[0.13, z], [0.13, z + 0.07], [0.055, z + 0.12], [0.045, z + 1.5], [0.075, z + 1.56], [0.05, z + 1.66]], 10, PAL.wood);
  R.tube([[x, y, z + 0.16], [x, y, z + 1.52]], 0.021, 7, mul(PAL.wood, 1.35)); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; R.tube([[x, y, z + 1.46], [x + Math.cos(a) * 0.05, y + Math.sin(a) * 0.05, z + 1.5]], 0.012, 4, PAL.wood); }
  R.kind = 'plain'; for (const h of [0.92, 1.38]) R.tube([[px, py, z + h], [x, y, z + h]], 0.009, 5, ROPE); for (let i = 0; i < 7; i++) R.lathe(x, y, [[0.022, z + 1.0 + i * 0.018], [0.031, z + 1.009 + i * 0.018], [0.022, z + 1.018 + i * 0.018]], 7, ROPE);
  for (const q of [-1, 1]) R.tube([[x - s * 0.03 * q, y + c * 0.03 * q, z + 1.03 + 0.03 * q], [x - c * 0.2 - s * 0.07 * q, y - s * 0.2 + c * 0.07 * q, z + 1.03], [x - c * 0.34 - s * 0.085 * q, y - s * 0.34 + c * 0.085 * q, z + 1.045]], 0.008, 5, ROPE);
  K.col.post(x, y, 0.34, z, z + 1.1);
}

/** A shika: a pot of makhan hanging in a knotted sling. */
export function shika(K, x, y, zHook, drop, r = 0.15) {
  const R = K.R, z = zHook - drop, h = r * 1.62; matki(K, x, y, z, r, { fill: BUTTER }); R.kind = 'plain';
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4, p = (k, zz) => [x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, zz]; R.tube([p(0.2, z - 0.02), p(0.85, z + h * 0.12), p(1.05, z + h * 0.45), p(0.75, z + h * 0.95), [x, y, z + h + drop * 0.45]], 0.007, 5, ROPE, { caps: false }); }
  R.tube([[x, y, z + h + drop * 0.45], [x, y, zHook]], 0.009, 5, ROPE); R.tube([[x, y, z - 0.02], [x, y, z - 0.2]], (t) => 0.02 - 0.012 * t, 6, PAL.marigold);
}

function tulsiChaura(K, x, y, z) {
  const S = K.S, M = K.M; S.rectSweep(x, y, 1.15, 1.15, [[0.04, z], [0.04, z + 0.16], [-0.24, z + 0.16], [-0.24, z + 0.32], [-1.15, z + 0.32]], [PAL.pink, PAL.pinkLight, PAL.pink, PAL.pinkLight]); K.col.walkRect(x - 1.15, y - 1.15, x + 1.15, y + 1.15, z + 0.16); K.col.walkRect(x - 0.9, y - 0.9, x + 0.9, y + 0.9, z + 0.32);
  M.rectSweep(x, y, 0.44, 0.44, [[0.1, z + 0.32], [0.1, z + 0.42], [0, z + 0.48], [0, z + 1.12], [0.12, z + 1.2], [0.12, z + 1.3], [-0.06, z + 1.3], [-0.06, z + 1.18], [-0.44, z + 1.18]], [PAL.marbleWarm, PAL.marble, PAL.marble, PAL.marbleWarm, PAL.pinkLight, PAL.marble, PAL.marbleShade, C('#4a3a26')]);
  for (const a of [0, 1, 2, 3]) K.inFrame(x, y, 0, (a * Math.PI) / 2, 1, () => { M.box(-0.2, -0.47, z + 0.58, 0.2, -0.43, z + 1.02, PAL.red); M.box(-0.13, -0.49, z + 0.64, 0.13, -0.46, z + 0.96, PAL.marbleShade); diya(K, 0, -0.52, z + 0.42, 1.2); });
  K.inFrame(x, y, z + 1.18, 0, 1, () => { for (let i = 0; i < 26; i++) { const a = hash3(i, 1, 1) * TAU, r = 0.06 + 0.24 * hash3(i, 2, 1), h = 0.25 + 0.55 * hash3(i, 3, 1); K.F.blob(Math.cos(a) * r, Math.sin(a) * r, h, 0.09, 0.09, 0.11, mix(C('#3f6a2c'), C('#6d8f3f'), hash3(i, 4, 1)), { detail: 0, lump: 0.4, seed: i }); } }); K.col.post(x, y, 0.6, z, z + 2);
}

function jhula(K, x, y, z, yaw) {
  let pivot = null; K.inFrame(x, y, z, yaw, 1, () => {
    const S = K.S, B = K.B; S.rectSweep(0, 0, 2.0, 1.3, [[0.04, 0], [0.04, 0.12], [-2.0, 0.12]], [PAL.pink, PAL.pinkLight]); K.col.walkRect(-2, -1.3, 2, 1.3, 0.12);
    for (const sx of [-1.5, 1.5]) { column(S, sx, 0, 0.12, 2.9, { r: 0.13, col: PAL.pinkLight, brackets: false }); K.col.post(sx, 0, 0.2, 0, 3); }
    cuspArch(S, -1.5, 0, 1.5, 0, 2.3, 3.02, 0.24, PAL.pinkLight, { n: 5, rise: 0.5, depth: 0.08, trim: PAL.red, trimW: 0.05 }); S.box(-1.8, -0.2, 3.02, 1.8, 0.2, 3.2, PAL.pink, { bottom: true }); udgama(S, -1.6, 0, 1.6, 0, 3.2, 1.5, 0.7, 0.2, PAL.pinkLight, 5); kalash(B, 0, 0, 3.86, 0.26); for (const sx of [-1.55, 1.55]) kalash(B, sx, 0, 3.2, 0.2);
    garland(K.F, [-1.5, 0.16, 2.98], [1.5, 0.16, 2.98], 0.42, 0.045); garland(K.F, [-1.5, -0.16, 2.98], [1.5, -0.16, 2.98], 0.36, 0.045, [PAL.jasmine, PAL.rose]);
    const R = K.R; R.kind = 'timber'; R.box(-0.78, -0.27, 0.62, 0.78, 0.27, 0.69, PAL.wood, { bottom: true }); R.kind = 'cloth'; R.box(-0.74, -0.25, 0.69, 0.74, 0.25, 0.75, C('#a3222c')); R.kind = 'timber'; R.box(-0.78, 0.22, 0.69, 0.78, 0.27, 1.12, PAL.wood);
    for (const sx of [-0.7, 0.7]) for (const sy of [-0.22, 0.22]) B.tube([[sx, sy, 0.68], [sx, sy * 0.3, 2.86]], 0.014, 5, PAL.brass, { caps: false }); K.col.box(-0.8, -0.3, 0.8, 0.3, 0.1, 1.1);
    pivot = [K.f.x(0, 0), K.f.y(0, 0), K.f.z(2.86)];
  }); return pivot;
}

export function buildKhamba(ctx) {
  const w = ctx.dream, kb = w.khamba, g = w.gokul, [cx, cy] = kb.center, s = kb.step, z = kb.z, h = kb.h, ground = g.z, X0 = cx - 6.5 * s, X1 = cx + 6.5 * s, Y0 = cy - 3.5 * s, Y1 = cy + 3.5 * s, xi0 = X0 + s, xi1 = X1 - s, yi0 = Y0 + s, yi1 = Y1 - s, e = 0.95;
  return definePlace(ctx, 'krishna-gokul-court', (part) => {
    part('chaurasi-khamba', 0x84a, (K) => {
      const S = K.S, stone = PAL.buff, warm = PAL.pinkLight, eaveCol = PAL.pink;
      // the plinth, two easy steps up from the lane on every side
      const slab = (x0, y0, x1, y1) => { const X = (x0 + x1) / 2, Y = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2; S.rectSweep(X, Y, hx, hy, [[0.42, ground - 0.1], [0.42, ground + 0.16], [0.02, ground + 0.16], [0.02, z - 0.05], [0, z]], [mul(warm, 0.86), stone, mul(warm, 0.9), warm]); K.col.walkRect(x0 - 0.42, y0 - 0.42, x1 + 0.42, y1 + 0.42, ground + 0.16); };
      slab(X0 - e, Y0 - e, X1 + e, Y1 + e); slab(cx - 1.5 * s - e, Y0 - 3 * s - e, cx + 1.5 * s + e, Y0 - e);
      // paving: a warm field, a lighter cross from the gate to the house, lotus discs at its crossings
      pave(K, X0 - e, Y0 - e, X1 + e, Y1 + e, z, { tile: 0.86, base: PAL.buff, alt: PAL.buffLight, pattern: (x, y) => { const inC = x > xi0 + 0.6 && x < xi1 - 0.6 && y > yi0 + 0.6 && y < yi1 - 0.6; if (!inC) return (Math.floor((x - X0) / 1.7) + Math.floor((y - Y0) / 1.7)) % 2 ? PAL.buffLight : PAL.pinkLight; return Math.abs(x - cx) < 1.3 ? PAL.marbleWarm : Math.abs(y - cy) < 1.3 ? PAL.buffLight : null; } });
      pave(K, cx - 1.5 * s - e, Y0 - 3 * s - e, cx + 1.5 * s + e, Y0 - e, z, { tile: 0.86, base: PAL.buffLight, alt: PAL.pinkLight });
      // the 84 pillars
      kb.columns.forEach(([x, y], i) => { const porch = y < Y0 - 1; column(S, x, y, z, h, { r: 0.17, col: i % 5 === 0 ? PAL.pinkLight : mix(PAL.buff, PAL.buffLight, hash3(i, 1, 2)) }); K.col.post(x, y, 0.27, z, z + h); if (porch || i % 3 === 0) for (const a of [0, 1, 2, 3]) { const q = 0.262, c = Math.cos(a * 1.5708), n = Math.sin(a * 1.5708); K.B.box(x + c * q - 0.05, y + n * q - 0.05, z + 0.42, x + c * q + 0.05, y + n * q + 0.05, z + 0.52, PAL.brass); } });
      // lintels between them, then the stone roof with its deep eave and crest
      const zb = z + h, beam = (ax, ay, bx, by) => { const x0 = Math.min(ax, bx) - 0.16, x1 = Math.max(ax, bx) + 0.16, y0 = Math.min(ay, by) - 0.16, y1 = Math.max(ay, by) + 0.16; S.box(x0, y0, zb, x1, y1, zb + 0.3, warm, { bottom: true }); };
      for (const y of [Y0, Y1]) beam(X0, y, X1, y); for (const x of [X0, X1]) beam(x, Y0, x, Y1); for (const y of [yi0, yi1]) beam(xi0, y, xi1, y); for (const x of [xi0, xi1]) beam(x, yi0, x, yi1);
      for (let i = 1; i < 13; i++) { const x = X0 + i * s; beam(x, Y0, x, yi0); beam(x, yi1, x, Y1); } for (let j = 1; j < 7; j++) { const y = Y0 + j * s; beam(X0, y, xi0, y); beam(xi1, y, X1, y); }
      const zr = zb + 0.3, roof = (x0, y0, x1, y1) => S.box(x0, y0, zr, x1, y1, zr + 0.22, warm, { bottom: true, topCol: PAL.buffDeep });
      roof(X0 - 0.4, Y0 - 0.4, X1 + 0.4, yi0 + 0.4); roof(X0 - 0.4, yi1 - 0.4, X1 + 0.4, Y1 + 0.4); roof(X0 - 0.4, yi0 + 0.4, xi0 + 0.4, yi1 - 0.4); roof(xi1 - 0.4, yi0 + 0.4, X1 + 0.4, yi1 - 0.4);
      const mx = cx, my = cy; S.rectSweep(mx, my, X1 - cx + 0.4, Y1 - cy + 0.4, [[0, zr], [0.74, zr - 0.2], [0.76, zr - 0.14], [0.04, zr + 0.26], [0.04, zr + 0.42], [-0.3, zr + 0.42], [-0.3, zr + 0.22]], [mul(eaveCol, 0.72), eaveCol, PAL.pinkLight, eaveCol, PAL.buffLight, mul(warm, 0.8)], { seg: 1.7 });
      // the eave towards the court runs the other way round
      const ix = xi1 - cx - 0.4, iy = yi1 - cy - 0.4, ring = [[-ix, -iy, ix, -iy, 0, 1], [ix, -iy, ix, iy, -1, 0], [ix, iy, -ix, iy, 0, -1], [-ix, iy, -ix, -iy, 1, 0]];
      for (const [ax, ay, bx, by, nx, ny] of ring) { const o = (k, zz, X, Y) => [cx + X + nx * k, cy + Y + ny * k, zz], tx = Math.sign(bx - ax), ty = Math.sign(by - ay), A = (k, zz) => o(k, zz, ax + tx * k, ay + ty * k), Bq = (k, zz) => o(k, zz, bx - tx * k, by - ty * k); S.quad(A(0.6, zr - 0.16), Bq(0.6, zr - 0.16), Bq(0.02, zr + 0.28), A(0.02, zr + 0.28), eaveCol, PAL.pinkLight); S.quad(Bq(0, zr), Bq(0.6, zr - 0.18), A(0.6, zr - 0.18), A(0, zr), mul(eaveCol, 0.7)); S.quad(A(0.6, zr - 0.18), Bq(0.6, zr - 0.18), Bq(0.6, zr - 0.13), A(0.6, zr - 0.13), PAL.pinkLight); S.quad(A(0.02, zr + 0.28), Bq(0.02, zr + 0.28), Bq(0.02, zr + 0.42), A(0.02, zr + 0.42), warm); }
      // the porch: its own roof, stepped up to a low crown, with a gable over the entrance
      const py0 = Y0 - 3 * s, py1 = Y0 - s, px0 = cx - 1.5 * s, px1 = cx + 1.5 * s, pcy = (py0 + Y0) / 2; for (const y of [py0, py0 + s, py1]) beam(px0, y, px1, y); for (let i = 0; i < 4; i++) beam(px0 + i * s, py0, px0 + i * s, Y0); roof(px0 - 0.4, py0 - 0.4, px1 + 0.4, Y0 - 0.4);
      const phx = (px1 - px0) / 2 + 0.4, phy = (Y0 - 0.4 - py0 + 0.4) / 2; S.rectSweep(cx, pcy, phx, phy, [[0, zr], [0.74, zr - 0.2], [0.76, zr - 0.14], [0.04, zr + 0.26], [0.04, zr + 0.46], [-0.4, zr + 0.46]], [mul(eaveCol, 0.72), eaveCol, PAL.pinkLight, eaveCol, PAL.buffLight], { seg: 1.7 });
      let zz = zr + 0.44; for (let i = 0; i < 6; i++) { const k = 1 - i * 0.15; S.rectSweep(cx, pcy, phx * 0.8 * k, phy * 0.8 * k, [[-0.1, zz], [0.04, zz + 0.1], [0, zz + 0.24], [-0.2, zz + 0.34], [-phy * 0.8 * k, zz + 0.34]], [mul(warm, 0.78), i % 2 ? PAL.pink : warm, warm, mul(warm, 0.85)], { seg: 1.2 }); zz += 0.34; } const zt = amalaka(K.M, cx, pcy, zz, 0.62, PAL.buffLight, 24); kalash(K.B, cx, pcy, zt - 0.02, 0.62);
      cuspArch(S, cx - s / 2, py0 - 0.02, cx + s / 2, py0 - 0.02, zb - 0.7, zb, 0.22, PAL.pinkLight, { n: 5, rise: 0.42, depth: 0.07, trim: PAL.red, trimW: 0.05 }); udgama(S, cx - phx, py0 - 0.42, cx + phx, py0 - 0.42, zr + 0.44, 4.2, 1.5, 0.24, PAL.pinkLight, 6); kalash(K.B, cx, py0 - 0.42, zr + 1.9, 0.34);
      for (const x of [px0, cx - s / 2, cx + s / 2]) garland(K.F, [x + 0.14, py0 - 0.26, zb - 0.02], [x + s - 0.14, py0 - 0.26, zb - 0.02], 0.34, 0.045); for (const x of [px0, px0 + s, px0 + 2 * s, px1]) garland(K.F, [x, py0 - 0.3, zb - 0.02], [x, py0 - 0.3, zb - 0.95], 0, 0.04, [PAL.marigoldY, PAL.rose], 8);
      for (let i = 1; i < 12; i += 1) garland(K.F, [xi0 + (i - 0.96) * s, yi1 - 0.2, zb - 0.02], [xi0 + (i - 0.04) * s, yi1 - 0.2, zb - 0.02], 0.32, 0.038, i % 2 ? [PAL.marigold, PAL.marigoldY] : [PAL.jasmine, PAL.rose]);
      // corner kiosks on the roof and hanging lamps in the walks
      for (const [x, y] of [[X0 + s / 2, Y0 + s / 2], [X1 - s / 2, Y0 + s / 2], [X1 - s / 2, Y1 - s / 2], [X0 + s / 2, Y1 - s / 2]]) { let q = zr + 0.22; for (let i = 0; i < 5; i++) { const k = 1.5 * (1 - i * 0.17); S.rectSweep(x, y, k, k, [[-0.08, q], [0.03, q + 0.08], [0, q + 0.2], [-0.16, q + 0.28], [-k, q + 0.28]], [mul(warm, 0.78), i % 2 ? PAL.pink : warm, warm, mul(warm, 0.85)]); q += 0.28; } kalash(K.B, x, y, amalaka(K.M, x, y, q, 0.4, PAL.buffLight, 18) - 0.02, 0.42); }
      const lamp = (x, y, lit) => { K.B.tube([[x, y, zb], [x, y, zb - 0.7]], 0.008, 4, PAL.bronze || PAL.brass, { caps: false }); K.B.lathe(x, y, [[0.02, zb - 0.7], [0.13, zb - 0.78], [0.16, zb - 0.86], [0.07, zb - 0.94], [0.015, zb - 1.0]], 10, PAL.brass, { smooth: true }); K.flame(x, y, zb - 0.75, 1.5); if (lit) K.light(x, y, zb - 0.9, 0xffb35a, 13, 1.25, 1.1); };
      for (let i = 0; i < 13; i += 2) { lamp(X0 + (i + 0.5) * s, Y0 + s / 2, i % 4 === 0); lamp(X0 + (i + 0.5) * s, Y1 - s / 2, i % 4 === 2); } for (let j = 2; j < 6; j += 2) { lamp(X0 + s / 2, Y0 + (j + 0.5) * s, false); lamp(X1 - s / 2, Y0 + (j + 0.5) * s, false); } lamp(cx, py0 + s, true);
      // the court
      tulsiChaura(K, cx, cy, z); for (const [x, y] of [[cx - 5.4, cy - 5.6], [cx + 5.4, cy - 5.6], [cx - 5.4, cy + 5.6], [cx + 5.4, cy + 5.6]]) { ringPave(K, x, y, z + 0.012, 0, 0.9, 2, { base: PAL.pinkLight, alt: PAL.red }); }
      jhula(K, cx + 13.2, cy + 0.4, z, Math.PI / 2);
      // the ukhal, laid on its side between the twin trees, with the cord still round it
      const ux = cx - 11.6, uy = cy - 0.4, tz = z; for (const dy of [-1.9, 1.9]) { S.rectSweep(ux, uy + dy, 0.95, 0.95, [[0.1, tz], [0.1, tz + 0.34], [-0.16, tz + 0.34], [-0.16, tz + 0.16], [-0.95, tz + 0.16]], [PAL.pink, PAL.buffLight, mul(PAL.pink, 0.8), C('#5a452e')]); K.col.box(ux - 1.05, uy + dy - 1.05, ux + 1.05, uy + dy + 1.05, tz, tz + 0.7); K.plant('tree_shade', ux, uy + dy, 0.62, tz + 0.1); }
      const R = K.R; R.kind = 'timber'; K.inFrame(ux + 0.6, uy, tz, 0.35, 1, () => { const n = 14, prof = [[-0.62, 0.3], [-0.5, 0.31], [-0.12, 0.2], [0.05, 0.19], [0.3, 0.27], [0.58, 0.33], [0.62, 0.3]]; for (let i = 0; i < prof.length - 1; i++) for (let q = 0; q < n; q++) { const a = (q / n) * TAU, b = ((q + 1) / n) * TAU, p = (k, t) => [prof[k][0], Math.cos(t) * prof[k][1], 0.33 + Math.sin(t) * prof[k][1]]; R.quad(p(i, a), p(i + 1, a), p(i + 1, b), p(i, b), mul(PAL.wood, 0.85 + 0.2 * hash3(i, q, 1))); } for (let q = 0; q < n; q++) { const a = (q / n) * TAU, b = ((q + 1) / n) * TAU; R.tri([0.6, Math.cos(a) * 0.3, 0.33 + Math.sin(a) * 0.3], [0.6, Math.cos(b) * 0.3, 0.33 + Math.sin(b) * 0.3], [0.42, 0, 0.33], mul(PAL.wood, 0.5)); R.tri([-0.62, 0, 0.33], [-0.62, Math.cos(b) * 0.3, 0.33 + Math.sin(b) * 0.3], [-0.62, Math.cos(a) * 0.3, 0.33 + Math.sin(a) * 0.3], mul(PAL.wood, 0.7)); } R.kind = 'plain'; for (let i = 0; i < 4; i++) { const pts = []; for (let q = 0; q <= 16; q++) { const a = (q / 16) * TAU; pts.push([-0.03 + i * 0.03, Math.cos(a) * 0.21, 0.33 + Math.sin(a) * 0.21]); } R.tube(pts, 0.013, 5, ROPE, { caps: false }); } K.col.box(-0.6, -0.3, 0.6, 0.3, 0, 0.66); });
      // flowers and lamps along the walks
      for (const [x, y] of [[xi0 + 1.1, yi0 + 1.1], [xi1 - 1.1, yi0 + 1.1], [xi1 - 1.1, yi1 - 1.1], [xi0 + 1.1, yi1 - 1.1]]) { S.rectSweep(x, y, 0.62, 0.62, [[0.06, z], [0.06, z + 0.4], [-0.12, z + 0.4], [-0.12, z + 0.26], [-0.62, z + 0.26]], [PAL.pink, PAL.buffLight, mul(PAL.pink, 0.8), C('#5a452e')]); flowers(K, x, y, z + 0.24, 0.55, [PAL.marigold, PAL.marigoldY], { n: 16 }); K.col.box(x - 0.66, y - 0.66, x + 0.66, y + 0.66, z, z + 0.9); }
      for (const x of [px0 - 2.6, px1 + 2.6]) { lampPost(K, x, py0 - 0.2, ground); flowers(K, x, py0 + 1.4, ground, 0.6, [PAL.rose, PAL.roseLight]); }
      for (const [x, y] of [[X0 - 1.3, Y0 - 1.6], [X1 + 1.3, Y0 - 1.6]]) banana(K, x, y, ground, 0.9, 3);
      K.grass.push({ kind: 'obb', cx, cy, hx: X1 - cx + 1.5, hy: Y1 - cy + 1.5, yaw: 0, pad: 0 }, { kind: 'obb', cx, cy: Y0 - 1.5 * s - 0.6, hx: 1.5 * s + 1.5, hy: 1.5 * s + 1.4, yaw: 0, pad: 0 });
    }, { detail: 150 });

    part('nand-aangan', 0x91c, (K) => {
      const [hx, hy] = g.house.center, zc = g.house.courtZ, R = K.R, at = (u, v) => [hx + u, hy + v]; const [cx0, cy0] = at(-5.08, -4.75); churnSet(K, cx0, cy0, zc, Math.PI);
      // a frame of peeled poles over the churn, hung with makhan in shikas well above small hands
      R.kind = 'timber'; const f0 = at(-5.9, -6.1), f1 = at(-3.2, -6.1); for (const [x, y] of [f0, f1]) { R.tube([[x, y, zc - 0.02], [x + 0.03, y, zc + 2.55]], (t) => 0.06 - 0.012 * t, 8, PAL.wood); K.col.post(x, y, 0.1, zc, zc + 2.4); } R.tube([[f0[0] - 0.25, f0[1], zc + 2.5], [f1[0] + 0.3, f1[1], zc + 2.52]], 0.045, 8, PAL.wood);
      for (const [t, d, r] of [[0.14, 0.95, 0.15], [0.42, 1.12, 0.17], [0.68, 0.9, 0.14], [0.92, 1.05, 0.16]]) shika(K, f0[0] + (f1[0] - f0[0]) * t, f0[1], zc + 2.49, d, r);
      const row = [[-6.35, -5.2, 0.19], [-6.45, -4.6, 0.16], [-6.3, -4.05, 0.2], [-5.95, -5.55, 0.14]]; for (const [u, v, r] of row) { const p = at(u, v); matki(K, p[0], p[1], zc, r, { col: hash3(u, v, 1) > 0.5 ? CLAY : CLAYD, fill: hash3(v, u, 2) > 0.5 ? CURD : null }); }
      const lot = at(-2.18, -3.72); K.B.lathe(lot[0], lot[1], [[0.05, zc], [0.13, zc + 0.03], [0.17, zc + 0.1], [0.155, zc + 0.1], [0.1, zc + 0.05]], 14, PAL.brass, { smooth: true }); R.kind = 'plain'; R.blob(lot[0], lot[1], zc + 0.1, 0.13, 0.13, 0.07, BUTTER, { detail: 1, lump: 0.2 });
    }, { detail: 60, range: 95 });

    w.talabs.forEach((t, i) => part(t.id, 0x7a10 + i, (K) => {
      K.inFrame(t.center[0], t.center[1], t.z, i * 0.7, 1, () => { const a = i * 0.7; void a; lotusTalab(K, { rx: t.rx, ry: t.ry, water: t.waterZ - t.z, depth: t.waterZ - t.bedZ, lotuses: t.lotus, steps: t.steps, reedsAt: [[2.7, 3.1, 3.5], [0.6, 1.0, 1.35], [4.6, 5.0, 5.4]][i] }); });
      K.grass.push({ kind: 'circle', cx: t.center[0], cy: t.center[1], r: Math.max(t.rx, t.ry) + 1.9 });
    }, { detail: 110, liveRange: 80, range: 190 }));
    void chhatri; void creeper; void niche; void slimColumn;
    return {};
  });
}
