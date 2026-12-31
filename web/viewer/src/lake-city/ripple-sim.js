// Local waves on the lake: a small wave grid that slides with the viewer, on the GPU.
//
// The grid stores (height, velocity, foam, slick) in metres. Height obeys the 2D wave equation at the speed of the short
// waves a hull or an oar throws, so a boat that moves faster than its own waves leaves a V that keeps travelling after it
// has gone. Foam is the white water a propeller or a bow leaves; slick is the smoothed lane behind a hull, where the wind
// ripples are ironed out for a while. Land absorbs most of a wave and gives a little back.
//
// Height and velocity are kept (not two heights): in half floats that keeps rounding noise far below the wave.

export const RIPPLE = Object.freeze({
  res: 384, size: 96, dt: 1 / 60, maxImpulses: 12, queue: 96,
  /** Seconds in which height, foam and slick lose 1/e. */
  decay: 8, foamDecay: 5.5, slickDecay: 13,
  /** Default wave speed (m/s) for rings nobody is steering: rain, taps, fish, swans. */
  speed: 0.8,
  /** What strength 1 of the older `addRipple` call is worth in metres. */
  legacyHeight: 0.085,
  /** Side-to-side smoothing per step, just enough to stop grid-scale chatter. */
  smooth: 0.0015,
});

/** Courant number squared for a wave speed on this grid. */
export const rippleC2 = (speed) => { const c = Math.min(0.62, Math.max(0, speed) * RIPPLE.dt * RIPPLE.res / RIPPLE.size); return c * c; };
export const rippleKeep = (seconds) => Math.exp(-RIPPLE.dt / seconds);

/** The stamp every source uses. It sums to zero over its disc: water pushed down here comes up beside it. */
export function rippleKernel(d2) { return d2 >= 1 ? 0 : (1 - d2) * (1 - d2) * (1 - 4 * d2); }

export const RIPPLE_SIM_VERT = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const RIPPLE_SIM_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D uPrevTex;
uniform sampler2D uBankTex;
uniform vec4 uBankRect;   // world x0, z0, 1 / width, 1 / depth of the bank map
uniform vec2 uTexel;
uniform vec2 uShiftUv;
uniform vec2 uWorldOrigin;
uniform float uWorldSize;
uniform float uC2;
uniform vec4 uKeep;       // per step: velocity, foam, slick, side smoothing
uniform float uRainRate;  // drops per grid cell per step
uniform float uSeed;
uniform int uImpulseCount;
uniform vec4 uImpulses[${RIPPLE.maxImpulses}];  // world x, world z, radius m, height m
uniform vec4 uImpulsesB[${RIPPLE.maxImpulses}]; // foam 0..1, slick 0..1, foam radius m, -

vec4 at(vec2 uv) {
  if (uv.x < 0.003 || uv.x > 0.997 || uv.y < 0.003 || uv.y > 0.997) return vec4(0.0);
  return texture2D(uPrevTex, uv);
}
float open(vec2 uv) {
  vec2 b = (uWorldOrigin + uv * uWorldSize - uBankRect.xy) * uBankRect.zw;
  return texture2D(uBankTex, b).r;
}
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

