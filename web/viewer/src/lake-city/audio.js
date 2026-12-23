// Spatial 3D HRTF Web Audio engine for Villa Lago (Bungalow Lake City).
// Hybrid Option C: works 100% offline with procedural synthesis AND upgrades seamlessly
// when optional dry mono 48 kHz OGG-Opus foley clips are loaded over HTTP.
//
// Features:
//   - 3D HRTF PannerNode emitters (Hohematte fountain, Bellagio fountain, NE waterfall,
//     Ponte dei Fiori Aare rapids, dynamic nearest shoreline lap, Campanile valley bell; the market's simmering
//     patila, steam hiss, wind chime and bazaar murmur) and the chai ritual's positional one-shots
//   - Procedural stereo ConvolverNode outdoor alpine valley reverb (RT60 ~ 1.4 s)
//   - Honda Activa 110cc CVT acoustics (idle 1700 RPM, clutch 2800 RPM, cruise 4800-6200 RPM)
//   - Surface-specific footstep & tire-roll foley driven by sampler.surfaceAt(x, y)
//   - Deterministic trigger telemetry ring buffer for automated locomotion tests
import * as THREE from 'three';

const SURFACE_PROFILES = {
  hexpaver:  { freq: 620,  q: 1.9, dur: 0.075, click: 0.55, tireFreq: 420, tireGain: 0.022 },
  cobble:    { freq: 760,  q: 2.2, dur: 0.068, click: 0.72, tireFreq: 540, tireGain: 0.032 },
  stone:     { freq: 880,  q: 2.5, dur: 0.064, click: 0.68, tireFreq: 380, tireGain: 0.018 },
  wood_deck: { freq: 290,  q: 3.1, dur: 0.095, click: 0.42, tireFreq: 260, tireGain: 0.028 },
  gravel:    { freq: 1850, q: 0.9, dur: 0.115, click: 0.35, tireFreq: 1450, tireGain: 0.038 },
  grass:     { freq: 520,  q: 0.7, dur: 0.105, click: 0.12, tireFreq: 310, tireGain: 0.016 },
  interior:  { freq: 540,  q: 2.6, dur: 0.062, click: 0.48, tireFreq: 320, tireGain: 0.012 },
  ice:       { freq: 2350, q: 1.35, dur: 0.120, click: 0.28, tireFreq: 1680, tireGain: 0.036 },
  water:     { freq: 1120, q: 0.65, dur: 0.145, click: 0.18, tireFreq: 980, tireGain: 0.044 },
};

// Static 3D HRTF emitter coordinates in FloorForge Z-up -> converted to Three.js Y-up (x, z, -y).
const EMITTER_DEFS = [
  { id: 'hohematte_fountain', pos: [16.0, 0.5, 148.0],    refDist: 4.5,  maxDist: 65,  rolloff: 1.4, filt: 'bandpass', freq: 1380, q: 0.55, gain: 0.095, clip: 'fountain' },
  { id: 'bellagio_fountain',  pos: [-42.0, 0.8, 16.5],    refDist: 4.5,  maxDist: 65,  rolloff: 1.4, filt: 'bandpass', freq: 1260, q: 0.58, gain: 0.090, clip: 'fountain' },
  { id: 'ne_waterfall',       pos: [58.5, 1.6, -107.5],   refDist: 6.5,  maxDist: 95,  rolloff: 1.25, filt: 'lowpass',  freq: 920,  q: 0.45, gain: 0.140, clip: 'waterfall' },
  { id: 'aare_rapids',        pos: [-139.0, -1.2, 75.8],  refDist: 6.0,  maxDist: 85,  rolloff: 1.3, filt: 'bandpass', freq: 680,  q: 0.48, gain: 0.115, clip: 'aare_rapids' },
  { id: 'shore_lap',          pos: [0.0, -1.2, 24.0],     refDist: 3.5,  maxDist: 42,  rolloff: 1.5, filt: 'lowpass',  freq: 460,  q: 0.65, gain: 0.055, clip: 'shore_lap' },
];

// The market's positional sounds (procedural; positions come from the built market via setMarketSources):
//   chai_simmer      the tapri's patila: a low rolling boil (band-passed noise breathing slowly) and bubble pops
//   chai_steam_hiss  the same pot's thin steam hiss (high-passed noise)
//   wind_chimes      the tapri's brass chime: tuned tubes struck at random, more often in a stronger wind
//   bazaar_bed       the square's murmur round the flower cart: voices too far off to make out, by day
export const MARKET_EMITTER_DEFS = Object.freeze([
  { id: 'chai_simmer', at: 'simmer', refDist: 0.9, maxDist: 24, rolloff: 1.6, gain: 0.06, filt: 'bandpass', freq: 380, q: 1.1 },
  { id: 'chai_steam_hiss', at: 'simmer', refDist: 0.7, maxDist: 14, rolloff: 1.8, gain: 0.014, filt: 'highpass', freq: 4200, q: 0.7 },
  { id: 'wind_chimes', at: 'chimes', refDist: 1.6, maxDist: 36, rolloff: 1.3, gain: 1.0 },
  { id: 'bazaar_bed', at: 'bazaar', refDist: 6.0, maxDist: 52, rolloff: 1.15, gain: 0.032, filt: 'bandpass', freq: 520, q: 0.9 },
]);
// A chime's tubes: a pentatonic set (C6 D6 E6 G6 A6), each ringing with a free bar's first three modes.
const CHIME_NOTES = [1046.5, 1174.7, 1318.5, 1568.0, 1760.0];
const CHIME_MODES = [[1.0, 1.0, 3.2], [2.756, 0.42, 1.6], [5.404, 0.18, 0.7]];
// How busy the square is by the clock: empty before dawn and late at night.
export function bazaarLevel(hour) {
  if (!Number.isFinite(hour)) return 1;
  const h = ((hour % 24) + 24) % 24;
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return ss(6.5, 8.5, h) * (1 - ss(21.0, 23.0, h));
}

