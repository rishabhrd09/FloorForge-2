// The chai ritual at the tapri ([E] at the counter, avatar mode), as one continuous scene:
//
//   approach  the walker is steered (as if by the player; any move key cancels) to the customer's spot in front of
//             the counter and turned to face it;
//   order     the chai-wallah takes a kulhad off the stack and sets it down within his reach (clink of clay on
//             wood), and puts his other hand on the kettle's bail handle;
//   lift      he lifts the brass kettle off the counter and swings it over the cup;
//   pour      it tips and pours with the chai-wallah's "pull": the stream lengthens as the kettle rises and shortens
//             as it comes back down, the cup filling, a hiss of steam as the hot chai meets the clay;
//   return    he puts the kettle back in its place (clink of brass on wood);
//   serve     he lets go of it, puts his hand behind the cup and pushes it off: it glides, slowing, to the counter's
//             front edge (the counter is deeper than his reach and the customer's put together);
//   take      the customer leans in and takes it in the right hand (fingers round the cup, palm to its side);
//   carry     the hand brings it up to the chest and holds it steady (no arm swing: a hot cup is carried still), and
//             the seat machinery walks the body to the nearest lakeside café chair with its table at the right hand,
//             turns it and sits it down facing the water;
//   seated    every few seconds the cup comes up to the lips, tips and goes back down;
//   put       [E] reaches the cup over to the table and sets it down (a third clink), lets go, and stands up; the cup
//             stays there, steaming less and less as it cools.
// While the chai is made the walker stands still; a move key held for a moment walks away and cancels.
//
// The root only ever moves through the walker or the seat sequence, so nothing jumps. The kettle, the cup and the
// stream are the market's own meshes and materials (chai-kit.js); the steam is the market's steam (two slots: the
// pour, and the cup in hand); the sound is the city's HRTF audio (audio.js triggerChai). The chai-wallah is the
// stall's vendor (life.js): each frame the ritual poses him (res.pose: lean, turn, a target for each hand on the
// cup or the kettle) and life.js bends his arms to it, so the cup and the kettle only ever move in his hands.

import * as THREE from 'three';
import { REST } from '../bungalow-live/avatar.js';
import { applyTrunkLean } from './seat-sequence.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

export const RITUAL_TIMING = Object.freeze({
  order: 1.6, lift: 0.55, pour: 2.8, ret: 0.65, serve: 1.0, take: 0.8, raise: 0.6,
  sipEvery: 7.5, sipUp: 0.75, sipHold: 0.9, sipDown: 0.75,
});
// The chai-wallah's hands: in `order` he reaches the cup on the stack, carries it to the pour spot and lets go, and
// reaches for the kettle over the last `kettleReach` s; in `serve` he lets go of the kettle and gets his hand behind
// the cup in `serveReach` s, then pushes it `push` m, speeding up, and lets it glide on (slowing) to the edge.
export const VENDOR_HANDS = Object.freeze({ cupReach: 0.45, cupCarry: 0.7, kettleReach: 0.7, serveReach: 0.4, push: 0.2 });
const KETTLE_GRIP = new THREE.Vector3(0, 0.232, 0);   // the top of the bail handle, in the kettle's frame
// at the counter the chase camera swings round to the customer's right (the Spot 3 side view), so the chai-wallah
// is not hidden behind him; once, as the order starts, after which the player's camera is the player's again
const COUNTER_CAM_YAW = 0.7, COUNTER_CAM_S = 1.2;
export const CUP_FILL = 0.86;
const CUP_R = 0.037;          // the cup's axis this far from the palm
const GRIP_UP = 0.045;        // the hand holds the cup this far above its base
// radians the cup tips towards the drinker at the top of a sip: a little while it is full, more as it empties
const cupTilt = (fill) => 0.38 + 0.6 * clamp(1 - fill / 0.86, 0, 1);
// the lips in the head bone's frame (MakeHuman hm08 rig: the eyes sit 4 cm above the head joint and 8.4 cm in
// front of it; the mouth 6.7 cm below the eyes, at the front of the face)
const LIPS = new THREE.Vector3(0, -0.027, -0.089);
// the cup's rim nearest the drinker, from the point it is held at, in the cup's own frame (+z towards the drinker)
const RIM_FROM_GRIP = new THREE.Vector3(0, 0.0875 - GRIP_UP, 0.0375);
const CUSTOMER_GAP = 0.36;    // the customer's spot: this far in front of the counter's front edge
const OFFER_R = 2.3;          // [E] is offered within this of the customer's spot
const POUR_TILT = 1.02;       // radians the kettle tips to pour
const STEAM_HOT = 0.34, STEAM_COOL_S = 150;
const PUT_S = 0.9, RELEASE_S = 0.8;
// walking up to the counter and standing at it while the chai is made and handed over
const COUNTER_PHASES = new Set(['approach', 'turn', 'order', 'lift', 'pour', 'return', 'serve', 'take', 'raise']);

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'XYZ');
const _gq = new THREE.Quaternion(), _sh = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3();
const _d = new THREE.Vector3(), _pp = new THREE.Vector3(), _pole = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3();
const _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _rest = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// Hand poses for the cup, in the avatar's frame (x out on the right, +y up, +z back): the fingers' direction, the
// way the palm faces (towards the cup), and where the elbow goes.
const POSE = {
  take: { fingers: new THREE.Vector3(-0.1, -0.45, -1).normalize(), palm: new THREE.Vector3(-1, 0, 0), pole: new THREE.Vector3(0.45, -0.8, 0.25).normalize() },
  hold: { fingers: new THREE.Vector3(-0.15, -0.12, -1).normalize(), palm: new THREE.Vector3(-1, 0, -0.1).normalize(), pole: new THREE.Vector3(0.35, -0.85, 0.4).normalize() },
  // a sip: the hand stays at the cup's side (the cup between it and the mouth, not the hand in front of the face),
  // fingers pointing forward and up, the elbow down and a little out
  sip: { fingers: new THREE.Vector3(-0.2, 0.45, -0.87).normalize(), palm: new THREE.Vector3(-1, 0, 0.15).normalize(), pole: new THREE.Vector3(0.55, -0.82, 0.15).normalize() },
};

