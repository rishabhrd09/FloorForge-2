// The director's tour: fourteen slow shots across the four realms, each with its own light and a line of story, joined
// by short fades; the bansuri travels with the camera while it plays.
import * as THREE from 'three';
import { el, dreamRoot } from '../dream-city/ui-kit.js';

const ease = (t) => t * t * (3 - 2 * t), FADE = 0.7;

/** Camera of a shot at progress k (0..1): plan-space eye and target, eased along a gentle arc. */
export function shotAt(shot, k) { const e = 0.35 * ease(k) + 0.65 * k, a = shot.from, b = shot.to, m = (p, q) => p.map((v, i) => v + (q[i] - v) * e); return { eye: m(a.eye, b.eye), at: m(a.at, b.at), fov: shot.fov }; }

export function buildTour(ctx) {
  const { lc, viewer, city } = ctx, shots = ctx.dream?.tour || []; if (!shots.length) return null;
  let i = -1, t = 0, playing = false, saved = null, curtain = null, dim = 0, swap = null; const at = new THREE.Vector3();
  const root = () => { const r = dreamRoot(viewer); if (!r || curtain) return curtain; curtain = el('div', 'dlc-braj-curtain', null, { 'aria-hidden': 'true', style: { position: 'absolute', inset: '0', background: '#07090d', opacity: '0', pointerEvents: 'none', zIndex: '1' } }); r.prepend(curtain); return curtain; };
  const caption = () => { const s = shots[i]; city.emit?.('tour', { playing, index: i, count: shots.length, caption: s?.caption, sub: s?.sub, realm: s?.realm, progress: s ? t / s.seconds : 0 }); };
  const place = (k) => { const s = shotAt(shots[i], k), c = viewer.camera; c.fov = s.fov; c.position.set(s.eye[0], s.eye[2], -s.eye[1]); at.set(s.at[0], s.at[2], -s.at[1]); c.up.set(0, 1, 0); c.lookAt(at); c.updateProjectionMatrix(); viewer.controls?.target.copy(at); viewer.dirty = true; };
  const cut = (n) => { i = n; t = 0; const s = shots[i]; if (city.atmosphereId !== s.atmosphere) city.setAtmosphere?.(s.atmosphere, { quiet: true }); city.modules?.living?.cue?.(s.id); const f = shotAt(s, 0); city.setCamera?.(f.eye, f.at, f.fov); if (viewer.controls) viewer.controls.enabled = false; caption(); };
  const api = {
    get playing() { return playing; }, get index() { return i; }, get shot() { return shots[i] || null; }, target: at, count: shots.length,
    start(from = 0) {
      if (playing) return true; lc.exitAllInteractive?.(); if (viewer.mode === 'walk') viewer.leaveWalk?.(); const c = viewer.camera; saved = { eye: [c.position.x, -c.position.z, c.position.y], at: viewer.controls ? [viewer.controls.target.x, -viewer.controls.target.z, viewer.controls.target.y] : null, fov: c.fov, atmosphere: city.atmosphereId, enabled: viewer.controls?.enabled };
      playing = true; root(); swap = null; dim = 1; cut(Math.max(0, Math.min(shots.length - 1, from))); city.modules?.ui?.closeDrawer?.(); city.emit?.('tour', { playing: true, index: i, count: shots.length, caption: shots[i].caption, sub: shots[i].sub, realm: shots[i].realm, progress: 0 }); return true;
    },
    stop() {
      if (!playing) return false; playing = false; swap = null; dim = 0; if (curtain) curtain.style.opacity = '0'; if (viewer.controls) viewer.controls.enabled = saved?.enabled ?? true; if (saved) { if (saved.atmosphere && saved.atmosphere !== city.atmosphereId) city.setAtmosphere?.(saved.atmosphere, { quiet: true }); if (saved.at) city.setCamera?.(saved.eye, saved.at, saved.fov); }
      const p = city.modules?.living?.cast?.people.find((e) => e.p.act === 'flute')?.fig.root.position; if (p) city.brajSound?.setFlute?.([p.x, p.y + 1.5, p.z]); i = -1; city.emit?.('tour', { playing: false, index: -1, count: shots.length }); return true;
    },
    next() { if (!playing || swap !== null) return; if (i + 1 >= shots.length) { api.stop(); return; } swap = i + 1; },
    update(dt) {
      if (!playing) return; if (viewer.mode === 'walk' || lc.isInteractiveActive?.()) { saved = null; api.stop(); return; } dt = Math.min(dt, 0.1); const s = shots[i]; t += dt; if (swap === null && t > s.seconds - FADE * 0.6) { if (i + 1 < shots.length) swap = i + 1; else if (t >= s.seconds) { api.stop(); return; } }
      dim = Math.max(0, Math.min(1, dim + (swap !== null ? dt / (FADE * 0.6) : -dt / FADE))); if (swap !== null && dim >= 1) { const n = swap; swap = null; cut(n); } if (curtain) curtain.style.opacity = dim.toFixed(3); place(Math.min(1, t / shots[i].seconds)); const e = viewer.camera.position; city.brajSound?.setFlute?.([e.x + (at.x - e.x) * 0.12, e.y + 0.5, e.z + (at.z - e.z) * 0.12]);
    },
    telemetry: () => ({ playing, index: i, shots: shots.length }), dispose() { if (viewer.controls && playing) viewer.controls.enabled = saved?.enabled ?? true; playing = false; curtain?.remove(); curtain = null; },
  };
  return api;
}
