// Muted-by-default procedural Web Audio API ambience for Villa Lago (zero external audio files!).
// Synthesizes gentle rain patter, soft lakeside breeze, quiet Activa hum, and a polite scooter horn.
export class LakeCityAudio {
  constructor() {
    this.enabled = false;
    this.ctx = null;
    this.rainGain = null;
    this.breezeGain = null;
    this.scooterOsc = null;
    this.scooterGain = null;
  }

  _init() {
    if (this.ctx || typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;
      // 2-second looping pink-ish noise buffer
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d[i] = (b0 + b1 + b2 + w * 0.018) * 1.4;
      }
      // Rain layer (band-passed crisp patter)
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = buf; rSrc.loop = true;
      const rFilt = ctx.createBiquadFilter();
      rFilt.type = 'bandpass'; rFilt.frequency.value = 1450; rFilt.Q.value = 0.55;
      this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
      rSrc.connect(rFilt).connect(this.rainGain).connect(ctx.destination);
      rSrc.start();

      // Gentle lakeside breeze / lapping water layer
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = buf; bSrc.loop = true;
      const bFilt = ctx.createBiquadFilter();
      bFilt.type = 'lowpass'; bFilt.frequency.value = 340;
      this.breezeGain = ctx.createGain(); this.breezeGain.gain.value = 0;
      bSrc.connect(bFilt).connect(this.breezeGain).connect(ctx.destination);
      bSrc.start();

      // Whisper-quiet Activa electric/4-stroke purr
      this.scooterOsc = ctx.createOscillator();
      this.scooterOsc.type = 'triangle';
      this.scooterOsc.frequency.value = 54;
      const sFilt = ctx.createBiquadFilter();
      sFilt.type = 'lowpass'; sFilt.frequency.value = 180;
      this.scooterGain = ctx.createGain(); this.scooterGain.gain.value = 0;
      this.scooterOsc.connect(sFilt).connect(this.scooterGain).connect(ctx.destination);
      this.scooterOsc.start();
    } catch {
      this.ctx = null;
    }
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (this.enabled) {
      this._init();
      this.ctx?.resume?.().catch(() => {});
    } else if (this.ctx) {
      const t = this.ctx.currentTime;
      this.rainGain?.gain.setTargetAtTime(0, t, 0.15);
      this.breezeGain?.gain.setTargetAtTime(0, t, 0.15);
      this.scooterGain?.gain.setTargetAtTime(0, t, 0.10);
    }
  }

  update(rain = 0, scooterActive = false, scooterSpeedKmh = 0) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.rainGain?.gain.setTargetAtTime(rain * 0.11, t, 0.25);
    this.breezeGain?.gain.setTargetAtTime(0.032 + rain * 0.015, t, 0.3);
    if (this.scooterGain && this.scooterOsc) {
      const sp = Math.max(0, scooterSpeedKmh);
      this.scooterOsc.frequency.setTargetAtTime(48 + sp * 3.1, t, 0.08);
      this.scooterGain.gain.setTargetAtTime(scooterActive ? 0.016 + Math.min(0.032, sp * 0.001) : 0, t, 0.08);
    }
  }

  beepHorn() {
    if (!this.enabled) return;
    this._init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.setValueAtTime(545, t + 0.08);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.06, t + 0.018);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  dispose() {
    try { this.ctx?.close?.(); } catch {}
    this.ctx = null;
  }
}
