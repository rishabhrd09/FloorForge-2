// What a boat sounds like from inside it: water running along the planks, the launch's low engine, and for the rowing
// boat each blade going in, the pull, the knock of the oar in its lock and the drops that fall from the blade. All made
// from one second of noise and a few oscillators, nothing to download. Sounds follow the physics, not a loop: a blade
// that never touches the water stays silent.
export class BoatAudio {
  constructor(audio) { this.audio = audio; this.n = null; this._drive = [0, 0]; }

  _build(ctx, out) {
    const len = Math.floor(ctx.sampleRate * 1.7), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0); let s = 9, b = 0;
    for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; b = b * 0.55 + (s / 1073741824 - 1) * 0.45; d[i] = b; }
    const bus = ctx.createGain(); bus.gain.value = 1; bus.connect(out);
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const rushF = ctx.createBiquadFilter(); rushF.type = 'bandpass'; rushF.frequency.value = 500; rushF.Q.value = 0.55;
    const gurgleF = ctx.createBiquadFilter(); gurgleF.type = 'bandpass'; gurgleF.frequency.value = 260; gurgleF.Q.value = 2.4;
    const rush = ctx.createGain(), gurgle = ctx.createGain(); rush.gain.value = gurgle.gain.value = 0;
    src.connect(rushF).connect(rush).connect(bus); src.connect(gurgleF).connect(gurgle).connect(bus); src.start();
    const eF = ctx.createBiquadFilter(); eF.type = 'lowpass'; eF.frequency.value = 190; eF.Q.value = 0.8;
    const eng = ctx.createGain(); eng.gain.value = 0; eF.connect(eng).connect(bus);
    const o = [1, 2.01, 3.02].map((k, i) => { const x = ctx.createOscillator(), g = ctx.createGain(); x.type = i ? 'triangle' : 'sawtooth'; x.frequency.value = 38 * k; g.gain.value = [0.5, 0.35, 0.16][i]; x.connect(g).connect(eF); x.start(); return [x, k]; });
    this.n = { ctx, buf, bus, src, rushF, rush, gurgleF, gurgle, eF, eng, o };
  }

  _burst(t, dur, f0, f1, q, g, attack = 0.012) {
    const { ctx, buf, bus } = this.n, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), a = ctx.createGain(); s.buffer = buf; s.loop = true;
    f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + attack); a.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(a).connect(bus); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }
  _tone(t, dur, f0, f1, g) {
    const { ctx, bus } = this.n, x = ctx.createOscillator(), a = ctx.createGain(); x.frequency.setValueAtTime(f0, t); x.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.006); a.gain.exponentialRampToValueAtTime(0.0001, t + dur); x.connect(a).connect(bus); x.start(t); x.stop(t + dur + 0.02);
  }

  /** s: { active, craft, speed (m/s), throttle, stroke: {port, star: {drive}}, blades (entries this frame), frozen } */
  update(s) {
    const A = this.audio, ctx = A?.ctx; if (!ctx || !A.enabled || !A.masterGain) return;
    if (!this.n) { if (!s.active) return; try { this._build(ctx, A.masterGain); } catch { this.n = null; return; } }
    const N = this.n; if (N.ctx !== ctx) { this.n = null; return; }
    const t = ctx.currentTime, v = s.active && !s.frozen ? Math.abs(s.speed) : 0, launch = s.craft === 'riva', to = (p, x, k = 0.12) => p.setTargetAtTime(x, t, k);
    to(N.rush.gain, Math.min(0.085, 0.0032 * Math.pow(v, 1.5)) * (launch ? 1 : 1.8)); to(N.rushF.frequency, 380 + v * 115);
    to(N.gurgle.gain, s.active ? Math.min(0.030, 0.006 + 0.004 * v) * (0.75 + 0.25 * Math.sin(t * 2.3) * Math.sin(t * 0.9)) : 0);
    const th = launch && s.active ? Math.abs(s.throttle || 0) : 0; to(N.eng.gain, launch && s.active ? 0.022 + 0.045 * th : 0, 0.25);
    const rpm = 34 + 26 * th + 3.2 * v; for (const [x, k] of N.o) to(x.frequency, rpm * k, 0.22); to(N.eF.frequency, 150 + 170 * th + 12 * v, 0.2);
    if (!launch && s.active && s.stroke && !s.frozen) {
      if (s.blades > 0) { // in goes the blade: a soft hollow plop, then the pull
        this._burst(t, 0.20, 900, 320, 0.9, 0.060); this._tone(t + 0.02, 0.10, 210, 95, 0.040); this._burst(t + 0.10, 0.62, 520, 900, 0.7, 0.020, 0.18);
        this._tone(t + 0.03, 0.05, 170 + 25 * Math.random(), 120, 0.030); this._burst(t + 0.03, 0.05, 1500, 700, 3, 0.012);
      }
      [s.stroke.port, s.stroke.star].forEach((b, i) => {
        if (this._drive[i] > 0.1 && b.drive <= 0.1) { // out it comes, and drips
          this._burst(t, 0.16, 700, 1500, 1.0, 0.018); for (let k = 0; k < 4; k++) { const f = 850 + 900 * Math.random(); this._tone(t + 0.12 + 0.11 * k + 0.07 * Math.random(), 0.045, f, f * 1.35, 0.012 * (1 - k * 0.18)); }
        }
        this._drive[i] = b.drive;
      });
    }
  }

  dispose() { const N = this.n; if (!N) return; try { N.src.stop(); N.o.forEach(([x]) => x.stop()); N.bus.disconnect(); } catch { /* the context may already be closed */ } this.n = null; }
}
