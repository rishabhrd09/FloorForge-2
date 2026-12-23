// The people, cattle and birds of the four realms: one living cast, on from the first frame, switched by the HUD.
import * as THREE from 'three';
import { createLivingCast } from '../dream-city/vrindavan-avatars.js';
import { COURT_LOOKS, VRINDAVAN_LOOKS } from '../dream-city/vrindavan-figures.js';

export function buildKrishnaLiving(ctx) {
  const { lc, viewer, city } = ctx, data = ctx.dream?.living; if (!data?.people?.length) return null;
  const bvh = typeof lc.walkBVH?.raycastFirst === 'function' ? lc.walkBVH : null, ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, -1, 0)), sampler = lc.sampler || ctx.sampler;
  // the floor within reach of the given height (halls, steps, terraces), else the open ground
  const groundAt = (x, y, zHint) => { const land = sampler.landHeight(x, y); if (!bvh) return zHint ?? land; ray.origin.set(x, (zHint ?? land) + 1.1, -y); const hit = bvh.raycastFirst(ray, THREE.DoubleSide); return hit && hit.distance < 2.2 ? hit.point.y : zHint ?? land; };
  const cast = createLivingCast(data, { groundAt, looks: { ...VRINDAVAN_LOOKS, ...COURT_LOOKS }, name: 'krishna-living' }), riders = cast.people.filter((e) => e.p.ride !== undefined), deck = new THREE.Vector3(); let on = data.defaultVisible !== false, mood = 'morning';
  const prompts = cast.interactables((e, line) => { if (line) city?.emit?.('speak', { id: e.id, name: e.p.name || '', text: line }); city?.emit?.('living-greet', { id: e.id }); }); cast.setVisible(on);
  cast.on((what, bird) => { if (what === 'call') city?.emit?.('peacock-call', { pos: [bird.x, bird.y, bird.z] }); });
  return {
    group: cast.group, cast, interactables: () => (on ? prompts : []),
    get enabled() { return on; },
    setEnabled(v) { on = Boolean(v); cast.setVisible(on); return on; },
    setMood(m) { mood = m; for (const f of cast.flocks) for (const a of f.c.actors) if (a.kind === 'peacock') { a.eager = m === 'rain'; if (a.eager && !a.display) a.timer = Math.min(a.timer, 1 + 5 * a.rnd()); } return mood; },
    setPrewarmVisible: (v) => cast.setPrewarmVisible(v),
    setDetailScale: (k) => cast.setDetailScale(k),
    update(dt, t) {
      cast.update(dt, t, viewer?.camera?.position, viewer?.camera); if (!on) return;
      const river = city?.modules?.river?.made; for (const e of riders) { const d = river?.deck?.(e.p.ride, e.p.along, deck); if (d) { e.fig.root.position.copy(d.pos); e.fig.root.rotation.y = d.yaw; } }
    },
    telemetry: () => ({ ...cast.telemetry(), mood }),
    dispose() { cast.dispose(); },
  };
}
