// What makes a figure alive between its gestures: eyes that blink, wander, rest on what the hands are doing or find the
// visitor, a smile that only ever warms the corners of the mouth, a jaw that opens for a word or a taste and is
// otherwise at rest; and what hangs from it, moved by real second-order physics. Hair, feather and
// earrings hang from the head, loose cloth and garlands from the hips: each is a damped pendulum driven by the
// acceleration of the bone it hangs from, by gravity when the head tilts, and by one wind that crosses the whole place
// in gusts, so neighbours bend in turn. Costs a few vector sums per figure and frame; the vertex shader does the rest.
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { B } from '../lake-city/people-kit.js';
import { FB } from './vrindavan-heads.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), TAU = Math.PI * 2;
export const LID_REST = -0.10, LID_SHUT = -1.22;     // (radians about the eyeball: a relaxed lid lies a little over the iris)
const SMILE = { flute: 0.48, lotus: 0.36, makhan: 0.42, satsang: 0.42, wave: 0.46, clap: 0.42, splash: 0.48, hop: 0.42, swing: 0.46, throne: 0.12, guard: 0.08 }, DROOP = { flute: 0.05, japa: 0.3, meditate: 0.4, pray: 0.16 };
/** How far any face may go: `smile` of a full smile, which moves a corner of the mouth `out`/`up`/`back` metres; `jaw` radians. */
export const FACE_LIMIT = Object.freeze({ smile: 0.6, gain: 0.85, out: 0.0016, up: 0.0030, back: 0.0014, jaw: 0.075, taste: 0.05 });
/** A look's own share of the live smile (`face.smile`, 0.35 calm .. 0.85 merry). */
export const smileGain = (look) => clamp(look?.face?.smile ?? 0.55, 0, FACE_LIMIT.gain) * (look?.smileK ?? 1);

let windK = 1;
/** Strength of the wind for everyone (1 a light breeze; rain and storm more). */
export const setWind = (k) => { windK = k; };
/** The wind's push at a place, m/s2: a steady breeze with gusts that travel along it. */
export function windAt(x, z, t, out) {
  const s = x * 0.8 + z * 0.35 - t * 2.6, g = 0.5 + 0.5 * Math.sin(s * 0.21) * Math.sin(s * 0.083 + 1.3), f = Math.sin(s * 0.93 + x) * 0.22;
  const a = windK * (0.25 + 1.5 * g * g + f * g); out[0] = a * 0.92; out[1] = a * 0.40; return out;
}

const _w = [0, 0], _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

/** A damped pendulum hung from a moving anchor. k = g / length; the offset is of its free end, metres. */
export class Pendulum {
  constructor(length, damping = 0.28, max = 0.2) { this.k = 9.8 / length; this.c = 2 * damping * Math.sqrt(this.k); this.max = max; this.x = this.z = this.vx = this.vz = 0; this.px = this.pz = this.ux = this.uz = 0; this.fresh = true; }
  /** One step: the anchor's place (world), the wind's push, and where it would hang at rest. */
  step(dt, px, pz, wx, wz, ex = 0, ez = 0) {
    if (this.fresh || Math.hypot(px - this.px, pz - this.pz) > 1.5) { this.fresh = false; this.px = px; this.pz = pz; this.ux = this.uz = 0; return; }
    if (dt < 1e-4) return;
    const ux = (px - this.px) / dt, uz = (pz - this.pz) / dt, ax = clamp((ux - this.ux) / dt, -14, 14), az = clamp((uz - this.uz) / dt, -14, 14);
    this.px = px; this.pz = pz; this.ux += (ux - this.ux) * 0.6; this.uz += (uz - this.uz) * 0.6;
    // drag: cloth trails behind whoever walks
    const fx = wx - ax * 0.6 - ux * 0.55, fz = wz - az * 0.6 - uz * 0.55, n = Math.min(12, Math.ceil(dt / 0.012)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vx += (fx - this.k * (this.x - ex) - this.c * this.vx) * h; this.vz += (fz - this.k * (this.z - ez) - this.c * this.vz) * h;
      this.x += this.vx * h; this.z += this.vz * h;
    }
    const r = Math.hypot(this.x, this.z); if (r > this.max) { const s = this.max / r; this.x *= s; this.z *= s; this.vx *= 0.5; this.vz *= 0.5; }
  }
}