void main() {
  vec2 uv = vUv + uShiftUv;
  vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
  vec4 s = at(uv), l = at(uv - dx), r = at(uv + dx), d = at(uv - dy), u = at(uv + dy);
  float water = open(vUv);
  // A bank is a wall to the wave: no height is exchanged with a cell on land, so what the shallows do not eat comes back.
  float wl = step(0.5, open(vUv - dx)), wr = step(0.5, open(vUv + dx)), wd = step(0.5, open(vUv - dy)), wu = step(0.5, open(vUv + dy));
  float lap = (l.r - s.r) * wl + (r.r - s.r) * wr + (d.r - s.r) * wd + (u.r - s.r) * wu;
  float shallows = mix(0.925, 1.0, smoothstep(0.52, 0.98, water));
  float v = (s.g + uC2 * lap) * uKeep.x * shallows;
  float h = s.r + v + uKeep.w * lap;
  float foam = mix(s.b, 0.25 * (l.b + r.b + d.b + u.b), 0.012) * uKeep.y;
  float slick = mix(s.a, 0.25 * (l.a + r.a + d.a + u.a), 0.02) * uKeep.z;

  vec2 xz = uWorldOrigin + vUv * uWorldSize;
  for (int i = 0; i < ${RIPPLE.maxImpulses}; i++) {
    if (i >= uImpulseCount) break;
    vec4 a = uImpulses[i], b = uImpulsesB[i];
    vec2 o = xz - a.xy;
    float d2 = dot(o, o) / max(0.04, a.z * a.z);
    if (d2 < 1.0) h += a.w * (1.0 - d2) * (1.0 - d2) * (1.0 - 4.0 * d2);
    float f2 = dot(o, o) / max(0.04, b.z * b.z);
    if (f2 < 1.0) {
      float k = (1.0 - f2) * (1.0 - f2);
      foam = max(foam, b.x * k);
      slick = max(slick, b.y * sqrt(k));
    }
  }
  // Rain: each drop dents a two-cell patch once and the ring that follows is a real one, meeting the others.
  if (uRainRate > 0.0) {
    vec2 cell = floor(xz / (2.0 * uWorldSize * uTexel.x));
    float dropHit = step(1.0 - uRainRate, hash(cell + uSeed));
    h -= dropHit * 0.011;
  }
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float keep = smoothstep(0.003, 0.05, edge) * step(0.5, water);
  gl_FragColor = vec4(clamp(h, -0.6, 0.6) * keep, clamp(v, -0.3, 0.3) * keep, clamp(foam, 0.0, 1.0) * step(0.5, water), clamp(slick, 0.0, 1.0) * step(0.5, water));
}`;

/**
 * Where there is water, as a small byte map in world XZ: 255 on the water, 0 on land, soft for a metre or two at the bank.
 * Drawn from the plan's own outlines with a 2D canvas (a few milliseconds). Without a DOM it is all water.
 * Returns { data, width, height, rect: [x0, z0, 1/w, 1/h] }.
 */
export function drawBankMap(spec, { cell = 0.8, pad = 6 } = {}) {
  const lakes = [spec.lake, ...(spec.extendedLakes || [])].filter((l) => l?.polygon?.length);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const grow = (p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); };
  for (const l of lakes) l.polygon.forEach(grow);
  for (const p of [...(spec.majorPonds || []), ...(spec.pocketPonds || [])]) p.polygon?.forEach(grow);
  const all = { data: new Uint8Array([255]), width: 1, height: 1, rect: [-1e4, -1e4, 1 / 2e4, 1 / 2e4] };
  if (!Number.isFinite(x0)) return all;
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  const width = Math.min(1024, Math.ceil((x1 - x0) / cell)), height = Math.min(1024, Math.ceil((y1 - y0) / cell));
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  if (canvas) { canvas.width = width; canvas.height = height; }
  const g = canvas?.getContext?.('2d', { willReadFrequently: true });
  if (!g?.getImageData || !g.setTransform) return all;
  const sx = width / (x1 - x0), sy = height / (y1 - y0);
  g.fillStyle = '#000'; g.fillRect(0, 0, width, height);
  g.setTransform(sx, 0, 0, -sy, -x0 * sx, y1 * sy); // plan metres -> pixels, north (= -z) at the top row
  const area = (poly, c) => { if (!poly?.length) return; g.fillStyle = c; g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };
  const line = (pts, w) => { if (!(pts?.length > 1)) return; g.strokeStyle = '#fff'; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
  for (const l of lakes) area(l.polygon, '#fff');
  for (const p of [...(spec.majorPonds || []), ...(spec.pocketPonds || [])]) area(p.polygon, '#fff');
  for (const r of spec.aareRivers || []) line(r.points, r.width);
  for (const c of spec.canals || []) line(c.points, c.width);
  area(spec.lake?.peninsula, '#000');
  for (const isl of spec.lake?.islands || []) area(isl.polygon, '#000');
  const taj = spec.heritage?.tajLakePalace;
  if (taj?.center) {
    const [u0, v0, u1, v1] = Array.isArray(taj.islandBounds) && taj.islandBounds.length === 4 ? taj.islandBounds : [-taj.size[0] / 2, -taj.size[1] / 2, taj.size[0] / 2, taj.size[1] / 2];
    const c = Math.cos(taj.yaw || 0), s = Math.sin(taj.yaw || 0), at = (u, v) => [taj.center[0] + u * c - v * s, taj.center[1] + u * s + v * c];
    area([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], '#000');
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  let px;
  try { px = g.getImageData(0, 0, width, height).data; } catch { return all; }
  if (!px || px.length < width * height * 4) return all;
  // Two light passes of a 3x3 box: the bank fades over about two metres, which is where waves are allowed to die.
  let a = new Uint8Array(width * height), b = new Uint8Array(width * height);
  for (let i = 0; i < a.length; i++) a[i] = px[i * 4];
  for (let pass = 0; pass < 2; pass++) {
    b.set(a);
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      b[i] = (a[i - width - 1] + a[i - width] + a[i - width + 1] + a[i - 1] + a[i] + a[i + 1] + a[i + width - 1] + a[i + width] + a[i + width + 1]) / 9;
    }
    const t = a; a = b; b = t;
  }
  return { data: a, width, height, rect: [x0, -y1, 1 / (x1 - x0), 1 / (y1 - y0)] };
}

/** Asks a bank map "is there water here?" at a plan point, in a few nanoseconds: walking the lake's outline for every wave
 *  under every moored boat cost more than a whole frame. Null when there is no map (no DOM). */
export function bankLookup(bank) {
  if (!bank || bank.width < 2) return null;
  const { data, width, height, rect: [x0, z0, iw, ih] } = bank, kx = iw * width, kz = ih * height;
  return (x, y) => {
    const i = Math.floor((x - x0) * kx), j = Math.floor((-y - z0) * kz);
    return i >= 0 && j >= 0 && i < width && j < height && data[j * width + i] > 85; // a third: open up to 0.4 m inside the bank
  };
}
