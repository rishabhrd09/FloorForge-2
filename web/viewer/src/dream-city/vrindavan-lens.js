// The camera's lens: a depth of field that focuses on whoever you are looking at. When a person of Vrindavan is near
// the middle of the picture (or a tour shot frames something) the ground behind them melts away, as it does for an eye
// or a portrait lens; walk on and the world is sharp again. One full-screen gather, off (no pass, no cost) whenever
// nothing is close. The circle of confusion is the thin lens's: it grows with the difference of 1/distance.
import * as THREE from 'three';
import { Effect, EffectAttribute, EffectPass } from 'postprocessing';

const TAPS = 42;
const FRAG = /* glsl */`
uniform vec4 uLens;   // 1/focus, gain in pixels per dioptre, largest radius in pixels, focus slack
float lensCoc(const in float d) {
  float z = max(0.05, -getViewZ(d)), c = abs(uLens.x - 1.0 / z) - uLens.w;
  return clamp(c * uLens.y, 0.0, uLens.z);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  float c0 = lensCoc(depth), z0 = getViewZ(depth);
  vec3 sum = inputColor.rgb; float tot = 1.0;
  float a = 0.0;
  if (c0 < 0.2 && uLens.z < 1.1) { outputColor = inputColor; return; }
  for (int i = 1; i <= ${TAPS}; i++) {
    float r = sqrt(float(i) / ${TAPS.toFixed(1)}) * uLens.z; a += 2.3999632;
    vec2 q = uv + vec2(cos(a), sin(a)) * r * texelSize;
    float d = readDepth(q), c = lensCoc(d);
    if (getViewZ(d) < z0) c = min(c, c0 * 1.6);          // what is behind never smears over what is sharp in front
    float m = smoothstep(r - 0.9, r + 0.9, c);
    vec3 s = min(texture2D(inputBuffer, q).rgb, vec3(6.0));
    sum += s * m; tot += m;                              // (a true mean: a rejected tap must not lend its weight to the ones before it)
  }
  vec3 blur = sum / tot;
  outputColor = vec4(mix(inputColor.rgb, blur, smoothstep(0.25, 1.1, c0)), inputColor.a);
}`;

class LensEffect extends Effect {
  constructor() { super('BrajLens', FRAG, { attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, uniforms: new Map([['uLens', new THREE.Uniform(new THREE.Vector4(0.2, 0, 1, 0.01))]]) }); }
}

/** Pixels of blur per dioptre at 1080 lines; longer shots open the lens a little so distance still falls away. */
export const lensGain = (focus, height) => 20 * Math.min(2.6, Math.sqrt(Math.max(1, focus / 1.8))) * (height / 1080);

/** Who is in the middle of the picture: { d: distance along the view, k: 0..1 how central }, or null. */
export function subjectOf(people, eye, fwd, reach = 5.5) {
  let best = null;
  for (const e of people) {
    if (!e.shown || e.hidden || !(e.d < reach + 1)) continue;
    const r = e.fig.root.position, x = r.x - eye.x, y = r.y + 1.42 * e.fig.hs * (e.fig.child ? 0.92 : 1) - eye.y, z = r.z - eye.z, d = x * fwd.x + y * fwd.y + z * fwd.z, L = Math.hypot(x, y, z);
    if (d < 0.35 || d > reach) continue;
    const c = d / L, k = Math.min(1, Math.max(0, (c - 0.935) / 0.035)) * Math.min(1, (reach - d) / 1.2);
    if (k > 0.02 && (!best || k * (4 / (1 + d)) > best.s)) best = { d, k, s: k * (4 / (1 + d)), id: e.id };
  }
  return best;
}

export function buildLens(ctx, { people = () => [], tour = () => null } = {}) {
  const { viewer } = ctx; if (!viewer?.composer) return null;
  let host = null, pass = null, fx = null, on = true, k = 0, focus = 1 / 6, vf = 0, warm = 4, who = null; const fwd = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0), at = new THREE.Vector3(); let still = 0;
  const attach = () => {
    // (the viewer builds a new composer when its quality changes; without the ambient-occlusion pass there is no lens either)
    pass?.dispose(); pass = null; host = viewer.composer; if (!viewer.aoPass) return;
    fx = new LensEffect(); pass = new EffectPass(viewer.camera, fx); pass.name = 'braj-lens'; pass.enabled = false; warm = 4;
    host.addPass(pass, host.passes.indexOf(viewer.aoPass) + 1);
  };
  const api = {
    get enabled() { return on; }, get active() { return Boolean(pass?.enabled) && k > 0.01; }, get strength() { return k; }, get focus() { return 1 / focus; }, get subject() { return who; },
    setEnabled(v) { on = Boolean(v); return on; },
    update(dt) {
      if (viewer.composer !== host) attach(); if (!pass) return;
      dt = Math.min(dt, 0.1); const c = viewer.camera, p = c.position; c.getWorldDirection(fwd);
      const moved = p.distanceTo(last) / Math.max(dt, 1e-3); last.copy(p); still = moved < 0.35 ? still + dt : 0;
      const T = tour(), s = subjectOf(people(), p, fwd, T?.playing ? 14 : 5.5); let want = 0, f = null; who = s?.id || null;
      if (T?.playing) { want = 1; const q = T.target; f = s && s.k > 0.5 ? s.d : q ? Math.max(1, at.copy(q).sub(p).dot(fwd)) : 12; }
      else if (s && (viewer.mode === 'walk' ? s.d < 3.4 : true)) { want = s.k * (still > 0.15 || moved < 1.2 ? 0.95 : 0.35); f = s.d; }
      if (!on) want = 0;
      k += (want - k) * (1 - Math.exp(-dt * (want > k ? 3.2 : 4.5)));
      // pulling focus: a critically damped spring in dioptres
      if (f) { const g = 1 / f, w = 7; if (k < 0.03) { focus = g; vf = 0; } vf += (w * w * (g - focus) - 2 * w * vf) * dt; focus += vf * dt; }
      const h = viewer.renderer.domElement.height || 1080, gain = lensGain(1 / Math.max(0.02, focus), h) * k;
      fx.uniforms.get('uLens').value.set(focus, gain, Math.max(1, Math.min(11 * h / 1080, gain * 0.7)), 0.05 * focus);
      if (warm > 0) { warm--; pass.enabled = true; } else pass.enabled = gain > 0.4;      // (compiled in the first frames, never in mid-walk)
    },
    telemetry: () => ({ active: api.active, strength: +k.toFixed(2), focus: +(1 / focus).toFixed(2), subject: who }),
    dispose() { if (pass && host === viewer.composer) host.removePass?.(pass); pass?.dispose(); pass = null; },
  };
  return api;
}
