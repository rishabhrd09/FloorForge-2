// Dream Lake City — story mode music and foley, synthesised with Web Audio (no samples, no network).
// Plugs into the city's LakeCityAudio context (its master bus and valley reverb send) and only exists while an
// episode is playing with "Ambient sound" on: start() builds a small bus, stop() fades it and lets every node go.
//   bansuri   breathy triangle + sine body, band-passed breath noise, delayed vibrato, glides and grace notes
//   tanpura   four plucked strings (Pa Sa' Sa' Sa) on a slow cycle, rich sawtooth through a soft low-pass
//   ghungroo  anklet bells: clusters of tiny inharmonic metal partials on each dance step
//   calf bell brass bell partials on hoof falls; clap; swing creak; a peacock's call
// The scheduler runs on the episode clock, so the same note list drives the picture (fingering, petals) and the sound.

const BASE_SA = 261.63 * 1.12246; // Sa ~ D4, a comfortable middle-octave bansuri key
const hz = (semi) => BASE_SA * 2 ** (semi / 12);

export class StoryAudio {
  constructor(lcAudio) {
    this.la = lcAudio;
    this.bus = null; this.wet = null; this.noise = null; this.ctx = null;
    this.live = 0;
    this.tel = { starts: 0, stops: 0, notes: 0, graces: 0, glides: 0, bells: 0, calfBells: 0, claps: 0, creaks: 0, drones: 0, calls: 0, lastNoteAt: -1, live: 0, running: false };
    this.score = null; this.next = 0; this.epT = 0; this.droneNext = 0; this.droneOn = false; this.prevSemi = null;
  }

  get running() { return Boolean(this.bus); }

