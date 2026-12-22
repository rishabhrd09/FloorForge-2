// Dream Lake City — Himshikhar Cricket: reading the batter's real movement from a webcam.
//
// Three layers, so batting always works:
//   1. Pose tracking (best): MediaPipe Pose Landmarker (tasks-vision), loaded lazily only when the player switches
//      the camera on: local web/vendor/mediapipe/ first (see scripts/fetch_mediapipe.mjs), else a pinned CDN build and
//      the official model. It runs in a module worker on ImageBitmaps when it can (never on the render loop), on
//      requestVideoFrameCallback otherwise. Landmarks -> bat grip / axis / face, head and hips, One-Euro filtered and
//      predicted ahead to hide the camera latency.
//   2. Classical fallback (no downloads; works in the offline preview): an 80x60 greyscale copy of each frame, frame
//      differencing + block-matching optical flow -> motion energy, centroid, dominant swing direction, peak speed
//      and timing; a silhouette top-of-head estimate against a background plate for head parallax.
//   3. No camera: the controller turns pointer swipes / keys into the same swing description.
// Privacy: the camera is off until the player turns it on; frames are processed in this browser tab only and are
// never stored or sent anywhere; every track is stopped on exit, dispose and when the tab is hidden.
//
// Everything above the "browser" section is pure and runs under node --test.

// ---------------------------------------------------------------------------------------------------------------------
// One-Euro filter (Casiez et al. 2012): low lag when moving fast, low jitter when still.
// ---------------------------------------------------------------------------------------------------------------------
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff; this.beta = beta; this.dCutoff = dCutoff;
    this.x = null; this.dx = 0; this.t = null;
  }

  reset() { this.x = null; this.dx = 0; this.t = null; }

  static alpha(cutoff, dt) { const tau = 1 / (2 * Math.PI * cutoff); return 1 / (1 + tau / dt); }

  filter(x, tSec) {
    if (this.x === null) { this.x = x; this.t = tSec; this.dx = 0; return x; }
    const dt = Math.max(1e-3, tSec - this.t);
    this.t = tSec;
    const dxRaw = (x - this.x) / dt;
    this.dx += (dxRaw - this.dx) * OneEuro.alpha(this.dCutoff, dt);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += (x - this.x) * OneEuro.alpha(cutoff, dt);
    return this.x;
  }

  /** Filtered value extrapolated `lead` seconds ahead along the filtered velocity. */
  predict(lead) { return this.x === null ? 0 : this.x + this.dx * lead; }
}

// ---------------------------------------------------------------------------------------------------------------------
// Classical swing detector on small greyscale frames
// ---------------------------------------------------------------------------------------------------------------------
export const SMALL_W = 80, SMALL_H = 60;

/** RGBA -> grey (Rec. 601 luma), optionally mirrored horizontally (the selfie view). */
export function toGrey(rgba, w, h, out, mirror = false) {
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (y * w + (mirror ? w - 1 - x : x)) * 4;
      out[y * w + x] = (rgba[si] * 77 + rgba[si + 1] * 150 + rgba[si + 2] * 29) >> 8;
    }
  }
  return out;
}

const BLK = 8, SEARCH = 4;
/** When a swing commits to a stroke: after minFrames with a path of `path` (frame fractions), or at maxFrames. */
export const COMMIT = { minFrames: 4, maxFrames: 8, path: 0.12 };

export function createMotionTracker(w = SMALL_W, h = SMALL_H) {
  const bw = Math.floor(w / BLK), bh = Math.floor(h / BLK);
  return {
    w, h, bw, bh,
    prev: new Uint8Array(w * h), hasPrev: false,
    bg: new Float32Array(w * h), hasBg: false,
    flowX: new Float32Array(bw * bh), flowY: new Float32Array(bw * bh), flowW: new Float32Array(bw * bh),
    // per-frame outputs (image units: fraction of the frame width / height; +x = the player's right in the mirrored
    // view, +y = down)
    energy: 0, cx: 0.5, cy: 0.5, pcx: 0.5, pcy: 0.5, prevEnergy: 0, fx: 0, fy: 0, speed: 0, noise: 6, t: 0, dt: 1 / 30,
    head: { x: 0.5, y: 0.25, ok: false },
    // swing state machine
    swing: null, lastEvent: null, quiet: 0, cooldown: 0,
    scale: 1,               // body scale from calibration (shoulder width / frame width), speeds are divided by it
  };
}

