// Lake City sun shadow map: static/dynamic split (Phase 2, completes lever R3).
//
// In the walk, ride and boat modes the camera-fitted sun shadow map used to re-render every caster in its frustum
// (~150 draws) every third frame, only so that the few things that move (Nathan, the Activa, boats, residents,
// peacocks, swans, bobbing sailboats) kept their shadows current. Now a full refresh renders the static casters once,
// copies that depth into a cache, and draws the moving casters on top; an actor refresh copies the cache back and
// draws only the moving casters. The shadow map, its filtering and every receiver stay exactly as before.
//
// Which casters move is measured, not listed: skinned meshes always count as moving, and any caster whose world
// matrix, instance buffer or effective visibility changes is promoted to the moving set (forcing one full refresh so
// its old shadow leaves the cache). Casters that sit still for a while drop back into the static set at the next full
// refresh. The cache is a bare 16-bit depth renderbuffer (no colour attachment); the map's own depth texture becomes
// 16-bit too, so GPU memory stays where it was (8 + 8 MB instead of one 16 MB 24-bit texture).
import * as THREE from 'three';

const DEMOTE_AFTER_S = 8.0;

export class SunShadowCache {
  constructor(viewer) {
    this.viewer = viewer;
    const r = viewer?.renderer;
    this.enabled = Boolean(r?.getContext && r.capabilities?.isWebGL2 !== false && r.shadowMap);
    this._fb = null;
    this._rb = null;
    this._w = 0;
    this._h = 0;
    this._casters = [];            // every castShadow mesh in the scene at the last classification
    this._static = [];             // casters baked into the cache
    this._dynamic = [];            // casters drawn on every actor refresh
    this._track = new Map();       // mesh -> { e: Float32Array(16), iv, cnt, vis, movedAt }
    this._cacheValid = false;
    this._promote = false;
    this._noClear = () => {};
    this._orig = null;
    this._pending = null;
    this._now = 0;
    this.stats = { full: 0, actor: 0, promoted: 0, demoted: 0, dynamic: 0, static: 0, lastActorDraws: 0 };
  }

  // A depth-only framebuffer the size of the shadow map (16-bit, no colour attachment).
  _ensureCache(w, h) {
    if (this._fb && this._w === w && this._h === h) return true;
    const r = this.viewer.renderer;
    const gl = r.getContext();
    if (gl.isContextLost?.()) return false;
    this._disposeCache();
    const rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const fb = gl.createFramebuffer();
    const prev = r.getRenderTarget();
    r.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    r.state.bindFramebuffer(gl.FRAMEBUFFER, null);
    r.setRenderTarget(prev);
    if (!ok) {
      gl.deleteFramebuffer(fb);
      gl.deleteRenderbuffer(rb);
      this.enabled = false;
      return false;
    }
    this._fb = fb;
    this._rb = rb;
    this._w = w;
    this._h = h;
    this._cacheValid = false;
    return true;
  }

  _disposeCache() {
    const gl = this.viewer?.renderer?.getContext?.();
    if (gl && this._fb) gl.deleteFramebuffer(this._fb);
    if (gl && this._rb) gl.deleteRenderbuffer(this._rb);
    this._fb = null;
    this._rb = null;
    this._cacheValid = false;
  }

