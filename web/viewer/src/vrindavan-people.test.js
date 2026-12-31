// The people of Vrindavan: sculpted heads, living eyes, hair and cloth moved by damped pendulums, and the lens.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { FB, HEAD_NAMES, loadHead, sculptFragment } from './dream-city/vrindavan-heads.js';
import { HEAD_FACE, HEAD_TOPO } from './dream-city/vrindavan-heads.generated.js';
import { LID_REST, LID_SHUT, Life, Pendulum, lifeVertex, windAt } from './dream-city/vrindavan-life.js';
import { Actor } from './dream-city/vrindavan-motion.js';
import { VRINDAVAN_LOOKS, createFigureShop } from './dream-city/vrindavan-figures.js';
import { loadBody } from './dream-city/vrindavan-figures.js';
import { LOD_TRIS, simplifierReady, smoothSurface } from './dream-city/vrindavan-lod.js';
import { lensGain, subjectOf } from './dream-city/vrindavan-lens.js';
import { childBuild } from './dream-city/vrindavan-child.js';
import { createLivingCast } from './dream-city/vrindavan-avatars.js';
import { loadEyeAtlas } from './dream-city/cast-head.js';
import { B } from './dream-city/vrindavan-figures.js';

test('nine sculpted heads share one topology and carry the landmarks of a face', () => {
  assert.deepEqual([...HEAD_NAMES].sort(), ['bal', 'boy', 'elder', 'girl', 'kishor', 'man', 'radha', 'raja', 'woman']);
  assert.match(HEAD_FACE.url, /^data:image\/webp;base64,/);
  for (const n of HEAD_NAMES) {
    const g = loadHead(n), k = g.mark, p = g.attributes.position; assert.equal(p.count, HEAD_TOPO.nv); assert.equal(g.index.count, HEAD_TOPO.nt * 3); assert.ok(p.array.every(Number.isFinite));
    assert.ok(k.chin < k.mouth[1] && k.mouth[1] < k.nose[1] && k.nose[1] < k.eye[1] && k.eye[1] < k.browY, `${n}: the face is out of order`); assert.ok(k.eye[0] > 0.02 && k.ear[0] > k.eye[0]);
  }
  // Bal Krishna's face is a small child's: eyes large for the head and low in it
  const b = loadHead('bal').mark, m = loadHead('man').mark; assert.ok(b.eye[3] / (b.browY - b.chin) > m.eye[3] / (m.browY - m.chin) * 1.08, "Bal Krishna's eyes should be larger for his face than a man's");
});

test('a pendulum hangs still, swings at its own period, trails whoever walks, and never flies off', () => {
  const p = new Pendulum(0.5, 0.02, 1); p.step(0.01, 0, 0, 0, 0); p.x = 0.1; let t = 0, last = p.x, cross = [];
  while (cross.length < 3 && t < 10) { p.step(0.004, 0, 0, 0, 0); t += 0.004; if (last > 0 !== p.x > 0) cross.push(t); last = p.x; }
  assert.ok(Math.abs((cross[2] - cross[0]) - 2 * Math.PI * Math.sqrt(0.5 / 9.8)) < 0.03, 'period must be 2 pi sqrt(L/g)');
  const q = new Pendulum(0.5, 0.3, 0.13); let x = 0; for (let i = 0; i < 240; i++) { x += 1.2 / 60; q.step(1 / 60, x, 0, 0, 0); } assert.ok(q.x < -0.005, 'cloth trails behind a walk');
  for (let i = 0; i < 400; i++) q.step(1 / 60, x, 0, 0, 0); assert.ok(Math.hypot(q.x, q.z) < 1e-3, 'and comes to rest');
  for (let i = 0; i < 200; i++) q.step(0.1, (i % 2) * 1.2, 0, 3, 3); assert.ok(Math.hypot(q.x, q.z) <= 0.1301 && Number.isFinite(q.x));
  const w = [0, 0]; for (let i = 0; i < 200; i++) { windAt(i * 3, i, i * 0.7, w); assert.ok(Math.hypot(...w) < 4); }
});