/** Block-matching flow for one block (SAD over the 8x8 block, +-4 px search). Returns the weight (texture). */
function blockFlow(st, cur, bx, by, k) {
  const { w, h, prev } = st;
  const x0 = bx * BLK, y0 = by * BLK;
  let best = Infinity, bdx = 0, bdy = 0, sad0 = 0;
  for (let dy = -SEARCH; dy <= SEARCH; dy++) {
    for (let dx = -SEARCH; dx <= SEARCH; dx++) {
      if (x0 + dx < 0 || y0 + dy < 0 || x0 + dx + BLK > w || y0 + dy + BLK > h) continue;
      let sad = 0;
      for (let j = 0; j < BLK; j++) {
        const rc = (y0 + j) * w + x0, rp = (y0 + j + dy) * w + x0 + dx;
        for (let i = 0; i < BLK; i++) sad += Math.abs(cur[rc + i] - prev[rp + i]);
        if (sad >= best) break;
      }
      if (dx === 0 && dy === 0) sad0 = sad;
      // prefer the smaller displacement on ties (no flow in flat regions)
      if (sad < best || (sad === best && dx * dx + dy * dy < bdx * bdx + bdy * bdy)) { best = sad; bdx = dx; bdy = dy; }
    }
  }
  // current block content moved from (x0+dx, y0+dy) in the previous frame -> the motion is (-dx, -dy)
  st.flowX[k] = -bdx; st.flowY[k] = -bdy;
  const gain = Math.max(0, sad0 - best);
  st.flowW[k] = gain;
  return gain;
}

/**
 * Feed one greyscale frame (Uint8Array w*h, already mirrored for the selfie view) at time tSec.
 * Returns null, or a swing event { type: 'onset'|'swing', ... } (see classifySwing).
 */