export function computeActivaCvtRpm(speedKmh, throttle = 0) {
  const sp = Math.max(0, Number(speedKmh) || 0);
  const thr = Math.max(0, Math.min(1, Number(throttle) || 0));
  if (sp < 0.8) return 1700 + thr * 650; // smooth 110cc idle ~1,700 RPM
  if (sp < 8.0) {
    // Centrifugal clutch engagement ramp (1,700 -> 2,800 -> 3,600 RPM around 6-8 km/h)
    const t = (sp - 0.8) / 7.2;
    return 1700 + t * 1850 + thr * 420;
  }
  if (sp <= 25.0) {
    const t = (sp - 8.0) / 17.0;
    return 3550 + t * 1250 + thr * 380;
  }
  // Cruise / variator overdrive band (4,800 - 6,200 RPM at 25-42 km/h)
  const t = Math.min(1.15, (sp - 25.0) / 17.0);
  return 4800 + t * 1400 + thr * 280;
}

// Non-positional ambience beds. Each starts as procedural filtered noise and is swapped for its OGG-Opus loop once
// that clip decodes (HTTP mode only; offline/file:// keeps the procedural bed). `trim` loudness-matches the clip to
// the procedural layer it replaces (A-weighted RMS), so the existing level/fade logic in update() works for both.
const AMBIENCE_BEDS = {
  rain_bed: { gainKey: 'rainGain', trim: 1.39 }, // follows the rain level: silent when dry, smooth fades
  breeze: { gainKey: 'breezeGain', trim: 1.3 },  // gentle constant lakeside air at a low level
};

export class LakeCityAudio {
  // Optional seams (tests / embedding): an AudioContext class and a fetch implementation. Defaults to the browser's.
  constructor({ AudioContextClass = null, fetchImpl = null } = {}) {
    this._AudioContextClass = AudioContextClass;
    this._fetchImpl = fetchImpl;
    this.enabled = false;
    this.ctx = null;
    this.masterGain = null;
    this.reverbSend = null;
    this.convolver = null;
    this.rainGain = null;
    this.breezeGain = null;
    // Active source per ambience bed id: { src, kind: 'procedural' | 'clip', fade }
    this._beds = new Map();
    // Honda Activa CVT multi-harmonic engine + belt + tire nodes
    this.cvtOsc1 = null;
    this.cvtOsc2 = null;
    this.cvtOsc3 = null;
    this.cvtFilt = null;
    this.cvtGain = null;
    this.beltFilt = null;
    this.beltGain = null;
    this.tireFilt = null;
    this.tireGain = null;
    // 3D HRTF emitters
    this.emitters = new Map();
    this.bellPanner = null;
    this._noiseBuf = null;
    this._externalUrls = {};
    this._externalBufs = new Map();
    this._loadingClips = false;
    this._lastBellHour = -1;
    this._lastDiwaliChime = -1;
    this._lastFireworkBoom = -1;
    this._diwaliDroneGain = null;
    this._lastTireSurface = null;
    this._currentRpm = 1700;
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();
    // Telemetry ring buffer for automated testing (works even when audio muted in headless Chrome/Node)
    this.lastTriggers = [];
    this._surfaceCounts = new Map();
    // the market (setMarketSources): anchor positions, the chime's panner, scheduled strikes and pops
    this._marketAt = null;
    this._marketBuilt = false;
    this._nextChime = 0;
    this._nextBubble = 0;
    this._chimeStrikes = 0;
    this._bubblePops = 0;
    this._listenerPos = new THREE.Vector3(0, 1e6, 0);
    this._wind = 1;
  }

  /**
   * More looping emitters of the same shape as EMITTER_DEFS (scene coordinates), for worlds that bring their own water:
   * call before the sound is first turned on. `replaceBase` leaves the base city's own out.
   */
  addEmitters(defs, { replaceBase = false } = {}) {
    if (this.ctx || !defs?.length) return 0;
    const list = [...(this._extraDefs || []), ...defs.filter((d) => d?.id && Array.isArray(d.pos))];
    list.replaceBase = replaceBase || Boolean(this._extraDefs?.replaceBase);
    this._extraDefs = list;
    return list.length;
  }

  // Where the market's sounds come from, in scene coordinates ({ simmer, chimes, bazaar }: Vector3 or [x, y, z]).
  setMarketSources(at) {
    if (!at) return;
    const v = (p) => (p ? (Array.isArray(p) ? new THREE.Vector3(p[0], p[1], p[2]) : new THREE.Vector3(p.x, p.y, p.z)) : null);
    this._marketAt = { simmer: v(at.simmer), chimes: v(at.chimes), bazaar: v(at.bazaar) };
    if (this.ctx && !this._marketBuilt) this._buildMarketEmitters(this.ctx);
  }

  _marketDefs() {
    const at = this._marketAt;
    return at ? MARKET_EMITTER_DEFS.filter((d) => at[d.at]) : [];
  }