test('figures are built whole; they blink, look at a visitor and smile, and their eyes stay in their sockets', () => {
  const shop = createFigureShop(), f = shop.make('bal-krishna'), g = f.mesh.geometry; assert.ok(f.bones.length >= FB.EYE_R + 1 && f.bones[FB.LID_L].parent === f.bones[5] || f.bones[FB.LID_L].parent.children.includes(f.bones[FB.JAW]));
  const si = g.attributes.skinIndex.array; let lids = 0; for (const i of si) if (i === FB.LID_L || i === FB.LID_R) lids++; assert.ok(lids > 100, 'the lids carry no weights'); assert.ok(Array.prototype.every.call(si, (i) => i < f.bones.length));
  const a = new Actor(f, { at: [0, 0, 0], yaw: 0, act: 'idle' }, () => 0); a.eye = new THREE.Vector3(0.9, 1.3, -2); a.near = 2.2; a.greeting = true;
  let shut = 0, open = 0, yaw = 0; for (let i = 0; i < 900; i++) { a.update(1 / 60, i / 60); const l = f.bones[FB.LID_L].rotation.x, e = f.bones[FB.EYE_L].rotation; if (l < LID_SHUT + 0.08) shut++; if (l > LID_REST - 0.35) open++; assert.ok(Math.abs(e.y) <= 0.43 && Math.abs(e.x) < 0.5, 'an eye turned too far'); yaw = e.y + a.life.hy; }
  assert.ok(shut >= 3 && open > 700, `blinks: ${shut} shut, ${open} open of 900 frames`); assert.ok(yaw < -0.2, 'a visitor on the right is looked at'); assert.ok(f.bones[FB.SMILE_L].position.y > f.bones[FB.SMILE_L].userData.rest.y, 'and smiled at');
  assert.ok(f.u.uFaceTex.value.isTexture && VRINDAVAN_LOOKS['bal-krishna'].frame === 'bal'); shop.dispose();
});

test('distant figures are the same figure with fewer triangles: eyes, face and feather are kept', async () => {
  await simplifierReady; const shop = createFigureShop(), { built } = shop.make('kishor-krishna'), nv = built.full.attributes.position.count; assert.ok(built.refined, 'the simplifier did not run');
  for (const [k, most] of [['far', LOD_TRIS.far], ['dist', LOD_TRIS.dist]]) {
    const ix = built[k].index.array, M = built[k].attributes.aMask.array, P = built[k].attributes.position.array; assert.ok(ix.length / 3 <= most + 2 && ix.length / 3 > most * 0.7, `${k}: ${ix.length / 3} triangles`); assert.ok(ix.every((i) => i < nv));
    let eye = 0, top = 0, foot = 9; for (const i of ix) { if (M[i * 4] === 255 && M[i * 4 + 1] === 255 && M[i * 4 + 3] < 48) eye++; top = Math.max(top, P[i * 3 + 1]); foot = Math.min(foot, P[i * 3 + 1]); } assert.ok(eye > 100, `${k}: no eyes`); assert.ok(top > 1.95 && foot < 0.03, `${k}: feather or feet lost (${top}, ${foot})`);
  }
  shop.dispose();
});

test('the face, groom and swing shaders attach to the figure shader and refuse a changed one', () => {
  assert.throws(() => sculptFragment('void main() {}')); assert.throws(() => lifeVertex('void main() {}'));
  const u = lifeVertex('uniform vec4 uSway;\nvoid main() { transformed.z += (cos(cPh) * uSway.y + uSway.z) * cSw; }'); assert.match(u, /uniform vec4 uLagH;/); assert.ok(Life);
});

test('the lens focuses on whoever is in the middle of the picture and near, and blurs by the difference of dioptres', () => {
  const at = (x, z, d, id) => ({ id, shown: true, d, fig: { hs: 1, child: false, root: { position: new THREE.Vector3(x, 0, z) } } }), eye = new THREE.Vector3(0, 1.42, 0), fwd = new THREE.Vector3(0, 0, -1);
  assert.equal(subjectOf([at(0, -2, 2, 'a'), at(2, -2, 2.8, 'b')], eye, fwd).id, 'a'); assert.equal(subjectOf([at(2, -2, 2.8, 'b'), at(0, 3, 3, 'c')], eye, fwd), null); assert.equal(subjectOf([{ ...at(0, -2, 2, 'a'), hidden: true }], eye, fwd), null);
  assert.ok(lensGain(1.5, 1080) < lensGain(10, 1080) && lensGain(2, 2160) > lensGain(2, 1080) * 1.9);
});