export function trackFrame(st, grey, tSec) {
  const { w, h } = st;
  const N = w * h;
  let event = null;
  if (!st.hasPrev) { st.prev.set(grey); st.hasPrev = true; st.t = tSec; return null; }
  const dt = Math.max(1 / 120, tSec - st.t);
  st.dt = dt; st.t = tSec;
  // frame difference, adaptive threshold from the median-ish noise floor
  let cnt = 0, sx = 0, sy = 0, sw = 0, sum = 0;
  const thr = Math.max(14, st.noise * 3);
  for (let i = 0; i < N; i++) {
    const d = Math.abs(grey[i] - st.prev[i]);
    sum += d;
    if (d > thr) { cnt++; const x = i % w, y = (i / w) | 0; sx += x * d; sy += y * d; sw += d; }
  }
  st.noise += ((sum / N) - st.noise) * (cnt / N < 0.01 ? 0.08 : 0.005);
  st.energy = cnt / N;
  if (sw > 0) { st.cx = sx / sw / w; st.cy = sy / sw / h; }
  // flow on the blocks with motion
  let fx = 0, fy = 0, fw = 0;
  if (st.energy > 0.004) {
    for (let by = 0; by < st.bh; by++) {
      for (let bx = 0; bx < st.bw; bx++) {
        const k = by * st.bw + bx;
        // only blocks that changed
        let ch = 0;
        for (let j = 0; j < BLK; j += 2) { const r = (by * BLK + j) * w + bx * BLK; for (let i = 0; i < BLK; i += 2) if (Math.abs(grey[r + i] - st.prev[r + i]) > thr) ch++; }
        if (ch < 3) { st.flowW[k] = 0; continue; }
        const g = blockFlow(st, grey, bx, by, k);
        fx += st.flowX[k] * g; fy += st.flowY[k] * g; fw += g;
      }
    }
  }
  if (fw > 0) { fx /= fw; fy /= fw; }
  // Velocity: the centroid of the frame difference tracks whatever moves (hands and bat against a still body) and,
  // unlike block matching, does not saturate on a fast swing (6-10 px a frame at 80x60); the block flow, in pixels a
  // frame, only stands in while the centroid has no history.
  let vx = fx / w / dt, vy = fy / h / dt;
  if (st.energy > 0.004 && st.prevEnergy > 0.004) { vx = (st.cx - st.pcx) / dt; vy = (st.cy - st.pcy) / dt; }
  st.pcx = st.cx; st.pcy = st.cy; st.prevEnergy = st.energy;
  st.fx += (vx - st.fx) * 0.65; st.fy += (vy - st.fy) * 0.65;
  if (st.energy <= 0.004) { st.fx *= 0.3; st.fy *= 0.3; }
  st.speed = Math.hypot(st.fx, st.fy) / st.scale;
  st.prev.set(grey);
  // head from the background plate (top of the silhouette), if a plate exists
  if (st.hasBg) headFromBackground(st, grey);

  // ---- swing state machine ------------------------------------------------------------------------------------
  if (st.cooldown > 0) st.cooldown -= dt;
  const on = st.energy > 0.01 && st.speed > 0.45;
  if (!st.swing) {
    if (on && st.cooldown <= 0) {
      st.swing = { t0: tSec, tPeak: tSec, peak: st.speed, dx: 0, dy: 0, x0: st.cx, y0: st.cy, x1: st.cx, y1: st.cy, frames: 1, onset: false, minY: st.cy, maxY: st.cy, lowFrames: 0 };
    }
  } else {
    const s = st.swing;
    s.frames++;
    // the first difference image holds the bat's old and new places at once: measure the path from the second
    if (s.frames === 2 && st.energy > 0.004) { s.x0 = st.cx; s.y0 = st.cy; }
    if (st.energy > 0.004) { s.dx = st.cx - s.x0; s.dy = st.cy - s.y0; s.x1 = st.cx; s.y1 = st.cy; }
    s.minY = Math.min(s.minY, st.cy); s.maxY = Math.max(s.maxY, st.cy);
    if (st.speed > s.peak) { s.peak = st.speed; s.tPeak = tSec; }
    if (!s.onset && s.frames >= 3) {
      s.onset = true;
      event = { type: 'onset', ...classifySwing(s, tSec) };
    } else if (s.onset && !s.commit && (s.frames >= COMMIT.maxFrames || (s.frames >= COMMIT.minFrames && Math.hypot(s.dx, s.dy) >= COMMIT.path))) {
      // enough of the path to tell a drive from a cut or a pull, still early enough to meet the ball
      s.commit = true;
      event = { type: 'commit', ...classifySwing(s, tSec, true) };
    }
    s.lowFrames = st.energy < 0.005 || st.speed < 0.25 ? s.lowFrames + 1 : 0;
    if (s.lowFrames >= 2 || tSec - s.t0 > 0.9) {
      st.swing = null;
      // a stutter before a swing gets going (short, slow, uncommitted) is dropped without a cooldown, so the real
      // swing that follows is still caught
      const stutter = !s.commit && s.frames < 6 && Math.hypot(s.dx, s.dy) < 0.08;
      if (!stutter) {
        st.cooldown = 0.35;
        if (s.frames >= 3) event = { type: 'swing', ...classifySwing(s, tSec) };
      }
    }
  }
  if (event) st.lastEvent = event;
  return event;
}

/**
 * Turn an accumulated motion into a swing description. Image +x is the player's right (mirrored view), +y down.
 * Returns { t0, tPeak, t1, dx, dy, peak, cross, side: +1 towards the player's right / -1 left / 0 straight,
 * power 0..1, loft 0..1, kind: 'defence'|'drive'|'cross' }.
 */
export function classifySwing(s, tNow, early = false) {
  const dx = s.dx, dy = s.dy, adx = Math.abs(dx), ady = Math.abs(dy);
  const len = Math.hypot(dx, dy);
  const cross = adx > ady * 1.3 && adx > 0.12;
  const side = cross ? Math.sign(dx) : (adx > ady * 0.45 && adx > 0.06 ? Math.sign(dx) : 0);
  const power = Math.max(0, Math.min(1, (s.peak - 0.8) / 3.2));
  // early in a swing the path is still short, so only its speed can say it is a defensive push
  const defence = early ? s.peak < 1.3 : s.peak < 1.4 || len < 0.2;
  // a lofted stroke finishes high: the motion centroid climbs back above where it started
  const loft = Math.max(0, Math.min(1, (s.y0 - s.y1) / 0.25 + (s.maxY - s.y1 > 0.2 ? 0.4 : 0)));
  return {
    t0: s.t0, tPeak: s.tPeak, t1: tNow, dx, dy, peak: s.peak, cross, side, power, loft,
    kind: defence ? 'defence' : cross ? 'cross' : 'drive',
  };
}