export class Life {
  constructor(fig) {
    this.f = fig; this.rnd = mulberry32(fig.index * 7919 + 17); this.tBlink = 1 + this.rnd() * 4; this.b = 0; this.tGaze = this.rnd() * 2; this.mode = 0; this.sx = this.sy = 0;
    this.ey = this.ep = this.hy = this.hp = 0; this.sm = 0.3; this.jaw = 0; this.bias = 0; this.talk = 0;
    this.hair = new Pendulum(0.24, 0.26, 0.05); this.cloth = new Pendulum(0.50, 0.30, 0.13);
  }

  /** After the pose: `eye` the visitor's place, `near` their distance, `act` what the figure is doing, `focus` what it looks at while it does it, `taste` 0..1 while a taste is on the lips. */
  update(dt, t, { act = 'idle', eye = null, near = 99, greeting = false, focus = null, taste = 0 } = {}) {
    const f = this.f, b = f.bones, hd = b[B.HEAD], rnd = this.rnd, root = f.root.position;
    // ---- what hangs: pendulums from the head and the hips
    hd.updateWorldMatrix(true, false); hd.matrixWorld.decompose(_p, _q, _s); _qi.copy(_q).invert();
    windAt(root.x, root.z, t, _w); const wx = _w[0], wz = _w[1];
    _v.set(0, -1, 0).applyQuaternion(_qi);                      // (gravity in the head's own frame)
    const L = f.u.uLagH.value, C = f.u.uLag.value, side = clamp(_v.x, -0.5, 0.5) * 0.16, back = clamp(_v.z, 0, 0.5) * 0.14;
    this.hair.step(dt, _p.x, _p.z, wx * 0.45, wz * 0.45);
    _v.set(this.hair.x, 0, this.hair.z).applyQuaternion(_qi); L.x = _v.x + side; L.z = Math.max(-0.035, _v.z + back);
    b[B.HIPS].matrixWorld.decompose(_p, _q, _s); _qi.copy(_q).invert();
    this.cloth.step(dt, _p.x, _p.z, wx * 0.8, wz * 0.8);
    _v.set(this.cloth.x, 0, this.cloth.z).applyQuaternion(_qi); C.x = _v.x; C.z = _v.z; C.y = Math.min(1, Math.hypot(wx, wz) * 0.5);
    if (near > 34) return;

    // ---- gaze: small wandering glances; whoever comes near is looked at, eyes first and then the head
    this.tGaze -= dt;
    let yaw = this.sx, pitch = this.sy;
    if (eye && near < 9) {
      _v.copy(eye); hd.worldToLocal(_v); const e = b[FB.EYE_L].position; _v.y -= e.y; _v.z -= e.z;
      const ty = Math.atan2(-_v.x, -_v.z), tp = Math.atan2(_v.y, Math.hypot(_v.x, _v.z));
      if (this.tGaze <= 0) this.mode = Math.abs(ty) < 1.25 && (greeting || rnd() < 0.62) ? 1 : 0;
      if (Math.abs(ty) > 1.45) this.mode = 0;
      if (this.mode || greeting) { yaw = ty; pitch = tp; }
    } else this.mode = 0;
    const own = focus && !greeting; if (own) {                       // (the work in hand, or the one it is shared with, comes first)
      _v.copy(focus); hd.worldToLocal(_v); const e = b[FB.EYE_L].position; _v.y -= e.y; _v.z -= e.z;
      yaw = Math.atan2(-_v.x, -_v.z) + this.sx * 0.12; pitch = Math.atan2(_v.y, Math.hypot(_v.x, _v.z)) + this.sy * 0.12; this.mode = 0;
    }
    if (this.tGaze <= 0) {
      this.tGaze = this.mode ? 1.6 + rnd() * 3 : 0.5 + rnd() * 2.1; this.sx = (rnd() - 0.5) * 0.46; this.sy = (rnd() - 0.55) * 0.22;
      if (!this.b && rnd() < 0.3) this.tBlink = 0;                 // (large glances often come with a blink)
    }
    const turn = act === 'flute' ? 0.12 : own ? 0.3 : 0.62, kH = 1 - Math.exp(-dt * 3.2), kE = 1 - Math.exp(-dt * 26);
    this.hy += (clamp(yaw, -0.85, 0.85) * turn - this.hy) * kH; this.hp += (clamp(pitch, -0.35, 0.35) * turn - this.hp) * kH;
    hd.rotateY(this.hy); hd.rotateX(this.hp);
    this.ey += (clamp(yaw - this.hy, -0.42, 0.42) - this.ey) * kE; this.ep += (clamp(pitch - this.hp, -0.26, 0.2) - this.ep) * kE;
    b[FB.EYE_L].rotation.set(this.ep, this.ey, 0); b[FB.EYE_R].rotation.set(this.ep, this.ey, 0);

    // ---- blinks: down fast, up slower, sometimes twice; the lids follow the eyes up a little, and all the way down (eyes lowered to one's work are soft, never a stare)
    this.tBlink -= dt;
    if (this.tBlink <= 0 && !this.b) { this.b = 1e-4; this.tBlink = rnd() < 0.14 ? 0.3 : 1.7 + rnd() * 4.4; }
    let k = 0;
    if (this.b) { this.b += dt; k = this.b < 0.075 ? this.b / 0.075 : this.b < 0.11 ? 1 : 1 - (this.b - 0.11) / 0.15; if (k <= 0) { k = 0; this.b = 0; } k = k * k * (3 - 2 * k); }
    this.bias += ((act === 'flute' && f.look.divine ? -0.06 : DROOP[act] || 0) - this.bias) * Math.min(1, dt * 2);
    const open = LID_REST - this.bias * 1.1 + this.ep * (this.ep < 0 ? 1.25 : 0.55), lid = open + (LID_SHUT - open) * k;
    if (k > 0) { b[FB.EYE_L].rotation.x -= 0.18 * k; b[FB.EYE_R].rotation.x -= 0.18 * k; }
    b[FB.LID_L].rotation.x = b[FB.LID_R].rotation.x = Math.max(LID_SHUT, lid);

    // ---- the smile (a little warmer for a visitor), a few soft words, a taste: small, slow and never wide
    const want = Math.min(FACE_LIMIT.smile, (SMILE[act] ?? 0.32) + (act === 'flute' && f.look.divine ? 0.34 : 0) + 0.06 * Math.sin(t * 0.31 + f.index) + (this.mode ? 0.08 : 0) + (greeting ? 0.16 : 0));
    this.sm += (want - this.sm) * Math.min(1, dt * 1.1); this.talk += ((greeting ? 1 : 0) - this.talk) * Math.min(1, dt * 3);
    const sm = this.sm * smileGain(f.look), kk = f.headC || 1;
    for (const [i, s] of [[FB.SMILE_L, -1], [FB.SMILE_R, 1]]) { const p = b[i], r = p.userData.rest; p.position.set(r.x + s * FACE_LIMIT.out * sm * kk, r.y + FACE_LIMIT.up * sm * kk, r.z + FACE_LIMIT.back * sm * kk); }
    // words come in phrases with rests between them; the taste is one small parting of the lips
    const phrase = Math.max(0, Math.sin(t * 1.9 + f.index)), say = this.talk * phrase * (0.028 + 0.022 * Math.sin(t * 7.3 + f.index));
    this.jaw += (Math.min(FACE_LIMIT.jaw, say + FACE_LIMIT.taste * taste) - this.jaw) * Math.min(1, dt * 14);
    b[FB.JAW].rotation.x = Math.max(0, this.jaw) * (f.look.jawK ?? 1);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// shader: what hangs is moved about its own root in the rest frame, keeping its length
// ---------------------------------------------------------------------------------------------------------------------
export const lifeUniforms = (child, childY) => ({ uLag: { value: new THREE.Vector4(0, 0, 0, child ? childY(1.5) : 1.5) }, uLagH: { value: new THREE.Vector4(0, 0, 0, 0) } });
export function lifeVertex(src) {
  const a = 'transformed.z += (cos(cPh) * uSway.y + uSway.z) * cSw;', b = 'uniform vec4 uSway;';
  if (!src.includes(a) || !src.includes(b)) throw new Error('vrindavan-life: the figure shader has changed');
  return src.replace(b, `${b}\nuniform vec4 uLag;\nuniform vec4 uLagH;`).replace(a, `transformed.z += cos(cPh) * uSway.y * cSw;
  vec2 cLag = position.y > uLag.w ? uLagH.xz : uLag.xz;
  // a ripple runs down free cloth when the wind is up
  cLag *= 1.0 + 0.35 * uLag.y * sin(position.y * 17.0 + uSway.x * 4.6 + position.x * 9.0);
  transformed.xz += cLag * cSw;
  transformed.y += dot(cLag, cLag) * cSw * 1.4;`);
}
export { TAU };
