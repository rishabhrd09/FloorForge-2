// The manners of the people of Braj: fair and innocent children, quiet faces, calm hands and feet, modest dress, one Radha
// and one gopi, and a churn whose ropes really are in Yashoda Maiya's hands. Both worlds are read from their built scenes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { B, BLUSH, COURT_LOOKS, FB, LIP, VRINDAVAN_LOOKS, XB, createFigureShop } from './dream-city/vrindavan-figures.js';
import { FACE_LIMIT, smileGain } from './dream-city/vrindavan-life.js';
import { ACTS, Actor, CYCLE } from './dream-city/vrindavan-motion.js';
import { createManthan, fist } from './dream-city/vrindavan-aangan.js';
import { faceYaw, headingYaw, sceneAux } from './dream-city/vrindavan-avatars.js';

const ROOT = resolve(import.meta.dirname, '../../..'), load = (slug) => JSON.parse(readFileSync(resolve(ROOT, `examples/gallery/${slug}/scene.json`), 'utf8')).lakeCityWorld;
const WORLDS = { 'gokul-vrindavan-dwarka': load('gokul-vrindavan-dwarka').krishnaWorld.living, 'dream-lake-city': load('dream-lake-city').dream.vrindavan.living };
const LOOKS = { ...VRINDAVAN_LOOKS, ...COURT_LOOKS }, v = new THREE.Vector3(), world = (b, o = new THREE.Vector3()) => b.getWorldPosition(o);
const look = (id) => { const l = LOOKS[id]; return l.like ? { ...look(l.like), ...l } : l; }, rgb = (hex) => new THREE.Color(hex).convertLinearToSRGB();
const placed = (p, z) => ({ act: p.act, aux: sceneAux(p.aux), at: [p.at[0], z, -p.at[1]], yaw: p.face ? faceYaw(p.at, p.face) : headingYaw(p.yaw || 0) });      // as the living cast places a person of the plan
const angle = (a, b, c) => { const p = world(a), q = world(b), r = world(c); return THREE.MathUtils.radToDeg(p.sub(q).angleTo(r.sub(q))); };

test('Bal Krishna and Balram are fair, warm babies without paint on their faces', () => {
  for (const id of ['bal-krishna', 'balram']) {
    const l = look(id), c = rgb(l.tint); assert.ok(!l.shyam, `${id} is still blue`); assert.ok(c.r > 0.94 && c.g > 0.82 && c.b > 0.7 && c.r > c.g && c.g > c.b, `${id}: ${l.tint} is not a fair peach-ivory`);
    assert.ok(l.blush >= 0.28 && l.blush <= 0.38, `${id}: blush ${l.blush}`); assert.ok(l.face.smile >= 0.5 && l.face.smile <= 0.85, `${id}: smile ${l.face.smile}`);
  }
  const krishna = look('bal-krishna'); assert.ok(krishna.iris >= 0.64 && krishna.iris <= 0.66); assert.ok(LIP.child[1] >= 0.26 && LIP.child[1] <= 0.34); assert.equal(LIP.child[0], '#cf857b');
  for (const k in BLUSH) if (k !== 'shyam') assert.ok(BLUSH[k] <= 0.35, `${k} is rouged`); assert.ok(LIP.woman[1] <= 0.38);
  for (const id in LOOKS) { const l = look(id); assert.ok((l.face?.smile ?? 0) <= 0.85, `${id} grins`); if (!l.shyam) assert.ok((l.blush ?? 0) <= 0.38, `${id} is rouged`); }
});

test('nobody grimaces: the corners of every mouth and every jaw stay inside a quiet smile, whatever is being done', () => {
  const shop = createFigureShop({ looks: LOOKS }), most = { side: 0, up: 0, jaw: 0 };
  for (const id in LOOKS) {
    assert.ok(smileGain(look(id)) <= FACE_LIMIT.gain); const f = shop.make(id), k = f.headC || 1, act = id === 'bal-krishna' || id === 'balram' ? 'makhan' : 'clap', a = new Actor(f, { at: [0, 0, 0], yaw: 0, act }, () => 0); a.eye = new THREE.Vector3(0.3, 1.2, -1.6); a.near = 1.7; a.greeting = true;
    for (let i = 0; i < 240; i++) { a.update(1 / 20, i / 20); for (const [b, s] of [[FB.SMILE_L, -1], [FB.SMILE_R, 1]]) { const p = f.bones[b].position, r = f.bones[b].userData.rest; most.side = Math.max(most.side, (s * (p.x - r.x)) / k); most.up = Math.max(most.up, (p.y - r.y) / k); } most.jaw = Math.max(most.jaw, f.bones[FB.JAW].rotation.x); }
  }
  shop.dispose(); assert.ok(most.side < 0.0010 && most.up < 0.0020, `the corners move ${(most.side * 1000).toFixed(2)} mm out and ${(most.up * 1000).toFixed(2)} mm up`); assert.ok(most.up > 0.0003, 'and yet they do smile'); assert.ok(most.jaw <= FACE_LIMIT.jaw + 1e-6, `a jaw opens ${most.jaw.toFixed(3)} rad`);
});