/**
 * A swing description (from the camera, a pointer swipe or keys) -> the stroke the batter plays.
 * Returns { kind: 'defence'|'drive'|'cut'|'pull'|'sweep', aim: field angle in degrees (+ off side, as in
 * cricket-rules fieldAngle), power 0..1, loft 0..1 }. For a right-hander the off side is the player's right.
 */
export function swingToStroke(sw, hand = 'right') {
  const offSide = hand === 'left' ? -1 : 1;           // +1 when the player's right is the off side
  const side = sw.side * offSide;                    // +1 off, -1 leg
  if (sw.kind === 'defence') return { kind: 'defence', aim: side * 12, power: Math.min(0.35, sw.power), loft: 0 };
  if (sw.kind === 'cross' || sw.cross) {
    if (side > 0) return { kind: 'cut', aim: 80, power: sw.power, loft: sw.loft * 0.6 };
    if (sw.low) return { kind: 'sweep', aim: -85, power: sw.power, loft: 0 };
    return { kind: 'pull', aim: -70, power: sw.power, loft: sw.loft };
  }
  // vertical bat: the sideways share of the path steers the drive
  const r = Math.max(-1, Math.min(1, sw.dx / Math.max(0.05, Math.abs(sw.dy)))) * offSide;
  const aim = side === 0 ? r * 12 : Math.sign(side) * (25 + Math.min(1, Math.abs(r)) * 35);
  return { kind: 'drive', aim, power: sw.power, loft: sw.loft };
}

/** Capture (or blend in) the background plate from the current frame (the player steps aside for a second). */
export function captureBackground(st, grey, blend = 1) {
  const n = st.w * st.h;
  if (!st.hasBg || blend >= 1) { for (let i = 0; i < n; i++) st.bg[i] = grey[i]; st.hasBg = true; return; }
  for (let i = 0; i < n; i++) st.bg[i] += (grey[i] - st.bg[i]) * blend;
}

/** Top of the foreground silhouette against the background plate -> st.head (normalised image coordinates). */
export function headFromBackground(st, grey) {
  const { w, h, bg } = st;
  const thr = Math.max(22, st.noise * 4);
  let top = -1;
  for (let y = 0; y < h && top < 0; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) if (Math.abs(grey[y * w + x] - bg[y * w + x]) > thr) c++;
    if (c > w * 0.04) top = y;
  }
  if (top < 0) { st.head.ok = false; return st.head; }
  const y1 = Math.min(h, top + Math.round(h * 0.13));
  let sx = 0, sy = 0, n = 0;
  for (let y = top; y < y1; y++) for (let x = 0; x < w; x++) if (Math.abs(grey[y * w + x] - bg[y * w + x]) > thr) { sx += x; sy += y; n++; }
  if (n < 4) { st.head.ok = false; return st.head; }
  st.head.x = sx / n / w; st.head.y = sy / n / h; st.head.ok = true;
  return st.head;
}

// ---------------------------------------------------------------------------------------------------------------------
// Pose landmarks -> bat, head, hips (pure). MediaPipe world landmarks: metres about the hip midpoint, x to the image
// right, y down, z towards the camera negative. The player faces the screen (= the bowler, +x in the pitch frame),
// so: pitch x = -z, pitch y = +x (the player's left in an un-mirrored image is image-right), pitch z = -y.
// ---------------------------------------------------------------------------------------------------------------------
export const LM = { nose: 0, eyeL: 2, eyeR: 5, shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16, piL: 17, piR: 18, inL: 19, inR: 20, hipL: 23, hipR: 24 };

const mpToPitch = (p, out, o = 0) => { out[o] = -p.z; out[o + 1] = p.x; out[o + 2] = -p.y; return out; };
const _a3 = [0, 0, 0], _b3 = [0, 0, 0], _c3 = [0, 0, 0], _d3 = [0, 0, 0], _e3 = [0, 0, 0];

