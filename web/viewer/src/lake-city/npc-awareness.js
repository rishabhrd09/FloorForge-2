// NPC awareness (P1, Spot 3): what the city's residents do when Nathan comes near.
//
//  - Look: inside about 4 m, a resident who can see him (within ±110° of where its body faces) turns its head
//    towards him, up to 63° off the torso, easing in and out. Interest fades a few seconds after he stops moving and
//    comes back when he moves again, so a glance never becomes a stare.
//  - Yield: a walker with Nathan (or the Activa) ahead on its line steps aside, up to 0.8 m and away from him, and
//    slows while it passes. The sidestep moves no faster than 0.9 m/s, so nothing pops.
//
// The same state and functions drive the instanced low-poly residents (life.js) and any sculpted NPC built later.
// Plan coordinates throughout (x east, y north). A body's yaw is the scene yaw: it faces plan (−sin yaw, cos yaw).

export const LOOK = {
  near: 3.4,          // m: full attention inside this
  far: 4.4,           // m: none beyond this
  fov: 1.92,          // rad: only when he is within ±110° of where the body faces
  max: 1.1,           // rad: the head turns at most 63° off the torso
  rate: 3.0,          // 1/s: how quickly the look blends in and out
  hold: 4.5,          // s: full interest in a player who has stopped moving, before it fades
  still: 0.25,        // m/s: below this the player counts as standing still
};

export const YIELD = {
  radius: 2.6,        // m: the player inside this (and not behind) makes a walker step aside
  near: 1.0,          // m: fully aside by this distance
  max: 0.8,           // m: the furthest a walker steps off its line
  speed: 0.9,         // m/s: the most the sidestep moves per second
  ease: 2.2,          // 1/s
};

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function awarenessState() {
  return {
    lookW: 0, lookYaw: 0, interest: 1, still: 0,   // look
    turn: 0, turnMax: 0,                           // how far the head points closer to the player than the torso (rad)
    side: 0, off: 0, offVel: 0, slow: 1,           // yield
    yieldMax: 0,
    aim: null,                                     // where the eyes should be: the player's face while there is interest, else null
  };
}

// The head's yaw off the torso for a body at plan (x, y) facing `yaw`, blending its idle head motion `idle` into a
// look at the player. `player` is { x, y, speed } in plan coordinates, or null.
export function lookAtPlayer(st, x, y, yaw, idle, player, dt) {
  let want = 0, targetW = 0, rel = 0, dist = Infinity;
  if (player) {
    const dx = player.x - x, dy = player.y - y;
    dist = Math.hypot(dx, dy);
    if (dist > 0.3 && dist < LOOK.far) {
      rel = wrap(Math.atan2(-dx, dy) - yaw);
      if (Math.abs(rel) < LOOK.fov) {
        targetW = 1 - smoothstep(LOOK.near, LOOK.far, dist);
        want = clamp(rel, -LOOK.max, LOOK.max);
      }
      // interest: full while he moves, fading a few seconds after he stops
      st.still = (player.speed ?? 0) > LOOK.still ? 0 : st.still + dt;
      const wantI = st.still < LOOK.hold ? 1 : 0.12;
      st.interest += (wantI - st.interest) * (1 - Math.exp(-(wantI > st.interest ? 4 : 0.6) * dt));
      targetW *= st.interest;
    } else {
      st.still = 0;
      st.interest += (1 - st.interest) * (1 - Math.exp(-1.5 * dt));
    }
  }
  const a = 1 - Math.exp(-LOOK.rate * dt);
  st.lookW += (targetW - st.lookW) * a;
  if (targetW > 0.01) st.lookYaw += (want - st.lookYaw) * a;     // hold the last look while it fades out
  const head = idle * (1 - st.lookW) + st.lookYaw * st.lookW;
  st.aim = targetW > 0.22 ? want : null;                         // (the eyes go there at once; the head follows)
  st.turn = dist <= 4.0 ? Math.abs(rel) - Math.abs(wrap(rel - head)) : 0;
  if (dist <= 4.0) st.turnMax = Math.max(st.turnMax, st.turn);
  return head;
}

// The sidestep (m, + to the walker's right) for a walker whose line passes plan (x, y) heading along the unit
// (tx, ty). `canStand(x, y)` says whether a spot is free (land, no obstacle, on the deck). Also sets st.slow, the
// fraction of its pace the walker keeps.
export function yieldToPlayer(st, x, y, tx, ty, player, dt, canStand) {
  let want = 0, slow = 1;
  if (player) {
    const dx = player.x - x, dy = player.y - y, d = Math.hypot(dx, dy);
    const along = dx * tx + dy * ty, across = dx * ty - dy * tx;   // ahead (+), to the right (+)
    if (d < YIELD.radius && along > -0.4) {
      const w = 1 - smoothstep(YIELD.near, YIELD.radius, d);
      // step away from him: pick a side once, and change it only if he moves clearly onto that side
      if (!st.side) st.side = across > 0 ? -1 : 1;
      else if (Math.abs(across) > 0.25 && Math.sign(across) === st.side) st.side = -st.side;
      const free = (s) => canStand(x + ty * s * YIELD.max * w, y - tx * s * YIELD.max * w);
      let side = st.side;
      if (!free(side)) { if (free(-side)) side = st.side = -side; else side = 0; }
      want = side * YIELD.max * w;
      const ahead = along > 0 ? 1 - smoothstep(0.6, 1.8, d) : 0;
      slow = side ? 1 - 0.45 * ahead : 1 - ahead;                  // no room either side: wait for him
    } else if (d >= YIELD.radius + 1) {
      st.side = 0;
    }
  }
  const cap = YIELD.speed * dt;
  const step = clamp((want - st.off) * (1 - Math.exp(-YIELD.ease * dt)), -cap, cap);
  st.offVel = dt > 0 ? step / dt : 0;
  st.off += step;
  st.slow += (slow - st.slow) * (1 - Math.exp(-3 * dt));
  st.yieldMax = Math.max(st.yieldMax, Math.abs(st.off));
  return st.off;
}

// A summary over residents that carry awareness state (`aw`) and their last plan position (`px`, `py`).
export function awarenessStats(residents, player) {
  let near = 0, looking = 0, turnMax = 0, yieldMax = 0, closest = Infinity;
  for (const r of residents) {
    const st = r.aw;
    if (!st) continue;
    yieldMax = Math.max(yieldMax, st.yieldMax);
    turnMax = Math.max(turnMax, st.turnMax);
    if (!player || r.px === undefined) continue;
    const d = Math.hypot(player.x - r.px, player.y - r.py);
    closest = Math.min(closest, d);
    if (d > 4) continue;
    near++;
    if (st.lookW > 0.5) looking++;
  }
  return {
    near,
    looking,
    headTurnMaxDeg: +(turnMax * 180 / Math.PI).toFixed(1),
    yieldMaxM: +yieldMax.toFixed(3),
    closestM: Number.isFinite(closest) ? +closest.toFixed(2) : null,
  };
}

export function resetAwarenessStats(residents) {
  for (const r of residents) if (r.aw) { r.aw.turnMax = 0; r.aw.yieldMax = 0; }
}
