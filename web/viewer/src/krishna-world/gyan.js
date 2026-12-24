// Krishna Gyan under Govardhan: the garden of the falls and lotus fountains (dream-city/vrindavan-sanctuary.js) on a
// grander scale, with a tall upper leap from the ridge, side falls, a broad flight of steps and a carved torana.
import { PAL, TAU, banana, creeper, column, cuspArch, fern, flowers, garland, hash3, kalash, lampPost, mul, udgama } from '../dream-city/vrindavan-kit.js';
import { gyanGarden, rockGarden } from '../dream-city/vrindavan-sanctuary.js';
import { definePlace } from './place.js';

/** The high cliff behind the garden (garden frame): blocks climbing to the ridge and the water that comes down them. */
function upperFalls(K) {
  const B = [[0, 18.6, 15.2, 8.6, 5.4, 6.8, 4.4, 0.05], [-9.4, 17.4, 9.6, 6.4, 5.2, 6.6, 4.2, -0.2], [9.6, 17.6, 10.2, 6.6, 5.2, 6.8, 4.2, 0.18], [-17.6, 16.6, 5.4, 5.6, 5.0, 5.4, 3.8, 0.3], [17.8, 16.8, 5.8, 5.6, 5.0, 5.4, 3.8, -0.26], [-4.4, 17.2, 20.2, 3.2, 3.6, 3.0, 4.0, 0.3], [4.8, 17.4, 20.6, 3.4, 3.6, 3.0, 4.0, -0.3], [0.1, 20.4, 20.4, 3.4, 3.2, 2.2, 4, 0], [0.4, 14.2, 11.4, 4.6, 2.4, 2.6, 4.6, 0.02], [-6.0, 13.4, 9.4, 2.6, 2.2, 2.6, 4, 0.3], [6.4, 13.6, 9.8, 2.6, 2.2, 2.8, 4, -0.3], [-13.2, 13.0, 4.6, 3.6, 3.0, 3.6, 3.6, 0.4], [13.6, 13.2, 5.0, 3.6, 3.0, 3.6, 3.6, -0.4]].map(([x, y, z, a, b, c, sq, yaw]) => ({ c: [x, y, z], r: [a, b, c], sq, yaw, tilt: (hash3(x, y, z) - 0.5) * 0.2 }));
  for (let i = 0; i < 40; i++) { const x = -20 + 40 * hash3(i, 2, 19), top = 20 - Math.abs(x) * 0.7, z = 6 + hash3(i, 5, 13) * (top - 6), q = 0.9 + 1.5 * hash3(i, 8, 14); if (Math.abs(x) < 2.3) continue; B.push({ c: [x, 13.6 + Math.abs(x) * 0.06 - (z - 8) * -0.06 + hash3(i, 1, 11), z], r: [q * 1.3, q, q * 0.85], sq: 3.2 + 1.6 * hash3(i, 4, 4), yaw: (hash3(i, 6, 6) - 0.5) * 1.2, tilt: (hash3(i, 9, 2) - 0.5) * 0.5 }); }
  const wet = (x, y, z) => Math.max(1.2 - Math.abs(x) / 2.6, 0.9 - Math.abs(x + 9.2) / 1.5, 0.9 - Math.abs(x - 9.8) / 1.5) * (z > 6 ? 1 : 0.4);
  const skin = K.rock(B, 0.62, { color: '#93897a', dark: '#5d5850', wetAt: wet, rough: 0.4, blend: 0.55, freq: 0.42, seed: 23, floor: -2 });
  const crest = [[0.1, 20.6, 22.55], [0.08, 17.4, 22.4], [0.05, 14.2, 21.8], [0.05, 13.15, 20.2], [0.05, 12.6, 17.0], [0.08, 12.2, 13.9]], second = [[0.1, 11.6, 13.75], [0.1, 11.05, 13.5], [0.1, 10.75, 12.4], [0.1, 10.6, 10.3]], sides = [[-9.2, 15.4, 6.0, 0.9], [9.8, 16.0, 6.4, 0.9]].map(([x, z0, z1, w]) => [[[x * 1.02, 15.4, z0 + 0.5], [x, 13.4, z0 + 0.3], [x * 0.99, 12.2, z0 - 1.6], [x * 0.97, 11.5, z0 - 5], [x * 0.95, 11.0, z1]], [w, w * 1.1, w * 1.2, w * 1.4, w * 1.6]]);
  rockGarden(K, skin, { falls: [[crest, 4.2], [second, 3.2], ...sides], skip: (x, y, z) => z > 13 && z < 13.8 && Math.hypot((x - 0.1) / 3.5, (y - 12.2) / 1.7) < 1, ferns: 130, hang: 52, gap: 1.0, size: 1.35 });
  K.fall(crest, [2.0, 2.6, 3.0, 3.4, 3.8, 4.2], { across: 9, bulge: 0.26 });
  K.pool([0.1, 12.0], Array.from({ length: 20 }, (_, i) => { const a = (i / 20) * TAU; return [0.1 + Math.cos(a) * 3.2, 12.2 + Math.sin(a) * 1.4]; }), 13.7, { depth: 0.4, rings: 4, impacts: [[0.1, 12.2, 1.2]], edge: 0.1 });
  K.fall(second, [3.0, 3.1, 3.2, 3.0], { across: 8, bulge: 0.2 });
  for (const [p, w] of sides) K.fall(p, w, { across: 6, bulge: 0.14 });
  K.mist(0.1, 11.8, 14, { n: 26, r: 2.2, rise: 1.1, size: 3.2, alpha: 0.13, drift: [0.05, -0.4] }); K.jet(0.1, 12.1, 13.8, { n: 60, v: 1.7, out: 1.1, size: 0.05, r: 1.2 }); for (const x of [-8.8, 9.4]) K.mist(x, 10.6, 6.2, { n: 9, r: 1.0, rise: 0.7, size: 1.8, alpha: 0.09, drift: [0, -0.3] });
  for (const [x, y, z] of [[-3.6, 14.4, 17.6], [3.8, 14.6, 18.2], [-7.2, 12.6, 11.4], [7.6, 12.6, 12.0], [-12.0, 12.4, 7.8], [12.6, 12.6, 8.2], [-2.8, 12.4, 13.6], [3.2, 12.4, 13.6]]) { for (let i = 0; i < 3; i++) fern(K, x + (K.rnd() - 0.5) * 1.6, y + (K.rnd() - 0.5), z, 0.7 + 0.5 * K.rnd()); creeper(K, x, y - 0.8, z + 0.1, 2.4 + 2 * K.rnd(), { flowers: K.rnd() < 0.5 ? [PAL.jasmine, PAL.marigoldY] : null, n: 6, spread: 1.3 }); }
  K.sound(0, 13, 13, 'waterfall', { refDist: 12, maxDist: 150, gain: 0.13, rolloff: 1.1 });
}