function norm3(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; v[0] /= l; v[1] /= l; v[2] /= l; return v; }

/**
 * Bat and body from one set of world landmarks. hand 'right' | 'left' (the bottom hand on the handle is the
 * dominant one). out = { grip:[3], axis:[3] grip->toe, face:[3], head:[3], hips:[3], shoulderW, ok, conf }.
 * Positions are in the pitch frame relative to the hip midpoint.
 */
export function poseToBat(world, hand, out) {
  out.ok = false;
  if (!world || world.length < 25) return out;
  const vis = (i) => world[i].visibility ?? 1;
  const bot = hand === 'left' ? LM.wrL : LM.wrR, top = hand === 'left' ? LM.wrR : LM.wrL;
  const botEl = hand === 'left' ? LM.elL : LM.elR;
  const conf = Math.min(vis(bot), vis(top), vis(LM.shL), vis(LM.shR));
  out.conf = conf;
  if (conf < 0.3) return out;
  const B = mpToPitch(world[bot], _a3), T = mpToPitch(world[top], _b3), E = mpToPitch(world[botEl], _c3);
  // grip: between the wrists, nudged a palm's length along the forearm into the hands
  const gx = (B[0] + T[0]) / 2, gy = (B[1] + T[1]) / 2, gz = (B[2] + T[2]) / 2;
  const fa = [B[0] - E[0], B[1] - E[1], B[2] - E[2]];
  norm3(fa);
  out.grip[0] = gx + fa[0] * 0.05; out.grip[1] = gy + fa[1] * 0.05; out.grip[2] = gz + fa[2] * 0.05;
  // the handle runs from the top hand through the bottom hand; when the hands are close (noisy) lean on the
  // bottom forearm, which a cocked wrist keeps roughly 30-60 degrees off the bat
  const hv = [B[0] - T[0], B[1] - T[1], B[2] - T[2]];
  const hl = Math.hypot(hv[0], hv[1], hv[2]);
  const wHands = Math.max(0, Math.min(1, (hl - 0.03) / 0.08));
  const ax = out.axis;
  ax[0] = hv[0] / (hl || 1) * wHands + fa[0] * (1 - wHands) * 0.8;
  ax[1] = hv[1] / (hl || 1) * wHands + fa[1] * (1 - wHands) * 0.8;
  ax[2] = hv[2] / (hl || 1) * wHands + fa[2] * (1 - wHands) * 0.8 - 0.2 * (1 - wHands);
  norm3(ax);
  // face: across the bottom hand's knuckles (index - pinky) x bat axis, towards the bowler side
  const ii = hand === 'left' ? LM.inL : LM.inR, pi = hand === 'left' ? LM.piL : LM.piR;
  const I = mpToPitch(world[ii], _d3), P = mpToPitch(world[pi], _e3);
  const k = [I[0] - P[0], I[1] - P[1], I[2] - P[2]];
  const f = out.face;
  f[0] = ax[1] * k[2] - ax[2] * k[1]; f[1] = ax[2] * k[0] - ax[0] * k[2]; f[2] = ax[0] * k[1] - ax[1] * k[0];
  if (Math.hypot(f[0], f[1], f[2]) < 1e-4) { f[0] = 1; f[1] = 0; f[2] = 0; }
  norm3(f);
  if (f[0] < 0) { f[0] = -f[0]; f[1] = -f[1]; f[2] = -f[2]; }
  // head (between the eyes, or the nose), hips, shoulder width
  const eL = world[LM.eyeL], eR = world[LM.eyeR];
  const head = { x: (eL.x + eR.x) / 2, y: (eL.y + eR.y) / 2, z: (eL.z + eR.z) / 2 };
  mpToPitch(head, out.head);
  const hL = world[LM.hipL], hR = world[LM.hipR];
  mpToPitch({ x: (hL.x + hR.x) / 2, y: (hL.y + hR.y) / 2, z: (hL.z + hR.z) / 2 }, out.hips);
  out.shoulderW = Math.hypot(world[LM.shL].x - world[LM.shR].x, world[LM.shL].y - world[LM.shR].y, world[LM.shL].z - world[LM.shR].z);
  out.ok = true;
  return out;
}

