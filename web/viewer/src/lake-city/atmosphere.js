// Living atmospheric FX for Villa Lago (all feather-light GPU batches, zero overhead):
//   1. Drifting pink sakura petals around Sakura Pier, Tram Halt, Pagoda & Hero SE Sakura
//   2. Golden-hour dust motes / blue-hour, night & aurora blinking warm fireflies
//   3. Live Monsoon / Alpine Rain streaks (camera-following translucent line sheet)
//   4. Low drifting translucent mountain-valley mist ribbons (thickening in Rain / Overcast!)
//   5. Circling distant white lake birds & fluttering pastel flower-hill butterflies
//   6. Soft drifting procedural Volumetric Sky Cloud Dome (day/golden/sunset/overcast!)
//   7. 1,600-star twinkling arctic starfield dome (aurora / night / dusk!)
//   8. 4 sweeping animated 3D GLSL Aurora Borealis multi-curtain ribbons (Norway/Iceland!)
//      — rendered as true world-space meshes so EVERY lake's planar mirror reflects them!
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { s2t } from './geo.js';

// Distant lake-bird wing beat: each wing's hinge angle above the body plane (radians) swings between `down` and
// `up` at `rate` rad/s. Both limits stay above level so the wings form a V for the whole beat and never invert.
export const BIRD_WING_BEAT = Object.freeze({ up: 0.66, down: 0.06, rate: 5.8 });

