// Sound of Braj, all synthesised on the engine's own audio graph (lake-city/audio.js): a bansuri heard from where it is
// played, a tanpura under it, and the call of a peacock. Nothing is created until the visitor turns the sound on.
const SA = 293.66;                                            // D: a medium bamboo flute
const HZ = (semi) => SA * 2 ** (semi / 12);
// Phrases in Bhupali and Yaman (semitones from Sa, beats, glide into the note): slow, with long-held notes.
export const BANSURI_PHRASES = Object.freeze([
  [[7, 1.4, 0], [9, 0.7, 0.3], [12, 2.4, 0.5], [9, 0.8, 0.2], [7, 1.8, 0.3]],
  [[4, 0.9, 0], [7, 0.9, 0.2], [9, 0.6, 0.1], [7, 0.6, 0.1], [4, 1.0, 0.3], [2, 1.0, 0.2], [0, 2.6, 0.4]],
  [[0, 0.8, 0], [2, 0.8, 0.2], [4, 1.6, 0.4], [2, 0.5, 0.1], [4, 0.6, 0.1], [7, 2.4, 0.5]],
  [[12, 1.6, 0.3], [14, 0.7, 0.2], [16, 1.6, 0.4], [14, 0.6, 0.1], [12, 1.2, 0.3], [9, 0.8, 0.2], [7, 2.2, 0.4]],
  [[7, 0.5, 0], [9, 0.5, 0.1], [7, 0.5, 0.1], [4, 0.9, 0.2], [2, 0.9, 0.2], [4, 0.6, 0.1], [2, 0.6, 0.1], [0, 2.8, 0.5]],
  [[4, 1.0, 0], [6, 1.0, 0.3], [7, 1.8, 0.2], [11, 0.9, 0.3], [9, 0.9, 0.2], [7, 2.4, 0.4]],
]);

