// How the animals walk: every hoof and claw is put down at a place in the world and stays there until it is lifted, so
// nothing slides, on a curve or on a slope. Used by ./vrindavan-creature-cattle.js and ./vrindavan-creature-fowl.js.
import { clamp, lerp, sm } from './vrindavan-creature-mesh.js';

/** feet: [{ key, off (phase), x, z (where it stands under the body, body frame, metres at scale 1), lift }] */
export class Feet {
  constructor(feet, { duty = 0.66, stride = 1.1, far = 0.36 } = {}) { this.far = far; this.f = feet.map((q) => ({ ...q, wx: 0, wz: 0, wy: 0, y: 0, sw: false, q: 0, lx: 0, lz: 0, ly: 0, roll: 0, was: q.off })); this.duty = duty; this.stride = stride; this.phase = 0; this.down = 0; this.strain = 0; }

  /** How freely the body may go on: it waits for a leg that is stretched behind it (1 free .. 0.1). */
  get ease() { return 1 - 0.9 * sm(this.far * 0.96, this.far * 1.22, this.strain); }

  /** Puts every foot where it belongs, at once. */
  plant(a) { for (const f of this.f) { this.home(a, f, 0); f.wx = this.hx; f.wz = this.hz; f.wy = a.ground(f.wx, f.wz); f.sw = false; f.y = 0; f.roll = 0; } }

  home(a, f, ahead) { const s = a.scale, c = Math.cos(a.yaw), n = Math.sin(a.yaw), x = f.x * s, z = f.z * s - ahead; this.hx = a.x + x * c + z * n; this.hz = a.z - x * n + z * c; }

  step(a, dt) {
    const s = a.scale, L = this.stride * s, v = Math.max(0, a.v), going = v > 0.06 * s; let swings = 0; this.down = 0; this.strain = 0;
    if (going) this.phase += (v * dt) / L; for (const f of this.f) if (f.sw) swings++;
    const period = L / Math.max(v, 0.32 * s), dur = clamp((1 - this.duty) * period, 0.16, 0.85);
    // (the leg that is stretched furthest goes first)
    let worst = null, most = 0; for (const f of this.f) if (!f.sw) { this.home(a, f, 0); f.o = Math.hypot(this.hx - f.wx, this.hz - f.wz); if (f.o > most) { most = f.o; worst = f; } }
    if (most > 1.3 * s + this.far * s * 3) { this.plant(a); return 0; }        // (it was moved, not walked)
    for (const f of this.f) {
      const p = (((this.phase + f.off) % 1) + 1) % 1; this.home(a, f, 0);
      if (!f.sw) {
        const due = going && p >= this.duty && f.was < this.duty, late = f === worst && f.o > (going ? this.far * 1.04 : this.far * 0.36) * s && swings < (this.f.length > 2 ? 2 : 1);
        // (a walker on four legs keeps two of them down; a leg that has to wait goes as soon as one lands)
        if (due) f.owed = true; const room = this.f.length < 4 || this.duty < 0.55 || swings < 2;
        if ((f.owed && room) || late) { f.owed = false; f.sw = true; f.q = 0; f.lx = f.wx; f.lz = f.wz; f.ly = f.wy; swings++; }
      }
      if (f.sw) {
        f.q = Math.min(1, f.q + dt / dur); const left = (1 - f.q) * dur, e = f.q * f.q * (3 - 2 * f.q);
        this.home(a, f, going ? v * left + v * this.duty * period * 0.5 : 0); const gy = a.ground(this.hx, this.hz);
        f.wx = lerp(f.lx, this.hx, e); f.wz = lerp(f.lz, this.hz, e); f.y = Math.sin(Math.PI * Math.pow(f.q, 0.8)) * f.lift * s * (going ? 1 : 0.6); f.wy = lerp(f.ly, gy, e) + f.y;
        // the toe leaves last, curls under, and reaches out flat again
        f.roll = -Math.sin(Math.PI * Math.min(1, f.q * 1.15)) * 1.0 * (1 - 0.4 * f.q) + 0.18 * sm(0.75, 1, f.q) * (1 - sm(0.94, 1, f.q));
        if (f.q >= 1) { f.sw = false; f.y = 0; f.wy = gy; this.down++; f.roll = 0; }
      } else { const back = going ? sm(this.duty * 0.62, this.duty, p) : 0; f.roll = -0.34 * back * sm(0.06, 0.5, v / s); }
      if (!f.sw) this.strain = Math.max(this.strain, f.o / s); f.was = p;
    }
    return this.down;
  }
}

/**
 * Two bones reaching for a point: hip at (hx, hy, hz), target (tx, ty, tz) in the body's frame. The joint bends towards
 * -z (fwd 1) or +z (fwd -1). Upper bone order 'ZXY': swings, then spreads. Returns the lower bone's own pitch.
 */
export function reach(up, low, hx, hy, hz, tx, ty, tz, L1, L2, fwd, ru, rl) {
  // (a leg at full stretch draws its shoulder or hip along, as the blade slides over the ribs)
  const over = Math.hypot(tx - hx, ty - hy, tz - hz) - (L1 + L2 - 0.004); if (over > 0) { const k = Math.min(over, 0.15) / (over + L1 + L2); hx += (tx - hx) * k; hy += (ty - hy) * k; hz += (tz - hz) * k; } up.position.set(hx, hy, hz);
  const dx = tx - hx, dv = Math.max(0.02, hy - ty), dy = Math.hypot(dv, dx), dz = tz - hz, D = clamp(Math.hypot(dy, dz), Math.abs(L1 - L2) + 0.01, L1 + L2 - 0.0012), a = Math.atan2(-dz, dy);
  const c1 = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1), c2 = clamp((L1 * L1 + L2 * L2 - D * D) / (2 * L1 * L2), -1, 1), u = a + fwd * Math.acos(c1), l = u - fwd * (Math.PI - Math.acos(c2));
  up.rotation.set(u - ru, 0, Math.atan2(dx, dv), 'ZXY'); low.rotation.x = l - u - (rl - ru); return l - rl;
}

/** Blinks: 0 open .. 1 shut, at the animal's own uneven pace. */
export class Blink { constructor(rnd, every = 3.4) { this.rnd = rnd; this.every = every; this.t = rnd() * every; this.q = 0; this.x = 0; } step(dt) { this.t -= dt; if (this.t < 0) { this.q = 1; this.t = this.rnd() < 0.2 ? 0.34 : this.every * (0.5 + this.rnd()); } if (this.q > 0) this.q = Math.max(0, this.q - dt / 0.26); this.x = this.q > 0 ? Math.sin(Math.PI * this.q) ** 0.7 : 0; return this.x; } }