  _blitDepth(fromMap) {
    const r = this.viewer.renderer;
    const gl = r.getContext();
    const map = this.viewer.env.sun.shadow.map;
    const mapFb = r.properties.get(map)?.__webglFramebuffer;
    if (!mapFb) return false;
    const prev = r.getRenderTarget();
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, fromMap ? mapFb : this._fb);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fromMap ? this._fb : mapFb);
    gl.blitFramebuffer(0, 0, this._w, this._h, 0, 0, this._w, this._h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    r.state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    r.setRenderTarget(prev);
    return true;
  }

  static _effectiveVisible(o) {
    for (let x = o; x; x = x.parent) if (x.visible === false) return false;
    return true;
  }

  // Track caster motion; returns true when a caster in the static set moved (its old shadow is in the cache).
  _scan(now) {
    let staleStatic = false;
    for (const o of this._casters) {
      let t = this._track.get(o);
      const vis = SunShadowCache._effectiveVisible(o);
      const e = o.matrixWorld.elements;
      const iv = o.instanceMatrix ? o.instanceMatrix.version : -1;
      const cnt = o.isInstancedMesh ? o.count : -1;
      if (!t) {
        t = this._newTrack(o, now);
        continue;
      }
      if (o.userData.lodManaged) {
        // Forest detail-level swaps move instances between meshes of the same trees; the cached map stays valid.
        t.vis = vis; t.iv = iv; t.cnt = cnt;
        continue;
      }
      let changed = o.isSkinnedMesh || t.vis !== vis || t.iv !== iv || t.cnt !== cnt;
      if (!changed) {
        const te = t.e;
        for (let i = 0; i < 16; i++) { if (te[i] !== e[i]) { changed = true; break; } }
      }
      if (changed) {
        t.movedAt = now;
        t.vis = vis; t.iv = iv; t.cnt = cnt;
        t.e.set(e);
        if (!t.dynamic) staleStatic = true;
      }
    }
    return staleStatic;
  }

  _newTrack(o, now) {
    const t = {
      e: Float32Array.from(o.matrixWorld.elements),
      iv: o.instanceMatrix ? o.instanceMatrix.version : -1,
      cnt: o.isInstancedMesh ? o.count : -1,
      vis: SunShadowCache._effectiveVisible(o),
      movedAt: o.isSkinnedMesh ? now : -1e9,
      dynamic: Boolean(o.isSkinnedMesh),
    };
    this._track.set(o, t);
    return t;
  }

  _classify(scene, now) {
    const casters = [];
    scene.traverse((o) => { if (o.isMesh && o.castShadow) casters.push(o); });
    const prev = this._track;
    this._track = new Map();        // drop meshes that left the scene
    this._casters = casters;
    this._static = [];
    this._dynamic = [];
    for (const o of casters) {
      let t = prev.get(o);
      if (t) this._track.set(o, t);
      else t = this._newTrack(o, now);
      const moving = o.isSkinnedMesh || now - t.movedAt < DEMOTE_AFTER_S;
      if (t.dynamic && !moving) this.stats.demoted++;
      t.dynamic = moving;
      (moving ? this._dynamic : this._static).push(o);
    }
    this.stats.dynamic = this._dynamic.length;
    this.stats.static = this._static.length;
  }

  // Three's own shadow render for `lights`. Only valid inside a renderer.render call, which owns the render state
  // (light setup, program cache keys), so everything below runs from the hooked shadowMap.render.
  _origShadow(sm, lights, scene, camera) {
    sm.needsUpdate = true;
    this._orig.call(sm, lights, scene, camera);
    sm.needsUpdate = false;
  }

  // Route renderer.shadowMap.render through the cache. A requested refresh then runs exactly when Three would have
  // rendered the map (the first renderer.render after the request), with that render's state and this frame's
  // matrices and bone palettes; every other call falls through to Three unchanged.
  install() {
    const sm = this.viewer?.renderer?.shadowMap;
    if (!this.enabled || !sm || this._orig) return;
    this._orig = sm.render;
    const self = this;
    sm.render = function renderWithSunCache(lights, scene, camera) {
      return self._onShadowRender(this, lights, scene, camera);
    };
  }

  uninstall() {
    const sm = this.viewer?.renderer?.shadowMap;
    if (sm && this._orig) sm.render = this._orig;
    this._orig = null;
  }

  // kind 'full' | 'actor'. An actor request becomes a full one when the cache is missing or a static caster moved.
  request(kind, now) {
    if (!this.enabled || !this._orig) return null;
    if (kind === 'actor') {
      if (!this._cacheValid) kind = 'full';
      else if (this._scan(now)) {
        this.stats.promoted++;
        kind = 'full';
      }
    }
    if (kind === 'full' || this._pending !== 'full') this._pending = kind;
    this._now = now;
    return kind;
  }

  _onShadowRender(sm, lights, scene, camera) {
    // The near cascades, the mirrors and the view under water hide leaves, people or boats while they draw. A refresh that
    // is waiting stays waiting until the whole scene is on, or the trees lose their shadows with every jump and stroll.
    if (this.wholeOnly && sm.partialScene) return undefined;
    const pending = this._pending;
    const sun = this.viewer.env?.sun;
    if (!pending || !this.enabled || !sun || !lights.includes(sun)) return this._orig.call(sm, lights, scene, camera);
    this._pending = null;
    const others = lights.length > 1 && (sm.autoUpdate || sm.needsUpdate) ? lights.filter((l) => l !== sun) : null;
    if (pending === 'full') this._full(sm, sun, scene, camera);
    else this._actor(sm, sun, scene, camera);
    if (others?.length) this._origShadow(sm, others, scene, camera);
    sm.needsUpdate = false;
    return undefined;
  }

  // Moving casters only: static casters are masked for one shadow render (their depth is already in the map) and the
  // map is not cleared.
  _drawDynamic(sm, sun, scene, camera) {
    const r = this.viewer.renderer;
    const masked = [];
    for (const o of this._static) { if (o.castShadow) { o.castShadow = false; masked.push(o); } }
    // >>> dream-perf: Dream Lake City only (set by dream-city/index.js) — moving casters whose shadow cannot reach the
    // fitted map are left out of this refresh
    const skip = this.dreamSkipCaster;
    if (skip) for (const o of this._dynamic) { if (o.castShadow && skip(o, sun)) { o.castShadow = false; masked.push(o); } }
    // <<< dream-perf
    const clear = r.clear;
    r.clear = this._noClear;
    try {
      this._origShadow(sm, [sun], scene, camera);
    } finally {
      r.clear = clear;
      for (const o of masked) o.castShadow = true;
    }
    let n = 0;
    for (const o of this._dynamic) if (o.visible) n++;
    this.stats.lastActorDraws = n;
  }

  // Full refresh: classify, render the static casters, cache their depth, then draw the moving casters on top.
  _full(sm, sun, scene, camera) {
    this._classify(scene, this._now ?? 0);
    const masked = [];
    for (const o of this._dynamic) { if (o.castShadow) { o.castShadow = false; masked.push(o); } }
    try {
      this._origShadow(sm, [sun], scene, camera);
    } finally {
      for (const o of masked) o.castShadow = true;
    }
    const map = sun.shadow.map;
    if (!map || !this._ensureCache(map.width, map.height) || !this._blitDepth(true)) {
      this._cacheValid = false;
      this._origShadow(sm, [sun], scene, camera);   // plain full render: this frame stays correct
      return;
    }
    this._cacheValid = true;
    this._drawDynamic(sm, sun, scene, camera);
    this.stats.full++;
  }

  // Actor refresh: restore the static depth from the cache and redraw only the moving casters.
  _actor(sm, sun, scene, camera) {
    if (!this._cacheValid || !this._blitDepth(false)) {
      this._full(sm, sun, scene, camera);
      return;
    }
    this._drawDynamic(sm, sun, scene, camera);
    this.stats.actor++;
  }

  // Casters currently treated as moving (rendered on actor refreshes). Lake City's C0 cascade leaves them out.
  dynamicMeshes() {
    return this._cacheValid ? this._dynamic : null;
  }

  invalidate() {
    this._cacheValid = false;
  }

  getStats() {
    return { enabled: this.enabled, cacheValid: this._cacheValid, cacheMB: this._fb ? +(this._w * this._h * 2 / 1048576).toFixed(1) : 0, ...this.stats };
  }

  dispose() {
    this.uninstall();
    this._disposeCache();
    this._track.clear();
    this._casters = [];
    this._static = [];
    this._dynamic = [];
  }
}
