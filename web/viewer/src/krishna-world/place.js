// One realm's world module: several building kits (dream-city/vrindavan-kit.js) that share the world's one material set.
//   definePlace(ctx, 'krishna-dwarka', (part) => { part('mandir', 0x51, (K) => { ... }, { detail: 160 }); })
import * as THREE from 'three';
import { createKit } from '../dream-city/vrindavan-kit.js';

export function joinPositions(list) {
  list = list.filter((g) => g?.attributes?.position?.count); if (!list.length) return null; if (list.length === 1) return list[0];
  const n = list.reduce((a, g) => a + g.attributes.position.array.length, 0), arr = new Float32Array(n); let o = 0;
  for (const g of list) { arr.set(g.attributes.position.array, o); o += g.attributes.position.array.length; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); return g;
}

export function definePlace(ctx, name, build, extra = {}) {
  const group = new THREE.Group(); group.name = name; const P = [], mats = ctx.braj;
  const part = (id, seed, fn, opts = {}) => { const g = new THREE.Group(); g.name = id; group.add(g); const K = createKit({ mats, name: id, seed, sampler: ctx.sampler }); const made = fn(K); const H = K.done(g, opts); H.range = opts.range || 0; P.push({ K, H, made }); return made; };
  const made = build(part, group) || {}, sum = (f) => P.reduce((n, q) => n + f(q), 0);
  return {
    group, made, parts: P.map((q) => q.H), walkGeometry: joinPositions(P.map((q) => q.H.walkGeometry)), obstacleGeometry: joinPositions(P.map((q) => q.H.obstacleGeometry)),
    plants: P.flatMap((q) => q.K.plants), flora: P.flatMap((q) => q.K.flora), grassObstacles: P.flatMap((q) => q.K.grass), grassPoints: [], lightDefs: P.flatMap((q) => q.H.lightDefs), sounds: P.flatMap((q) => q.K.sounds), interactables: made.interactables || [],
    update(dt, t, state) {
      const eye = ctx.viewer?.camera?.position;
      for (const { H } of P) { if (H.range && eye) { const d = eye.distanceTo(H.center) - H.radius, on = H.group.visible ? d < H.range * 1.08 : d < H.range; if (on !== H.group.visible && !H.warm) H.group.visible = on; if (!on) continue; } H.update(eye); }
      made.update?.(dt, t, state, eye);
    },
    updateLighting(grade, rain, state) { for (const q of P) q.H.updateLighting(grade, rain, state); made.updateLighting?.(grade, rain, state); },
    setPrewarmVisible(on) { for (const { H } of P) { H.warm = on; if (on) H.group.visible = true; H.setPrewarmVisible(on); } made.setPrewarmVisible?.(on); },
    telemetry: () => ({ tris: Math.round(sum((q) => Object.values(q.H.tris).reduce((a, b) => a + b, 0))), draws: sum((q) => (q.H.group.visible ? q.H.draws() : 0)), lights: sum((q) => q.H.lightDefs.length), parts: P.length, ...(made.telemetry?.() || {}) }),
    dispose() { for (const q of P) q.H.dispose(); made.dispose?.(); group.removeFromParent(); },
    ...extra,
  };
}
