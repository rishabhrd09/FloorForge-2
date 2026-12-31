// The living layer of Braj: people, cattle, deer, peacocks and water birds, all placed by data.
//
// createLivingCast() is the engine both worlds use (Dream Lake City's Vrindavan corner and the krishna-world sample):
// it builds the figures, sets them to work, gives each a detail level and an update rate by distance, and can take the
// whole layer out of the frame with setVisible(false): no draw call, no skeleton, no shadow, no update is left.
// buildVrindavanAvatars() feeds it dream.vrindavan.living and shows it by default.
//
// Data (plan coordinates, metres; yaw in radians counter-clockwise from +x, or `face`: a plan point to look at):
//   people: [{ id, fig, at: [x, y], z?, yaw | face, act, aux?, route?: [[x, y], ...], loop?, speed?, start?, carry?,
//              stops?: { pointIndex: [act, seconds, facePoint | null, aux?] }, label?, says?, range? }]
//   (aux.handi | meet | friend | mother | pot: a plan point [x, y, z]; aux.watch: a list of them)
//   aangan: { z, churn: { pot, wrap, top, by } }   the netra and madhani drawn by that person's hands (./vrindavan-aangan.js)
//   herds:  [{ id, range?, animals: [{ kind, coat, horns, scale, garland, bell, seed, at, yaw, r, rest, still, follow, route, pace }] }]
//   flocks: [{ id, range?, birds: [{ kind, seed, scale, at, yaw, r, z?, loop?, display? }] }]
import * as THREE from 'three';
import { VRINDAVAN_LOOKS, createFigureShop } from './vrindavan-figures.js';
import { Actor, angleDelta, buildPath, yawTo } from './vrindavan-motion.js';
import { buildFlock, buildHerd, createHideMaterial } from './vrindavan-creatures.js';
import { createBrajBirds } from './vrindavan-birds.js';
import { createManthan } from './vrindavan-aangan.js';

/** Metres: full detail, middle detail, how far a figure is drawn at all, how far it casts a shadow. */
export const LIVING_DETAIL = Object.freeze({ full: 7.5, far: 24, show: 92, shadow: 30, hysteresis: 1.12 });
const HALF_PI = Math.PI / 2, REST = 8, REST_FAR = 40;      // (seconds a fine surface is kept after it was last wanted; hardly at all beyond so many metres)
export const headingYaw = (h) => h - HALF_PI;                     // plan heading (ccw from +x) -> the figure's own yaw
export const faceYaw = (at, to) => yawTo(to[0] - at[0], -(to[1] - at[1]));
const toScene = (p) => new THREE.Vector3(p[0], p[2], -p[1]);
/** What an activity is told of its place, from plan to scene. */
export const sceneAux = (aux) => { if (!aux) return aux; const o = { ...aux }; for (const k of ['handi', 'meet', 'friend', 'mother', 'pot']) if (Array.isArray(o[k])) o[k] = toScene(o[k]); if (o.watch) o.watch = o.watch.map(toScene); return o; };
const _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere();