// Put the right palm's grip socket at `socket` (world), fingers and palm along the given avatar-space directions,
// by `weight`. Like the armrest reach: the wrist target is corrected from where the socket lands.
export function gripAt(av, socket, fingersLocal, palmLocal, poleLocal, weight) {
  if (!av?.armR || weight <= 0.001) return;
  weight = weight >= 1 ? 1 : weight * weight * (3 - 2 * weight);
  const arm = av.armR;
  const s = av.rig?.scale?.x || 1;
  const lenA = REST.uArmLen * s, lenB = REST.fArmLen * s, maxReach = (lenA + lenB) * 0.985;
  av.group.updateMatrixWorld(true);
  av.group.getWorldQuaternion(_gq);
  _f.copy(fingersLocal).applyQuaternion(_gq);
  _p.copy(palmLocal).applyQuaternion(_gq);
  _pole.copy(poleLocal).applyQuaternion(_gq).normalize();
  arm.shoulder.getWorldPosition(_sh);
  _q0.copy(arm.shoulder.quaternion); _q1.copy(arm.elbow.quaternion); _q2.copy(arm.wrist.quaternion);
  _w.copy(socket).addScaledVector(_f, -0.07 * s).addScaledVector(_p, -0.02 * s);
  const clampReach = () => {
    _d.subVectors(_w, _sh);
    const L = _d.length();
    if (L > maxReach) _w.copy(_sh).addScaledVector(_d, maxReach / L);
  };
  clampReach();
  const solve = (wt) => {
    _d.subVectors(_w, _sh).normalize();
    _pp.copy(_pole).addScaledVector(_d, -_pole.dot(_d));
    if (_pp.lengthSq() > 1e-6) _pp.normalize(); else _pp.copy(_pole);
    av.applyTwoBoneIKWorld(arm.shoulder, arm.elbow, lenA, lenB, _w, _pp, wt);
    if (wt >= 0.999) arm.wrist.rotation.set(0, 0, 0);
    av.aimHand(arm, fingersLocal, palmLocal, wt);
    arm.wrist.updateMatrixWorld(true);
  };
  for (let i = 0; i < 2; i++) {
    solve(1);
    arm.socket.getWorldPosition(_t);
    _w.add(_t.subVectors(socket, _t));
    clampReach();
  }
  if (weight < 0.999) {
    arm.shoulder.quaternion.copy(_q0); arm.elbow.quaternion.copy(_q1); arm.wrist.quaternion.copy(_q2);
    av.group.updateMatrixWorld(true);
  }
  solve(weight);
}

const lerpDir = (a, b, t, out) => out.copy(a).lerp(b, t).normalize();