test('hands are one skin with the forearm, and bend at the knuckle, the middle joint and the thumb', () => {
  for (const name of ['man', 'boy', 'woman', 'bal', 'kishor']) {
    const g = loadBody(name), P = g.attributes.position.array, SI = g.attributes.skinIndex.array, SW = g.attributes.skinWeight.array, ix = g.index.array, n = P.length / 3; assert.equal(g.pip.length, 3);
    // weld by position, then walk from a fingertip: it must reach the elbow without leaving the surface
    const id = new Map(), w = Array.from({ length: n }, (_, i) => { const k = `${P[i * 3].toFixed(5)},${P[i * 3 + 1].toFixed(5)},${P[i * 3 + 2].toFixed(5)}`; if (!id.has(k)) id.set(k, id.size); return id.get(k); }), up = Array.from({ length: id.size }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let t = 0; t < ix.length; t += 3) { up[root(w[ix[t]])] = root(w[ix[t + 1]]); up[root(w[ix[t + 1]])] = root(w[ix[t + 2]]); }
    let tip = -1, elbow = -1; const bones = new Set();
    for (let i = 0; i < n; i++) { if (P[i * 3] < 0.12) continue; if (tip < 0 || (P[i * 3 + 1] > 0.7 && P[i * 3 + 1] < P[tip * 3 + 1])) if (P[i * 3 + 1] > 0.7) tip = i; if (Math.abs(P[i * 3 + 1] - 1.18) < 0.02) elbow = i; for (let k = 0; k < 4; k++) if (SW[i * 4 + k] > 120) bones.add(SI[i * 4 + k]); }
    assert.ok(tip >= 0 && elbow >= 0 && P[tip * 3 + 1] < 0.78, `${name}: no fingertips`); assert.equal(root(w[tip]), root(w[elbow]), `${name}: the hand is not joined to the arm`); for (const b of [27, 28, 29]) assert.ok(bones.has(b), `${name}: bone ${b} carries nothing`);
  }
});

test('one subdivision rounds a surface and keeps its border and skin weights whole', () => {
  const quad = { attributes: { position: { array: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0.5, 0.5, 0.4]) }, normal: { array: new Int8Array(15).fill(73) }, uv: { array: new Uint16Array(10) }, aPartMask: { array: new Uint8Array(15).fill(9) }, skinIndex: { array: new Uint8Array([1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 2, 0, 0]) }, skinWeight: { array: new Uint8Array([255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 128, 127, 0, 0]) } }, index: { array: new Uint16Array([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4]) } };
  const f = smoothSurface(quad), P = f.attributes.position.array, W = f.attributes.skinWeight.array; assert.equal(f.index.count, 48); assert.equal(f.attributes.position.count, 13); assert.ok(P[4 * 3 + 2] < 0.4 && P[4 * 3 + 2] > 0.1);
  for (let i = 0; i < 13; i++) assert.equal(W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] + W[i * 4 + 3], 255); assert.equal(smoothSurface(quad), f);
});

test('every figure is whole cloth: no broken normals, no bone weights that do not add up', () => {
  const shop = createFigureShop({ looks: VRINDAVAN_LOOKS });
  for (const id of ['yashoda', 'radha', 'gopi-lalita', 'braj-kanya-tulsi', 'bal-krishna', 'nand-baba']) {
    const g = shop.make(id).built.full, P = g.attributes.position, N = g.attributes.normal, W = g.attributes.skinWeight.array, ix = g.index.array, used = new Uint8Array(P.count); for (const i of ix) used[i] = 1;
    let bad = 0; for (let i = 0; i < P.count; i++) if (used[i] && !(Math.hypot(N.getX(i), N.getY(i), N.getZ(i)) > 0.2)) bad++; assert.equal(bad, 0, `${id}: ${bad} vertices without a normal would be drawn black`);
    let off = 0; for (let i = 0; i < P.count; i++) if (used[i] && Math.abs(W[i * 4] + W[i * 4 + 1] + W[i * 4 + 2] + W[i * 4 + 3] - 255) > 1) off++; assert.equal(off, 0, `${id}: ${off} vertices whose bone weights do not add up would fly off`);
  }
  shop.dispose();
});

