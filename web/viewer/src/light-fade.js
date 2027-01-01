// A few real lights stand in for hundreds of lamps: the pool gives each real light (a slot) to one lamp at a time.
// Handing a lit slot straight to another lamp makes one pool of light vanish and another appear between two frames.
// Here a slot first fades its old lamp out where it stands, then takes the new one and fades it in. The fades run on
// elapsed time, so they last the same at 30, 60 or 120 frames a second. The number of lights never changes, so no
// shader is ever recompiled.
//
// A lamp ("source") is any object; its identity is source.key when it has one (interior lamps re-use a few source
// objects for many lamps), else the object itself. `write(light, source)` copies the lamp's place, colour and reach to
// the light and returns its full strength; it runs every step for the lamps that are on, so a lamp that moves (a
// scooter's headlight, a hand lantern) is followed smoothly.
import { clamp } from './util.js';

const idOf = (s) => s.key || s;
const ease = (k) => k * k * (3 - 2 * k);

export class LampSlots {
  constructor(lights, write, { fadeIn = 0.7, fadeOut = 0.5, follow = 8 } = {}) {
    this.write = write;
    this.fadeIn = fadeIn; this.fadeOut = fadeOut; this.follow = follow;
    this.slots = lights.map((light) => ({ light, src: null, id: null, on: false, k: 0, level: 0 }));
    this.waiting = [];
  }

  get size() { return this.slots.length; }

  /** True while this lamp holds a slot and is meant to stay on: rankings favour it a little (hysteresis). */
  holds(source) {
    const id = idOf(source);
    for (const s of this.slots) if (s.on && s.id === id) return true;
    return false;
  }

  /** The lamps that should be lit now, best first (only the first `size` count). `snap`: at once, for a camera cut. */
  want(list, n, snap = false) {
    const slots = this.slots;
    n = Math.min(n, slots.length, list.length);
    this.waiting.length = 0;
    for (const s of slots) s.on = false;
    for (let i = 0; i < n; i++) {
      const src = list[i], id = idOf(src);
      let slot = null;
      for (const s of slots) if (s.id === id) { slot = s; break; }
      if (slot) { slot.src = src; slot.on = true; } else this.waiting.push(src);
    }
    if (snap) for (const s of slots) if (!s.on) this._release(s);
    this._fill();
    if (snap) for (const s of slots) if (s.on) { s.k = 1; s.level = this.write(s.light, s.src) || 0; s.light.intensity = s.level; }
  }

  /** Every lamp out at once. */
  clear() {
    this.waiting.length = 0;
    for (const s of this.slots) this._release(s);
  }

  /** Put back exactly what save() returned (a room probe borrows the lights in between). Not for keyed sources. */
  save() { return { slots: this.slots.map((s) => ({ ...s })), waiting: this.waiting.slice() }; }
  restore(saved) {
    this.slots.forEach((s, i) => {
      Object.assign(s, saved.slots[i]);
      if (s.src) this.write(s.light, s.src);
      s.light.intensity = s.level * ease(s.k);
    });
    this.waiting = saved.waiting;
  }

  _release(s) { s.src = null; s.id = null; s.on = false; s.k = 0; s.level = 0; s.light.intensity = 0; }

  _fill() {
    if (!this.waiting.length) return;
    for (const s of this.slots) {
      if (s.on || s.k > 0) continue;
      const src = this.waiting.shift();
      s.src = src; s.id = idOf(src); s.on = true; s.k = 0;
      s.level = this.write(s.light, src) || 0;
      s.light.intensity = 0;
      if (!this.waiting.length) return;
    }
  }

  /** Advance the fades by dt seconds and write the lights. Returns true while anything is still changing. */
  step(dt) {
    dt = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.1);
    const near = 1 - Math.exp(-this.follow * dt);
    let busy = false;
    for (const s of this.slots) {
      if (!s.src) continue;
      let spare = 0;
      // an interior lamp source that has moved on to another lamp no longer describes this slot: keep what was written
      const live = s.on && idOf(s.src) === s.id;
      if (live) {
        const full = this.write(s.light, s.src) || 0;
        s.level = Math.abs(full - s.level) < 1e-3 * Math.max(1, full) ? full : s.level + (full - s.level) * near;
        if (s.level !== full) busy = true;
        if (s.k < 1) { s.k = Math.min(1, s.k + dt / this.fadeIn); busy = true; }
      } else if (s.k > 0) {
        s.k -= dt / this.fadeOut; busy = true;
        if (s.k <= 0) { spare = -s.k * this.fadeOut; s.k = 0; }   // the rest of this step belongs to the next lamp
      }
      if (s.k === 0 && !live) {
        this._release(s);
        this._fill();
        if (s.on) { s.k = Math.min(1, spare / this.fadeIn); busy = true; }
      }
      s.light.intensity = s.level * ease(s.k);
    }
    return busy;
  }
}

/** Keeps the `n` best (score, item) pairs of a stream in two reused arrays, best first. No allocation. */
export class TopN {
  constructor(n) { this.n = n; this.items = []; this.scores = new Float64Array(n); this.count = 0; }
  reset() { this.count = 0; }
  offer(item, score) {
    const s = this.scores, a = this.items, n = this.n;
    let j = this.count;
    if (j === n) { if (!(score > s[n - 1])) return; j--; } else this.count++;
    while (j > 0 && s[j - 1] < score) { s[j] = s[j - 1]; a[j] = a[j - 1]; j--; }
    s[j] = score; a[j] = item;
  }
}