export function buildGyan(ctx) {
  const y = ctx.dream.gyan, [gx, gy] = y.center, k = y.k, low = ctx.dream.vrindavan?.z ?? -0.18;
  return definePlace(ctx, 'krishna-gyan-garden', (part) => {
    part('gyan-garden', 0x9a11, (K) => {
      K.inFrame(gx, gy, y.z, 0, k, () => gyanGarden(K, { fountainY: y.fountain.local[1], mandap: y.mandap.local, dais: y.dais.local }));
      K.grass.push({ kind: 'circle', cx: gx, cy: gy, r: 8.4 * k }, { kind: 'circle', cx: y.fountain.pos[0], cy: y.fountain.pos[1], r: 7.0 * k }, { kind: 'circle', cx: y.mandap.pos[0], cy: y.mandap.pos[1], r: 4.2 * k }, { kind: 'obb', cx: gx, cy: gy - 24.5 * k, hx: 5.4, hy: 6.4, yaw: 0 });
      // the flight of steps from the meadow, and the torana at its head
      const S = K.S, n = 13, tread = 0.42, top = gy - 23.4 * k - 4.0, W = 3.5, rise = (y.z - low) / n;
      S.box(gx - W, top, low - 0.4, gx + W, gy - 22.2 * k, y.z + 0.02, PAL.buff, { topCol: PAL.buffLight }); K.col.walkRect(gx - W, top, gx + W, gy - 22.2 * k, y.z + 0.02); K.col.wall(gx - W, top, gx - W, gy - 22.2 * k, low, y.z - 0.1); K.col.wall(gx + W, gy - 22.2 * k, gx + W, top, low, y.z - 0.1);
      for (let i = 0; i < n; i++) { const z = y.z - rise * i, y1 = top - i * tread; S.box(gx - W, y1 - tread, low - 0.4, gx + W, y1, z - rise + 0.02, i % 2 ? PAL.buff : PAL.pinkLight, { topCol: i % 2 ? PAL.buffLight : PAL.pinkLight }); K.col.walkRect(gx - W, y1 - tread, gx + W, y1, z - rise + 0.02); }
      for (const sx of [-1, 1]) { const x = gx + sx * (W + 0.45); S.prism([[x - 0.45, top - n * tread - 0.3], [x + 0.45, top - n * tread - 0.3], [x + 0.45, gy - 22.2 * k], [x - 0.45, gy - 22.2 * k]], low - 0.4, y.z + 0.5, PAL.pink, { topCol: PAL.buffLight }); K.col.box(x - 0.45, top - n * tread - 0.3, x + 0.45, gy - 22.2 * k, low - 0.4, y.z + 1.3); for (let i = 0; i < 4; i++) flowers(K, x, top - 4.6 + i * 2.3, y.z + 0.48, 0.42, i % 2 ? [PAL.marigold, PAL.marigoldY] : [PAL.rose, PAL.roseLight]); }
      const ty = top + 0.9, tz = y.z + 0.02; for (const sx of [-1, 1]) for (const dy of [0, 0.9]) { column(S, gx + sx * 2.75, ty + dy, tz, 4.1, { r: 0.21, col: PAL.pinkLight }); K.col.post(gx + sx * 2.75, ty + dy, 0.34, tz, tz + 4); }
      cuspArch(S, gx - 2.75, ty + 0.45, gx + 2.75, ty + 0.45, tz + 3.2, tz + 4.2, 0.5, PAL.pinkLight, { n: 7, rise: 0.7, depth: 0.1, trim: PAL.red, trimW: 0.07 }); S.box(gx - 3.4, ty - 0.35, tz + 4.1, gx + 3.4, ty + 1.25, tz + 4.45, PAL.pink, { bottom: true }); S.rectSweep(gx, ty + 0.45, 3.4, 0.8, [[0, tz + 4.45], [0.42, tz + 4.32], [0.44, tz + 4.38], [0, tz + 4.7], [-0.8, tz + 4.7]], [mul(PAL.pink, 0.75), PAL.pink, PAL.pinkLight, PAL.pink]);
      udgama(S, gx - 3.2, ty + 0.45, gx + 3.2, ty + 0.45, tz + 4.7, 3.4, 1.5, 0.5, PAL.pinkLight, 6); kalash(K.B, gx, ty + 0.45, tz + 6.16, 0.42); for (const sx of [-1, 1]) kalash(K.B, gx + sx * 3.0, ty + 0.45, tz + 4.7, 0.32); garland(K.F, [gx - 2.6, ty - 0.2, tz + 4.08], [gx + 2.6, ty - 0.2, tz + 4.08], 0.6, 0.06); garland(K.F, [gx - 2.6, ty - 0.24, tz + 4.08], [gx + 2.6, ty - 0.24, tz + 4.08], 0.32, 0.05, [PAL.jasmine, PAL.rose]);
      for (const sx of [-1, 1]) { K.B.lathe(gx + sx * 1.1, ty - 0.1, [[0.02, tz + 3.9], [0.05, tz + 3.86], [0.09, tz + 3.7], [0.14, tz + 3.62], [0.02, tz + 3.62]], 10, PAL.brass, { smooth: true }); lampPost(K, gx + sx * 5.2, top - n * tread - 0.8, low); }
    }, { detail: 190, liveRange: 120 });
    part('gyan-heights', 0x9a12, (K) => {
      K.inFrame(gx, gy, y.z, 0, k, () => upperFalls(K));
      for (const [x, yy, s] of [[-19, 0.5, 1.2], [19.5, 1.2, 1.2], [-20, -9, 1.0]]) banana(K, gx + x * k, gy + yy * k, ctx.sampler.landHeight(gx + x * k, gy + yy * k), s, 3);
    }, { detail: 260, liveRange: 230 });
    return {};
  });
}