test('a small child is built as one: a large head on a short neck, round shoulders, short limbs', () => {
  const o = [0, 0, 0], share = (b) => { const top = b.neck + (1.72 - 1.533) * b.c; return (top - b.neck) / top; }, tot = childBuild(1), big = childBuild(0);
  assert.ok(share(tot) > share(big) * 1.08, `the head is ${share(tot).toFixed(3)} of the height, an older child's ${share(big).toFixed(3)}`);
  const at = (b, x, y, w = 0) => { b.map(x, y, 0, o, w); return o.slice(); }; assert.ok(at(tot, 0.17, 1.43)[1] < at(tot, 0.07, 1.43)[1] - 0.004, 'the shoulders must slope');
  for (const b of [tot, big, childBuild(0.5, true)]) { let last = -1; for (let y = 0; y < 1.8; y += 0.01) { const v = at(b, 0.02, y)[1]; assert.ok(Number.isFinite(v) && v > last - 1e-9, `the body folds over itself at ${y.toFixed(2)}`); last = v; } }
});

test('blouses follow the arms: no triangle of a figure tears when the hands go up', () => {
  const shop = createFigureShop(), v = new THREE.Vector3();
  for (const [id, act] of [['braj-kanya-malati', 'hop'], ['braj-kanya-tulsi', 'clap'], ['yashoda', 'churn']]) {
    const f = shop.make(id), g = f.built.full, a = new Actor(f, { at: [0, 0, 0], yaw: 0, act }, () => 0); for (let i = 0; i < 80; i++) a.update(1 / 60, i / 60); f.root.updateMatrixWorld(true);
    const P = g.attributes.position, ix = g.index.array, S = new Float32Array(P.count * 3); f.mesh.geometry = g; for (let i = 0; i < P.count; i++) f.mesh.applyBoneTransform(i, v.fromBufferAttribute(P, i)).toArray(S, i * 3);
    let worst = 0; for (let e = 0; e < ix.length; e += 3) for (let k = 0; k < 3; k++) { const p = ix[e + k], q = ix[e + (k + 1) % 3]; const r = Math.hypot(P.getX(p) - P.getX(q), P.getY(p) - P.getY(q), P.getZ(p) - P.getZ(q)), s = Math.hypot(S[p * 3] - S[q * 3], S[p * 3 + 1] - S[q * 3 + 1], S[p * 3 + 2] - S[q * 3 + 2]); worst = Math.max(worst, s - r); }
    assert.ok(worst < 0.04, `${id} (${act}): an edge is pulled ${(worst * 100).toFixed(1)} cm long`);
  }
  shop.dispose();
});

test('pranam: the palms are joined before the heart, and the feet stay where they stand', () => {
  const shop = createFigureShop(), at = (b) => b.getWorldPosition(new THREE.Vector3());
  for (const id of ['gopi-lalita', 'gopal-hari', 'gwal-subal', 'braj-kanya-malati']) {
    const f = shop.make(id), a = new Actor(f, { at: [0, 0, 0], yaw: 0, act: 'namaste' }, () => 0); let foot = null;
    for (let i = 0; i < 240; i++) { a.update(1 / 20, i / 20); if (i < 40) continue; f.root.updateMatrixWorld(true); const [l, r] = [f.bones[B.HAND_L], f.bones[B.HAND_R]].map(at), gap = l.distanceTo(r); assert.ok(gap < 0.09, `${id}: the hands are ${(gap * 100).toFixed(1)} cm apart`); const p = at(f.bones[B.FOOT_L]); foot ||= p; assert.ok(p.distanceTo(foot) < 0.012, `${id}: a foot slides`); }
  }
  shop.dispose();
});

