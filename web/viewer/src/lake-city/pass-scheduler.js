// Heavy off-screen pass scheduler for Bungalow Lake City.
//
// The cascaded shadow maps, the primary sun shadow map and the planar lake/pond reflections each re-render a large
// part of the scene. Left on independent cadences (every 3rd or 4th frame while moving) they line up every few frames
// and stack into one spike frame (measured: ~480 -> 1,037 draws). This scheduler hands out a per-frame budget so
// that, normally, at most one heavy pass runs per frame. A pass that is refused simply retries the next frame.
//
// - `cost` lets a light pass (e.g. the 22 m near cascade alone) share a frame with another light pass.
// - `force` is for correctness-critical refreshes (sun moved, capture sync, explicit invalidation): always granted.
// - A pass that has waited `maxDefer` frames is granted anyway, so nothing can starve.
export class PassScheduler {
  constructor({ budget = 1, maxDefer = 3 } = {}) {
    this.budget = budget;
    this.maxDefer = maxDefer;
    this.frame = -1;
    this.used = 0;
    this.grantsThisFrame = 0;
    this.passes = {};
    this.framesSeen = 0;
    this.framesOverBudget = 0;
    this.maxGrantsPerFrame = 0;
  }

  beginFrame(frame) {
    if (frame === this.frame) return;
    this.frame = frame;
    this.used = 0;
    this.grantsThisFrame = 0;
    this.framesSeen++;
  }

  request(id, { cost = 1, force = false } = {}) {
    const st = (this.passes[id] ||= { granted: 0, deferred: 0, forced: 0, waitingSince: -1, lastRequest: -100 });
    // A pass that stopped asking (camera came to rest) starts a fresh wait the next time it asks.
    if (st.lastRequest < this.frame - 1) st.waitingSince = -1;
    st.lastRequest = this.frame;
    const starving = st.waitingSince >= 0 && this.frame - st.waitingSince >= this.maxDefer;
    if (force || starving || this.used + cost <= this.budget + 1e-6) {
      const over = this.used + cost > this.budget + 1e-6;
      this.used += cost;
      this.grantsThisFrame++;
      if (over && this.grantsThisFrame > 1) this.framesOverBudget++;
      if (this.grantsThisFrame > this.maxGrantsPerFrame) this.maxGrantsPerFrame = this.grantsThisFrame;
      st.waitingSince = -1;
      st.granted++;
      if (force || starving) st.forced++;
      return true;
    }
    if (st.waitingSince < 0) st.waitingSince = this.frame;
    st.deferred++;
    return false;
  }

  getStats() {
    const passes = {};
    for (const [id, st] of Object.entries(this.passes)) {
      passes[id] = { granted: st.granted, deferred: st.deferred, forced: st.forced };
    }
    return {
      frames: this.framesSeen,
      framesOverBudget: this.framesOverBudget,
      maxGrantsPerFrame: this.maxGrantsPerFrame,
      passes,
    };
  }

  resetStats() {
    this.framesSeen = 0;
    this.framesOverBudget = 0;
    this.maxGrantsPerFrame = 0;
    for (const st of Object.values(this.passes)) {
      st.granted = 0;
      st.deferred = 0;
      st.forced = 0;
    }
  }
}