export function makeBatReading() {
  return { grip: [0, 0, 0], axis: [0, 0, -1], face: [1, 0, 0], head: [0, 0, 0.6], hips: [0, 0, 0], shoulderW: 0.36, ok: false, conf: 0 };
}

// ---------------------------------------------------------------------------------------------------------------------
// Browser: camera, frame pump, MediaPipe loader (lazy). Nothing here runs until the player switches tracking on.
// ---------------------------------------------------------------------------------------------------------------------
export const MEDIAPIPE = {
  version: '0.10.35',
  cdn: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35',
  model: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
};

// where the viewer bundle was loaded from (web/viewer.js -> web/vendor/mediapipe/)
const SCRIPT_SRC = (typeof document !== 'undefined' && document.currentScript?.src) || '';

/** Candidate bases for the MediaPipe files: local vendor folder first, then the pinned CDN. */
export function mediapipeSources() {
  const list = [];
  const g = typeof window !== 'undefined' ? window : {};
  const tryUrl = (rel, base) => { try { return new URL(rel, base).href; } catch { return null; } };
  // absolute URLs only: the pose worker runs from a blob: URL and cannot resolve relative ones
  if (g.FLOORFORGE_MEDIAPIPE_BASE) list.push(tryUrl(String(g.FLOORFORGE_MEDIAPIPE_BASE).replace(/\/?$/, '/'), typeof location !== 'undefined' ? location.href : undefined));
  if (SCRIPT_SRC && /^https?:/.test(SCRIPT_SRC)) list.push(tryUrl('vendor/mediapipe/', SCRIPT_SRC));
  if (typeof location !== 'undefined' && /^https?:/.test(location.href)) {
    list.push(tryUrl('/web/vendor/mediapipe/', location.href));
    list.push(tryUrl('../../../web/vendor/mediapipe/', location.href));
  }
  const seen = new Set();
  const out = [];
  for (const b of list) if (b && !seen.has(b)) { seen.add(b); out.push({ kind: 'local', bundle: `${b}vision_bundle.mjs`, wasm: `${b}wasm`, model: `${b}pose_landmarker_lite.task` }); }
  out.push({ kind: 'cdn', bundle: `${MEDIAPIPE.cdn}/vision_bundle.mjs`, wasm: `${MEDIAPIPE.cdn}/wasm`, model: MEDIAPIPE.model });
  return out;
}

// dynamic import the bundler never sees (keeps MediaPipe out of the viewer bundle)
const dynImport = (u) => (new Function('u', 'return import(u)'))(u);

async function headOk(url) {
  try { const r = await fetch(url, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch { return false; }
}

/** Load the Pose Landmarker on the main thread (fallback path). Returns { landmarker, source } or throws. */
export async function loadPoseLandmarker({ onStatus = () => {}, delegate = 'GPU' } = {}) {
  let lastErr = null;
  for (const src of mediapipeSources()) {
    if (src.kind === 'local' && !(await headOk(src.model))) continue;
    try {
      onStatus(src.kind === 'local' ? 'Loading pose tracking (local files)…' : 'Loading pose tracking (CDN)…');
      const vision = await dynImport(src.bundle);
      const fileset = await vision.FilesetResolver.forVisionTasks(src.wasm);
      const make = (d) => vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: src.model, delegate: d }, runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
      });
      let landmarker;
      try { landmarker = await make(delegate); } catch (e) { if (delegate === 'CPU') throw e; landmarker = await make('CPU'); }
      return { landmarker, source: src };
    } catch (err) { lastErr = err; }
  }
  throw lastErr || new Error('pose tracking unavailable');
}