// Pure deterministic RGBA DataTexture radial puff (100% immune to browser canvas fingerprinting noise!)
function makeSoftCircleTex(inner, outer) {
  const parseRgba = (s) => {
    const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(String(s || ''));
    return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] !== undefined ? Number(m[4]) : 1] : [255, 255, 255, 1];
  };
  const c0 = parseRgba(inner);
  const c1 = parseRgba(outer);
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size - 0.5;
      const dy = (y + 0.5) / size - 0.5;
      const r = Math.min(1, Math.hypot(dx, dy) * 2.18);
      const t = r * r * (3 - 2 * r);
      const idx = (y * size + x) * 4;
      data[idx] = Math.round(c0[0] * (1 - t) + c1[0] * t);
      data[idx + 1] = Math.round(c0[1] * (1 - t) + c1[1] * t);
      data[idx + 2] = Math.round(c0[2] * (1 - t) + c1[2] * t);
      data[idx + 3] = Math.max(0, Math.min(255, Math.round((c0[3] * (1 - t) + c1[3] * t) * 255)));
    }
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// Pure deterministic DataTexture backlit alpine cumulus sky dome (100% immune to browser canvas fingerprinting noise!)
function makeCloudDomeTex(seed = 101) {
  const w = 512, h = 256;
  const acc = new Float32Array(w * h);
  const rnd = mulberry32(seed);
  for (let i = 0; i < 58; i++) {
    const cx = rnd() * w;
    const cy = 48 + rnd() * 145;
    const rx = 26 + rnd() * 58;
    const ry = 9 + rnd() * 22;
    const puffs = 4 + Math.floor(rnd() * 5);
    for (let p = 0; p < puffs; p++) {
      const px = (cx + (rnd() - 0.5) * rx * 1.15 + w) % w;
      const py = cy + (rnd() - 0.5) * ry * 0.68;
      const r = 10 + rnd() * 28;
      const a0 = 0.11 + rnd() * 0.19;
      const radX = r * 1.55, radY = r * 0.62;
      const yMin = Math.max(0, Math.floor(py - radY));
      const yMax = Math.min(h - 1, Math.ceil(py + radY));
      const xSpan = Math.ceil(radX);
      for (let yy = yMin; yy <= yMax; yy++) {
        const ny = (yy - py) / radY;
        const ny2 = ny * ny;
        if (ny2 >= 1) continue;
        for (let dx = -xSpan; dx <= xSpan; dx++) {
          const nx = dx / radX;
          const d2 = nx * nx + ny2;
          if (d2 >= 1) continue;
          const fall = Math.pow(1 - Math.sqrt(d2), 1.65) * a0;
          const xx = ((Math.round(px) + dx) % w + w) % w;
          acc[yy * w + xx] = Math.min(0.95, acc[yy * w + xx] + fall * (1 - acc[yy * w + xx] * 0.65));
        }
      }
    }
  }
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const a = acc[i];
    const lit = Math.min(1, a * 1.15);
    const idx = i * 4;
    data[idx] = Math.round(218 + 37 * lit);
    data[idx + 1] = Math.round(229 + 26 * lit);
    data[idx + 2] = Math.round(240 + 15 * lit);
    data[idx + 3] = Math.max(0, Math.min(255, Math.round(a * 255)));
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

const AURORA_VERT = /* glsl */`
varying vec2 vUv;
varying float vWave;
uniform float uTime;
uniform float uSeed;
void main() {
  vUv = uv;
  vec3 pos = position;
  // Gentle flowing vertical-curtain undulation (Norway Lofoten & Iceland ribbons!)
  float sway = sin(uv.x * 13.0 + uTime * 0.38 + uSeed) * 26.0
             + cos(uv.x * 23.0 - uTime * 0.24 + uSeed * 2.1) * 14.0;
  pos.z += sway * (0.35 + uv.y * 0.65);
  pos.y += sin(uv.x * 9.0 + uTime * 0.22 + uSeed) * 12.0;
  vWave = sway;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;

const AURORA_FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
varying float vWave;
uniform float uTime;
uniform float uSeed;
uniform float uIntensity;

float h1(float n) { return fract(sin(n) * 43758.5453); }
float n1(float x) {
  float i = floor(x), f = fract(x);
  float u = f * f * (3.0 - 2.0 * f);
  return mix(h1(i), h1(i + 1.0), u);
}

void main() {
  // Smooth tapering at ribbon ends so no hard rectangle borders ever show!
  float edgeX = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
  // Sharp luminous lower oxygen-emission skirt -> sweeping soft fading vertical rays!
  float bottomCurtain = smoothstep(0.0, 0.16, vUv.y);
  float topFade = pow(1.0 - vUv.y, 1.45);
  float fold = 0.52 + 0.48 * sin(vUv.x * 19.0 + uTime * 0.42 + uSeed);

  // Fine shimmering vertical magnetic-field ray striations (signature aurora pillar texture!)
  float r1 = n1(vUv.x * 46.0 + uTime * 0.55 + uSeed * 3.0);
  float r2 = n1(vUv.x * 98.0 - uTime * 0.72 + uSeed * 7.0);
  float r3 = n1(vUv.x * 175.0 + uTime * 0.35 + vUv.y * 1.4);
  float rays = pow(clamp(r1 * 0.50 + r2 * 0.32 + r3 * 0.18, 0.0, 1.0), 1.35);
  float brightCore = exp(-pow((vUv.y - 0.17) / 0.13, 2.0)) * (0.75 + 0.55 * r1);

  // Authentic Lofoten / Iceland spectral altitude gradient:
  //   Lower bright skirt: electric oxygen neon-green (#26ff96)
  //   Mid curtain: luminous arctic aqua-cyan (#18e2d8)
  //   Upper rarefied nitrogen tips: violet-magenta (#b842ff) & aurora rose-pink (#ff4fa8)!
  vec3 cGreen  = vec3(0.14, 1.00, 0.56);
  vec3 cCyan   = vec3(0.09, 0.88, 0.86);
  vec3 cViolet = vec3(0.70, 0.24, 1.00);
  vec3 cRose   = vec3(1.00, 0.30, 0.66);

  vec3 col = mix(cGreen, cCyan, smoothstep(0.16, 0.44, vUv.y));
  col = mix(col, cViolet, smoothstep(0.42, 0.72, vUv.y));
  col = mix(col, cRose, smoothstep(0.66, 0.94, vUv.y) * (0.45 + 0.55 * fold));
  // Subtle pink bottom shock edge on strongest folds (real sub-storm detail!)
  col = mix(col, cRose * 1.1, exp(-pow((vUv.y - 0.05) / 0.04, 2.0)) * pow(fold, 3.0) * 0.42);

  float alpha = edgeX * bottomCurtain * (topFade * (0.14 + 0.92 * rays) * pow(0.32 + 0.68 * fold, 1.35) + brightCore * 0.56);
  alpha *= uIntensity;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(col * (0.95 + brightCore * 0.35), clamp(alpha, 0.0, 0.72));
}`;

// Dream: the aurora stands far beyond the mountains (never in front of a peak), its curtains thin out at both ends and
// break into brighter and darker reaches, and the rays carry more contrast than the glow between them.
const DREAM_AURORA_VERT = AURORA_VERT.replace('gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);', 'gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0); gl_Position.z = gl_Position.w * 0.99997;');
const DREAM_AURORA_FRAG = AURORA_FRAG
  .replace('float edgeX = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));', 'float edgeX = smoothstep(0.0, 0.36, vUv.x) * (1.0 - smoothstep(0.64, 1.0, vUv.x)); edgeX *= edgeX * (0.30 + 0.95 * n1(vUv.x * 6.5 + uTime * 0.06 + uSeed * 5.0));')
  .replace('(0.14 + 0.92 * rays)', '(0.05 + 1.10 * rays * rays + 0.18 * rays)')
  .replace('smoothstep(0.0, 0.16, vUv.y)', 'smoothstep(0.0, 0.10 + 0.12 * n1(vUv.x * 21.0 + uSeed), vUv.y)');

function buildAuroraRibbonGeo(pts, zBot, zTop, segU = 96, segV = 12) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => s2t(x, y, 0)));
  const pos = [];
  const uv = [];
  const idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const fy = iv / segV;
    const h = zBot + (zTop - zBot) * fy;
    for (let iu = 0; iu <= segU; iu++) {
      const fx = iu / segU;
      const p = curve.getPoint(fx);
      // Slight natural crown curve bowing higher at ribbon center
      const arch = Math.sin(fx * Math.PI) * 26.0 * fy;
      pos.push(p.x, h + arch, p.z);
      uv.push(fx, fy);
    }
  }
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      idx.push(a, b, d, a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

export function buildAtmosphere(viewer, spec) {
  const rnd = mulberry32(spec.seed ^ 0x61c4e9);
  const group = new THREE.Group();
  group.name = 'lake-city-atmosphere';
  const geometries = [];
  const materials = [];
  const qScale = Math.min(1.15, Math.max(0.35, viewer.q?.veg ?? 1.0));

  const softDot = makeSoftCircleTex('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.0)');
  const mistTex = makeSoftCircleTex('rgba(235,242,248,0.42)', 'rgba(235,242,248,0.0)');
  const cloudTex = makeCloudDomeTex(spec.seed ^ 0x9931);
  const puffTex = makeSoftCircleTex('rgba(255,255,255,0.88)', 'rgba(240,247,255,0.0)');
  if (softDot) materials.push(softDot);
  if (mistTex) materials.push(mistTex);
  if (cloudTex) materials.push(cloudTex);
  if (puffTex) materials.push(puffTex);

  // ---- 1. Slowly Tumbling Drifting Pink Sakura Petals ----
  const petalZones = [
    [36, -24, 14, 1.0],
    [21, -12, 9,  0.4],
    [-18, 121, 24, 2.2],
    [74, 102, 16, 1.6],
    [10, -70, 14, 0.8],
  ];
  const pCount = Math.round(320 * qScale);
  const pBase = new Float32Array(pCount * 3);
  const pPhase = new Float32Array(pCount * 3);
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    const z = petalZones[i % petalZones.length];
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * z[2];
    const px = z[0] + Math.cos(a) * r;
    const py = z[1] + Math.sin(a) * r;
    const pz = z[3] + rnd() * 6.5;
    pBase[i * 3] = px; pBase[i * 3 + 1] = pz; pBase[i * 3 + 2] = -py;
    pPhase[i * 3] = rnd() * 6.28; pPhase[i * 3 + 1] = 0.28 + rnd() * 0.34; pPhase[i * 3 + 2] = 0.6 + rnd() * 0.8;
    pPos[i * 3] = pBase[i * 3]; pPos[i * 3 + 1] = pBase[i * 3 + 1]; pPos[i * 3 + 2] = pBase[i * 3 + 2];
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  geometries.push(petalGeo);
  const petalMat = new THREE.PointsMaterial({
    color: '#ffd2e3', map: softDot, size: 0.24, sizeAttenuation: true,
    transparent: true, opacity: 0.82, depthWrite: false,
  });
  materials.push(petalMat);
  const petals = new THREE.Points(petalGeo, petalMat);
  petals.name = 'vlc-sakura-petals';
  petals.frustumCulled = false;
  group.add(petals);

  // ---- 2. Golden-Hour Dust Motes / Blue-Hour, Night & Aurora Fireflies ----
  const fCount = Math.round(280 * qScale);
  const fBase = new Float32Array(fCount * 3);
  const fPh = new Float32Array(fCount * 2);
  const fPos = new Float32Array(fCount * 3);
  for (let i = 0; i < fCount; i++) {
    const pick = i % 4;
    let x, y, z;
    if (pick === 0) { x = -80 + rnd() * 160; y = 78 + rnd() * 58; z = 1.2 + rnd() * 4.2; }
    else if (pick === 1) { x = 76 + rnd() * 24; y = 36 + rnd() * 64; z = 0.8 + rnd() * 5.0; }
    else if (pick === 2) { x = 60 + rnd() * 34; y = 14 + rnd() * 24; z = -0.2 + rnd() * 2.4; }
    else { x = -110 + rnd() * 220; y = -28 + rnd() * 52; z = 0.1 + rnd() * 2.8; }
    fBase[i * 3] = x; fBase[i * 3 + 1] = z; fBase[i * 3 + 2] = -y;
    fPh[i * 2] = rnd() * 6.28; fPh[i * 2 + 1] = 0.4 + rnd() * 0.9;
    fPos[i * 3] = x; fPos[i * 3 + 1] = z; fPos[i * 3 + 2] = -y;
  }
  const fireGeo = new THREE.BufferGeometry();
  fireGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  geometries.push(fireGeo);
  const fireMat = new THREE.PointsMaterial({
    color: '#ffe285', map: softDot, size: 0.34, sizeAttenuation: true,
    transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  materials.push(fireMat);
  const fireflies = new THREE.Points(fireGeo, fireMat);
  fireflies.name = 'vlc-fireflies';
  fireflies.frustumCulled = false;
  group.add(fireflies);

  // ---- 3. Live Monsoon / Alpine Raindrop Streaks ----
  const rCount = Math.round(920 * qScale);
  const rSeeds = new Float32Array(rCount * 3);
  const rPos = new Float32Array(rCount * 6);
  const rSpan = 42.0, rHeight = 24.0;
  for (let i = 0; i < rCount; i++) {
    rSeeds[i * 3] = (rnd() - 0.5) * rSpan;
    rSeeds[i * 3 + 1] = rnd() * rHeight;
    rSeeds[i * 3 + 2] = (rnd() - 0.5) * rSpan;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  geometries.push(rainGeo);
  const rainMat = new THREE.LineBasicMaterial({
    color: '#dce8f2', transparent: true, opacity: 0.0, depthWrite: false,
  });
  materials.push(rainMat);
  const rainLines = new THREE.LineSegments(rainGeo, rainMat);
  rainLines.name = 'vlc-rain-streaks';
  rainLines.frustumCulled = false;
  rainLines.visible = false;
  group.add(rainLines);

  // ---- 3b. Gentle Winter Glacier Snowfall (0 draw calls & 0.00 ms when snowLevel <= 0.005!) ----
  const snowCount = Math.round(1050 * qScale);
  const sSeeds = new Float32Array(snowCount * 3);
  const sPhase = new Float32Array(snowCount * 3);
  const sPos = new Float32Array(snowCount * 3);
  const snowSpan = 52.0, snowHeight = 28.0;
  for (let i = 0; i < snowCount; i++) {
    sSeeds[i * 3]     = (rnd() - 0.5) * snowSpan;
    sSeeds[i * 3 + 1] = rnd() * snowHeight;
    sSeeds[i * 3 + 2] = (rnd() - 0.5) * snowSpan;
    sPhase[i * 3]     = rnd() * 6.283185;
    sPhase[i * 3 + 1] = 1.05 + rnd() * 1.15;
    sPhase[i * 3 + 2] = 0.45 + rnd() * 0.75;
    sPos[i * 3]       = sSeeds[i * 3];
    sPos[i * 3 + 1]   = sSeeds[i * 3 + 1];
    sPos[i * 3 + 2]   = sSeeds[i * 3 + 2];
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  geometries.push(snowGeo);
  const snowMat = new THREE.PointsMaterial({
    color: '#f2f7fc', map: softDot, size: 0.25, sizeAttenuation: true,
    transparent: true, opacity: 0.0, depthWrite: false,
  });
  materials.push(snowMat);
  const winterSnow = new THREE.Points(snowGeo, snowMat);
  winterSnow.name = 'vlc-winter-snow';
  winterSnow.frustumCulled = false;
  winterSnow.visible = false;
  winterSnow.userData.skipPlanarRefl = true;
  group.add(winterSnow);

  // ---- 4. Soft Drifting Mountain Valley Mist Ribbons (Instanced = 1 draw call!) ----
  const mistGeo = new THREE.PlaneGeometry(1, 1);
  geometries.push(mistGeo);
  const mistMat = new THREE.MeshBasicMaterial({
    map: mistTex, color: '#e6edf4', transparent: true, opacity: 0.0, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  materials.push(mistMat);
  const mistDefs = [
    [-290, -110, 48, 220, 56], [-320, 40, 54, 230, 58], [-220, -250, 44, 210, 52],
    [290, -90, 46, 220, 54],  [310, 65, 52, 240, 58],  [160, 210, 44, 220, 50],
    [-60, 215, 48, 240, 54],  [10, -340, 58, 280, 62], [-125, -310, 52, 240, 56],
    [165, -290, 50, 240, 54], [16, -470, 92, 360, 82], [4, -76, 1.8, 95, 16],
  ];
  // >>> dream-snow-range: Dream Lake City's cricket ground sits where two northern ribbons hung (seen from the ground
  // they were a coarse grey sheet over the range): retire them, and thin the rest so the snow peaks stay clear
  const dreamMist = Boolean(spec.dream?.enabled);
  const clearSky = dreamMist || Boolean(spec.krishnaWorld?.enabled);   // (the four realms of Krishna's World want the same open sky)
  if (clearSky) { mistDefs[5] = [170, 620, 40, 0.01, 0.01]; mistDefs[6] = [-90, 620, 40, 0.01, 0.01]; }
  // <<< dream-snow-range
  const mistInst = new THREE.InstancedMesh(mistGeo, mistMat, mistDefs.length);
  mistInst.name = 'vlc-valley-mist';
  mistInst.renderOrder = 3;
  mistInst.frustumCulled = false;
  mistInst.visible = false;
  const _billDummy = new THREE.Object3D();
  const mists = mistDefs.map(([x, y, z, w, h], i) => {
    _billDummy.position.copy(s2t(x, y, z));
    _billDummy.rotation.set(0, 0, 0);
    _billDummy.scale.set(w, h, 1);
    _billDummy.updateMatrix();
    mistInst.setMatrixAt(i, _billDummy.matrix);
    return { x, y, z, w, h, ph: i * 1.13, spd: 0.35 + (i % 3) * 0.14 };
  });
  mistInst.instanceMatrix.needsUpdate = true;
  group.add(mistInst);

  // ---- 5. Distant Soaring White Lake Birds (Instanced = 1 draw call!) & Meadow Butterflies ----
  // One hinged wing triangle (right wing: root edge on the body's long Z axis, nose at -Z, tip at +X) drawn
  // twice per bird in the same InstancedMesh. The left wing is the same triangle rotated by (PI - angle) about
  // that axis, so each wing beat is a proper rotation between BIRD_WING_BEAT.down and .up: the V never
  // collapses through zero or mirrors upside down (the old flap scaled the whole V by a negative Y factor).
  const birdWingLen = Math.hypot(0.58, 0.14); // same span as the old single-V mesh
  const birdGeo = new THREE.BufferGeometry();
  birdGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    0.0, 0.0, -0.20,   0.0, 0.0, 0.14,   birdWingLen, 0.0, 0.0,
  ], 3));
  birdGeo.computeVertexNormals();
  const birdMat = new THREE.MeshBasicMaterial({ color: '#e6e4de', side: THREE.DoubleSide });
  geometries.push(birdGeo); materials.push(birdMat);
  const birds = [];
  const birdCount = 12;
  const birdInst = new THREE.InstancedMesh(birdGeo, birdMat, birdCount * 2); // [2i] right wing, [2i + 1] left wing
  birdInst.name = 'vlc-wheeling-birds';
  birdInst.frustumCulled = false;
  birdInst.userData.skipPlanarRefl = true;
  for (let i = 0; i < birdCount; i++) {
    birds.push({
      cx: ((i % 6) - 2.5) * 28,
      cy: -76 + (i % 4) * 24 - (i >= 6 ? 48 : 0),
      cz: 22 + (i % 5) * 7,
      r: 22 + (i % 6) * 7,
      spd: (0.14 + (i % 4) * 0.032) * (i % 2 === 0 ? 1 : -1),
      ph: i * 1.15,
    });
  }
  group.add(birdInst);
  const _bm4 = new THREE.Matrix4(), _bq4 = new THREE.Quaternion(), _beul = new THREE.Euler(), _bsc = new THREE.Vector3();
  const _bwq = new THREE.Quaternion(), _bq = new THREE.Quaternion(), _bAxisZ = new THREE.Vector3(0, 0, 1);
  const birdWingMid = (BIRD_WING_BEAT.up + BIRD_WING_BEAT.down) * 0.5;
  const birdWingAmp = (BIRD_WING_BEAT.up - BIRD_WING_BEAT.down) * 0.5;

  const bflyCount = 18;
  const bflyPos = new Float32Array(bflyCount * 3);
  const bflyBase = [];
  const hk = spec.districts.hokkaidoHill;
  for (let i = 0; i < bflyCount; i++) {
    const bx = hk.x0 + 10 + rnd() * (hk.x1 - hk.x0 - 20);
    const by = hk.y0 + 6 + rnd() * (hk.y1 - hk.y0 - 12);
    const bz = hk.zBase + ((by - hk.y0) / (hk.y1 - hk.y0)) * (hk.zTop - hk.zBase) + 1.1 + rnd() * 1.6;
    bflyBase.push([bx, by, bz, rnd() * 6.28]);
  }
  const bflyGeo = new THREE.BufferGeometry();
  bflyGeo.setAttribute('position', new THREE.BufferAttribute(bflyPos, 3));
  const bflyMat = new THREE.PointsMaterial({ color: '#fff3b8', map: softDot, size: 0.28, transparent: true, opacity: 0.85, depthWrite: false });
  geometries.push(bflyGeo); materials.push(bflyMat);
  const butterflies = new THREE.Points(bflyGeo, bflyMat);
  butterflies.name = 'vlc-butterflies';
  const hkCx = (hk.x0 + hk.x1) * 0.5, hkCy = (hk.y0 + hk.y1) * 0.5, hkCz = (hk.zBase + hk.zTop) * 0.5;
  butterflies.geometry.boundingSphere = new THREE.Sphere(
    s2t(hkCx, hkCy, hkCz),
    Math.hypot(hk.x1 - hk.x0, hk.y1 - hk.y0) * 0.65 + 6.0,
  );
  butterflies.frustumCulled = true;
  group.add(butterflies);

  // ---- 6. Soft Drifting Volumetric Sky Cloud Dome (Alpine Lugano / Lungern clouds!) ----
  const cloudGeo = new THREE.SphereGeometry(1180, 48, 18, 0, Math.PI * 2, 0.14, Math.PI * 0.34);
  geometries.push(cloudGeo);
  const cloudMat = new THREE.MeshBasicMaterial({
    map: cloudTex, color: '#ffffff', transparent: true, opacity: 0.72,
    depthWrite: false, fog: false, side: THREE.BackSide,
  });
  materials.push(cloudMat);
  const cloudDome = new THREE.Mesh(cloudGeo, cloudMat);
  cloudDome.position.set(0, -18, 40);
  cloudDome.renderOrder = -1;
  cloudDome.name = 'vlc-sky-clouds';
  group.add(cloudDome);

  // ---- 6b. Fluffy Backlit Cliff-Hugging Alpine Cumulus Cloud Banks (Instanced = 1 draw call!) ----
  const cloudBankMat = new THREE.MeshBasicMaterial({
    map: puffTex, color: '#ffffff', transparent: true, opacity: 0.68, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  materials.push(cloudBankMat);
  const cbDefs = [
    [-265, -520, 178, 280, 92], [295, -540, 192, 310, 98], [28, -685, 255, 360, 110],
    [-460, -290, 168, 260, 82], [440, -260, 174, 290, 86], [-180, -760, 290, 380, 115],
    [-220, 520, 195, 320, 95],  [240, 510, 205, 340, 98],  [0, 620, 240, 380, 108],
  ];
  // >>> dream-snow-range: lift the cumulus banks above the snow crests so they no longer veil the range
  if (clearSky) for (const d of cbDefs) { d[2] += 95; d[4] *= 0.7; }
  // <<< dream-snow-range
  const cloudBankInst = new THREE.InstancedMesh(mistGeo, cloudBankMat, cbDefs.length);
  cloudBankInst.name = 'vlc-sky-clouds-banks';
  cloudBankInst.renderOrder = 2;
  cloudBankInst.frustumCulled = false;
  const cloudBanks = cbDefs.map(([x, y, z, w, h], i) => {
    _billDummy.position.copy(s2t(x, y, z));
    _billDummy.rotation.set(0, 0, 0);
    _billDummy.scale.set(w, h, 1);
    _billDummy.updateMatrix();
    cloudBankInst.setMatrixAt(i, _billDummy.matrix);
    return { x, y, z, w, h, ph: i * 1.4, spd: 0.25 + (i % 3) * 0.1 };
  });
  cloudBankInst.instanceMatrix.needsUpdate = true;
  group.add(cloudBankInst);

  // ---- 7. 1,600-Star Twinkling Arctic Starfield (Aurora Borealis, Night & Dusk!) ----
  const starCount = 1600;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const sC = new THREE.Color();
  for (let i = 0; i < starCount; i++) {
    const theta = rnd() * Math.PI * 2;
    const elev = 0.05 + Math.pow(rnd(), 0.75) * (Math.PI * 0.44);
    const r = 1280 + rnd() * 120;
    starPos[i * 3] = Math.cos(theta) * Math.cos(elev) * r;
    starPos[i * 3 + 1] = Math.sin(elev) * r;
    starPos[i * 3 + 2] = Math.sin(theta) * Math.cos(elev) * r;
    const tint = rnd();
    sC.set(tint < 0.2 ? '#b8d8ff' : tint < 0.35 ? '#fff2cc' : tint < 0.45 ? '#c4ffe8' : '#ffffff');
    const br = 0.55 + rnd() * 0.45;
    starCol[i * 3] = sC.r * br; starCol[i * 3 + 1] = sC.g * br; starCol[i * 3 + 2] = sC.b * br;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  geometries.push(starGeo);
  const starMat = new THREE.PointsMaterial({
    vertexColors: true, map: softDot, size: 5.8, sizeAttenuation: true,
    transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  materials.push(starMat);
  const starField = new THREE.Points(starGeo, starMat);
  starField.visible = false;
  starField.frustumCulled = false;
  starField.name = 'vlc-arctic-stars';
  group.add(starField);

  // ---- 8. 4 Sweeping Animated 3D GLSL Aurora Borealis Multi-Curtain Ribbons (Norway & Iceland!) ----
  const auroraGroup = new THREE.Group();
  auroraGroup.name = 'vlc-aurora-borealis';
  auroraGroup.visible = false;
  const auroraMats = [];
  const ribbonDefs = [
    // Grand sweeping southern hero ribbon BEHIND Monte Aurora, Eiger & Monch so dark snow peaks stay razor-sharp!
    {
      pts: [[-740, -760], [-420, -900], [-120, -810], [110, -920], [420, -830], [740, -730]],
      zBot: 175, zTop: 485, seed: 1.2, boost: 0.52,
    },
    // Sculpted sinuous mid-sky emerald-cyan S-ribbon arching over west/center gap
    {
      pts: [[-620, -690], [-300, -790], [-60, -720], [180, -810], [480, -700]],
      zBot: 135, zTop: 375, seed: 3.7, boost: 0.38,
    },
    // High majestic deep-sky violet/rose secondary wave crowning the starry zenith!
    {
      pts: [[-820, -860], [-380, -990], [20, -920], [380, -1000], [820, -840]],
      zBot: 265, zTop: 620, seed: 6.4, boost: 0.44,
    },
    // Northern sweeping Lapland electric-emerald green Aurora corona fanning overhead (Photo 15!)
    {
      pts: [[-480, 390], [-180, 495], [40, 430], [260, 500], [490, 370]],
      zBot: 112, zTop: 380, seed: 9.1, boost: 0.62,
    },
    // Second high northern emerald-cyan corona ribbon creating cathedral rays above Bosco Smeraldo!
    {
      pts: [[-360, 290], [-110, 360], [35, 320], [190, 375], [380, 285]],
      zBot: 140, zTop: 430, seed: 11.8, boost: 0.44,
    },
  ];
  for (const rd of ribbonDefs) {
    const g = buildAuroraRibbonGeo(rd.pts, rd.zBot, rd.zTop, 96, 12);
    geometries.push(g);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: rd.seed },
        uIntensity: { value: rd.boost },
      },
      vertexShader: spec.dream?.enabled ? DREAM_AURORA_VERT : AURORA_VERT,
      fragmentShader: spec.dream?.enabled ? DREAM_AURORA_FRAG : AURORA_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
    });
    materials.push(m);
    auroraMats.push({ mat: m, boost: rd.boost });
    const mesh = new THREE.Mesh(g, m);
    mesh.renderOrder = 4;
    mesh.frustumCulled = false;
    auroraGroup.add(mesh);
  }
  group.add(auroraGroup);

  let curGrade = 'day';
  let baseMistOpacity = 0.08;
  let _lastSnowRaw = 0;
  function _applySnowStyle(effSnow) {
    winterSnow.visible = effSnow > 0.005;
    if (!winterSnow.visible) {
      snowMat.opacity = 0.0;
      return;
    }
    if (curGrade === 'aurora') {
      snowMat.color.set('#d4f8f4');
      snowMat.opacity = Math.min(0.68, effSnow * 0.62);
    } else if (curGrade === 'night' || curGrade === 'dusk') {
      snowMat.color.set('#c6d8f2');
      snowMat.opacity = Math.min(0.60, effSnow * 0.56);
    } else if (curGrade === 'sunset' || curGrade === 'golden') {
      snowMat.color.set('#fff0e4');
      snowMat.opacity = Math.min(0.76, effSnow * 0.72);
    } else {
      snowMat.color.set('#f2f7fc');
      snowMat.opacity = Math.min(0.82, effSnow * 0.78);
    }
  }
  function setSnowLevel(snowLevel = 0, rain = 0) {
    _lastSnowRaw = snowLevel;
    const effSnow = rain > 0.25 ? snowLevel * Math.max(0, 1 - (rain - 0.25) / 0.35) : snowLevel;
    _applySnowStyle(effSnow);
    return winterSnow.visible;
  }
  function update(time, camera, rain = 0, clockHour = 16.0, snowLevel = 0) {
    // Drifting sakura petals
    const pp = petalGeo.attributes.position.array;
    for (let i = 0; i < pCount; i++) {
      const ph = pPhase[i * 3], fallSpd = pPhase[i * 3 + 1], drift = pPhase[i * 3 + 2];
      const drop = (time * fallSpd + ph) % 6.8;
      pp[i * 3]     = pBase[i * 3] + Math.sin(time * 0.85 + ph) * drift + drop * 0.38;
      pp[i * 3 + 1] = Math.max(-0.5, pBase[i * 3 + 1] + 2.4 - drop);
      pp[i * 3 + 2] = pBase[i * 3 + 2] + Math.cos(time * 0.72 + ph) * drift;
    }
    petalGeo.attributes.position.needsUpdate = true;

    // Fireflies / golden pollen
    fireflies.visible = fireMat.opacity > 0.01;
    if (fireflies.visible) {
      const fp = fireGeo.attributes.position.array;
      for (let i = 0; i < fCount; i++) {
        const ph = fPh[i * 2], sp = fPh[i * 2 + 1];
        fp[i * 3]     = fBase[i * 3] + Math.sin(time * sp + ph) * 1.1;
        fp[i * 3 + 1] = fBase[i * 3 + 1] + Math.sin(time * sp * 1.4 + ph * 1.7) * 0.55;
        fp[i * 3 + 2] = fBase[i * 3 + 2] + Math.cos(time * sp * 0.9 + ph) * 1.1;
      }
      fireGeo.attributes.position.needsUpdate = true;
    }

    // Camera-following rain streaks
    rainLines.visible = rain > 0.02;
    if (rainLines.visible && camera) {
      rainMat.opacity = Math.min(0.46, rain * (curGrade === 'night' || curGrade === 'aurora' ? 0.24 : 0.40));
      const rp = rainGeo.attributes.position.array;
      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      const streakLen = 0.78, windX = 0.14;
      for (let i = 0; i < rCount; i++) {
        const rx = cx + rSeeds[i * 3];
        const rz = cz + rSeeds[i * 3 + 2];
        const rawY = rSeeds[i * 3 + 1] - (time * 17.5) % rHeight;
        const ry = cy - 4.0 + ((rawY % rHeight) + rHeight) % rHeight;
        const j = i * 6;
        rp[j] = rx; rp[j + 1] = ry; rp[j + 2] = rz;
        rp[j + 3] = rx + windX; rp[j + 4] = ry - streakLen; rp[j + 5] = rz;
      }
      rainGeo.attributes.position.needsUpdate = true;
    }

    // Gentle camera-following tumbling winter glacier snowflakes (strictly hidden when snowLevel <= 0.005 or during rain!)
    _lastSnowRaw = snowLevel;
    const effSnow = rain > 0.25 ? snowLevel * Math.max(0, 1 - (rain - 0.25) / 0.35) : snowLevel;
    _applySnowStyle(effSnow);
    if (winterSnow.visible && camera) {
      const sp = snowGeo.attributes.position.array;
      const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
      const halfSpan = snowSpan * 0.5;
      for (let i = 0; i < snowCount; i++) {
        const ph = sPhase[i * 3], fallSpd = sPhase[i * 3 + 1], sway = sPhase[i * 3 + 2];
        const rawX = sSeeds[i * 3] + time * 0.65 + Math.sin(time * 0.85 + ph) * sway;
        const rawY = sSeeds[i * 3 + 1] - time * fallSpd;
        const rawZ = sSeeds[i * 3 + 2] + time * 0.42 + Math.cos(time * 0.72 + ph) * sway;
        const fx = (((rawX + halfSpan) % snowSpan) + snowSpan) % snowSpan - halfSpan;
        const fy = ((rawY % snowHeight) + snowHeight) % snowHeight;
        const fz = (((rawZ + halfSpan) % snowSpan) + snowSpan) % snowSpan - halfSpan;
        sp[i * 3]     = cx + fx;
        sp[i * 3 + 1] = cy - 4.5 + fy;
        sp[i * 3 + 2] = cz + fz;
      }
      snowGeo.attributes.position.needsUpdate = true;
    }

    // Valley mist billboards (plus low morning alpine lake mist surge between 5:30 and 8:30!)
    const morningMist = clockHour >= 5.2 && clockHour <= 9.0
      ? Math.sin(Math.min(1, Math.max(0, (clockHour - 5.2) / 3.8)) * Math.PI) * 0.24
      : 0;
    mistMat.opacity = Math.min(0.62, baseMistOpacity + morningMist);
    if (clearSky) mistMat.opacity *= 0.4;   // >>> dream-snow-range <<<
    mistInst.visible = mistMat.opacity > 0.01;
    if (mistInst.visible && camera) {
      for (let i = 0; i < mists.length; i++) {
        const m = mists[i];
        const driftX = Math.sin(time * 0.04 * m.spd + m.ph) * 18.0;
        _billDummy.position.copy(s2t(m.x + driftX, m.y, m.z));
        _billDummy.lookAt(camera.position.x, _billDummy.position.y, camera.position.z);
        _billDummy.scale.set(m.w, m.h, 1);
        _billDummy.updateMatrix();
        mistInst.setMatrixAt(i, _billDummy.matrix);
      }
      mistInst.instanceMatrix.needsUpdate = true;
    }

    // Gentle drift on volumetric sky cloud dome & cliff-hugging cumulus banks
    cloudBankInst.visible = cloudDome.visible;
    if (cloudDome.visible) {
      cloudDome.rotation.y = time * 0.0022;
      if (camera) {
        for (let i = 0; i < cloudBanks.length; i++) {
          const cb = cloudBanks[i];
          const dx = Math.sin(time * 0.018 * cb.spd + cb.ph) * 28.0;
          _billDummy.position.copy(s2t(cb.x + dx, cb.y, cb.z));
          _billDummy.lookAt(camera.position.x, _billDummy.position.y, camera.position.z);
          _billDummy.scale.set(cb.w, cb.h, 1);
          _billDummy.updateMatrix();
          cloudBankInst.setMatrixAt(i, _billDummy.matrix);
        }
        cloudBankInst.instanceMatrix.needsUpdate = true;
      }
    }

    // Twinkling arctic stars & flowing Aurora Borealis curtains!
    if (starField.visible) {
      starField.rotation.y = time * 0.0004;
    }
    if (auroraGroup.visible) {
      for (const a of auroraMats) {
        a.mat.uniforms.uTime.value = time;
        a.mat.uniforms.uIntensity.value = a.boost * (1.0 - rain * 0.45);
      }
    }

    // Circling instanced white lake birds (with gentle thermal wing banking!) & Hokkaido butterflies
    const showDayLife = curGrade !== 'night' && curGrade !== 'aurora' && rain < 0.5;
    birdInst.visible = showDayLife && !spec?.krishnaWorld?.enabled;   // (Krishna's World flies its own cranes, egrets and parakeets)
    if (showDayLife) {
      for (let i = 0; i < birdCount; i++) {
        const b = birds[i];
        const a = time * b.spd + b.ph;
        const bx = b.cx + Math.cos(a) * b.r;
        const by = b.cy + Math.sin(a) * b.r * 0.65;
        const bz = b.cz + Math.sin(time * 0.55 + b.ph) * 1.8;
        const vx = -Math.sin(a) * b.r * b.spd;
        const vy = Math.cos(a) * b.r * 0.65 * b.spd;
        const yaw = Math.atan2(-vx, vy);
        const bank = (b.spd > 0 ? 0.22 : -0.22);
        // Wing beat = hinge angle about the body's long axis, always within [down, up] (both above level).
        const wingAng = birdWingMid + birdWingAmp * Math.sin(time * BIRD_WING_BEAT.rate + b.ph);
        _beul.set(0, yaw, bank, 'YXZ');
        _bq4.setFromEuler(_beul);
        const bPos = s2t(bx, by, bz);
        _bsc.set(1.18, 1.18, 1.18);
        _bwq.setFromAxisAngle(_bAxisZ, wingAng);
        _bm4.compose(bPos, _bq.multiplyQuaternions(_bq4, _bwq), _bsc);
        birdInst.setMatrixAt(i * 2, _bm4);
        _bwq.setFromAxisAngle(_bAxisZ, Math.PI - wingAng);
        _bm4.compose(bPos, _bq.multiplyQuaternions(_bq4, _bwq), _bsc);
        birdInst.setMatrixAt(i * 2 + 1, _bm4);
      }
      birdInst.instanceMatrix.needsUpdate = true;
    }
    butterflies.visible = showDayLife;
    if (showDayLife) {
      const bp = bflyGeo.attributes.position.array;
      for (let i = 0; i < bflyCount; i++) {
        const [bx, by, bz, ph] = bflyBase[i];
        bp[i * 3]     = bx + Math.sin(time * 1.2 + ph) * 1.6;
        bp[i * 3 + 1] = bz + Math.sin(time * 3.1 + ph) * 0.35;
        bp[i * 3 + 2] = -(by + Math.cos(time * 1.0 + ph) * 1.4);
      }
      bflyGeo.attributes.position.needsUpdate = true;
    }
  }

  function updateLighting(gradeName, rain = 0) {
    curGrade = gradeName;
    const isAurora = gradeName === 'aurora';
    auroraGroup.visible = isAurora;

    if (isAurora) {
      fireMat.opacity = 0.85; fireMat.color.set('#a6ffdc');
      petalMat.color.set('#96c2bf'); petalMat.opacity = 0.38;
      mistMat.color.set('#0a2834'); mistMat.opacity = 0.04 + rain * 0.18;
      cloudDome.visible = false;
      starField.visible = true; starMat.opacity = 0.98 * (1 - rain * 0.6);
    } else if (gradeName === 'night') {
      fireMat.opacity = 0.88; fireMat.color.set('#ffe066');
      petalMat.color.set('#a894a8'); petalMat.opacity = 0.35;
      mistMat.color.set('#1f2c42'); mistMat.opacity = 0.14 + rain * 0.28;
      cloudDome.visible = false;
      starField.visible = true; starMat.opacity = 0.86 * (1 - rain * 0.6);
    } else if (gradeName === 'dusk') {
      fireMat.opacity = 0.72; fireMat.color.set('#ffdf78');
      petalMat.color.set('#d9b8cf'); petalMat.opacity = 0.58;
      mistMat.color.set('#5c6f94'); mistMat.opacity = 0.18 + rain * 0.32;
      cloudDome.visible = true; cloudMat.color.set('#8094bd'); cloudMat.opacity = 0.28;
      cloudBankMat.color.set('#8fa0c4'); cloudBankMat.opacity = 0.22;
      starField.visible = true; starMat.opacity = 0.34;
    } else if (gradeName === 'sunset') {
      fireMat.opacity = 0.52; fireMat.color.set('#ffd284');
      petalMat.color.set('#ffbfd4'); petalMat.opacity = 0.78;
      mistMat.color.set('#e8a399'); mistMat.opacity = 0.16 + rain * 0.28;
      cloudDome.visible = true; cloudMat.color.set('#ffb89e'); cloudMat.opacity = 0.62;
      cloudBankMat.color.set('#ffc1a6'); cloudBankMat.opacity = 0.52;
      starField.visible = false;
    } else if (gradeName === 'golden') {
      fireMat.opacity = 0.34; fireMat.color.set('#fff0b5');
      petalMat.color.set('#ffd6e4'); petalMat.opacity = 0.85;
      mistMat.color.set('#ebd3ba'); mistMat.opacity = 0.13 + rain * 0.26;
      cloudDome.visible = true; cloudMat.color.set('#fff0db'); cloudMat.opacity = 0.68;
      cloudBankMat.color.set('#fff2e0'); cloudBankMat.opacity = 0.56;
      starField.visible = false;
    } else if (gradeName === 'overcast') {
      fireMat.opacity = 0.0;
      petalMat.color.set('#f4dce6'); petalMat.opacity = 0.78;
      mistMat.color.set('#d2dde4'); mistMat.opacity = 0.32 + rain * 0.38;
      cloudDome.visible = true; cloudMat.color.set('#dce4e9'); cloudMat.opacity = 0.90;
      cloudBankMat.color.set('#dce5eb'); cloudBankMat.opacity = 0.68;
      starField.visible = false;
    } else {
      fireMat.opacity = 0.0;
      petalMat.color.set('#ffd6e5'); petalMat.opacity = 0.82;
      mistMat.color.set('#e2edf5'); mistMat.opacity = 0.08 + rain * 0.32;
      cloudDome.visible = true; cloudMat.color.set('#ffffff'); cloudMat.opacity = 0.82;
      cloudBankMat.color.set('#ffffff'); cloudBankMat.opacity = 0.66;
      starField.visible = false;
    }
    baseMistOpacity = mistMat.opacity;
    if (clearSky) cloudBankMat.opacity *= 0.5;   // >>> dream-snow-range <<<
    fireflies.visible = fireMat.opacity > 0.01;
    setSnowLevel(_lastSnowRaw, rain);
  }

  return {
    group,
    auroraGroup,
    winterSnow,
    setSnowLevel,
    update,
    updateLighting,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