/** Droplets thrown up by children playing in the water: one small cloud of points, recycled. */
function createSplashes(max = 72) {
  const pos = new Float32Array(max * 3), vel = new Float32Array(max * 3), a = new Float32Array(max), geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aA', new THREE.BufferAttribute(a, 1).setUsage(THREE.DynamicDrawUsage));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'attribute float aA; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aA > 0.0 ? clamp(26.0 / max(-mv.z, 0.3), 1.0, 11.0) : 0.0; }',
    fragmentShader: 'uniform vec3 uL; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; float r = dot(q, q); if (r > 0.25) discard; gl_FragColor = vec4(uL * (0.72 + 0.5 * (0.25 - r) * 4.0), vA * 0.8 * smoothstep(0.25, 0.05, r)); }' });
  const points = new THREE.Points(geo, mat); points.name = 'vrindavan-splashes'; points.frustumCulled = false; points.visible = false; points.userData.noSpeckCull = true;
  let head = 0, alive = 0;
  return {
    points,
    emit(x, y, z, yaw, n = 14) {
      for (let i = 0; i < n; i++) { const k = head++ % max, sp = 0.7 + Math.random() * 1.1, d = yaw + (Math.random() - 0.5) * 1.3; pos.set([x + (Math.random() - 0.5) * 0.3, y, z + (Math.random() - 0.5) * 0.3], k * 3); vel.set([-Math.sin(d) * sp, 1.3 + Math.random() * 1.7, -Math.cos(d) * sp], k * 3); a[k] = 1; }
      alive = 1.2; points.visible = true;
    },
    update(dt) {
      if (alive <= 0) { points.visible = false; return; }
      alive -= dt; for (let k = 0; k < max; k++) if (a[k] > 0) { vel[k * 3 + 1] -= 9.8 * dt; for (let j = 0; j < 3; j++) pos[k * 3 + j] += vel[k * 3 + j] * dt; a[k] = Math.max(0, a[k] - dt * 1.25); }
      geo.attributes.position.needsUpdate = true; geo.attributes.aA.needsUpdate = true;
    },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/**
 * @param {{ people?, herds?, flocks? }} data   see the header
 * @param {{ groundAt: (x: number, y: number, zHint?: number) => number, looks?, name?, detail?, waterAt? }} env   plan-space ground height
 */
export function createLivingCast(data, env) {
  const group = new THREE.Group(); group.name = env.name || 'vrindavan-living';
  const D = { ...LIVING_DETAIL, ...env.detail }, shop = createFigureShop({ looks: env.looks || VRINDAVAN_LOOKS }), hide = createHideMaterial();
  const people = [], byId = new Map(), herds = [], flocks = [], listeners = new Set(); let visible = true, prewarm = false, frame = 0, scale = 1, lastEye = null; const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  // ground under a scene point, remembered on a half-metre lattice where the height is given (floors never move)
  const memo = new Map(), groundFor = (z) => (x, sz) => {
    const gx = Math.round(x * 4), gy = Math.round(sz * 4), k = `${gx},${gy},${z ?? ''}`; let h = memo.get(k);
    if (h === undefined) { h = env.groundAt(gx / 4, -gy / 4, z); memo.set(k, h); }
    return h;
  };
  // walking figures stand on the interpolated lattice, so slopes and ramps stay smooth
  const smoothFor = (z) => { const g = groundFor(z); return (x, sz) => { const a = Math.floor(x * 4) / 4, b = Math.floor(sz * 4) / 4, u = (x - a) * 4, v = (sz - b) * 4, h00 = g(a, b), h10 = g(a + 0.25, b), h01 = g(a, b + 0.25), h11 = g(a + 0.25, b + 0.25), hi = Math.max(h00, h10, h01, h11), lo = Math.min(h00, h10, h01, h11); if (hi - lo > 0.09) return g(x, sz); return (h00 * (1 - u) + h10 * u) * (1 - v) + (h01 * (1 - u) + h11 * u) * v; }; };

  for (const p of data.people || []) {
    let fig; try { fig = shop.make(p.fig || p.id); } catch (e) { console.error(`[living] ${p.id} could not be built`, e); continue; }
    const g = smoothFor(p.z), spec = { act: p.act || 'idle', aux: sceneAux(p.aux), loop: p.loop, speed: p.speed, start: p.start, carry: p.carry };
    if (p.route) {
      spec.route = p.route.map(([x, y]) => [x, -y]);
      if (p.stops) { spec.stops = {}; for (const k in p.stops) { const [act, secs, to, aux] = p.stops[k]; spec.stops[k] = [act, secs, to ? faceYaw(p.route[k], to) : null, sceneAux(aux)]; } }
    } else { spec.at = [p.at[0], p.y ?? env.groundAt(p.at[0], p.at[1], p.z), -p.at[1]]; spec.yaw = p.face ? faceYaw(p.at, p.face) : headingYaw(p.yaw || 0); }
    const actor = new Actor(fig, spec, g), home = { act: spec.act, yaw: spec.yaw };
    fig.mesh.geometry = fig.built.dist; fig.root.visible = true; group.add(fig.root);
    const e = { id: p.id, p, fig, actor, home, lod: 2, shown: true, acc: 0, d: 99, range: p.range || D.show, greet: 0, splashAt: 0 }; people.push(e); byId.set(p.id, e);
  }
  const place = (actor, a) => {
    const g = groundFor(a.z), at = a.at || a.route[0];
    actor.settle({ at: [at[0], -at[1]], yaw: a.face ? faceYaw(at, a.face) : headingYaw(a.yaw || 0), r: a.r || 0, ground: a.z !== undefined && a.fixed ? () => a.z : g, rest: a.rest, still: a.still, follow: null, loop: a.loop, displayFirst: a.display });
    if (a.route) { actor.path = buildPath(a.route.map(([x, y]) => [x, -y]), a.loop !== false, g); actor.pace = a.pace || 0.62; actor.s = (a.start || 0) * actor.path.len; }
  };
  for (const h of data.herds || []) { const herd = buildHerd(h.animals, hide, `vrindavan-herd-${h.id}`); h.animals.forEach((a, i) => { place(herd.actors[i], a); }); group.add(herd.mesh); herds.push({ id: h.id, c: herd, spec: h, range: h.range || 120, acc: 0, d: 99 }); }
  for (const h of data.herds || []) h.animals.forEach((a, i) => { if (a.follow) { const who = byId.get(a.follow); if (who) herds.find((q) => q.id === h.id).c.actors[i].follow = who.actor; } });
  for (const h of data.flocks || []) { const fl = buildFlock(h.birds, hide, `vrindavan-flock-${h.id}`); h.birds.forEach((a, i) => { place(fl.actors[i], a); fl.actors[i].onCall = (b) => { for (const fn of listeners) fn('call', b); }; }); group.add(fl.mesh); flocks.push({ id: h.id, c: fl, spec: h, range: h.range || 90, acc: 0, d: 99 }); }
  for (const h of [...herds, ...flocks]) h.c.update(0.01, 0, null);   // everyone in place, so the distance cull has real bounds from the first frame
  const sky = env.sky ? createBrajBirds({ groundAt: env.groundAt, ...env.sky }) : null; if (sky) group.add(sky.group);   // cranes over the river, small birds in the courts, butterflies
  const splashes = (data.people || []).some((p) => p.act === 'splash') ? createSplashes() : null; if (splashes) group.add(splashes.points);
  const churner = byId.get(data.aangan?.churn?.by), manthan = churner ? createManthan({ ...data.aangan.churn, z: data.aangan.z }, () => churner.fig) : null; if (manthan) { group.add(manthan.mesh); churner.actor.f.root.updateMatrixWorld(true); manthan.update(); }
  const buildMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;

  const setLod = (e, lod) => { if (lod !== e.lod) { e.lod = lod; e.fig.mesh.geometry = [e.fig.built.full, e.fig.built.far, e.fig.built.dist][lod]; } };
  // the fine surfaces stay on the graphics card only while someone is near enough to see them (and a while longer)
  // ... and nobody walks back from the far end of a jump: a postcard or fast-travel frees at once what it left behind
  const was = new THREE.Vector3(NaN); let leapt = false;
  const rest = (now = false) => {
    const used = new Set(); for (const e of people) if (e.shown && e.lod < 2) used.add(e.fig.built);
    for (const e of people) {
      const b = e.fig.built; if (used.has(b)) { b.seen = clock; continue; }
      if (b.seen === undefined || clock - b.seen < (e.d < REST_FAR ? REST : now ? 0 : 2)) continue;
      b.seen = undefined; b.full.dispose(); b.far.dispose();
    }
    for (const h of [...herds, ...flocks]) { if (h.c.mesh.visible) { h.away = 0; if (now) h.c.settle?.(); continue; } h.away = (h.away || 0) + 1; if (h.away === REST || now) h.c.rest?.(); }
  };
  let clock = 0, tick = 0;
  const api = {
    group, people, herds, flocks, sky, byId, shop, manthan, detail: D, buildMs,
    get visible() { return visible; },
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    /** The Avatars switch: off, the layer is out of the scene graph's frame altogether. */
    setVisible(on) { visible = Boolean(on); group.visible = visible || prewarm; if (splashes && !visible) splashes.points.visible = false; return visible; },
    setPrewarmVisible(on) {
      prewarm = on; group.visible = on || visible;
      for (const e of people) { if (on) { e.fig.root.visible = true; e.was = e.fig.mesh.frustumCulled; e.fig.mesh.frustumCulled = false; } else { e.fig.mesh.frustumCulled = e.was ?? true; e.fig.root.visible = Boolean(e.shown); } }
      for (const h of [...herds, ...flocks]) { h.c.mesh.visible = true; h.c.mesh.frustumCulled = !on; }
      if (splashes) splashes.points.visible = on; if (manthan) { manthan.mesh.visible = true; manthan.mesh.frustumCulled = !on; } sky?.setPrewarm(on);
    },
    /** A postcard or tour shot whose story is a walking group: the cut puts the group where the picture is taken. */
    cue(id) {
      const c = data.cues?.[id]; if (!c) return false;
      const go = (a, start) => { if (a.path) { a.s = (c.at + (start || 0)) * a.path.len; a.placeOnPath?.(); } };
      for (const e of people) if (c.people?.includes(e.id)) { go(e.actor, e.p.start); e.actor.dir = 1; e.acc = 0; e.fig.root.position.set(e.actor.x, e.actor.y, e.actor.z); }
      for (const h of herds) if (h.id === c.herd) { h.spec.animals.forEach((a, i) => go(h.c.actors[i], a.start)); h.c.update(0.05, 0, lastEye); }
      return true;
    },
    /** Graphics tier: larger keeps full detail and shadows further out. */
    setDetailScale(k) { scale = k > 0 ? k : 1; },
    update(dt, t, eye, camera = null) {
      if (!visible || prewarm) return;
      frame++; if ((tick += Math.min(dt, 1)) >= 1) { tick = 0; clock++; rest(); } dt = Math.min(dt, 0.1);
      if (eye) { lastEye = eye; leapt = was.distanceToSquared(eye) > 900; was.copy(eye); }
      if (camera) { _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_m); }
      const E = lastEye || _p.set(0, 0, 0), H = D.hysteresis;
      for (let i = 0; i < people.length; i++) {
        const e = people[i], a = e.actor, r = e.fig.root.position, d = (e.d = Math.hypot(r.x - E.x, r.y + 1 - E.y, r.z - E.z)), range = e.range * scale;
        const show = !e.hidden && d < (e.shown ? range * H : range); if (show !== e.shown) { e.shown = show; e.fig.root.visible = show; }
        e.acc += dt; if (!show) { if (a.path && e.acc > 0.5) { a.move(e.acc); e.acc = 0; } continue; }
        const f = D.full * scale, g = D.far * scale; setLod(e, d < (e.lod === 0 ? f * H : f) ? 0 : d < (e.lod < 2 ? g * H : g) ? 1 : 2);
        const sh = d < D.shadow * scale; if (sh !== e.fig.mesh.castShadow) e.fig.mesh.castShadow = sh;
        let every = d < 16 ? 1 : d < 34 ? 2 : 4; if (camera && d > 9) { _s.center.set(r.x, r.y + 1, r.z); _s.radius = 1.8; if (!_f.intersectsSphere(_s)) every = 10; }
        if ((frame + i) % every) continue;
        if (e.greet > 0) { e.greet -= e.acc; const want = yawTo(E.x - r.x, E.z - r.z), k = angleDelta(a.yaw, want); a.look = Math.max(-0.9, Math.min(0.9, k)) * Math.min(1, e.greet, 4 - Math.min(4, e.greet) + 0.2); if (e.greet <= 0) { a.look = 0; if (e.back) { a.setAct(e.back); e.back = null; a.hold = false; } } }
        a.eye = E; a.near = d; a.greeting = e.greet > 0; a.update(e.acc, t); e.acc = 0;
        if (splashes && a.st.splash && d < 40 && t - e.splashAt > 0.5) { e.splashAt = t; const y = e.p.waterZ ?? r.y - 0.1; splashes.emit(r.x - Math.sin(a.yaw) * 0.55, y, r.z - Math.cos(a.yaw) * 0.55, a.yaw); }
      }
      for (let i = 0; i < herds.length + flocks.length; i++) {
        const h = i < herds.length ? herds[i] : flocks[i - herds.length], c = h.c.mesh.boundingSphere.center, d = (h.d = Math.hypot(c.x - E.x, c.z - E.z) - h.c.mesh.boundingSphere.radius), show = d < h.range * scale;
        if (show !== h.c.mesh.visible) h.c.mesh.visible = show;
        h.acc += dt; if (!show) continue;
        let every = d < 18 ? 1 : d < 45 ? 2 : 4; if (camera && d > 6) { _s.copy(h.c.mesh.boundingSphere); if (!_f.intersectsSphere(_s)) every = 8; }
        if ((frame + i) % every) continue;
        h.c.update(h.acc, t, E); h.acc = 0;
      }
      if (leapt) { leapt = false; rest(true); }
      if (manthan) { const on = churner.shown && churner.d < 46 * scale; if (on !== manthan.mesh.visible) manthan.mesh.visible = on; if (on && churner.d < 26 * scale) manthan.update(); }
      splashes?.update(dt); sky?.update(dt, t, E);
    },
    /** Leaves some of them out for a while (their story-mode doubles are on stage). */
    setHidden(ids, on) { for (const id of ids) { const e = byId.get(id); if (e && Boolean(e.hidden) !== on) { e.hidden = on; if (on && !prewarm) { e.shown = false; e.fig.root.visible = false; } } } },
    /** Someone near turns to the visitor and says a line. */
    greet(id) { const e = byId.get(id); if (!e) return null; e.greet = 4.2; if (e.p.greet && !e.actor.path) { e.back = e.back || e.actor.act; e.actor.setAct(e.p.greet); } return e.p.says || null; },
    interactables(onGreet) {
      return people.filter((e) => e.p.label).map((e) => ({ id: `living-${e.id}`, get pos() { const r = e.fig.root.position; return [r.x, -r.z, r.y + 1]; }, radius: 2.5, label: e.p.label, priority: 0.2, enabled: () => visible && e.shown, onUse: () => onGreet(e, api.greet(e.id)) }));
    },
    draws() { return visible ? people.filter((e) => e.shown).length + herds.filter((h) => h.c.mesh.visible).length + flocks.filter((h) => h.c.mesh.visible).length + (manthan?.mesh.visible ? 1 : 0) + (sky?.draws() || 0) : 0; },
    telemetry() { const lod = [0, 0, 0]; if (visible) for (const e of people) if (e.shown) lod[e.lod]++; return { visible, people: people.length, animals: herds.reduce((n, h) => n + h.c.actors.length, 0), birds: flocks.reduce((n, h) => n + h.c.actors.length, 0), herds: herds.length, flocks: flocks.length, sky: sky?.telemetry() || null, draws: api.draws(), lod, buildMs: Math.round(buildMs) }; },
    dispose() { for (const h of [...herds, ...flocks]) h.c.dispose(); hide.dispose(); sky?.dispose(); splashes?.dispose(); manthan?.dispose(); shop.dispose(); listeners.clear(); group.removeFromParent(); people.length = 0; byId.clear(); },
  };
  return api;
}