test('exactly one Shri Radha, one gopi and one Yashoda Maiya in each world, and nobody claps beside Bal Krishna', () => {
  for (const [slug, living] of Object.entries(WORLDS)) {
    const P = living.people, by = (t) => P.filter(t), fig = (p) => p.fig || p.id; assert.equal(by((p) => fig(p) === 'radha').length, 1, slug); assert.equal(by((p) => /gopi/.test(`${fig(p)} ${p.id}`)).length, 1, slug); assert.equal(by((p) => fig(p) === 'gopi-lalita').length, 1, slug); assert.equal(by((p) => fig(p) === 'yashoda').length, 1, slug);
    const k = P.find((p) => p.id === 'bal-krishna'), near = by((p) => p.at && Math.hypot(p.at[0] - k.at[0], p.at[1] - k.at[1]) < 6); assert.ok(near.length >= 4, `${slug}: he sits alone`); for (const p of near) assert.ok(!['clap', 'hop', 'wave', 'splash'].includes(p.act), `${slug}: ${p.id} does ${p.act} beside him`);
    assert.deepEqual(['bal-krishna', 'balram', 'gwal-sudama', 'yashoda'].map((id) => P.find((p) => p.id === id).act), ['makhan', 'makhan', 'satsang', 'churn'], slug); assert.equal(living.aangan.churn.by, 'yashoda'); assert.ok(living.aangan.handi && living.aangan.mat);
  }
});

test('the makhan: both sit on the mat, a small hand goes to the handi and to the lips, and the elbows and wrists bend as they should', () => {
  for (const [slug, living] of Object.entries(WORLDS)) {
    const shop = createFigureShop(), S = living.aangan; assert.ok(CYCLE / 2 >= 6.5 && CYCLE / 2 <= 7.5);
    for (const id of ['bal-krishna', 'balram']) {
      const p = living.people.find((q) => q.id === id), f = shop.make(p.fig || id), a = new Actor(f, placed(p, S.z), () => S.z), pot = new THREE.Vector3(S.handi.at[0], S.z + 0.2, -S.handi.at[1]); let toPot = 9, toLips = 9, jaw = 0, still = 9, fast = 0, last = null; const mouth = new THREE.Vector3(), tip = new THREE.Vector3();
      for (let i = 0; i < CYCLE * 20 * 2; i++) {
        a.update(1 / 20, i / 20); f.root.updateMatrixWorld(true); const b = f.bones; if (i < 30) continue;
        assert.ok(world(b[B.HIPS]).y - S.z < 0.2, `${slug} ${id} is not seated`); for (const [s, e, h] of [[B.UARM_R, B.FARM_R, B.HAND_R], [B.UARM_L, B.FARM_L, B.HAND_L]]) { const g = angle(b[s], b[e], b[h]); assert.ok(g > 25 && g < 179, `${id}: elbow at ${g.toFixed(0)} degrees`); }
        b[B.MID_R].localToWorld(tip.set(0, -0.04 * f.hand, -0.02 * f.hand)); mouth.addVectors(world(b[FB.SMILE_L], v), world(b[FB.SMILE_R])).multiplyScalar(0.5); toPot = Math.min(toPot, tip.distanceTo(pot)); const d = tip.distanceTo(mouth); toLips = Math.min(toLips, d); if (d > 0.12) still = Math.min(still, 1 - b[FB.JAW].rotation.x); jaw = Math.max(jaw, b[FB.JAW].rotation.x);
        if (last) fast = Math.max(fast, tip.distanceTo(last) * 20); last = tip.clone();
      }
      assert.ok(toPot < 0.075, `${slug} ${id}: the fingers stay ${(toPot * 100).toFixed(1)} cm from the butter`); assert.ok(toLips < 0.075, `${slug} ${id}: the butter stops ${(toLips * 100).toFixed(1)} cm short of the lips`); assert.ok(1 - still < 0.02, `${id} chews the air`); assert.ok(jaw < FACE_LIMIT.jaw && fast < 0.9, `${id}: a hand flies at ${fast.toFixed(2)} m/s`);
    }
    shop.dispose();
  }
});