test('the living cast: a postcard cues its walking group, and whoever is far off gives the fine surface back', () => {
  const walk = [[0, 0], [30, 0], [30, 20], [0, 20]], data = { people: [{ id: 'bal-krishna', at: [0, 0], z: 0, yaw: 0, act: 'idle' }, { id: 'shridama', fig: 'gwal-shridama', at: [0, 0], z: 0, route: walk, start: 0.05 }], herds: [], flocks: [], cues: { card: { people: ['shridama'], at: 0.4 } } };
  const cast = createLivingCast(data, { groundAt: () => 0, name: 'cue-cast' }), [krishna, friend] = cast.people, eye = new THREE.Vector3(0, 1.4, 3); cast.setVisible(true); cast.update(0.05, 0, eye, null);
  assert.equal(cast.cue('nowhere'), false); const before = friend.actor.s; assert.equal(cast.cue('card'), true); assert.ok(Math.abs(friend.actor.s - 0.45 * friend.actor.path.len) < 1e-6 && friend.actor.s !== before); assert.ok(Math.abs(friend.fig.root.position.x - friend.actor.x) < 1e-9);
  let freed = 0; krishna.fig.built.full.addEventListener('dispose', () => freed++); for (let i = 0; i < 12; i++) cast.update(1, i, eye, null); assert.equal(freed, 0, 'taken away from a visitor who is standing there');
  for (let i = 0; i < 40; i++) { eye.z += 1; cast.update(0.1, 12 + i / 10, eye, null); } assert.equal(freed, 0, 'taken away on a stroll'); for (let i = 0; i < 9; i++) cast.update(1, 20 + i, eye, null); assert.equal(freed, 1, 'still held long after the visitor walked off');
  eye.set(0, 1.4, 3); cast.update(0.016, 40, eye, null); cast.update(1, 41, eye, null); assert.equal(freed, 1); eye.set(0, 1.4, 90); cast.update(0.016, 42, eye, null); assert.equal(freed, 2, 'a jump to another place must free it at once'); cast.dispose();
});

test('after the boot has compiled everybody, whoever is out of range is hidden again', () => {
  const data = { people: [{ id: 'bal-krishna', at: [0, 0], z: 0, yaw: 0, act: 'idle' }], herds: [], flocks: [], cues: {} };
  const cast = createLivingCast(data, { groundAt: () => 0, name: 'prewarm-cast' }), [k] = cast.people, far = new THREE.Vector3(0, 1.4, 400); cast.setVisible(true);
  cast.setPrewarmVisible(true); assert.ok(k.fig.root.visible && !k.fig.mesh.frustumCulled); cast.setPrewarmVisible(false); cast.update(0.05, 0, far, null);
  assert.equal(k.fig.root.visible, false, 'drawn from across the whole city'); cast.update(0.05, 0.1, new THREE.Vector3(0, 1.4, 3), null); assert.equal(k.fig.root.visible, true); cast.dispose();
});

test('the two casts look through one atlas of irises, freed by the last of them', () => {
  const had = globalThis.document; globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) };
  try { const a = loadEyeAtlas(), b = loadEyeAtlas(); assert.equal(a, b); let gone = 0; a.addEventListener('dispose', () => gone++); a.dispose(); assert.equal(gone, 0); b.dispose(); assert.equal(gone, 1); const c = loadEyeAtlas(); assert.notEqual(c, a); c.dispose(); } finally { if (had === undefined) delete globalThis.document; else globalThis.document = had; }
});

test('whoever walks a route faces the way they walk, on every side of the loop', () => {
  const f = createFigureShop().make('gopi-lalita'), a = new Actor(f, { route: [[0, 0], [12, 0], [12, 12], [0, 12]], loop: true, speed: 1 }, () => 0), seen = new Set(); let px = a.x, pz = a.z;
  for (let i = 0; i < 60 * 50; i++) {
    a.update(1 / 60, i / 60); if (i % 30) continue; const dx = a.x - px, dz = a.z - pz, d = Math.hypot(dx, dz); px = a.x; pz = a.z; if (i < 120 || d < 0.2) continue;
    const c = (dx * -Math.sin(a.yaw) + dz * -Math.cos(a.yaw)) / d; assert.ok(c > 0.75, `at ${a.x.toFixed(1)}, ${a.z.toFixed(1)} the walker looks away from the way ahead (cos ${c.toFixed(2)})`);
    seen.add(Math.round(a.yaw / (Math.PI / 2)) & 3);
  }
  assert.equal(seen.size, 4, 'all four sides of the loop were walked');
});