/** What the birds of the sky need to know of a world: the sun, the hour, the rain, the living water. */
export function skyOf({ lc, viewer }, landAt) {
  const grade = () => viewer?.gradeName || '', night = /night|aurora|moon|diwali/;
  return { landAt, riverZ: lc?.spec?.lake?.waterZ ?? -1.35, sun: () => viewer?.env?.sunDir || null, waterFx: () => lc?.waterFx || null, state: () => ({ night: night.test(grade()), dusk: grade() === 'dusk', rain: lc?.rainLevel || 0 }) };
}

/** Live module for Dream Lake City: dream.vrindavan.living, visible from the first frame, switched by the HUD. */
export function buildVrindavanAvatars(ctx) {
  const { lc, viewer, city } = ctx, data = ctx.dream?.vrindavan?.living; if (!data?.people?.length) return null;
  const bvh = lc.walkBVH && typeof lc.walkBVH.raycastFirst === 'function' ? lc.walkBVH : null, ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)), sampler = lc.sampler || ctx.sampler;
  // the floor under a plan point: within reach of the given height (rooms, steps), else the open ground
  const groundAt = (x, y, zHint) => { const land = sampler.landHeight(x, y); if (!bvh) return zHint ?? land; const ref = zHint ?? land; ray.origin.set(x, ref + 1.1, -y); const hit = bvh.raycastFirst(ray, THREE.DoubleSide); return hit && hit.distance < 2.2 ? hit.point.y : zHint ?? land; };
  const vr = ctx.dream.vrindavan, sky = { ...skyOf(ctx, (x, y) => (sampler.heightAt || sampler.landHeight)(x, y)), river: [[300, 58], [262, 67], [233, 60], [214, 47], [200, 24]], flowers: (vr.greenery?.flowers || []).map(([x, y, h]) => [x, y, 0.2 + h, 0.3]),
    courts: [{ at: [256, 121.4], r: 2.3, z: -0.1, kinds: ['sparrow', 'sparrow', 'myna'] }, { at: [279, 122], r: 2.6, kinds: ['myna', 'sparrow'], n: 9 }, { at: [231, 102], r: 3, kinds: ['parakeet', 'myna', 'sparrow'] }, { at: [178, 102], r: 3, kinds: ['parakeet', 'sparrow'] }, { at: [196, 122], r: 2.8, kinds: ['parakeet', 'myna'] }, { at: [203, 80], r: 2.6, kinds: ['myna', 'sparrow'], n: 10 }] };
  const cast = createLivingCast(data, { groundAt, sky, name: 'dream-vrindavan-living' });
  let on = true, story = false; const doubles = data.people.filter((p) => p.storyDouble).map((p) => p.id), prompts = cast.interactables((e, line) => { if (line) viewer.onStatus?.(line); city?.emit?.('living-greet', { id: e.id }); });
  cast.on((what, bird) => { if (what === 'call') city?.emit?.('peacock-call', { pos: [bird.x, bird.y, bird.z] }); });
  return {
    group: cast.group, cast, interactables: () => (on ? prompts : []),
    get enabled() { return on; },
    setEnabled(v) { on = Boolean(v); cast.setVisible(on); return on; },
    setPrewarmVisible: (v) => cast.setPrewarmVisible(v), prewarmShadows: (v) => cast.setPrewarmVisible(v),
    setDetailScale: (k) => cast.setDetailScale(k),
    update(dt, t, st) { if (Boolean(st?.story) !== story) { story = !story; cast.setHidden(doubles, story); } cast.update(dt, t, viewer?.camera?.position, viewer?.camera); },
    telemetry: () => cast.telemetry(),
    dispose() { cast.dispose(); },
  };
}