  /** Build the bus if the city's sound is on (call from an episode start, i.e. after a user gesture). */
  start() {
    const la = this.la;
    if (this.bus || !la?.enabled) return false;
    la._init?.();
    const ctx = la.ctx;
    if (!ctx || !la.masterGain) return false;
    this.ctx = ctx;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0, ctx.currentTime);
    bus.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 1.2);
    bus.connect(la.masterGain);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    bus.connect(wet);
    if (la.reverbSend) wet.connect(la.reverbSend);
    // one second of white noise for breath, bells' strike and creaks
    const len = ctx.sampleRate;
    const nb = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = nb.getChannelData(0);
    let s = 0x9e3779b9;
    for (let i = 0; i < len; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = ((s >>> 0) / 4294967296) * 2 - 1; }
    this.noise = nb; this.bus = bus; this.wet = wet;
    this.tel.starts++; this.tel.running = true;
    return true;
  }

  stop() {
    if (!this.bus) return;
    const ctx = this.ctx, bus = this.bus, wet = this.wet, t = ctx.currentTime;
    bus.gain.cancelScheduledValues(t);
    bus.gain.setValueAtTime(bus.gain.value, t);
    bus.gain.linearRampToValueAtTime(0, t + 0.6);
    this.bus = null; this.wet = null; this.noise = null; this.score = null; this.droneOn = false;
    setTimeout(() => { try { bus.disconnect(); wet.disconnect(); } catch { /* already gone */ } }, 900);
    this.tel.stops++; this.tel.running = false;
  }

  /** Attach an episode score (the same object the director reads for fingering). epT = episode time now. */
  setScore(score, epT) {
    this.score = score; this.next = 0; this.prevSemi = null;
    this.droneOn = Boolean(score?.drone); this.droneNext = Math.max(epT, score ? score.at - 2.5 : epT);
  }

  /** Called every frame while an episode plays, with its clock; schedules whatever falls in the next 0.3 s. */
  update(epT, timing) {
    this.epT = epT;
    if (!this.bus) return;
    const ctx = this.ctx, now = ctx.currentTime, ahead = 0.3;
    const sc = this.score;
    if (sc && timing) {
      const notes = sc.phrase.notes;
      while (this.next < notes.length) {
        const n = notes[this.next];
        const t0 = timing.timeOf(n.beat);
        if (t0 > epT + ahead) break;
        if (t0 >= epT - 0.05) this._flute(now + Math.max(0, t0 - epT), n, timing.beatLen() * n.len);
        this.next++;
      }
    }
    if (this.droneOn && sc) {
      const end = sc.endT ?? Infinity;
      if (this.droneNext < epT - 0.5) this.droneNext += Math.ceil((epT - this.droneNext) / 1.05) * 1.05; // after a seek: no burst of stale plucks
      while (this.droneNext < epT + ahead && this.droneNext < end + 3) { this._tanpura(now + Math.max(0, this.droneNext - epT), this.tel.drones); this.droneNext += 1.05; }
    }
  }

  _track(node) { this.live++; this.tel.live = this.live; node.onended = () => { this.live--; this.tel.live = this.live; }; }

  _flute(t, n, dur) {
    const ctx = this.ctx, f = hz(n.semi);
    dur = Math.max(0.18, dur * 0.97);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.16, t + 0.06);
    env.gain.setTargetAtTime(0.12, t + 0.08, 0.25);
    env.gain.setTargetAtTime(0.0001, t + dur - 0.05, 0.06);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.min(5200, f * 5); lp.Q.value = 0.4;
    env.connect(lp).connect(this.bus);
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain();
    o1.type = 'triangle'; o2.type = 'sine'; g2.gain.value = 0.55;
    const start = this.prevSemi !== null && n.glide ? hz(this.prevSemi) : f;
    for (const o of [o1, o2]) {
      o.frequency.setValueAtTime(start, t);
      if (n.glide) o.frequency.exponentialRampToValueAtTime(f, t + Math.min(0.22, dur * 0.4));
      else o.frequency.setValueAtTime(f, t);
    }
    if (n.grace) {
      // a quick grace note from the next tone above
      const gF = hz(n.semi + 2);
      for (const o of [o1, o2]) { o.frequency.setValueAtTime(gF, t); o.frequency.setValueAtTime(f, t + 0.075); }
      this.tel.graces++;
    }
    if (n.glide) this.tel.glides++;
    // delayed vibrato on held notes
    const lfo = ctx.createOscillator(), lg = ctx.createGain();
    lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(dur > 0.6 ? f * 0.011 : f * 0.003, t + Math.min(0.7, dur * 0.7));
    lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    o1.connect(env); o2.connect(g2).connect(env);
    // breath: band-passed noise riding the same envelope, a little puff at the onset
    const br = ctx.createBufferSource(); br.buffer = this.noise; br.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2.1; bp.Q.value = 1.4;
    const bg = ctx.createGain(); bg.gain.setValueAtTime(0.0001, t); bg.gain.linearRampToValueAtTime(0.10, t + 0.03); bg.gain.setTargetAtTime(0.035, t + 0.05, 0.08); bg.gain.setTargetAtTime(0.0001, t + dur - 0.05, 0.05);
    br.connect(bp).connect(bg).connect(lp);
    const end = t + dur + 0.4;
    for (const s of [o1, o2, lfo, br]) { s.start(t, s === br ? (((n.semi * 0.037) % 0.9) + 0.9) % 0.9 : undefined); s.stop(end); }
    this._track(o1);
    this.prevSemi = n.semi;
    this.tel.notes++; this.tel.lastNoteAt = this.epT;
  }

  _tanpura(t, i) {
    const ctx = this.ctx;
    const semi = [7 - 12, 0, 0, -12][i % 4];
    const f = hz(semi) / 2;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = f * 1.0028; // jivari shimmer
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2.2;
    lp.frequency.setValueAtTime(f * 14, t); lp.frequency.exponentialRampToValueAtTime(f * 3, t + 2.6);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.032, t + 0.03); g.gain.setTargetAtTime(0.0001, t + 0.1, 1.3);
    o.connect(lp); o2.connect(lp); lp.connect(g).connect(this.bus);
    o.start(t); o2.start(t); o.stop(t + 4.2); o2.stop(t + 4.2);
    this._track(o);
    this.tel.drones++;
  }

  _strike(t, partials, gain, decay, pan = 0) {
    if (!this.bus) return;
    const ctx = this.ctx;
    const out = ctx.createGain(); out.gain.value = gain;
    let dest = out;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; out.connect(p); p.connect(this.bus); } else out.connect(this.bus);
    let first = null;
    for (const [f, a, dk] of partials) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + decay * dk);
      o.connect(g).connect(dest); o.start(t); o.stop(t + decay * dk + 0.05);
      if (!first) { first = o; this._track(o); }
    }
  }

  /** anklet bells on a dance step */
  bells(strength = 1, pan = 0) {
    if (!this.bus) return;
    const t = this.ctx.currentTime + 0.005;
    for (let k = 0; k < 3; k++) {
      const b = 4200 + ((this.tel.bells * 977 + k * 1531) % 2600);
      this._strike(t + k * 0.012, [[b, 0.5, 1], [b * 2.41, 0.25, 0.6], [b * 3.9, 0.12, 0.4]], 0.05 * strength, 0.32, pan);
    }
    this.tel.bells++;
  }

  calfBell(pan = 0) {
    if (!this.bus) return;
    const t = this.ctx.currentTime + 0.005, b = 880 + (this.tel.calfBells % 3) * 90;
    this._strike(t, [[b, 0.6, 1], [b * 2.76, 0.3, 0.55], [b * 5.4, 0.12, 0.3]], 0.035, 1.1, pan);
    this.tel.calfBells++;
  }

  clap() {
    if (!this.bus) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.005;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(bp).connect(g).connect(this.bus); src.start(t, (this.tel.claps * 0.13) % 0.8); src.stop(t + 0.12);
    this._track(src);
    this.tel.claps++;
  }

  /** wooden creak at the end of a swing's arc; amount 0..1 */
  creak(amount = 1) {
    if (!this.bus) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.005, dur = 0.28 + 0.12 * amount;
    const src = ctx.createBufferSource(); src.buffer = this.noise;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 9;
    bp.frequency.setValueAtTime(420, t); bp.frequency.linearRampToValueAtTime(610, t + dur);
    const am = ctx.createOscillator(); am.frequency.value = 34; const ag = ctx.createGain(); ag.gain.value = 0.5;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09 * amount, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    am.connect(ag).connect(g.gain);
    src.connect(bp).connect(g).connect(this.bus);
    src.start(t, (this.tel.creaks * 0.21) % 0.7); src.stop(t + dur + 0.05); am.start(t); am.stop(t + dur + 0.05);
    this._track(src);
    this.tel.creaks++;
  }

  /** a peacock's two-note call, far off */
  peacockCall(pan = 0) {
    if (!this.bus) return;
    const ctx = this.ctx, t0 = ctx.currentTime + 0.02;
    for (let k = 0; k < 2; k++) {
      const t = t0 + k * 0.5;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(820, t); o.frequency.exponentialRampToValueAtTime(1350, t + 0.08); o.frequency.exponentialRampToValueAtTime(980, t + 0.34);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 2.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.05, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      let tail = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p; }
      o.connect(bp).connect(g); tail.connect(this.bus); o.start(t); o.stop(t + 0.45);
      this._track(o);
    }
    this.tel.calls++;
  }

  telemetry() { return { ...this.tel, ctx: Boolean(this.la?.ctx), soundOn: Boolean(this.la?.enabled) }; }
  dispose() { this.stop(); }
}