export class ChaiRitual {
  static HANDS = VENDOR_HANDS;
  // ctrl: the LakeCityController (market, avatar, audio, walker, seats, camera state). Inert without a tapri.
  constructor(ctrl) {
    this.ctrl = ctrl;
    const chai = ctrl.market?.chai;
    this.ok = Boolean(chai?.kettle && chai?.kulhad && chai?.stall);
    this.phase = null;
    this.t = 0;
    this.holding = false;
    this.log = [];
    this._rootPrev = null;
    this.rootStepMax = 0;
    this.cupFill = 0;
    this.cupHeat = 0;
    this.cupOnTable = null;
    this._lean = 0;
    this._sip = null;
    this._sipTimer = 0;
    this._cupPrev = new THREE.Vector3();
    this._cupVel = new THREE.Vector3();
    if (!this.ok) return;
    this.chai = chai;
    const st = chai.stall, f = st.f, kit = chai.kit;
    const top = kit.servePos[2];
    const s2t = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
    // where the customer stands, the cup's spots on the counter, the kettle's rest
    this.customer = s2t(f.pt(0.20, -st.hd - CUSTOMER_GAP, 0));
    this.faceYaw = f.yaw;
    this.cupServe = s2t(kit.servePos);
    this.cupEdge = s2t(f.pt(0.20, -st.hd + 0.035, top - f.oz));
    this.cupStack = s2t([kit.stackPos[0], kit.stackPos[1], kit.stackPos[2] + 0.24]);
    this.kettleRest = s2t(kit.kettleRest.pos);
    this.kettleYaw = kit.kettleRest.yaw;
    // serving: pushed `push` m from the pour spot, speeding up to v0, then gliding to the edge at a steady slowing
    this._pushDir = new THREE.Vector3().subVectors(this.cupEdge, this.cupServe).setY(0);
    this._serveDist = this._pushDir.length();
    this._pushDir.normalize();
    this._v0 = 3 * VENDOR_HANDS.push / (RITUAL_TIMING.serve - VENDOR_HANDS.serveReach);
    this.glideT = 2 * Math.max(0, this._serveDist - VENDOR_HANDS.push) / this._v0;
    this._hands = [{ x: 0, y: 0, z: 0, w: 0 }, { x: 0, y: 0, z: 0, w: 0 }];
    this.counterTop = top;
    const kettle = chai.kettle;
    this.kettle = kettle.mesh;
    this.spoutLocal = kettle.spoutLocal.clone();
    this.cup = chai.kulhad;
    // the poured stream: a tapering tube of chai (the cup's chai material; vertex colour so it shades as chai)
    const g = new THREE.CylinderGeometry(0.0034, 0.0056, 1, 7, 1, true);
    g.translate(0, 0.5, 0);
    const col = new Float32Array(g.attributes.position.count * 3);
    const cc = new THREE.Color(0.40, 0.21, 0.10);
    for (let i = 0; i < col.length; i += 3) { col[i] = cc.r; col[i + 1] = cc.g; col[i + 2] = cc.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stream = new THREE.Mesh(g, this.cup.liquid.material);
    this.stream.name = 'vlc-chai-stream';
    this.stream.visible = false;
    this.stream.frustumCulled = false;
    ctrl.market.group.add(this.stream);
    this._placeKettle(this.kettleRest, 0);
  }

  get active() { return this.phase !== null; }
  // at the counter (or on the way to it) the ritual drives the walker, or holds it still
  get busy() { return COUNTER_PHASES.has(this.phase); }
  get steering() { return this.busy; }
  // seated with the cup in hand at a chair whose table it can go down on
  get holdingSeated() { return this.phase === 'seated' && this.holding && Boolean(this._tableFor(this.ctrl.seated?.seat)); }
  get puttingDown() { return this.phase === 'put' || this.phase === 'release' || Boolean(this._putPending); }

  canOffer(pos) {
    if (!this.ok || this.phase) return false;
    if (this.holding) return false;
    return Math.hypot(pos.x - this.customer.x, pos.z - this.customer.z) < OFFER_R;
  }

  _go(phase) {
    this.phase = phase;
    this.t = 0;
    this.log.push({ phase, at: +(this.ctrl.viewer?.time ?? 0).toFixed(2) });
    if (this.log.length > 64) this.log.shift();
  }

  start() {
    if (!this.ok || this.phase) return false;
    const c = this.ctrl;
    if (!c.avatarMode || c.seated || c._seatSeq || c.ridingActiva || c.boating) return false;
    if (c.avatarFirstPerson) {
      c.avatarFirstPerson = false;
      c.avatarCam = 'ots';
      c.avatar.setFirstPerson(false);
      c.avatar.setVisible(true);
    }
    this.rootStepMax = 0;
    this._rootPrev = null;
    this.log.length = 0;
    this._best = Infinity; this._stuck = 0; this._time = 0;
    this._go('approach');
    c.viewer.keys?.delete?.('KeyE');
    c._setPrompt?.(null);
    c.viewer.onStatus?.('Chai at the tapri · any move key cancels');
    return true;
  }

  // Back to nothing: the cup (unless it was left on a table) and kettle go back where they live.
  reset() {
    if (!this.ok) return;
    this.phase = null;
    this.holding = false;
    this._sip = null;
    this._putPending = null;
    this._lean = 0;
    this._moveHeld = 0;
    this.stream.visible = false;
    this._placeKettle(this.kettleRest, 0);
    const vr = this._vendorRes();
    if (vr) vr.pose = null;
    if (!this.cupOnTable) this.cup.group.visible = false;
    this.chai.steam.setEmitter(this.chai.steamSlots.pour, 0, -999, 0, 0);
    if (!this.cupOnTable) this.chai.steam.setEmitter(this.chai.steamSlots.cup, 0, -999, 0, 0);
  }

  // Walker input: walking up to the counter (as _seatApproachInput does for a bench), then standing at it.
  input(dt, w, input) {
    if (!this.steering) return input;
    const moving = Math.abs(input.forward || 0) > 0.05 || Math.abs(input.strafe || 0) > 0.05 || Math.abs(input.turn || 0) > 0.05 || Boolean(input.jump);
    const out = this._input || (this._input = { forward: 0, strafe: 0, turn: 0, run: false, crouch: false, jump: false });
    out.forward = 0;
    if (this.phase !== 'approach' && this.phase !== 'turn') {
      // at the counter: stand still while the chai is made; a move key held for a moment walks away
      this._moveHeld = moving ? (this._moveHeld || 0) + dt : 0;
      if (this._moveHeld > 0.6) {
        this.reset();
        this.ctrl.viewer.onStatus?.('Chai cancelled');
        return input;
      }
      return out;
    }
    if (moving) {
      this.reset();
      this.ctrl.viewer.onStatus?.('Chai cancelled');
      return input;
    }
    this._time += dt;
    const spd = Math.hypot(w.velocity?.x || 0, w.velocity?.z || 0);
    if (this.phase === 'approach') {
      const tgt = this.customer;
      const dist = Math.hypot(tgt.x - w.position.x, tgt.z - w.position.z);
      if (dist < this._best - 0.01) { this._best = dist; this._stuck = 0; } else this._stuck += dt;
      if (dist < 0.06 || (dist < 0.16 && spd < 0.25) || this._stuck > 1.2 || this._time > 12) {
        this._go('turn');
      } else {
        const want = Math.atan2(-(tgt.x - w.position.x), -(tgt.z - w.position.z));
        w.yaw += clamp(wrap(want - w.yaw), -3.4 * dt, 3.4 * dt);
        const align = Math.cos(wrap(want - w.yaw));
        out.forward = clamp(dist * 2.2, 0.16, 1) * clamp((align - 0.3) / 0.6, 0, 1);
        return out;
      }
    }
    // turn to face the counter, the feet stepping round
    const dYaw = wrap(this.faceYaw - w.yaw);
    w.yaw += clamp(dYaw, -2.4 * dt, 2.4 * dt);
    const bodyOff = Math.abs(wrap(this.faceYaw - (this.ctrl.avatar.visualYaw ?? w.yaw)));
    const stepping = this.ctrl.footPlanter?.feet?.some((ft) => ft.mode !== 'plant');
    if ((Math.abs(dYaw) < 0.03 && bodyOff < 0.1 && !stepping && spd < 0.06 && this.t > 0.25) || this.t > 2.5) {
      if (Math.hypot(this.customer.x - w.position.x, this.customer.z - w.position.z) > 0.45) {
        this.reset();
        this.ctrl.viewer.onStatus?.("Couldn't get to the tapri counter");
      } else {
        this._go('order');
        this._setDown = false;
        this._camFrom = this.ctrl.camYawOff || 0;
        this._moveHeld = 0;
        this.ctrl.viewer.onStatus?.('One chai, please · the chai-wallah pours (hold a move key to walk away)');
        this.cup.setFill(0);
        this.cupFill = 0;
        this.cupOnTable = null;
        this.cup.group.visible = true;
        this.cup.group.position.copy(this.cupStack);
        this.cup.group.quaternion.identity();
      }
    }
    return out;
  }

  // ---- the kettle: at rest, or lifted with its spout tip at `tip`, tipped by `tilt` ----
  _placeKettle(at, tilt, tip = null) {
    _e.set(0, this.kettleYaw, -tilt, 'YXZ');
    this.kettle.quaternion.setFromEuler(_e);
    if (tip) this.kettle.position.copy(tip).sub(_v.copy(this.spoutLocal).applyQuaternion(this.kettle.quaternion));
    else this.kettle.position.copy(at);
    this.kettle.updateMatrixWorld(true);
  }

  _spoutTip(out) { return out.copy(this.spoutLocal).applyQuaternion(this.kettle.quaternion).add(this.kettle.position); }

  // Per frame (after the city's update): the vendor's side of things, the steam and the sound.
  update(dt, time) {
    if (!this.ok) return;
    const c = this.ctrl, steam = this.chai.steam, slots = this.chai.steamSlots;
    dt = clamp(dt, 0, 0.1);
    this.t += dt;
    const T = RITUAL_TIMING;
    // the cup cannot ride a scooter or a boat: leaving the stroll ends the ritual
    if ((this.phase || this.holding) && (c.ridingActiva || c.boating || c.ridingTram || !c.avatarMode)) this.reset();
    // the root never jumps: watch the avatar's root while the ritual runs
    if (this.phase || this.holding) {
      const r = c.avatar?.group?.position;
      if (r) {
        if (this._rootPrev) this.rootStepMax = Math.max(this.rootStepMax, this._rootPrev.distanceTo(r));
        (this._rootPrev ||= new THREE.Vector3()).copy(r);
      }
    } else this._rootPrev = null;
    switch (this.phase) {
      case 'order': {
        if (this.t <= COUNTER_CAM_S + 0.1 && this._camFrom !== undefined && !c.avatarFirstPerson) {
          c.camYawOff = this._camFrom + (COUNTER_CAM_YAW - this._camFrom) * ease(this.t / COUNTER_CAM_S);
        }
        // his hand takes the cup off the stack, carries it over in a little arc and sets it down
        const H = VENDOR_HANDS;
        const k = ease((this.t - H.cupReach) / H.cupCarry);
        _v.lerpVectors(this.cupStack, this.cupServe, k);
        _v.y += Math.sin(Math.PI * k) * 0.08;
        this.cup.group.position.copy(_v);
        if (!this._setDown && this.t >= H.cupReach + H.cupCarry) {
          this._setDown = true;
          this.cup.group.position.copy(this.cupServe);
          c.audio?.triggerChai?.('clink_clay', this.cupServe);
        }
        if (this.t >= T.order) this._go('lift');
        break;
      }
      case 'lift': {
        // up off the counter in an arc, tipping a little, to where its spout is over the cup
        const k = ease(this.t / T.lift);
        this._placeKettle(null, 0.35 * k, this._pourTip(0, _v2));
        _v.copy(this.kettle.position).lerp(this.kettleRest, 1 - k);
        _v.y += Math.sin(Math.PI * k) * 0.1;
        this.kettle.position.copy(_v);
        this.kettle.updateMatrixWorld(true);
        if (this.t >= T.lift) {
          this._go('pour');
          c.audio?.triggerChai?.('sizzle', this.cupServe);
          c.audio?.triggerChai?.('pour', this.cupServe, { duration: T.pour - 0.25 });
        }
        break;
      }
      case 'pour': {
        const u = this.t / T.pour;
        const tilt = 0.35 + (POUR_TILT - 0.35) * smoothstep(0, 0.12, u) * (1 - smoothstep(0.9, 1, u) * 0.75);
        const pull = Math.sin(Math.PI * smoothstep(0.08, 0.92, u));       // the kettle rises and comes back down
        this._placeKettle(null, tilt, this._pourTip(pull, _v2));
        const flowing = u > 0.07 && u < 0.93;
        this.cupFill = CUP_FILL * smoothstep(0.08, 0.92, u);
        this.cup.setFill(this.cupFill);
        this.stream.visible = flowing;
        if (flowing) this._placeStream(time);
        steam.setEmitter(slots.pour, this.cupServe.x, this.cupServe.y + 0.02 + 0.06 * this.cupFill, this.cupServe.z, 0.75 * smoothstep(0.05, 0.3, u));
        if (this.t >= T.pour) { this.stream.visible = false; this._go('return'); }
        break;
      }
      case 'return': {
        const k = ease(this.t / T.ret);
        const tilt = 0.35 * (1 - k);
        const from = this._pourTip(0, _v2);
        this._placeKettle(null, tilt, from);
        _v.copy(this.kettle.position).lerp(this.kettleRest, k);
        _v.y += Math.sin(Math.PI * k) * 0.06;
        this.kettle.position.copy(_v);
        this.kettle.updateMatrixWorld(true);
        if (this.t >= T.ret) {
          this._placeKettle(this.kettleRest, 0);
          c.audio?.triggerChai?.('clink_metal', this.kettleRest);
          this._go('serve');
        }
        this._decayPourSteam(dt);
        break;
      }
      case 'serve': {
        // pushed off by his hand, it glides on to the customer's edge of the counter
        this.cup.group.position.copy(this.cupServe).addScaledVector(this._pushDir, this._serveTravel(this.t));
        this._decayPourSteam(dt);
        if (this.t >= T.serve + this.glideT) {
          this.cup.group.position.copy(this.cupEdge);
          this._go('take');
          this.cupHeat = 1;
        }
        break;
      }
      case 'take':
      case 'raise':
        this._decayPourSteam(dt);
        break;
      case 'carry': {
        this._decayPourSteam(dt);
        // sat down (at the café chair it was carried to, or anywhere): sip, looking out
        if (c.seated) {
          this._go('seated');
          this._sipTimer = 2.2;
          this._lookAtLake();
          c.viewer.onStatus?.(this.holdingSeated
            ? 'Chai by the lake · E put the kulhad down & stand up · C view'
            : 'Chai in hand · E stand up · C view');
        }
        break;
      }
      case 'seated': {
        // stood up some other way: the cup stays in hand
        if (!c.seated) { this._go('carry'); break; }
        this._stepSip(dt);
        break;
      }
      default: break;
    }
    // the cup's steam: follows the cup (trailing it as it moves), thinning as the chai cools
    if (this.cup.group.visible && this.cupFill > 0.05) {
      this.cupHeat = Math.max(0, this.cupHeat - dt / STEAM_COOL_S);
      const strength = STEAM_HOT * Math.pow(this.cupHeat, 0.7) * (this.phase === 'pour' ? 0 : 1);
      const lip = this._cupLip(_v);
      const k = Math.min(1, dt * 8);
      this._cupVel.lerp(_t.subVectors(lip, this._cupPrev).divideScalar(Math.max(dt, 1e-3)), k);
      if (this._cupVel.lengthSq() > 9) this._cupVel.setLength(3);
      this._cupPrev.copy(lip);
      steam.setEmitter(slots.cup, lip.x, lip.y, lip.z, strength);
      steam.setVelocity(slots.cup, this._cupVel.x, this._cupVel.y, this._cupVel.z);
    } else {
      steam.setEmitter(slots.cup, 0, -999, 0, 0);
    }
    this._poseVendor();
  }

  // How far the cup has gone from the pour spot towards the edge, `t` s into serving: still while his hand gets
  // behind it, pushed (speeding up) to v0, then gliding with a steady slowing that stops it at the edge.
  _serveTravel(t) {
    const H = VENDOR_HANDS, r = H.serveReach, p = RITUAL_TIMING.serve - r;
    if (t <= r) return 0;
    if (t <= r + p) return H.push * ((t - r) / p) ** 3;
    const tau = Math.min(t - r - p, this.glideT);
    return Math.min(this._serveDist, H.push + this._v0 * tau - 0.5 * (this._v0 / Math.max(this.glideT, 1e-3)) * tau * tau);
  }

  // The stall's vendor (life.js), who makes the chai.
  _vendorRes() {
    if (this._vendor) return this._vendor;
    const vp = this.chai?.kit?.vendorPos, residents = this.ctrl.life?.residents;
    if (!vp || !residents) return null;
    this._vendor = residents.find((r) => r.role === 'vendor' && Math.hypot(r.fixedX - vp[0], r.fixedY - vp[1]) < 0.3) || null;
    return this._vendor;
  }

  // His pose for this frame: leaning in over the counter, a hand on the cup (its side towards him, or behind it
  // when pushing) and a hand on the kettle's handle, each eased in and out; none when the ritual is not at the counter.
  _poseVendor() {
    const vr = this._vendorRes();
    if (!vr) return;
    const T = RITUAL_TIMING, H = VENDOR_HANDS, t = this.t;
    const [left, right] = this._hands;
    let pose = null;
    switch (this.phase) {
      case 'order': {
        left.w = smoothstep(0, H.cupReach, t) * (1 - smoothstep(H.cupReach + H.cupCarry, T.order, t));
        this._cupGrip(left, vr, false);
        right.w = smoothstep(T.order - H.kettleReach, T.order, t);
        this._kettleGrip(right);
        pose = { w: smoothstep(0, 0.35, t), lean: 0.3, turn: 0.12 * (1 - smoothstep(T.order - H.kettleReach, T.order, t)), headDown: 0.35, hands: [left, right] };
        break;
      }
      case 'lift':
      case 'pour':
      case 'return':
        right.w = 1;
        this._kettleGrip(right);
        pose = { w: 1, lean: 0.3, turn: 0, headDown: 0.3, hands: [null, right] };
        break;
      case 'serve': {
        const pushEnd = T.serve;
        right.w = 1 - smoothstep(0, H.serveReach, t);
        this._kettleGrip(right);
        left.w = smoothstep(0, H.serveReach, t) * (1 - smoothstep(pushEnd, pushEnd + 0.45, t));
        this._cupGrip(left, vr, true, Math.min(t, pushEnd));
        const reach = smoothstep(H.serveReach, pushEnd, t) * (1 - smoothstep(pushEnd, pushEnd + 0.6, t));
        pose = { w: 1, lean: 0.3 + 0.16 * reach, turn: 0.06, headDown: 0.35, hands: [left, right] };
        break;
      }
      default:
        break;
    }
    vr.pose = pose;
  }

  // His hand on the cup: on its side towards him, or (pushing) behind it on the push line where it was `at` s into
  // serving, so the hand stops where the push ends while the cup glides on.
  _cupGrip(out, vr, behind, at = 0) {
    if (behind) {
      _t.copy(this.cupServe).addScaledVector(this._pushDir, this._serveTravel(at));
      out.x = _t.x - this._pushDir.x * 0.058; out.y = _t.y + 0.04; out.z = _t.z - this._pushDir.z * 0.058;
      return;
    }
    const cp = this.cup.group.position;
    const dx = (vr.wx ?? cp.x) - cp.x, dz = (vr.wz ?? cp.z) - cp.z, d = Math.hypot(dx, dz) || 1;
    out.x = cp.x + (dx / d) * 0.055; out.y = cp.y + 0.045; out.z = cp.z + (dz / d) * 0.055;
  }

  _kettleGrip(out) {
    _t.copy(KETTLE_GRIP).applyQuaternion(this.kettle.quaternion).add(this.kettle.position);
    out.x = _t.x; out.y = _t.y; out.z = _t.z;
  }

  _decayPourSteam(dt) {
    const slots = this.chai.steamSlots, steam = this.chai.steam;
    const s = steam.strength(slots.pour);
    if (s > 0) steam.setEmitter(slots.pour, this.cupServe.x, this.cupServe.y + 0.07, this.cupServe.z, Math.max(0, s - dt * 0.35));
  }

  // where the spout tip is while pouring: above the cup, `pull` (0..1) of the way up the long pour
  _pourTip(pull, out) {
    out.copy(this.cupServe);
    out.y += 0.17 + pull * 0.24;
    // a little back towards the kettle's side so the stream lands in the cup's middle
    _t.set(Math.cos(this.kettleYaw), 0, -Math.sin(this.kettleYaw));
    return out.addScaledVector(_t, -0.035 - pull * 0.02);
  }

  _placeStream(time) {
    const tip = this._spoutTip(_v);
    const surf = _v2.copy(this.cupServe);
    surf.y += 0.014 + 0.06 * this.cupFill;
    const d = _t.subVectors(surf, tip);
    const len = d.length();
    this.stream.position.copy(tip);
    this.stream.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / Math.max(len, 1e-4)).negate());
    // the tube is built up its +y from the spout; point that down the stream
    this.stream.quaternion.multiply(_q.setFromAxisAngle(_w.set(1, 0, 0), Math.PI));
    const wob = 1 + 0.12 * Math.sin(time * 37) + 0.06 * Math.sin(time * 71 + 1.3);
    this.stream.scale.set(wob, len, wob);
    this.stream.updateMatrixWorld(true);
  }

  // the lip of the cup, world (where its steam leaves)
  _cupLip(out) {
    out.set(0, 0.014 + 0.06 * this.cupFill, 0).applyQuaternion(this.cup.group.quaternion).add(this.cup.group.position);
    return out;
  }

  // Where the cup goes down on the table at this seat's right elbow (the hand that holds it), or null: on the
  // table top 0.28 m in from its edge nearest the chair, a touch forward.
  _tableFor(seat) {
    const T = seat?.table, sp = seat?.position || seat?.pos;
    if (!T || !sp) return null;
    const yaw = seat.yaw || 0;
    const dx = T.x - sp.x, dz = T.z - sp.z, dist = Math.hypot(dx, dz);
    if (dist < 0.3 || dx * Math.cos(yaw) - dz * Math.sin(yaw) < 0.5 * dist) return null;
    return new THREE.Vector3(T.x - (dx / dist) * 0.28 - Math.sin(yaw) * 0.04, T.y, T.z - (dz / dist) * 0.28 - Math.cos(yaw) * 0.04);
  }

  // [E] seated with the cup: reach it over to the table, set it down, let go, then stand up. A sip under way is
  // brought straight back down first (from where the cup is, not from the top of the sip).
  putDownThenStand() {
    const c = this.ctrl;
    c.viewer.keys?.delete?.('KeyE');
    if (this._putPending || this.phase === 'put' || this.phase === 'release') return true;
    const spot = this.holding ? this._tableFor(c.seated?.seat) : null;
    if (!spot) {
      if (this.holding) this._go('carry');
      return c.standUpFromSeat();
    }
    const q = this._sip;
    if (q) {
      const T = RITUAL_TIMING, a = this._sipAmount();
      // the point on the way down with the cup where it is now (ease is monotonic: bisect)
      let lo = 0, hi = 1;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (1 - ease(m) > a) lo = m; else hi = m; }
      q.t = Math.max(q.t, T.sipUp + T.sipHold + T.sipDown * lo);
      q.slurped = true;
      this._putPending = spot;
      return true;
    }
    this._putTo = spot;
    this._go('put');
    return true;
  }

  _lookAtLake() {
    const c = this.ctrl;
    if (!c.seated) return;
    // the lakeside chairs face the water: settle the camera a little lower behind the shoulder
    c.camYawOff = 0;
    c.camPitch = 0.14;
  }

  _stepSip(dt) {
    const T = RITUAL_TIMING;
    if (!this._sip) {
      this._sipTimer -= dt;
      if (this._sipTimer <= 0 && this.cupFill > 0.08) this._sip = { t: 0, slurped: false, fill0: this.cupFill };
      return;
    }
    const q = this._sip;
    q.t += dt;
    if (!q.slurped && q.t > T.sipUp + 0.15) {
      q.slurped = true;
      this.cupFill = Math.max(0, this.cupFill - 0.11);
      this.cup.setFill(this.cupFill);
      this.ctrl.audio?.triggerChai?.('sip', this.cup.group.position);
    }
    if (q.t >= T.sipUp + T.sipHold + T.sipDown) {
      this._sip = null;
      this._sipTimer = T.sipEvery * (0.85 + 0.3 * Math.random());
      if (this._putPending) {
        this._putTo = this._putPending;
        this._putPending = null;
        this._go('put');
      }
    }
  }

  // 0..1: how far up to the lips the cup is
  _sipAmount() {
    const q = this._sip;
    if (!q) return 0;
    const T = RITUAL_TIMING;
    if (q.t < T.sipUp) return ease(q.t / T.sipUp);
    if (q.t < T.sipUp + T.sipHold) return 1;
    return 1 - ease((q.t - T.sipUp - T.sipHold) / T.sipDown);
  }

  // Before the feet are planted (walking branch): lean in over the counter to take the cup.
  preFeet(av) {
    if (!this.ok || !av) return;
    let lean = 0;
    if (this.phase === 'take') lean = 0.2 * Math.sin(Math.PI * 0.5 * smoothstep(0, 0.7, this.t / RITUAL_TIMING.take));
    else if (this.phase === 'raise') lean = 0.2 * (1 - ease(this.t / RITUAL_TIMING.raise));
    this._lean = lean;
    if (lean > 1e-3) applyTrunkLean(av, lean);
  }

  // After the feet (and the seat sequence's own arm work): the right hand and the cup in it.
  postFeet(av, dt) {
    if (!this.ok || !av?.armR) return;
    const T = RITUAL_TIMING;
    dt = clamp(dt, 0, 0.05);
    av.group.updateMatrixWorld(true);
    av.group.getWorldQuaternion(_gq);
    const s = av.rig?.scale?.x || 1;
    if (this.phase === 'take') {
      // reach for the cup where it stands, the socket at its side half-way up: the arm takes over the hand where
      // the pose has it, then the hand travels to the cup (a straight reach, not a blend of two arm poses)
      const k = this.t / T.take;
      const sock = this._sock ||= new THREE.Vector3();
      av.armR.socket.getWorldPosition(_rest);
      _p.copy(POSE.take.palm).applyQuaternion(_gq);
      sock.copy(this.cup.group.position); sock.y += 0.042;
      sock.addScaledVector(_p, -CUP_R);
      sock.lerp(_rest, 1 - ease(smoothstep(0.05, 0.9, k)));
      gripAt(av, sock, POSE.take.fingers, POSE.take.palm, POSE.take.pole, smoothstep(0, 0.3, k));
      av.setGrip(-0.05, 0.15 + 0.55 * smoothstep(0.7, 1, this.t / T.take));
      if (this.t >= T.take) {
        this.holding = true;
        this.ctrl.audio?.triggerChai?.('clink_clay', this.cup.group.position, { gain: 0.5 });
        this._raiseFrom = this.cup.group.position.clone();
        this._go('raise');
      }
      return;
    }
    if (this.phase === 'release') {
      // let go: the fingers open, then the hand travels back to where the seated pose rests it, the cup standing
      // on the table; the arm hands back to the pose once the hand is there
      const k = clamp(this.t / RELEASE_S, 0, 1);
      av.armR.socket.getWorldPosition(_rest);
      _p.copy(POSE.take.palm).applyQuaternion(_gq);
      _v.copy(this._putTo); _v.y += 0.042; _v.addScaledVector(_p, -(CUP_R + 0.012 * smoothstep(0, 0.25, k)));
      _v.lerp(_rest, ease(smoothstep(0.15, 0.85, k)));
      gripAt(av, _v, POSE.take.fingers, POSE.take.palm, POSE.take.pole, 1 - smoothstep(0.7, 1, k));
      av.setGrip(-0.05, 0.72 * (1 - smoothstep(0, 0.3, k)) + 0.05);
      if (this.t >= RELEASE_S) {
        this.phase = null;
        this.log.push({ phase: 'stand', at: +(this.ctrl.viewer?.time ?? 0).toFixed(2) });
        this.ctrl.standUpFromSeat();
      }
      return;
    }
    if (!this.holding) return;
    // where the hand holds it: in front of the right side of the chest, or at the lips
    const sock = this._sock ||= new THREE.Vector3();
    av.armR.shoulder.getWorldPosition(_sh);
    sock.set(-0.03 * s, -0.40 * s, -0.27 * s).applyQuaternion(_gq).add(_sh);         // the hold
    // sitting, the hold comes up and in a little (eased in and out with the sitting down and standing up)
    const sitting = Boolean(this.ctrl.seated) || this.ctrl._seatSeq?.phase === 'lower';
    this._seatW = (this._seatW || 0) + ((sitting ? 1 : 0) - (this._seatW || 0)) * (1 - Math.exp(-dt * 3.5));
    if (this._seatW > 1e-3) sock.add(_t.set(-0.02 * s, 0.06 * s, -0.04 * s).multiplyScalar(this._seatW).applyQuaternion(_gq));
    const sip = this._sipAmount();
    if (sip > 0) {
      // at the top of the sip the cup's near rim rests on the lower lip, tipped towards the mouth
      av.head.localToWorld(_t.copy(LIPS));
      _q.copy(_gq).multiply(_q0.setFromAxisAngle(_d.set(1, 0, 0), cupTilt(this._sip?.fill0 ?? this.cupFill)));
      _t.sub(_d.copy(RIM_FROM_GRIP).applyQuaternion(_q));
      _t.addScaledVector(_p.copy(POSE.sip.palm).applyQuaternion(_gq), -CUP_R);
      sock.lerp(_t, sip);
    }
    let fingers = POSE.hold.fingers, palm = POSE.hold.palm, pole = POSE.hold.pole;
    if (sip > 0) {
      fingers = lerpDir(POSE.hold.fingers, POSE.sip.fingers, sip, this._fl ||= new THREE.Vector3());
      palm = lerpDir(POSE.hold.palm, POSE.sip.palm, sip, this._pl ||= new THREE.Vector3());
      pole = lerpDir(POSE.hold.pole, POSE.sip.pole, sip, this._ol ||= new THREE.Vector3());
    }
    let weight = 1;
    if (this.phase === 'raise') {
      // from the counter up to the chest
      const k = ease(this.t / T.raise);
      _p.copy(POSE.take.palm).applyQuaternion(_gq);
      _v.copy(this._raiseFrom); _v.y += 0.042; _v.addScaledVector(_p, -CUP_R);
      sock.lerp(_v, 1 - k);
      fingers = lerpDir(POSE.take.fingers, POSE.hold.fingers, k, this._fl ||= new THREE.Vector3());
      palm = lerpDir(POSE.take.palm, POSE.hold.palm, k, this._pl ||= new THREE.Vector3());
      pole = lerpDir(POSE.take.pole, POSE.hold.pole, k, this._ol ||= new THREE.Vector3());
      if (this.t >= T.raise) this._toChair();
    } else if (this.phase === 'put') {
      // over to the table, in a little arc, the hand turning to hold the cup from its side
      const k = ease(this.t / PUT_S);
      _p.copy(POSE.take.palm).applyQuaternion(_gq);
      _v.copy(this._putTo); _v.y += 0.042; _v.addScaledVector(_p, -CUP_R);
      sock.lerp(_v, k);
      sock.y += Math.sin(Math.PI * k) * 0.035;
      fingers = lerpDir(POSE.hold.fingers, POSE.take.fingers, k, this._fl ||= new THREE.Vector3());
      palm = lerpDir(POSE.hold.palm, POSE.take.palm, k, this._pl ||= new THREE.Vector3());
      pole = lerpDir(POSE.hold.pole, POSE.take.pole, k, this._ol ||= new THREE.Vector3());
    }
    gripAt(av, sock, fingers, palm, pole, weight);
    av.setGrip(-0.05, 0.72);
    // the cup in the hand: its axis a cup's radius off the palm, gripped below its rim; tipped to the lips to sip
    av.armR.socket.getWorldPosition(_v);
    _p.copy(palm).applyQuaternion(_gq);
    _v.addScaledVector(_p, CUP_R);
    _q.copy(_gq).multiply(_q0.setFromAxisAngle(_t.set(1, 0, 0), cupTilt(this._sip?.fill0 ?? this.cupFill) * sip));
    this.cup.group.quaternion.copy(_q);
    _v.sub(_t.set(0, GRIP_UP, 0).applyQuaternion(_q));
    this.cup.group.position.copy(_v);
    // in a first-person view the body is hidden: so is the cup in its hand (no cup floating before the lens)
    this.cup.group.visible = av.group.visible !== false;
    if (this.phase === 'put' && this.t >= PUT_S) {
      // down on the table: exactly on its spot, standing upright
      this.cup.group.position.copy(this._putTo);
      this.cup.group.visible = true;
      this.holding = false;
      this.cupOnTable = this._putTo.clone();
      this.ctrl.audio?.triggerChai?.('clink_clay', this._putTo);
      this._go('release');
      this.ctrl.viewer.onStatus?.('The kulhad is on the table · standing up');
    }
    this.cup.group.updateMatrixWorld(true);
  }

  // The lakeside café chairs the cup can be carried to (walked up to and sat on, its table at the right hand),
  // nearest first.
  chairsFrom(from) {
    const d = (st) => Math.hypot(st.position.x - from.x, st.position.z - from.z);
    return (this.ctrl.market?.marketSeats || [])
      .filter((st) => st.sequence && this._tableFor(st) && d(st) < 16 && !this.ctrl.residentOnSeat?.(st))
      .sort((a, b) => d(a) - d(b));
  }

  // The cup is in hand: walk it to the nearest lakeside café chair that can be reached.
  _toChair() {
    const c = this.ctrl;
    this._go('carry');
    for (const st of this.chairsFrom(c.viewer.walker.position)) {
      if (c.seats?.isOccupied?.(st)) continue;
      if (c._beginSeatApproach?.(st)) {
        c.viewer.onStatus?.('Carrying the chai to a table by the lake · any move key stops');
        return true;
      }
    }
    c.viewer.onStatus?.('Chai in hand · sit anywhere [E]');
    return false;
  }

  telemetry() {
    return {
      phase: this.phase, holding: this.holding, fill: +this.cupFill.toFixed(3), heat: +this.cupHeat.toFixed(3),
      rootStepMaxM: +this.rootStepMax.toFixed(4), log: this.log.slice(), cupOnTable: Boolean(this.cupOnTable),
      lean: +this._lean.toFixed(3),
    };
  }

  dispose() {
    if (!this.ok) return;
    this.stream.parent?.remove(this.stream);
    this.stream.geometry.dispose();
  }
}