// The module worker: imports the bundle itself and answers {bitmap, t} with world landmarks.
const WORKER_SRC = `
let lm = null;
// MediaPipe loads its wasm glue with importScripts, which module workers refuse; load it synchronously instead
self.importScripts = (...urls) => { for (const u of urls) { const x = new XMLHttpRequest(); x.open('GET', u, false); x.send(); if (x.status >= 400) throw new Error('load ' + u); (0, eval)(x.responseText); } };
self.onmessage = async (e) => {
  const m = e.data;
  if (m.type === 'init') {
    try {
      const vision = await import(m.src.bundle);
      const fileset = await vision.FilesetResolver.forVisionTasks(m.src.wasm);
      const make = (d) => vision.PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: m.src.model, delegate: d },
        runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
      try { lm = await make('GPU'); } catch { lm = await make('CPU'); }
      self.postMessage({ type: 'ready' });
    } catch (err) { self.postMessage({ type: 'error', message: String(err && err.message || err) }); }
    return;
  }
  if (m.type === 'frame') {
    const t0 = performance.now();
    let res = null;
    try { res = lm ? lm.detectForVideo(m.bitmap, m.t) : null; } catch (err) { res = null; }
    m.bitmap.close?.();
    const w = res && res.worldLandmarks && res.worldLandmarks[0];
    const i = res && res.landmarks && res.landmarks[0];
    self.postMessage({ type: 'pose', t: m.t, ms: performance.now() - t0,
      world: w ? w.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })) : null,
      image: i ? i.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility })) : null });
  }
};`;

/**
 * Start a pose worker on the first source that works. Resolves to { post(bitmap, t), terminate(), source } or throws.
 */
export async function startPoseWorker(onPose, { onStatus = () => {} } = {}) {
  if (typeof Worker === 'undefined' || typeof createImageBitmap === 'undefined') throw new Error('no workers');
  let lastErr = null;
  for (const src of mediapipeSources()) {
    if (src.kind === 'local' && !(await headOk(src.model))) continue;
    onStatus(src.kind === 'local' ? 'Loading pose tracking (local files)…' : 'Loading pose tracking (CDN)…');
    const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }));
    const worker = new Worker(url, { type: 'module' });
    URL.revokeObjectURL(url);
    try {
      await new Promise((resolve, reject) => {
        const to = setTimeout(() => reject(new Error('pose worker timed out')), 45000);
        worker.onmessage = (e) => {
          if (e.data.type === 'ready') { clearTimeout(to); resolve(); }
          else if (e.data.type === 'error') { clearTimeout(to); reject(new Error(e.data.message)); }
        };
        worker.onerror = (e) => { clearTimeout(to); reject(new Error(e.message || 'worker error')); };
        worker.postMessage({ type: 'init', src });
      });
    } catch (err) { worker.terminate(); if (!lastErr || src.kind === 'local') lastErr = err; onStatus(`Pose tracking (${src.kind}) failed: ${String(err?.message || err).slice(0, 80)}`); continue; }
    worker.onmessage = (e) => { if (e.data.type === 'pose') onPose(e.data); };
    return { source: src, post: (bitmap, t) => worker.postMessage({ type: 'frame', bitmap, t }, [bitmap]), terminate: () => worker.terminate() };
  }
  throw lastErr || new Error('pose tracking unavailable');
}

/**
 * The webcam and its frame pump. start() asks for the camera (only ever after the player's explicit consent),
 * onFrame(video, tSec) runs on requestVideoFrameCallback (or a 30 Hz timer), never inside the render loop.
 */
export function createCamera({ onFrame, onLost }) {
  let stream = null, video = null, rvfc = 0, timer = 0, running = false;
  const pump = (now, meta) => {
    if (!running) return;
    const t = (meta?.mediaTime != null ? performance.now() : now || performance.now()) / 1000;
    try { onFrame(video, t, meta); } catch (err) { console.error('[cricket] frame failed', err); }
    schedule();
  };
  const schedule = () => {
    if (!running) return;
    if (video.requestVideoFrameCallback) rvfc = video.requestVideoFrameCallback(pump);
    else timer = setTimeout(() => pump(performance.now()), 33);
  };
  return {
    get video() { return video; },
    get on() { return running; },
    async start() {
      if (running) return true;
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser offers no camera access');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 }, facingMode: 'user' } });
      video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.autoplay = true;
      video.srcObject = stream;
      for (const tr of stream.getVideoTracks()) tr.addEventListener('ended', () => onLost?.('ended'));
      await video.play();
      running = true;
      schedule();
      return true;
    },
    stop() {
      running = false;
      if (rvfc && video?.cancelVideoFrameCallback) video.cancelVideoFrameCallback(rvfc);
      if (timer) clearTimeout(timer);
      rvfc = 0; timer = 0;
      if (stream) for (const tr of stream.getTracks()) tr.stop();
      stream = null;
      if (video) { video.pause(); video.srcObject = null; video.remove(); }
      video = null;
    },
  };
}