  _buildMarketEmitters(ctx) {
    if (this._marketBuilt || !this._marketAt || !this._noiseBuf) return;
    this._marketBuilt = true;
    const panners = new Map();
    for (const def of this._marketDefs()) {
      const p = this._marketAt[def.at];
      // one panner per place (the simmer and its hiss share the pot's)
      let panner = panners.get(def.at);
      if (!panner) {
        panner = this._makePanner(ctx, p.x, p.y, p.z, def.refDist, def.maxDist, def.rolloff);
        panner.connect(this.masterGain);
        panner.connect(this.reverbSend);
        panners.set(def.at, panner);
      }
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(panner);
      let src = null, filt = null;
      if (def.filt) {
        src = ctx.createBufferSource();
        src.buffer = this._noiseBuf;
        src.loop = true;
        filt = ctx.createBiquadFilter();
        filt.type = def.filt; filt.frequency.value = def.freq; filt.Q.value = def.q;
        // a slow swell (the boil rolling; the square's voices rising and falling) on an amplitude stage
        const am = ctx.createGain();
        am.gain.value = 0.78;
        const lfos = def.id === 'bazaar_bed' ? [[0.11, 0.12], [0.29, 0.08], [4.6, 0.05]] : def.id === 'chai_simmer' ? [[0.55, 0.16], [1.7, 0.06]] : [[0.23, 0.1]];
        for (const [hz, depth] of lfos) {
          const o = ctx.createOscillator();
          const d = ctx.createGain();
          o.frequency.value = hz * (0.9 + Math.random() * 0.2);
          d.gain.value = depth;
          o.connect(d).connect(am.gain);
          o.start();
        }
        src.connect(filt).connect(am).connect(gain);
        src.start(0, Math.random() * 2);
      }
      this.emitters.set(def.id, { def: { ...def, pos: [p.x, p.y, p.z] }, src, filt, gain, panner, market: true });
    }
  }

