// Which room is behind each pane? The lit windows of the houses are merged into a few draws, so the shader used to
// pick "lit or dark" from blocks of world space, and a block's edge could run through the middle of a pane. Here every
// pane is found once at build time, panes of one window (leaves, lights beside a mullion, a transom) are taken together
// as one room, and the room's own number is written into the uv attribute that these map-less windows carry unused:
//   uv.x = the room's number (a whole number below 64: what its lamp does) + how far along its glass (0..0.98, left to
//   right as seen from outside), uv.y = height in its glass, 0 at the sill, 1 at the head.
// Deterministic; no extra memory, no extra draw.
const GAP = 0.22;      // m: a mullion or a transom bar still joins two panes
const LONGEST = 7;     // m: a longer run of glass is more than one room
export const ROOM_NUMBERS = 64, ALWAYS_LIT = 63, ALONG = 0.98;

const seedAt = (x, y, z) => { const s = Math.sin(Math.round(x * 2) * 127.1 + Math.round(y * 2) * 311.7 + Math.round(z * 2) * 74.7) * 43758.5453; return Math.floor((s - Math.floor(s)) * (ROOM_NUMBERS - 1)); };

/** bucket: { pos, uv } triangles in scene metres (geo.js makeBucket). Rewrites bucket.uv; returns { panes, rooms }. */
export function stampWindowRooms(bucket) {
  const { pos, uv } = bucket, panes = [];
  for (let t = 0; t < pos.length / 9; t++) {
    let p = panes[panes.length - 1], joined = false;
    if (p) for (let k = 0; k < 9 && !joined; k += 3) for (let q = p.from * 9; q < t * 9 && !joined; q += 3) joined = Math.abs(pos[t * 9 + k] - pos[q]) + Math.abs(pos[t * 9 + k + 1] - pos[q + 1]) + Math.abs(pos[t * 9 + k + 2] - pos[q + 2]) < 1e-4;
    if (!joined) panes.push(p = { from: t, to: t, lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], room: panes.length });
    p.to = t + 1;
    for (let k = 0; k < 9; k++) { const c = k % 3, x = pos[t * 9 + k]; if (x < p.lo[c]) p.lo[c] = x; if (x > p.hi[c]) p.hi[c] = x; }
  }
  // join neighbouring panes, never past the length of a real room
  const box = panes.map((p) => ({ lo: [...p.lo], hi: [...p.hi] }));
  const root = (i) => { while (panes[i].room !== i) i = panes[i].room = panes[panes[i].room].room; return i; };
  const order = panes.map((_, i) => i).sort((a, b) => panes[a].lo[0] - panes[b].lo[0]);
  for (let a = 0; a < order.length; a++) {
    const A = panes[order[a]];
    for (let b = a + 1; b < order.length; b++) {
      const B = panes[order[b]];
      if (B.lo[0] > A.hi[0] + GAP) break;
      if (B.lo[1] > A.hi[1] + GAP || A.lo[1] > B.hi[1] + GAP || B.lo[2] > A.hi[2] + GAP || A.lo[2] > B.hi[2] + GAP) continue;
      const i = root(order[a]), j = root(order[b]);
      if (i === j) continue;
      const lo = box[i].lo.map((x, c) => Math.min(x, box[j].lo[c])), hi = box[i].hi.map((x, c) => Math.max(x, box[j].hi[c]));
      if (Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) > LONGEST || hi[1] - lo[1] > 4.5) continue;
      panes[j].room = i; box[i] = { lo, hi };
    }
  }
  const rooms = new Map();
  panes.forEach((p, n) => { const r = root(n); if (rooms.has(r)) rooms.get(r).push(p); else rooms.set(r, [p]); });
  for (const [r, list] of rooms) {
    const b = box[r], c = [0, 1, 2].map((k) => (b.lo[k] + b.hi[k]) / 2), tall = Math.max(0.05, b.hi[1] - b.lo[1]);
    let dx = 1, dz = 0, half = 0.05;   // the way the glass runs, and half its length
    for (const p of list) for (let v = p.from * 9; v < p.to * 9; v += 3) { const x = pos[v] - c[0], z = pos[v + 2] - c[2], d = Math.hypot(x, z); if (d > half) { half = d; dx = x / d; dz = z / d; } }
    for (const p of list) {
      const seed = p.to - p.from > 12 ? ALWAYS_LIT : seedAt(...c);   // round glass is a lantern on a roof, not a room: it always shines
      for (let t = p.from; t < p.to; t++) {
        // left to right as seen from outside: the shader's own "right" is up x normal
        const i = t * 9, ax = pos[i + 3] - pos[i], ay = pos[i + 4] - pos[i + 1], az = pos[i + 5] - pos[i + 2], bx = pos[i + 6] - pos[i], by = pos[i + 7] - pos[i + 1], bz = pos[i + 8] - pos[i + 2];
        const nx = ay * bz - az * by, nz = ax * by - ay * bx, side = nz * dx - nx * dz < 0 ? -1 : 1;
        for (let v = t * 3; v < t * 3 + 3; v++) {
          const along = 0.5 + side * ((pos[v * 3] - c[0]) * dx + (pos[v * 3 + 2] - c[2]) * dz) / (2 * half);
          uv[v * 2] = seed + Math.max(0, Math.min(1, along)) * ALONG;
          uv[v * 2 + 1] = (pos[v * 3 + 1] - b.lo[1]) / tall;
        }
      }
    }
  }
  return { panes: panes.length, rooms: rooms.size };
}