test('nobody bounces: in clapping, waving, hopping and splashing the feet stay down and the hands are slow', () => {
  const shop = createFigureShop({ looks: LOOKS });
  for (const [id, act, stepping] of [['gwal-sudama', 'satsang'], ['gwal-shridama', 'clap'], ['gwal-shridama', 'wave'], ['braj-kanya-malati', 'hop', true], ['gwal-madhu', 'splash'], ['radha', 'lotus'], ['dwarkadhish', 'bless'], ['yashoda', 'churn'], ['gopi-lalita', 'idle']]) {
    const f = shop.make(id), a = new Actor(f, { at: [0, 0, 0], yaw: 0, act }, () => 0), prev = {}; let hand = 0, foot = 0, head = 0, lift = 0; const J = { hand: [B.HAND_L, B.HAND_R], foot: [B.FOOT_L, B.FOOT_R], head: [B.HEAD] }, first = {};
    for (let i = 0; i < 360; i++) { a.update(1 / 30, i / 30); f.root.updateMatrixWorld(true); if (i < 30) continue; for (const k in J) for (const b of J[k]) { const p = world(f.bones[b]), q = prev[b]; first[b] ||= p.clone(); if (q) { const s = p.distanceTo(q) * 30; if (k === 'hand') hand = Math.max(hand, s); else if (k === 'foot') { foot = Math.max(foot, p.distanceTo(first[b])); lift = Math.max(lift, p.y - first[b].y); } else head = Math.max(head, s); } prev[b] = p; } }
    assert.ok(hand < 0.75, `${id} ${act}: a hand flails at ${hand.toFixed(2)} m/s`); assert.ok(head < 0.2, `${id} ${act}: the head is thrown about at ${head.toFixed(2)} m/s`); if (stepping) assert.ok(lift < 0.06, `${id} ${act}: a foot is flung ${(lift * 100).toFixed(1)} cm up`); else assert.ok(foot < 0.012, `${id} ${act}: a foot slides ${(foot * 100).toFixed(1)} cm`);
  }
  shop.dispose(); for (const k of ['clap', 'wave', 'hop', 'splash', 'churn', 'lotus', 'satsang']) assert.equal(typeof ACTS[k], 'function');
});

test('the dahi-manthan: she stands upright, her two hands hold the two ends of one rope, and the madhani turns with them', () => {
  for (const [slug, living] of Object.entries(WORLDS)) {
    const shop = createFigureShop(), p = living.people.find((q) => q.id === 'yashoda'), S = living.aangan, f = shop.make('yashoda'), a = new Actor(f, placed(p, S.z), () => S.z), M = createManthan({ ...S.churn, z: S.z }, () => f), P = M.mesh.geometry.attributes.position, h = new THREE.Vector3(), ax = new THREE.Vector3(), turns = [], pull = []; let gap = 0, lean = 0, twist = 0, len = 0;
    for (let i = 0; i < 300; i++) {
      a.update(1 / 30, i / 30); if (i < 20) continue; f.root.updateMatrixWorld(true); M.update(); const hip = world(f.bones[B.HIPS]), neck = world(f.bones[B.HEAD]); lean = Math.max(lean, Math.hypot(neck.x - hip.x, neck.z - hip.z) / (neck.y - hip.y));
      const l = world(f.bones[B.UARM_L]), r = world(f.bones[B.UARM_R]), y = Math.atan2(r.z - l.z, r.x - l.x); twist = twist || { lo: y, hi: y }; twist.lo = Math.min(twist.lo, y); twist.hi = Math.max(twist.hi, y);
      for (const right of [true, false]) { fist(f, right, h, ax); let best = 9; for (let k = 0; k < P.count; k++) best = Math.min(best, h.distanceTo(v.set(P.getX(k) + S.churn.pot[0], P.getY(k) + S.z, P.getZ(k) - S.churn.pot[1]))); gap = Math.max(gap, best); }
      len = Math.max(len, Math.abs(M.error)); turns.push(M.turn); pull.push(world(f.bones[B.HAND_R]).distanceTo(new THREE.Vector3(S.churn.pot[0], h.y, -S.churn.pot[1])));
    }
    assert.ok(gap < 0.02, `${slug}: a rope hangs ${(gap * 100).toFixed(1)} cm from the hand that pulls it`); assert.ok(len < 0.03, `${slug}: the rope stretches by ${(len * 100).toFixed(1)} cm`); assert.ok(lean < 0.12, `${slug}: she stoops (${lean.toFixed(3)})`); assert.ok(twist.hi - twist.lo < 0.13, `${slug}: her shoulders swing ${(twist.hi - twist.lo).toFixed(3)} rad`);
    const lo = Math.min(...turns), hi = Math.max(...turns); assert.ok(hi - lo > 3, `${slug}: the staff hardly turns`); let n = 0; for (let i = 1; i < turns.length; i++) if (Math.abs(turns[i] - turns[i - 1]) > 1e-3 && Math.sign(turns[i] - turns[i - 1]) === Math.sign(pull[i - 1] - pull[i])) n++; assert.ok(n > turns.length * 0.85 || n < turns.length * 0.15, `${slug}: the staff is out of step with the hand (${n} of ${turns.length})`);
    M.dispose?.(); shop.dispose();
  }
});