  // A wind-chime strike: one tube (its three modes), sometimes knocked again by its neighbour a moment later.
  _strikeChime(t, amp) {
    const em = this.emitters.get('wind_chimes');
    if (!em) return;
    const f0 = CHIME_NOTES[Math.floor(Math.random() * CHIME_NOTES.length)];
    for (const [mul, a, dec] of CHIME_MODES) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f0 * mul * (1 + (Math.random() - 0.5) * 0.002);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp * a, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      o.connect(g).connect(em.gain);
      o.start(t);
      o.stop(t + dec + 0.05);
    }
    this._chimeStrikes++;
  }

  // A bubble breaking the surface of the boiling chai: a short rising blip.
  _popBubble(t) {
    const em = this.emitters.get('chai_simmer');
    if (!em) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = 240 + Math.random() * 220;
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.9, t + 0.028);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18 + Math.random() * 0.2, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(em.gain);
    o.start(t);
    o.stop(t + 0.06);
    this._bubblePops++;
  }

  // The chai ritual's one-shots, at `pos` (scene): 'pour' (opts.duration s: the stream into the cup, its note rising
  // as the cup fills), 'sizzle' (hot chai on clay), 'clink_clay' (a kulhad set down), 'clink_metal' (the brass
  // kettle set down on the counter), 'sip'.
  triggerChai(kind, pos, { duration = 2.4, gain = 1 } = {}) {
    const p = pos ? { x: pos.x ?? pos[0], y: pos.y ?? pos[1], z: pos.z ?? pos[2] } : null;
    this._recordTrigger(`chai_${kind}`, null, p ? { x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2) } : {});
    if (!this.enabled || !this.ctx || !this._noiseBuf || !p) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const panner = this._makePanner(ctx, p.x, p.y, p.z, 0.8, 26, 1.5);
    panner.connect(this.masterGain);
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    panner.connect(wet).connect(this.reverbSend);
    const noise = (filtType, freq, q, t0, dur) => {
      const src = ctx.createBufferSource();
      src.buffer = this._noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = filtType; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
      const g = ctx.createGain();
      g.gain.value = 0;
      src.connect(f).connect(g).connect(panner);
      src.start(t0, Math.random() * 1.5, dur + 0.1);
      return { f, g };
    };
    const tone = (freq, amp, dec, t0 = t, type = 'sine', toFreq = null) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t0);
      if (toFreq) o.frequency.exponentialRampToValueAtTime(toFreq, t0 + dec * 0.6);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(amp * gain, t0 + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dec);
      o.connect(g).connect(panner);
      o.start(t0);
      o.stop(t0 + dec + 0.05);
    };
    if (kind === 'clink_clay') {
      // fired clay on wood: a dull "tok", no ring
      const n = noise('bandpass', 2300, 4, t, 0.05);
      n.g.gain.setValueAtTime(0.0001, t);
      n.g.gain.linearRampToValueAtTime(0.10 * gain, t + 0.002);
      n.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      tone(760, 0.05, 0.07);
      tone(1890, 0.018, 0.04);
    } else if (kind === 'clink_metal') {
      // the brass kettle set down on timber: a soft thud and a short, damped ring
      tone(150, 0.08, 0.09, t, 'sine', 88);
      tone(1240, 0.016, 0.35);
      tone(1240 * 2.41, 0.008, 0.2);
      tone(1240 * 3.93, 0.004, 0.12);
      const n = noise('bandpass', 3200, 2, t, 0.03);
      n.g.gain.setValueAtTime(0.0001, t);
      n.g.gain.linearRampToValueAtTime(0.05 * gain, t + 0.002);
      n.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.025);
    } else if (kind === 'sizzle') {
      const n = noise('highpass', 2800, 0.7, t, 0.8);
      n.g.gain.setValueAtTime(0.0001, t);
      n.g.gain.linearRampToValueAtTime(0.045 * gain, t + 0.015);
      n.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
    } else if (kind === 'pour') {
      // the stream: a resonance rising as the air column in the cup shortens, with a gurgle, over a splash
      const d = Math.max(0.4, duration);
      const r = noise('bandpass', 850, 5, t, d);
      r.f.frequency.exponentialRampToValueAtTime(3100, t + d);
      r.g.gain.setValueAtTime(0.0001, t);
      r.g.gain.linearRampToValueAtTime(0.05 * gain, t + 0.08);
      r.g.gain.setValueAtTime(0.05 * gain, t + d - 0.12);
      r.g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 13;
      depth.gain.value = 0.018 * gain;
      lfo.connect(depth).connect(r.g.gain);
      lfo.start(t);
      lfo.stop(t + d);
      const sp = noise('bandpass', 1900, 0.8, t, d);
      sp.g.gain.setValueAtTime(0.0001, t);
      sp.g.gain.linearRampToValueAtTime(0.016 * gain, t + 0.06);
      sp.g.gain.setValueAtTime(0.016 * gain, t + d - 0.1);
      sp.g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    } else if (kind === 'sip') {
      const n = noise('bandpass', 900, 3, t, 0.45);
      n.f.frequency.exponentialRampToValueAtTime(2100, t + 0.4);
      n.g.gain.setValueAtTime(0.0001, t);
      n.g.gain.linearRampToValueAtTime(0.03 * gain, t + 0.05);
      n.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    }
  }

  registerExternalClips(urlMap) {
    if (!urlMap || typeof urlMap !== 'object') return;
    Object.assign(this._externalUrls, urlMap);
    if (this.ctx && this.enabled) this._loadExternalClips();
  }

  _recordTrigger(kind, surfaceId, meta = {}) {
    const entry = { kind, surfaceId, ...meta };
    this.lastTriggers.push(entry);
    if (this.lastTriggers.length > 128) this.lastTriggers.shift();
    if (surfaceId) {
      this._surfaceCounts.set(surfaceId, (this._surfaceCounts.get(surfaceId) || 0) + 1);
    }
  }

  getTelemetry() {
    return {
      enabled: this.enabled,
      hrtfEmitters: EMITTER_DEFS.map((e) => e.id).concat(['valley_bell'], this._marketDefs().map((d) => d.id)),
      market: {
        emitters: this._marketDefs().map((d) => d.id),
        built: this._marketBuilt,
        chimeStrikes: this._chimeStrikes,
        bubblePops: this._bubblePops,
      },
      loadedExternalClips: [...this._externalBufs.keys()],
      registeredExternalClips: Object.keys(this._externalUrls),
      ambienceBeds: Object.fromEntries([...this._beds.entries()].map(([id, bed]) => [id, bed.kind])),
      rpm: Math.round(this._currentRpm),
      distinctSurfaces: [...this._surfaceCounts.keys()],
      surfaceCounts: Object.fromEntries(this._surfaceCounts.entries()),
      recentTriggers: this.lastTriggers.slice(-16),
    };
  }

  _buildValleyReverbIR(ctx) {
    // Stereo outdoor alpine valley impulse response (RT60 ~ 1.4 s + soft 185 ms mountain slapback)
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 1.55);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const env = Math.exp(-t * (6.91 / 1.4)); // RT60 = 1.4 s
        const slap = Math.exp(-Math.pow((t - (0.185 + ch * 0.014)) / 0.022, 2)) * 0.34;
        const slap2 = Math.exp(-Math.pow((t - (0.39 + ch * 0.018)) / 0.038, 2)) * 0.16;
        const white = Math.random() * 2 - 1;
        // High-frequency air absorption dampening over tail
        const alpha = Math.max(0.06, 0.42 * Math.exp(-t * 1.8));
        lp = lp + alpha * (white - lp);
        data[i] = lp * (env * 0.48 + slap + slap2);
      }
    }
    return ir;
  }

  _makePanner(ctx, x, y, z, refDist, maxDist, rolloff) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDist;
    p.maxDistance = maxDist;
    p.rolloffFactor = rolloff;
    p.coneInnerAngle = 360;
    p.coneOuterAngle = 360;
    if (p.positionX) {
      p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
    } else if (p.setPosition) {
      p.setPosition(x, y, z);
    }
    return p;
  }

  _init() {
    if (this.ctx) return;
    const AC = this._AudioContextClass
      || (typeof window !== 'undefined' ? (window.AudioContext || window.webkitAudioContext) : null);
    if (!AC) return;
    try {
      const ctx = new AC();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.85;
      this.masterGain.connect(ctx.destination);

      // Stereo alpine valley ConvolverNode reverb bus
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.24;
      this.convolver = ctx.createConvolver();
      this.convolver.buffer = this._buildValleyReverbIR(ctx);
      this.reverbSend.connect(this.convolver).connect(this.masterGain);

      // 2.5-second looping pink-ish noise buffer
      const len = Math.floor(ctx.sampleRate * 2.5);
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
      this._noiseBuf = buf;

      // Global rain layer
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = buf; rSrc.loop = true;
      const rFilt = ctx.createBiquadFilter();
      rFilt.type = 'bandpass'; rFilt.frequency.value = 1480; rFilt.Q.value = 0.52;
      this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
      const rFade = ctx.createGain(); rFade.gain.value = 1; // crossfaded out if the rain_bed clip arrives
      rSrc.connect(rFilt).connect(rFade).connect(this.rainGain);
      this.rainGain.connect(this.masterGain);
      this.rainGain.connect(this.reverbSend);
      rSrc.start();
      this._beds.set('rain_bed', { src: rSrc, kind: 'procedural', fade: rFade });

      // Gentle global lakeside breeze bed
      const bSrc = ctx.createBufferSource();
      bSrc.buffer = buf; bSrc.loop = true;
      const bFilt = ctx.createBiquadFilter();
      bFilt.type = 'lowpass'; bFilt.frequency.value = 310;
      this.breezeGain = ctx.createGain(); this.breezeGain.gain.value = 0;
      const bFade = ctx.createGain(); bFade.gain.value = 1; // crossfaded out if the breeze clip arrives
      bSrc.connect(bFilt).connect(bFade).connect(this.breezeGain).connect(this.masterGain);
      bSrc.start();
      this._beds.set('breeze', { src: bSrc, kind: 'procedural', fade: bFade });

      // 3D HRTF spatial ambient emitters (fountains, waterfall, Aare rapids, dynamic shoreline lap)
      for (const def of [...(this._extraDefs?.replaceBase ? [] : EMITTER_DEFS), ...(this._extraDefs || [])]) {
        const src = ctx.createBufferSource();
        src.buffer = buf; src.loop = true;
        const filt = ctx.createBiquadFilter();
        filt.type = def.filt; filt.frequency.value = def.freq; filt.Q.value = def.q;
        const gain = ctx.createGain(); gain.gain.value = def.gain;
        const panner = this._makePanner(ctx, def.pos[0], def.pos[1], def.pos[2], def.refDist, def.maxDist, def.rolloff);
        src.connect(filt).connect(gain).connect(panner);
        panner.connect(this.masterGain);
        panner.connect(this.reverbSend);
        src.start();
        this.emitters.set(def.id, { def, src, filt, gain, panner });
      }

      // the market's (once its sources are known)
      this._buildMarketEmitters(ctx);

      // Campanile valley bell HRTF panner (-42, -144, 14 -> Three.js (-42, 14, 144))
      this.bellPanner = this._makePanner(ctx, -42, 14, 144, 14, 420, 0.85);
      this.bellPanner.connect(this.masterGain);
      this.bellPanner.connect(this.reverbSend);

      // Honda Activa 110cc 4-stroke CVT engine stack (fundamental + 2nd + 3rd harmonics)
      this.cvtFilt = ctx.createBiquadFilter();
      this.cvtFilt.type = 'lowpass'; this.cvtFilt.frequency.value = 210; this.cvtFilt.Q.value = 1.1;
      this.cvtGain = ctx.createGain(); this.cvtGain.gain.value = 0;

      const makeHarm = (type, mul, amp) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.value = 28.3 * mul;
        g.gain.value = amp;
        osc.connect(g).connect(this.cvtFilt);
        osc.start();
        return osc;
      };
      this.cvtOsc1 = makeHarm('triangle', 1.0, 0.58);
      this.cvtOsc2 = makeHarm('sawtooth', 2.0, 0.22);
      this.cvtOsc3 = makeHarm('sine', 3.0, 0.16);
      this.cvtFilt.connect(this.cvtGain).connect(this.masterGain);

      // Subtle CVT belt/intake hum
      const beltSrc = ctx.createBufferSource();
      beltSrc.buffer = buf; beltSrc.loop = true;
      this.beltFilt = ctx.createBiquadFilter();
      this.beltFilt.type = 'bandpass'; this.beltFilt.frequency.value = 520; this.beltFilt.Q.value = 3.2;
      this.beltGain = ctx.createGain(); this.beltGain.gain.value = 0;
      beltSrc.connect(this.beltFilt).connect(this.beltGain).connect(this.masterGain);
      beltSrc.start();

      // Surface-specific tire roll noise bed
      const tireSrc = ctx.createBufferSource();
      tireSrc.buffer = buf; tireSrc.loop = true;
      this.tireFilt = ctx.createBiquadFilter();
      this.tireFilt.type = 'bandpass'; this.tireFilt.frequency.value = 460; this.tireFilt.Q.value = 0.85;
      this.tireGain = ctx.createGain(); this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilt).connect(this.tireGain).connect(this.masterGain);
      tireSrc.start();

      // Subtle warm Diwali temple tanpura fifth drone bed (silent unless Diwali active!)
      this._diwaliDroneGain = ctx.createGain();
      this._diwaliDroneGain.gain.value = 0;
      const dFilt = ctx.createBiquadFilter();
      dFilt.type = 'lowpass'; dFilt.frequency.value = 540; dFilt.Q.value = 0.8;
      for (const [df, da] of [[130.81, 0.48], [196.00, 0.34], [261.63, 0.18]]) {
        const dOsc = ctx.createOscillator();
        const dg = ctx.createGain();
        dOsc.type = 'sine';
        dOsc.frequency.value = df;
        dg.gain.value = da;
        dOsc.connect(dg).connect(dFilt);
        dOsc.start();
      }
      dFilt.connect(this._diwaliDroneGain);
      this._diwaliDroneGain.connect(this.masterGain);
      this._diwaliDroneGain.connect(this.reverbSend);

      this._loadExternalClips();
    } catch {
      this.ctx = null;
    }
  }

  async _loadExternalClips() {
    const fetchFn = this._fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (this._loadingClips || !this.ctx || !fetchFn) return;
    const entries = Object.entries(this._externalUrls).filter(([k]) => !this._externalBufs.has(k));
    if (!entries.length) return;
    this._loadingClips = true;
    try {
      await Promise.allSettled(entries.map(async ([clipId, url]) => {
        try {
          const res = await fetchFn(url);
          if (!res.ok || !this.ctx) return;
          const ab = await res.arrayBuffer();
          const audioBuf = await this.ctx.decodeAudioData(ab);
          this._externalBufs.set(clipId, audioBuf);
          if (AMBIENCE_BEDS[clipId]) this._upgradeAmbienceBed(clipId, audioBuf);
          // Seamlessly upgrade matching looping HRTF emitter to real OGG-Opus foley clip
          for (const [, em] of this.emitters) {
            if (em.def.clip === clipId && this.ctx) {
              try { em.src.stop(); em.src.disconnect(); } catch {}
              const nSrc = this.ctx.createBufferSource();
              nSrc.buffer = audioBuf;
              nSrc.loop = true;
              nSrc.connect(em.filt);
              nSrc.start();
              em.src = nSrc;
            }
          }
        } catch { /* retain procedural fallback */ }
      }));
    } finally {
      this._loadingClips = false;
    }
  }

  // Swap a procedural ambience bed for its decoded loop with a short click-free crossfade. The clip feeds the bed's
  // existing gain node (rainGain / breezeGain) through a fixed loudness trim, so mute, master volume and the
  // rain-following fades in update() apply unchanged; the procedural noise source is then stopped (no extra CPU).
  _upgradeAmbienceBed(bedId, audioBuf) {
    const def = AMBIENCE_BEDS[bedId];
    const out = def && this[def.gainKey];
    const bed = this._beds.get(bedId);
    if (!out || !this.ctx || !audioBuf || bed?.kind === 'clip') return;
    const t = this.ctx.currentTime;
    const xfade = 0.35;
    const fade = this.ctx.createGain();
    fade.gain.setValueAtTime(0, t);
    fade.gain.linearRampToValueAtTime(def.trim, t + xfade);
    const src = this.ctx.createBufferSource();
    src.buffer = audioBuf;
    src.loop = true;
    src.connect(fade).connect(out);
    src.start(t);
    if (bed?.src) {
      try {
        bed.fade?.gain.setValueAtTime(1, t);
        bed.fade?.gain.linearRampToValueAtTime(0, t + xfade);
        bed.src.onended = () => { try { bed.fade?.disconnect(); } catch { /* gone */ } };
        bed.src.stop(t + xfade + 0.05);
      } catch { /* already stopped */ }
    }
    this._beds.set(bedId, { src, kind: 'clip', fade });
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
      this.cvtGain?.gain.setTargetAtTime(0, t, 0.08);
      this.beltGain?.gain.setTargetAtTime(0, t, 0.08);
      this.tireGain?.gain.setTargetAtTime(0, t, 0.08);
      this._diwaliDroneGain?.gain.setTargetAtTime(0, t, 0.25);
      for (const [, em] of this.emitters) em.gain.gain.setTargetAtTime(0, t, 0.15);
    }
  }

  _syncListener(camera) {
    if (!this.ctx || !camera) return;
    const L = this.ctx.listener;
    const p = camera.position;
    this._fwd.set(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
    this._up.set(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    const t = this.ctx.currentTime;
    if (L.positionX) {
      L.positionX.setTargetAtTime(p.x, t, 0.04);
      L.positionY.setTargetAtTime(p.y, t, 0.04);
      L.positionZ.setTargetAtTime(p.z, t, 0.04);
      L.forwardX.setTargetAtTime(this._fwd.x, t, 0.04);
      L.forwardY.setTargetAtTime(this._fwd.y, t, 0.04);
      L.forwardZ.setTargetAtTime(this._fwd.z, t, 0.04);
      L.upX.setTargetAtTime(this._up.x, t, 0.04);
      L.upY.setTargetAtTime(this._up.y, t, 0.04);
      L.upZ.setTargetAtTime(this._up.z, t, 0.04);
    } else if (L.setPosition) {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation?.(this._fwd.x, this._fwd.y, this._fwd.z, this._up.x, this._up.y, this._up.z);
    }
    // Move dynamic nearest-shoreline lap emitter close to listener along Lago Sereno shore band
    const shore = this.emitters.get('shore_lap');
    if (shore) {
      const sx = Math.max(-135, Math.min(135, p.x));
      const sz = p.z < 75 ? 24.5 : 124.5; // North shore (y=-24.5) or South shore (y=-124.5)
      if (shore.panner.positionX) {
        shore.panner.positionX.setTargetAtTime(sx, t, 0.12);
        shore.panner.positionZ.setTargetAtTime(sz, t, 0.12);
      } else {
        shore.panner.setPosition?.(sx, -1.2, sz);
      }
    }
  }

  // gain scales the step (a standing shuffle is softer than a heel strike).
  triggerFootstep(surfaceId = 'grass', { wet = 0, running = false, gain = 1 } = {}) {
    const id = SURFACE_PROFILES[surfaceId] ? surfaceId : 'grass';
    const wetVal = typeof wet === 'boolean' ? (wet ? 1.0 : 0.0) : Math.max(0, Math.min(1, Number(wet) || 0));
    this._recordTrigger('footstep', id, { wet: Number(wetVal.toFixed(2)), running: Boolean(running) });
    if (!this.enabled || !this.ctx || !this._noiseBuf) return;
    const t = this.ctx.currentTime;
    const prof = SURFACE_PROFILES[id];
    const clipKey = id === 'ice' ? 'foot_ice'
      : wetVal > 0.45 ? 'foot_wet'
      : id === 'wood_deck' ? 'foot_wood'
      : id === 'gravel' ? 'foot_gravel'
      : id === 'grass' ? 'foot_grass' : 'foot_stone';
    const extBuf = this._externalBufs.get(clipKey);
    const vol = (running ? 0.085 : 0.052) * (0.88 + Math.random() * 0.24) * Math.max(0, Math.min(1.5, Number(gain) || 0));

    if (extBuf) {
      const s = this.ctx.createBufferSource();
      s.buffer = extBuf;
      s.playbackRate.value = (running ? 1.12 : 0.96) + (Math.random() - 0.5) * 0.12;
      const g = this.ctx.createGain();
      g.gain.value = vol * 1.4;
      s.connect(g).connect(this.masterGain);
      s.start(t);
      return;
    }

    // Crisp filtered noise burst + subtle heel thump
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = prof.freq * (0.9 + Math.random() * 0.2) * (wetVal > 0.35 ? 1.35 : 1.0);
    filt.Q.value = wetVal > 0.35 ? Math.max(0.55, prof.q * 0.55) : prof.q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(vol * (1 + wetVal * 0.35), t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0005, t + prof.dur * (wetVal > 0.35 ? 1.35 : 1.0));
    src.connect(filt).connect(g);
    g.connect(this.masterGain);
    if (id !== 'grass') g.connect(this.reverbSend);
    src.start(t, Math.random() * 1.5, prof.dur * 1.5);

    if (prof.click > 0.25) {
      const thump = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      thump.type = 'sine';
      thump.frequency.setValueAtTime(id === 'wood_deck' ? 145 : 180, t);
      thump.frequency.exponentialRampToValueAtTime(58, t + 0.045);
      tg.gain.setValueAtTime(vol * prof.click * 0.45, t);
      tg.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
      thump.connect(tg).connect(this.masterGain);
      thump.start(t);
      thump.stop(t + 0.055);
    }
  }

  ringValleyBell() {
    this._recordTrigger('bell', 'stone', {});
    if (!this.enabled || !this.ctx || !this.bellPanner) return;
    const t = this.ctx.currentTime;
    const extBuf = this._externalBufs.get('valley_bell');
    if (extBuf) {
      const s = this.ctx.createBufferSource();
      s.buffer = extBuf;
      const g = this.ctx.createGain();
      g.gain.value = 0.22;
      s.connect(g).connect(this.bellPanner);
      s.start(t);
      return;
    }
    // Warm European bronze campanile bell partials (hum, prime, minor 3rd, fifth)
    for (const [freq, amp, dec] of [[220, 0.14, 3.8], [440, 0.09, 2.8], [523.25, 0.05, 2.2], [659.25, 0.035, 1.7]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, t + dec);
      osc.connect(g).connect(this.bellPanner);
      osc.start(t);
      osc.stop(t + dec + 0.05);
    }
  }

  triggerFireworkBoom() {
    this._recordTrigger('firework_boom', 'stone', {});
    if (!this.enabled || !this.ctx || !this._noiseBuf) return;
    const t = this.ctx.currentTime;
    // Deep valley-echoing distant aerial shell mortar thump + crisp short high-frequency crackle tail
    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(92 + Math.random() * 26, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.36);
    sg.gain.setValueAtTime(0.0005, t);
    sg.gain.linearRampToValueAtTime(0.068, t + 0.015);
    sg.gain.exponentialRampToValueAtTime(0.0004, t + 0.52);
    sub.connect(sg);
    sg.connect(this.masterGain);
    if (this.reverbSend) sg.connect(this.reverbSend);
    sub.start(t);
    sub.stop(t + 0.56);

    const nSrc = this.ctx.createBufferSource();
    nSrc.buffer = this._noiseBuf;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 1850 + Math.random() * 900;
    lp.Q.value = 0.85;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.0003, t + 0.06);
    ng.gain.linearRampToValueAtTime(0.022, t + 0.14);
    ng.gain.exponentialRampToValueAtTime(0.0002, t + 0.72);
    nSrc.connect(lp).connect(ng);
    ng.connect(this.masterGain);
    if (this.reverbSend) ng.connect(this.reverbSend);
    nSrc.start(t + 0.05, Math.random() * 1.2, 0.75);
  }

  triggerDiwaliChime() {
    this._recordTrigger('diwali_chime', 'stone', {});
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Soft warm pentatonic Indian temple-bell / ghungroo shimmer (Raag Bhupali: C5, D5, E5, G5, A5)
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    const baseF = notes[Math.floor(Math.random() * notes.length)];
    for (const [mul, amp, dec] of [[1.0, 0.024, 2.4], [2.01, 0.011, 1.5], [2.98, 0.006, 0.9]]) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = baseF * mul;
      g.gain.setValueAtTime(0.0002, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0002, t + dec);
      osc.connect(g);
      g.connect(this.masterGain);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + dec + 0.04);
    }
  }

  update(rain = 0, scooterActive = false, scooterSpeedKmh = 0, extra = {}) {
    const sp = Math.max(0, scooterSpeedKmh);
    const surfaceId = extra.surfaceId || 'cobble';
    const throttle = extra.throttle || 0;
    const rpm = computeActivaCvtRpm(sp, throttle);
    this._currentRpm = rpm;

    // Record tire surface transitions deterministically for locomotion telemetry
    if (scooterActive && sp > 1.5 && surfaceId !== this._lastTireSurface) {
      this._lastTireSurface = surfaceId;
      this._recordTrigger('tire', surfaceId, { wet: Number(rain.toFixed(2)), rpm: Math.round(rpm) });
    } else if (!scooterActive || sp <= 0.5) {
      this._lastTireSurface = null;
    }

    // Gentle Campanile bell on whole hour crossings (7..20)
    if (typeof extra.clockHour === 'number') {
      const wholeH = Math.floor(extra.clockHour);
      if (wholeH !== this._lastBellHour && this._lastBellHour >= 0 && wholeH >= 7 && wholeH <= 20) {
        this.ringValleyBell();
      }
      this._lastBellHour = wholeH;
    }

    if (!this.enabled || !this.ctx) return;
    this._syncListener(extra.camera);
    const t = this.ctx.currentTime;
    // Non-positional ambience beds (procedural or rain_bed / breeze clips): rain silent when dry, smooth fades.
    const rainLvl = Number.isFinite(rain) ? Math.max(0, Math.min(1, rain)) : 0;
    this.rainGain?.gain.setTargetAtTime(rainLvl * 0.115, t, 0.25);
    this.breezeGain?.gain.setTargetAtTime(0.028 + rainLvl * 0.016, t, 0.3);

    const crowd = bazaarLevel(extra.clockHour) * (1 - 0.7 * rainLvl);
    for (const [, em] of this.emitters) {
      const boost = em.def.id === 'shore_lap' ? (1 + rain * 0.45) : em.def.id === 'bazaar_bed' ? crowd : 1.0;
      em.gain.gain.setTargetAtTime(em.def.gain * boost, t, 0.25);
    }
    this._stepMarket(t, extra);

    // Gentle Diwali temple-chime ambience, harmonic drone & delayed distant firework valley echoes when Diwali is ON!
    const diwaliOn = Boolean(extra.diwaliActive);
    const fwOn = Boolean(diwaliOn && extra.diwaliFireworks !== false);
    this._diwaliDroneGain?.gain.setTargetAtTime(diwaliOn ? 0.011 : 0, t, 0.45);
    if (diwaliOn) {
      if (this._lastDiwaliChime < 0) this._lastDiwaliChime = t - 4.0;
      if (t - this._lastDiwaliChime >= 6.8) {
        this._lastDiwaliChime = t;
        this.triggerDiwaliChime();
      }
      if (fwOn) {
        if (this._lastFireworkBoom < 0) this._lastFireworkBoom = t - 1.5;
        if (t - this._lastFireworkBoom >= 3.4) {
          this._lastFireworkBoom = t;
          this.triggerFireworkBoom();
        }
      }
    } else {
      this._lastDiwaliChime = -1;
      this._lastFireworkBoom = -1;
    }

    // Smooth Honda Activa 110cc CVT acoustics
    if (this.cvtGain && this.cvtOsc1) {
      const f0 = rpm / 60.0; // firing fundamental: 1700 RPM -> 28.3 Hz, 6200 RPM -> 103.3 Hz
      this.cvtOsc1.frequency.setTargetAtTime(f0, t, 0.06);
      this.cvtOsc2.frequency.setTargetAtTime(f0 * 2.0, t, 0.06);
      this.cvtOsc3.frequency.setTargetAtTime(f0 * 3.0, t, 0.06);
      this.cvtFilt.frequency.setTargetAtTime(160 + (rpm - 1700) * 0.11 + throttle * 110, t, 0.08);
      const engVol = scooterActive ? (0.015 + Math.min(0.036, (rpm - 1700) / 140000) + throttle * 0.010) : 0;
      this.cvtGain.gain.setTargetAtTime(engVol, t, 0.07);

      // CVT variator belt whine ramps gently above clutch engagement (~7 km/h)
      const beltFrac = Math.max(0, Math.min(1, (sp - 6) / 30));
      this.beltFilt.frequency.setTargetAtTime(420 + beltFrac * 680, t, 0.08);
      this.beltGain.gain.setTargetAtTime(scooterActive ? beltFrac * 0.011 : 0, t, 0.08);

      // Surface-specific tire roll noise (wet sizzle rises in rain!)
      const prof = SURFACE_PROFILES[surfaceId] || SURFACE_PROFILES.cobble;
      const spdFrac = Math.min(1, sp / 28);
      this.tireFilt.frequency.setTargetAtTime(prof.tireFreq * (1 + rain * 1.45), t, 0.08);
      this.tireGain.gain.setTargetAtTime(scooterActive ? prof.tireGain * spdFrac * (1 + rain * 0.85) : 0, t, 0.08);
    }
  }

  // The market's scheduled sounds, only while the listener is near enough to hear them.
  _stepMarket(t, extra) {
    if (!this._marketBuilt) return;
    const cam = extra.camera;
    if (cam?.position) this._listenerPos.copy(cam.position);
    const wind = Number.isFinite(extra.wind) ? Math.max(0, extra.wind) : 1;
    this._wind = wind;
    const chimes = this.emitters.get('wind_chimes');
    if (chimes && this._listenerPos.distanceTo(this._marketAt.chimes) < 40) {
      if (t >= this._nextChime) {
        const gust = Math.min(1.6, wind);
        this._strikeChime(t + 0.01, 0.010 + Math.random() * 0.012 * gust);
        if (Math.random() < 0.35 * gust) this._strikeChime(t + 0.12 + Math.random() * 0.2, 0.006 + Math.random() * 0.008);
        this._nextChime = t + (1.1 + Math.random() * 3.6) / Math.max(0.25, gust);
      }
    }
    const simmer = this.emitters.get('chai_simmer');
    if (simmer && this._listenerPos.distanceTo(this._marketAt.simmer) < 16) {
      if (t >= this._nextBubble) {
        this._popBubble(t + 0.01);
        this._nextBubble = t + 0.12 + Math.random() * 0.45;
      }
    }
  }

  beepHorn() {
    this._recordTrigger('horn', null, {});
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
    osc.connect(g);
    g.connect(this.masterGain || this.ctx.destination);
    if (this.reverbSend) g.connect(this.reverbSend);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  dispose() {
    try { this.ctx?.close?.(); } catch {}
    this.ctx = null;
    this.emitters.clear();
    this._externalBufs.clear();
  }
}