export function createBrajSound(audio, { flute = null, tanpura = 0.5 } = {}) {
  let bus = null, pan = null, noise = null, next = 0, phrase = 0, drone = null, disposed = false, at = flute, level = 1;
  const ready = () => !disposed && audio?.enabled && audio.ctx && audio.masterGain;
  const makePan = (p, ref, max, roll) => { const q = audio._makePanner(audio.ctx, p[0], p[1], p[2], ref, max, roll); q.connect(audio.masterGain); if (audio.reverbSend) q.connect(audio.reverbSend); return q; };
  const noiseBuf = () => { if (noise) return noise; const c = audio.ctx, b = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return (noise = b); };
  const build = () => {
    const c = audio.ctx; bus = c.createGain(); bus.gain.value = 0.0; pan = makePan(at, 5, 95, 1.1); bus.connect(pan);
    // the drone: Pa Sa' Sa' Sa plucked round and round, very soft, everywhere under the flute
    drone = c.createGain(); drone.gain.value = 0; drone.connect(pan);
  };
  const note = (f0, f1, t, len, glide, amp) => {
    const c = audio.ctx, g = c.createGain(), end = t + len; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.09); g.gain.setValueAtTime(amp * 0.92, Math.max(t + 0.1, end - 0.16)); g.gain.linearRampToValueAtTime(0, end + 0.05); g.connect(bus);
    const lfo = c.createOscillator(), depth = c.createGain(); lfo.frequency.value = 5.1; depth.gain.setValueAtTime(0, t); depth.gain.linearRampToValueAtTime(f1 * 0.006, t + Math.min(len * 0.7, 0.9)); lfo.connect(depth); lfo.start(t); lfo.stop(end + 0.1);
    for (const [m, a, type] of [[1, 0.8, 'sine'], [2, 0.17, 'sine'], [3, 0.07, 'sine'], [1.003, 0.1, 'triangle']]) { const o = c.createOscillator(), k = c.createGain(); o.type = type; k.gain.value = a; o.frequency.setValueAtTime(f0 * m, t); o.frequency.exponentialRampToValueAtTime(f1 * m, t + Math.max(0.02, glide)); depth.connect(o.frequency); o.connect(k).connect(g); o.start(t); o.stop(end + 0.1); }
    const n = c.createBufferSource(), bp = c.createBiquadFilter(), k = c.createGain(); n.buffer = noiseBuf(); n.loop = true; bp.type = 'bandpass'; bp.frequency.value = f1 * 2.4; bp.Q.value = 1.4; k.gain.setValueAtTime(0.09, t); k.gain.linearRampToValueAtTime(0.028, t + 0.2); n.connect(bp).connect(k).connect(g); n.start(t); n.stop(end + 0.1);
  };
  const pluck = (f, t, amp) => { const c = audio.ctx, g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 4.2); g.connect(drone); for (let m = 1; m <= 7; m++) { const o = c.createOscillator(), k = c.createGain(); o.frequency.value = f * m * (1 + m * m * 0.00004); k.gain.setValueAtTime(0.5 / m, t); k.gain.linearRampToValueAtTime(m > 2 ? 0.62 / m : 0.3 / m, t + 0.5 + m * 0.12); k.gain.exponentialRampToValueAtTime(0.0005, t + 4.2 - m * 0.25); o.connect(k).connect(g); o.start(t); o.stop(t + 4.3); } };
  return {
    get playing() { return Boolean(bus); },
    setFlute(p) { at = p; if (pan && p) { if (pan.positionX) { pan.positionX.value = p[0]; pan.positionY.value = p[1]; pan.positionZ.value = p[2]; } else pan.setPosition?.(p[0], p[1], p[2]); } },
    setLevel(k) { level = k; },
    /** A peacock's call: two notes sliding up and falling away. */
    call(p) {
      if (!ready()) return false; const c = audio.ctx, out = makePan(p, 7, 120, 1.0), t0 = c.currentTime + 0.05;
      for (let i = 0; i < 2 + (Math.random() < 0.4 ? 1 : 0); i++) { const t = t0 + i * 0.92, g = c.createGain(), f = c.createBiquadFilter(), o = c.createOscillator(), o2 = c.createOscillator(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.1; o.type = 'sawtooth'; o2.type = 'square'; for (const [q, m] of [[o, 1], [o2, 1.006]]) { q.frequency.setValueAtTime(520 * m, t); q.frequency.exponentialRampToValueAtTime(980 * m, t + 0.24); q.frequency.exponentialRampToValueAtTime(610 * m, t + 0.72); q.connect(f); q.start(t); q.stop(t + 0.8); } g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045, t + 0.12); g.gain.linearRampToValueAtTime(0.03, t + 0.45); g.gain.linearRampToValueAtTime(0, t + 0.76); f.connect(g).connect(out); }
      setTimeout(() => { try { out.disconnect(); } catch { /* closed */ } }, 4500); return true;
    },
    /** A bronze temple bell: inharmonic partials, the high ones gone first, the hum left behind. */
    bell(p, f = 392, amp = 0.16) {
      if (!ready()) return false; const c = audio.ctx, out = makePan(p, 6, 110, 1.1), t = c.currentTime + 0.02;
      for (const [m, a, d] of [[0.5, 0.5, 6.5], [1, 1, 5.2], [1.19, 0.55, 3.8], [1.5, 0.4, 2.8], [2, 0.5, 2.1], [2.74, 0.26, 1.3], [3.76, 0.16, 0.8], [5.4, 0.09, 0.4]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * amp, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05); }
      setTimeout(() => { try { out.disconnect(); } catch { /* closed */ } }, 7500); return true;
    },
    /** Keeps the next phrase scheduled; `on`: the flute player is awake and near. */
    update(on = true) {
      if (!at) return; if (!ready()) { if (bus) { bus.gain.value = 0; if (drone) drone.gain.value = 0; } return; }
      const c = audio.ctx; if (!bus) build(); const t = c.currentTime; bus.gain.setTargetAtTime(on ? 0.085 * level : 0, t, 0.6); drone.gain.setTargetAtTime(on ? 0.02 * tanpura * level : 0, t, 0.8);
      if (!on || t < next) return;
      const P = BANSURI_PHRASES[phrase++ % BANSURI_PHRASES.length]; let q = t + 0.15, prev = HZ(P[0][0]); const beat = 0.62;
      for (const [semi, beats, glide] of P) { const f = HZ(semi); note(prev, f, q, beats * beat, glide * 0.4, 0.5); q += beats * beat; prev = f; }
      for (let b = 0; b < (q - t) / 1.15; b++) pluck([HZ(-5) / 2, SA / 2, SA / 2, SA / 4][b % 4], t + 0.1 + b * 1.15, 0.5);
      next = q + 0.9 + Math.random() * 1.6;
    },
    dispose() { disposed = true; try { bus?.disconnect(); drone?.disconnect(); pan?.disconnect(); } catch { /* closed */ } bus = null; },
  };
}