test('the women are dressed from the throat to the ankle: no skin is drawn at the waist, the chest or the shoulders', () => {
  const shop = createFigureShop({ looks: LOOKS });
  for (const id of ['yashoda', 'radha', 'gopi-lalita', 'braj-kanya-tulsi', 'braj-kanya-malati']) {
    assert.ok(look(id).saree, `${id} wears no saree`); const f = shop.make(id), a = new Actor(f, { at: [0, 0, 0], yaw: 0, act: 'idle' }, () => 0), g = f.built.full, M = g.attributes.aMask.array, ix = g.index.array; f.mesh.geometry = g; for (let i = 0; i < 30; i++) a.update(1 / 30, i / 30); f.root.updateMatrixWorld(true);
    // a front and a back elevation of the figure, 5 mm to a cell: what lies nearest to the eye from the shoulders to the shins
    const n = g.attributes.position.count, S = new Float32Array(n * 3), top = world(f.bones[B.UARM_L]).y - 0.035, low = 0.14, C = 0.005, W = 120; for (let i = 0; i < n; i++) f.mesh.applyBoneTransform(i, v.fromBufferAttribute(g.attributes.position, i)).applyMatrix4(f.mesh.matrixWorld).toArray(S, i * 3);
    for (const side of [1, -1]) {
      const H = Math.ceil((top - low) / C), depth = new Float32Array(W * H).fill(9), kind = new Uint8Array(W * H); let skin = 0, cloth = 0;
      for (let t = 0; t < ix.length; t += 3) {
        const p = [ix[t], ix[t + 1], ix[t + 2]], x = p.map((i) => (S[i * 3] * side) / C + W / 2), y = p.map((i) => (S[i * 3 + 1] - low) / C), z = p.map((i) => S[i * 3 + 2] * side), area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(area) < 1e-9) continue;
        const bare = p.every((i) => M[i * 4 + 3] < 48);
        for (let j = Math.max(0, Math.ceil(Math.min(...y))); j <= Math.min(H - 1, Math.max(...y)); j++) for (let i = Math.max(0, Math.ceil(Math.min(...x))); i <= Math.min(W - 1, Math.max(...x)); i++) {
          const b = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / area, c = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / area; if (b < 0 || c < 0 || b + c > 1) continue; const d = z[0] + b * (z[1] - z[0]) + c * (z[2] - z[0]), k = j * W + i; if (d < depth[k]) { depth[k] = d; kind[k] = bare ? 1 : 2; }
        }
      }
      const wrist = world(f.bones[B.HAND_L]).y + 0.16, half = Math.abs(world(f.bones[B.UARM_L]).x) * 0.72; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = Math.abs((i - W / 2) * C), y = low + j * C; if (x > half) continue; if (x > half * 0.6 && y < wrist) continue; if (kind[j * W + i] === 1) skin++; else if (kind[j * W + i] === 2) cloth++; }
      assert.ok(cloth > (f.child ? 2500 : 6000), `${id}: only ${cloth} cells of cloth`); assert.ok(skin <= 4, `${id}: ${skin} cells (5 mm) of bare skin seen from the ${side > 0 ? 'front' : 'back'}`);
    }
  }
  shop.dispose();
});
