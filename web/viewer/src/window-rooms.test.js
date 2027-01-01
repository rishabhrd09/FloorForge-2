import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { addBox, addRotBox, makeBucket } from './lake-city/geo.js';
import { ALWAYS_LIT, stampWindowRooms } from './lake-city/window-rooms.js';

const seeds = (b, from = 0, to = b.uv.length / 2) => new Set(Array.from({ length: to - from }, (_, i) => Math.floor(b.uv[(from + i) * 2])));
const pane = (b, x, z, w = 0.9, h = 1.4) => addBox(b, x, 0, z, x + w, 0.06, z + h);

test('a pane belongs to one room from edge to edge, and the leaves of one window share it', () => {
  const b = makeBucket();
  pane(b, 0, 1); pane(b, 0.98, 1);        // two leaves beside a mullion
  const n = b.uv.length / 2;
  pane(b, 4, 1); pane(b, 0, 4.2);         // the next window along, and the floor above
  const r = stampWindowRooms(b);
  assert.deepEqual(r, { panes: 4, rooms: 3 });
  assert.equal(seeds(b, 0, n).size, 1);
  assert.equal(seeds(b).size, 3, 'three rooms, three numbers');
  for (let i = 0; i < b.uv.length / 2; i++) assert.ok(b.uv[i * 2] >= 0 && b.uv[i * 2] < 64 && b.uv[i * 2 + 1] >= -1e-6 && b.uv[i * 2 + 1] <= 1 + 1e-6);
});

test('a long glass front is several rooms, and the same house gives the same rooms every time', () => {
  const build = () => { const b = makeBucket(); for (let i = 0; i < 30; i++) pane(b, i * 1.0, 1); return b; };
  const a = build(), c = build(), r = stampWindowRooms(a);
  stampWindowRooms(c);
  assert.deepEqual(a.uv, c.uv);
  assert.ok(r.rooms >= 4 && r.rooms <= 10, `${r.rooms} rooms along 30 m`);
});

test('a round lantern is no room: it always shines', () => {
  const b = makeBucket(), ring = Array.from({ length: 9 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
  for (let i = 0; i < 8; i++) for (const t of [[[i, 0], [i + 1, 0], [i + 1, 1]], [[i, 0], [i + 1, 1], [i, 1]]]) for (const [k, z] of t) { b.pos.push(ring[k % 8][0], z, ring[k % 8][1]); b.uv.push(0, 0); }
  stampWindowRooms(b);
  assert.deepEqual([...seeds(b)], [ALWAYS_LIT]);
});

test('along the glass runs from left to right as seen from outside, whichever way the house stands', () => {
  for (const yaw of [0, 0.7, 2.4, -1.9]) {
    const b = makeBucket();
    addRotBox(b, 3, 5, 2, 1.8, 0.06, 1.4, yaw);
    stampWindowRooms(b);
    let seen = 0;
    for (let t = 0; t < b.pos.length / 9; t++) {
      const P = [0, 1, 2].map((k) => new THREE.Vector3().fromArray(b.pos, (t * 3 + k) * 3)), N = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0]));
      if (N.length() < 1.8 * 1.4 * 0.99) continue;          // the two big faces only
      const right = new THREE.Vector3(0, 1, 0).cross(N).normalize(), u = [0, 1, 2].map((k) => b.uv[(t * 3 + k) * 2] % 1);
      for (const [i, j] of [[0, 1], [1, 2], [2, 0]]) { const run = P[j].clone().sub(P[i]).dot(right); if (Math.abs(run) > 0.1) { seen++; assert.ok((u[j] - u[i]) * run > 0, `yaw ${yaw}`); assert.ok(Math.abs(Math.abs(u[j] - u[i]) - 0.98) < 0.02, 'edge to edge'); } }
    }
    assert.ok(seen >= 8);
  }
});
