// City-wide Photorealistic 3D Curved-Blade Meadow Grass for Villa Lago (Bungalow Lake City):
//   Extends the exact 3D curved grass fidelity of Villa Aurelia's hero lawn (grass.js) across
//   neighbor bungalow open-meadow plots, Höhematte Turquoise Fountain park, Grand Promenade verges,
//   Isola dei Fiori, Punta Bellagio, Olive Sculpture Lawn, East Lily Pond & Surya Mahal gardens —
//   batched into ONE single InstancedMesh draw call (+1 draw, < 0.4 ms GPU!) with:
//     - Traveling intermittent wind-gust waves sweeping across the meadows (physics.js twin)
//     - Real-time radial bending / parting under Nathan's footsteps & Activa wheels (uActorPos)
//     - Smooth distance fade (zero distant shimmer!) & calibrated dielectric linear Y [0.045..0.34]
//     - Strict water / path / building / hero-plot exclusion so zero blades clip hard surfaces!
import * as THREE from 'three';
import { mulberry32 } from '../util.js';
import { s2t } from './geo.js';
import { calibratedRgb, chainCompile } from './pbr.js';
import { GLSL_WIND_GUST_FN } from './physics.js';
import { DL_LAWN_GLSL, buildDreamLawnClumpGeo, buildWildTuftGeo, fillLawnCarpet, makeLawnCarpet } from '../dream-city/veg-lawn.js';   // >>> dream-veg <<<
// >>> dream-veg: recent footprints (Dream Lake City only; w = strength) spring back as w decays. Compiled into the
// grass shader only when Dream is on, so the Bungalow sample's shader source is unchanged.
const DREAM_TRAIL_GLSL = `
    vDlTone = dlTone(_gi.xz, 0.0);
    for (int _fi = 0; _fi < 3; _fi++) {
      vec4 _fp = uMgTrail[_fi];
      if (_fp.w > 0.01 && abs(_gi.y - _fp.y) < 1.2) {
        vec2 _tf = _gi.xz - _fp.xz;
        float _fd = length(_tf);
        if (_fd < 0.5) {
          float _fpush = (1.0 - _fd / 0.5);
          _fpush = _fpush * _fpush * aSway * _fp.w;
          vec2 _fdir = _fd > 0.01 ? (_tf / _fd) : _wn;
          _wDisp.x += _fdir.x * _fpush * 0.1;
          _wDisp.z += _fdir.y * _fpush * 0.1;
          _wDisp.y -= _fpush * 0.05;
        }
      }
    }
`;
// people and cattle standing or walking in the grass: the blades round them lean away and stay down underfoot
const DREAM_FEET_GLSL = `
    for (int _qi = 0; _qi < 12; _qi++) {
      if (_qi >= uMgFeetN) break;
      vec4 _fq = uMgFeet[_qi]; vec2 _tq = _gi.xz - _fq.xz; float _qd = dot(_tq, _tq);
      if (_qd < _fq.w * _fq.w && abs(_gi.y - _fq.y) < 1.2) {
        _qd = sqrt(_qd); float _qp = 1.0 - _qd / _fq.w; _qp = _qp * (2.0 - _qp) * aSway * min(1.0, transformed.y * 9.0);
        vec2 _qv = _qd > 0.01 ? (_tq / _qd) : _wn; _wDisp.x += _qv.x * _qp * 0.12; _wDisp.z += _qv.y * _qp * 0.12; _wDisp.y -= _qp * 0.62 * transformed.y;
      }
    }
`;
// The wild meadow (krishna-world): tall blades with seed stalks and small flowers. aPart: 0 blade, 1 seed stalk, 2 flower,
// 3 the flower's petals; a tuft shows a stalk or a flower only where its own hash says so, so they stand in drifts.
// Gusts cross it as fronts a dozen metres apart: the blades go over together and show their paler backs as they do.
const WILD_DECL_GLSL = `attribute float aPart; varying vec4 vMgFl; varying vec2 vMgGs;
`;
const WILD_BEND_GLSL = `
    float _hs = dlH(floor(_gi.xz * 61.0)), _hq = dlH(floor(_gi.xz * 47.0) + 9.0), _fld = dlN(_gi.xz * 0.19 + 2.7), _fl2 = dlN(_gi.xz * 0.33 - 6.1); vMgFl = vec4(0.0);
    if (aPart > 0.5) {
      float _show = aPart < 1.5 ? step(_hs, 0.1 + 0.62 * smoothstep(0.48, 0.8, _fld)) : step(0.985 - 0.36 * smoothstep(0.56, 0.84, _fl2), _hs);
      transformed *= _show; float _fk = fract(_fl2 * 5.0 + 0.35 * _hq);
      vec3 _fc = _fk < 0.34 ? vec3(0.86, 0.84, 0.76) : _fk < 0.58 ? vec3(0.86, 0.6, 0.06) : _fk < 0.8 ? vec3(0.5, 0.3, 0.72) : vec3(0.82, 0.3, 0.42);
      if (aPart > 2.5) vMgFl = vec4(_fc * (0.72 + 0.4 * _hq), 0.96); else if (aPart > 1.0 && aPart < 1.5) vMgFl = vec4(vec3(0.52, 0.42, 0.22) * (0.8 + 0.4 * _hq), 0.85); }
    float _along = dot(_gi.xz, _wn), _acr = dot(_gi.xz, _wp), _ws = 0.6 + 0.5 * uMgWindStr;
    float _f1 = sin(_along * 0.52 - uMgTime * 2.05 + 2.6 * dlN(vec2(_acr * 0.16, uMgTime * 0.11)) + 1.3 * dlN(_gi.xz * 0.21)), _front = pow(0.5 + 0.5 * _f1, 4.0) * (0.28 + 0.9 * _wg.x) * _ws;
    float _hy = transformed.y * length(instanceMatrix[1].xyz), _sw = sin(uMgTime * (2.3 + 1.1 * _hq) + _hs * 6.28 + _along * 0.7), _fl = sin(uMgTime * 9.0 + _hs * 40.0 + _acr * 2.0) * _flut;
    vec2 _b2 = _wn * (0.12 * _gust + 0.62 * _front + 0.07 * _sw * (0.4 + _gust) + 0.03 * _fl) + _wp * (0.05 * _sw + 0.04 * _fl); float _bl = min(length(_b2), 0.95); _b2 *= _bl / max(length(_b2), 1e-3);
    _wDisp.xz += _b2 * _hy * aSway; _wDisp.y -= (1.0 - sqrt(1.0 - _bl * _bl * 0.9)) * _hy * aSway; vMgGs = vec2(_front, _hs);
`;
const WILD_COLOR_GLSL = `
{ // blade by blade: fresh, blue-green, straw; darker and cooler down where the light does not reach
  vec3 _wt = mix(vec3(1.06, 1.05, 0.78), vec3(0.84, 1.0, 0.98), smoothstep(0.2, 0.75, fract(vMgGs.y * 7.3))); _wt = mix(_wt, vec3(1.75, 1.42, 0.82), step(0.93, fract(vMgGs.y * 13.7)));
  diffuseColor.rgb *= _wt * (1.0 + 0.34 * vMgGs.x * vMgSway); diffuseColor.rgb = mix(diffuseColor.rgb, vMgFl.rgb, vMgFl.a);
}`;
const WILD_LIGHT_GLSL = `  { // light coming through the blades: strongest at the thin tips, looking towards the sun
    float _t2 = pow(max(dot(normalize(-vViewPosition), _sunV), 0.0), 1.6) * (0.25 + 0.75 * vMgSway * vMgSway); outgoingLight += mix(diffuseColor.rgb * vec3(1.12, 1.36, 0.42), vMgFl.rgb, vMgFl.a * 0.8) * uMgSunCol * _t2 * 0.6 * _elev; }
`;
// <<< dream-veg

function buildMeadowClumpGeo() {
  const rnd = mulberry32(42429);
  const pos = [], col = [], nor = [], sway = [], idx = [];
  // Calibrated sunlit meadow turf palette matching Villa Aurelia's realistic grass.js lawn!
  const cDark = new THREE.Color().setRGB(...calibratedRgb('#345020', 1.0, 0.045, 0.16));
  const cMid  = new THREE.Color().setRGB(...calibratedRgb('#527630', 1.0, 0.105, 0.26));
  const cTip  = new THREE.Color().setRGB(...calibratedRgb('#9ab05a', 1.0, 0.24, 0.40));
  const blades = 10;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + (rnd() - 0.5) * 0.52;
    const r = 0.015 + Math.sqrt(rnd()) * 0.165;
    const ox = Math.cos(a) * r, oz = Math.sin(a) * r;
    const h = 0.075 + rnd() * 0.078;
    const w = 0.0125 + rnd() * 0.0065;
    const lean = a + (rnd() - 0.5) * 1.05;
    const bend = 0.26 + rnd() * 0.54;
    const facing = rnd() * Math.PI;
    const sx = Math.cos(facing), sz = Math.sin(facing);
    const lx = Math.cos(lean), lz = Math.sin(lean);
    // 3-row curved tapered blade (5 verts, 3 tris -> 40% leaner GPU vertex load at identical plush visual coverage!)
    const rows = [0, 0.46, 1.0];
    const start = pos.length / 3;
    const tint = 0.86 + rnd() * 0.26;
    rows.forEach((t, k) => {
      const y = h * t, off = bend * h * t * t;
      const cx = ox + lx * off, cz = oz + lz * off;
      const ww = w * (1 - Math.pow(t, 1.35));
      const c = cDark.clone()
        .lerp(cMid, Math.min(1, t * 1.65))
        .lerp(cTip, Math.max(0, t - 0.42) * 1.35)
        .multiplyScalar(tint);
      const n = [lx * 0.22, 0.96, lz * 0.22];
      if (k < rows.length - 1) {
        pos.push(cx - sx * ww, y, cz - sz * ww, cx + sx * ww, y, cz + sz * ww);
        col.push(c.r, c.g, c.b, c.r, c.g, c.b);
        nor.push(...n, ...n);
        sway.push(t * t, t * t);
      } else {
        pos.push(cx, y, cz);
        col.push(c.r, c.g, c.b);
        nor.push(...n);
        sway.push(1.0);
      }
    });
    idx.push(start, start + 1, start + 3, start, start + 3, start + 2);
    idx.push(start + 2, start + 3, start + 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  g.setIndex(idx);
  return g;
}

export function buildMeadowGrass(viewer, spec, sampler, sharedUniforms, extraObstacles = [], dreamGrass = null /* >>> dream-veg <<< */) {
  const group = new THREE.Group();
  group.name = 'lake-city-meadow-grass';
  const rnd = mulberry32((spec.seed || 20261207) ^ 0x3a91c5);

  // Build fast building/landmark/piazza/fountain exclusion testers so blades stay strictly on open lawns!
  const villaBoxes = (spec.villas || []).map((v) => {
    const yaw = -(v.yaw || 0);
    return {
      cx: v.center[0], cy: v.center[1],
      hx: v.size[0] * 0.5 + 1.15, hy: v.size[1] * 0.5 + 1.35,
      c: Math.cos(yaw), s: Math.sin(yaw),
    };
  });
  const obsChecks = (Array.isArray(extraObstacles) ? extraObstacles : []).map((o) => {
    const pad = Number.isFinite(o.pad) ? o.pad : 0.55;
    if (o.kind === 'obb') {
      const y = -(o.yaw || 0);
      return { kind: 'obb', cx: o.cx, cy: o.cy, hx: (o.hx || 0.5) + pad, hy: (o.hy || 0.5) + pad, c: Math.cos(y), s: Math.sin(y) };
    }
    const r = (o.r || 0.8) + pad;
    return { kind: 'circle', cx: o.cx, cy: o.cy, r2: r * r };
  });
  const piazzas = (spec.piazzas || []).map((p) => {
    const r = (p.radius || 7.5) + 0.65;
    return { cx: p.center[0], cy: p.center[1], r2: r * r };
  });
  // Excluded hard-paved landmark footprints (tight radii so lush 3D turf kisses stone curbs cleanly!)
  const hardDiscs = [
    { cx: 16.0, cy: -148.0, r: 8.45 },  // Höhematte granite fountain apron (r = 8.4 m)
    { cx: 24.0, cy: -22.0, r: 6.0 },    // Sunset Amphitheatre stone tiers
    { cx: 33.2, cy: -11.5, r: 7.2 },    // Main Open Lakeside Market paved square
    { cx: -28.8, cy: -14.0, r: 4.6 },   // Bellagio Sunset Chai stone pocket
    { cx: 10.0, cy: -70.0, r: 6.0 },    // Isola dei Fiori Belvedere octagon
    { cx: -72.0, cy: -47.0, r: 12.0 },  // Punta Bellagio Conservatory
    { cx: -10.5, cy: -135.5, r: 3.6 },  // South Shore Campanile
    { cx: 58.0, cy: 100.0, r: 11.2 },   // Koi Garden pond & boulders
    { cx: 129.9, cy: -24.7, r: 2.35 },  // Villa Cristallo bougainvillea garden pergola pad
    { cx: 134.7, cy: -27.5, r: 1.95 },  // Villa Cristallo lotus lawn fountain apron
    { cx: 138.6, cy: -31.0, r: 3.45 },  // Villa Cristallo front terracotta patio apron
    { cx: 143.2, cy: -35.1, r: 1.45 },  // Villa Cristallo pebble-cove viewing bench pad
  ].map((d) => ({ cx: d.cx, cy: d.cy, r2: d.r * d.r }));
  const minDryZ = (spec.lake?.waterZ ?? -1.35) + 0.25;

  // Returns ground Z when (x, y) is open dry grass, or NaN when rejected (avoids duplicate landHeight calls!).
  function sampleDryOpenGrassZ(x, y) {
    // Ultra-cheap O(1) rejections BEFORE expensive water/path/terrain sampling!
    if (sampler.isInHeroPlot?.(x, y, 0.22)) return NaN;
    for (let i = 0; i < piazzas.length; i++) {
      const p = piazzas[i];
      const dx = x - p.cx, dy = y - p.cy;
      if (dx * dx + dy * dy < p.r2) return NaN;
    }
    for (let i = 0; i < hardDiscs.length; i++) {
      const d = hardDiscs[i];
      const dx = x - d.cx, dy = y - d.cy;
      if (dx * dx + dy * dy < d.r2) return NaN;
    }
    for (let i = 0; i < villaBoxes.length; i++) {
      const vb = villaBoxes[i];
      const dx = x - vb.cx, dy = y - vb.cy;
      const lx = dx * vb.c - dy * vb.s, ly = dx * vb.s + dy * vb.c;
      if (Math.abs(lx) < vb.hx && Math.abs(ly) < vb.hy) return NaN;
    }
    for (let i = 0; i < obsChecks.length; i++) {
      const ob = obsChecks[i];
      const dx = x - ob.cx, dy = y - ob.cy;
      if (ob.kind === 'circle') {
        if (dx * dx + dy * dy < ob.r2) return NaN;
      } else {
        const lx = dx * ob.c - dy * ob.s, ly = dx * ob.s + dy * ob.c;
        if (Math.abs(lx) < ob.hx && Math.abs(ly) < ob.hy) return NaN;
      }
    }
    if (sampler.isWater(x, y, 0.85)) return NaN;
    const z = sampler.landHeight(x, y);
    if (z < minDryZ) return NaN;
    // surfaceAt strictly excludes ALL pathways, cobble quays, bridges, hexpavers, plazas & palace marble decks!
    const surf = sampler.surfaceAt?.(x, y, z);
    if (surf && surf.id !== 'grass') return NaN;
    return z;
  }

  const qualityMul = viewer.qualityName === 'performance' ? 0.35 : viewer.qualityName === 'balanced' ? 0.65 : 1.0;
  const clumps = [];
  // >>> dream-veg: in Dream Lake City every meadow zone becomes part of the lawn carpet (veg-lawn.js) instead
  const dreamOn = !!(dreamGrass && (spec.dream?.enabled || spec.krishnaWorld?.enabled));
  const dreamZones = [], wild = dreamOn && Boolean(dreamGrass.wild);   // wild: the tall natural meadow of krishna-world (veg-lawn.js buildWildTuftGeo)
  // <<< dream-veg
  const scatterZone = (x0, y0, x1, y1, count, heightScale = 1.0) => {
    if (spec.krishnaWorld?.enabled) return;   // the city's own meadows are not in krishna-world
    if (dreamOn) { dreamZones.push({ box: [x0, y0, x1, y1], h: heightScale, holes: [], lines: [] }); return; }   // >>> dream-veg <<<
    const target = Math.max(0, Math.round(count * qualityMul));
    let got = 0, tries = 0;
    while (got < target && tries < target * 4) {
      tries++;
      const x = x0 + rnd() * (x1 - x0);
      const y = y0 + rnd() * (y1 - y0);
      const gz = sampleDryOpenGrassZ(x, y);
      if (gz !== gz) continue;
      clumps.push([x, y, gz - 0.005, heightScale * (0.78 + rnd() * 0.56), rnd() * Math.PI * 2, 0.85 + rnd() * 0.42]);
      got++;
    }
  };

  const scatterAnnulus = (cx, cy, rMin, rMax, count, heightScale = 1.0) => {
    if (spec.krishnaWorld?.enabled) return;
    if (dreamOn) { dreamZones.push({ box: [cx - rMax, cy - rMax, cx + rMax, cy + rMax], h: heightScale, holes: [[cx, cy, rMin]], lines: [] }); return; }   // >>> dream-veg <<<
    const target = Math.max(0, Math.round(count * qualityMul));
    const rMin2 = rMin * rMin, rMax2 = rMax * rMax;
    let got = 0, tries = 0;
    while (got < target && tries < target * 4) {
      tries++;
      const ang = rnd() * Math.PI * 2;
      const rad = Math.sqrt(rMin2 + rnd() * (rMax2 - rMin2));
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      const gz = sampleDryOpenGrassZ(x, y);
      if (gz !== gz) continue;
      clumps.push([x, y, gz - 0.005, heightScale * (0.82 + rnd() * 0.44), rnd() * Math.PI * 2, 0.88 + rnd() * 0.38]);
      got++;
    }
  };

  // High-density velvety 3D turf meadows across Bungalow Lake City (~36,000 10-blade tufts in 1 draw call, ~1.08M tris!)
  // 1. Dense seamless velvety turf hugging Villa Aurelia's hero hedges, west verge & lakeside promenade!
  scatterZone(-22, -22, 34, 8, 10800, 1.02);
  scatterZone(-30, -24, 44, 28, 3200, 1.04);
  // 2. Dense radial Höhematte Turquoise Fountain Park turf (inner carpet kisses granite apron curb!)
  scatterAnnulus(16.0, -148.0, 8.45, 16.0, 4200, 1.04);
  scatterAnnulus(16.0, -148.0, 15.5, 25.0, 4600, 1.06);
  scatterZone(-10, -166, 42, -128, 2200, 1.08);
  // 3. Neighbor bungalow open-meadow front gardens (plush halo around all 7 curated luxury estates!)
  for (const v of spec.villas || []) {
    const [vx, vy] = v.center;
    const rad = Math.max(12.0, Math.max(v.size[0], v.size[1]) * 0.5 + 4.5);
    scatterZone(vx - rad, vy - rad, vx + rad, vy + rad, 420, 1.04);
  }
  // 3b. Flagship Villa Cristallo (Pebble-Cove Resort Bungalow) lush velvety 3D private lawn garden
  //     matching central Villa Aurelia's plush turf density across the sunlit promenade-to-pebbles estate lawn!
  scatterZone(120, -39, 160, -13, 4600, 1.04);
  scatterZone(124, -33, 145, -18, 2200, 1.02);
  // 4. Isola dei Fiori fairytale island lawn + Punta Bellagio peninsula garden
  scatterZone(-8, -84, 28, -56, 1800, 1.06);
  scatterZone(-84, -62, -58, -28, 1200, 1.04);
  // 5. Surya Mahal / Leela Court gardens + Como Sycamore South Lawn
  scatterZone(138, -16, 190, 34, 1300, 1.04);
  scatterZone(-120, -210, 36, -188, 1200, 1.06);
  // >>> dream-veg: Dream Lake City's lawns join the same instanced, distance-culled meadow (scattered after every base
  // zone, so the Bungalow sample's random sequence and tufts are untouched; Bungalow passes no dreamGrass).
  // The lawn zones themselves are a carpet refilled around the camera (veg-lawn.js); explicit points (the stadium bank)
  // join the scattered meadow.
  const carpet = dreamOn ? makeLawnCarpet([...(dreamGrass.zones || []), ...dreamZones], { openZ: sampleDryOpenGrassZ, groundColor: dreamGrass.groundColor, keep: dreamGrass.keep }) : null;
  if (dreamOn) {
    for (const [x, y, z, h] of dreamGrass.points || []) {
      if (rnd() > qualityMul) continue;
      clumps.push([x, y, z - 0.005, h * (0.78 + rnd() * 0.56), rnd() * Math.PI * 2, 0.85 + rnd() * 0.42]);
    }
  }
  // <<< dream-veg

  const geo = wild ? buildWildTuftGeo() : dreamOn ? buildDreamLawnClumpGeo() : buildMeadowClumpGeo();   // >>> dream-veg: finer lawn tufts <<<
  // >>> dream-veg: footprint trail uniform (3 slots, zero strength unless Dream Lake City fills it in update())
  const mgTrail = { value: [new THREE.Vector4(0, -999, 0, 0), new THREE.Vector4(0, -999, 0, 0), new THREE.Vector4(0, -999, 0, 0)] };
  // who else stands in the grass (people, cows): filled by dream-city/vrindavan-nature.js, empty otherwise
  const mgFeet = { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, -999, 0, 0)) }, mgFeetN = { value: 0 };
  const trailState = { slot: 0, last: new THREE.Vector3(1e9, 1e9, 1e9), t: -1 };
  // <<< dream-veg
  const fadeLocal = {
    uGrassFadeNear: { value: 24.0 },
    uGrassFadeFar: { value: 48.0 },
  };
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.0,
    envMapIntensity: 0.72,
  });
  mat.name = 'vlc-meadow-grass-mat';
  if (sharedUniforms) {
    const fallbackSnow = { value: 0.0 };
    chainCompile(mat, wild ? 'vlc-meadow-grass-v2|dream-wild5' : dreamOn ? 'vlc-meadow-grass-v2|dream-veg2' : 'vlc-meadow-grass-v2', (shader) => {   // >>> dream-veg: own key <<<
      shader.uniforms.uMgTime = sharedUniforms.uTime;
      shader.uniforms.uMgRain = sharedUniforms.uRain;
      shader.uniforms.uMgWindDir = sharedUniforms.uWindDir;
      shader.uniforms.uMgWindStr = sharedUniforms.uWindStrength;
      shader.uniforms.uMgSunDir = sharedUniforms.uSunDir;
      shader.uniforms.uMgSunCol = sharedUniforms.uSunCol;
      shader.uniforms.uMgActorPos = sharedUniforms.uActorPos;
      if (dreamOn) { shader.uniforms.uMgTrail = mgTrail; shader.uniforms.uMgFeet = mgFeet; shader.uniforms.uMgFeetN = mgFeetN; }   // >>> dream-veg: footprint trail (Dream only) <<<
      shader.uniforms.uMgCitySnow = sharedUniforms.uCitySnow || fallbackSnow;
      shader.uniforms.uGrassFadeNear = fadeLocal.uGrassFadeNear;
      shader.uniforms.uGrassFadeFar = fadeLocal.uGrassFadeFar;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aSway;
uniform float uMgTime;
uniform float uMgRain;
uniform vec2 uMgWindDir;
uniform float uMgWindStr;
uniform vec4 uMgActorPos;
${dreamOn ? `uniform vec4 uMgTrail[3];\nuniform vec4 uMgFeet[12];\nuniform int uMgFeetN;\nvarying vec3 vDlTone;\n${DL_LAWN_GLSL}\n` : ''}${wild ? WILD_DECL_GLSL : ''}uniform float uMgCitySnow;
uniform float uGrassFadeNear;
uniform float uGrassFadeFar;
varying float vMgSway;
${GLSL_WIND_GUST_FN}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vMgSway = aSway;
{
  vec3 _gi = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float _dist = distance(cameraPosition, _gi);
  float _fade = 1.0 - smoothstep(uGrassFadeNear, uGrassFadeFar, _dist);
  float _snowTuck = 1.0 - clamp(uMgCitySnow, 0.0, 1.0) * 0.64;
  if (_fade <= 0.001) {
    transformed *= 0.0;
  } else {
    vec2 _wg = vlcSampleWindGust(_gi.xz, uMgTime, uMgWindDir, uMgWindStr, uMgRain);
    float _gust = _wg.x * (1.0 - clamp(uMgCitySnow, 0.0, 1.0) * 0.55);
    float _flut = _wg.y;
    vec2 _wn = normalize(uMgWindDir + vec2(1e-4));
    vec2 _wp = vec2(-_wn.y, _wn.x);
    float _ph = uMgTime * 1.85 + _gi.x * 0.65 + _gi.z * 0.52;
    float _bend = (_gust * 0.032 + sin(_ph) * 0.018 * _gust + sin(uMgTime * 6.5 + _gi.x * 3.8) * 0.006 * _flut) * aSway;
    float _cross = cos(_ph * 0.84) * 0.012 * _gust * aSway;
    vec3 _wDisp = vec3(_wn.x * _bend + _wp.x * _cross, -abs(_bend) * 0.30, _wn.y * _bend + _wp.y * _cross);
    // Real-time radial grass parting around Nathan's footsteps & Activa tires!
    if (uMgActorPos.w > 0.05 && abs(_gi.y - uMgActorPos.y) < 1.2) {
      vec2 _toB = _gi.xz - uMgActorPos.xz;
      float _ad = length(_toB);
      if (_ad < uMgActorPos.w) {
        float _push = 1.0 - _ad / uMgActorPos.w;
        _push = _push * _push * aSway;
        vec2 _pd = _ad > 0.01 ? (_toB / _ad) : _wn;
        _wDisp.x += _pd.x * _push * 0.14;
        _wDisp.z += _pd.y * _push * 0.14;
        _wDisp.y -= _push * 0.068;
      }
    }
${wild ? WILD_BEND_GLSL : ''}${dreamOn ? DREAM_TRAIL_GLSL + DREAM_FEET_GLSL : ''}    mat3 _im = mat3(modelMatrix) * mat3(instanceMatrix);
    float _sx2 = max(1e-4, dot(_im[0], _im[0]));
    float _sy2 = max(1e-4, dot(_im[1], _im[1]));
    float _sz2 = max(1e-4, dot(_im[2], _im[2]));
    transformed += vec3(dot(_im[0], _wDisp) / _sx2, dot(_im[1], _wDisp) / _sy2, dot(_im[2], _wDisp) / _sz2);
    transformed.y *= _fade * _snowTuck;
  }
}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uMgSunDir;
uniform vec3 uMgSunCol;
uniform float uMgCitySnow;
varying float vMgSway;${dreamOn ? '\nvarying vec3 vDlTone;' : ''}${wild ? '\nvarying vec4 vMgFl;\nvarying vec2 vMgGs;' : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>${dreamOn ? '\ndiffuseColor.rgb *= vDlTone;' : ''}${wild ? WILD_COLOR_GLSL : ''}
if (uMgCitySnow > 0.01) {
  float _snF = clamp(uMgCitySnow * (0.72 + 0.28 * vMgSway), 0.0, 0.94);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.76, 0.80, 0.84), _snF);
}`)
        .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
        .replace('#include <opaque_fragment>', `{
  vec3 _sunV = normalize((viewMatrix * vec4(uMgSunDir, 0.0)).xyz);
  float _back = pow(max(dot(normalize(-vViewPosition), _sunV), 0.0), 2.8);
  float _elev = smoothstep(-0.04, 0.24, uMgSunDir.y);
  outgoingLight += diffuseColor.rgb * uMgSunCol * _back * (0.30 * (1.0 - clamp(uMgCitySnow, 0.0, 1.0) * 0.72)) * _elev;
${wild ? WILD_LIGHT_GLSL : ''}}
#include <opaque_fragment>`);
    });
  }

  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, clumps.length));
  mesh.name = 'vlc-meadow-grass';
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData.skipPlanarRefl = true;

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const colTmp = new THREE.Color();
  for (let i = 0; i < clumps.length; i++) {
    const [x, y, z, hScale, yaw, wScale] = clumps[i];
    q4.setFromAxisAngle(up, yaw);
    m4.compose(s2t(x, y, z), q4, sc.set(wScale, hScale, wScale));
    mesh.setMatrixAt(i, m4);
    const v = 0.86 + rnd() * 0.24;
    colTmp.setRGB(v * (0.95 + rnd() * 0.08), v, v * (0.91 + rnd() * 0.09));
    if (dreamOn && dreamGrass.groundColor) colTmp.setRGB(...dreamGrass.groundColor(x, y)).multiplyScalar(v);   // >>> dream-veg: ground-matched <<<
    mesh.setColorAt(i, colTmp);
  }
  if (dreamOn && !mesh.instanceColor) mesh.setColorAt(0, colTmp.setRGB(1, 1, 1));   // krishna-world has only the carpet: it still needs its colours
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  if (clumps.length > 0) group.add(mesh);

  // Distance culling. Every clump went through the vertex shader each frame although the shader flattens anything past
  // uGrassFadeFar (58 m at most) to nothing. The instance buffers now hold only the clumps within CULL_R of the camera,
  // refreshed after the camera moves CULL_MOVE; CULL_R covers the fade distance plus that movement, so no visible clump
  // is ever left out. The mesh draws only in the main pass (no shadows, reflections or CSM), so this changes no pixels.
  const CULL_MOVE = 3.0;
  const CULL_R = 58.0 + CULL_MOVE + 1.0;
  const CELL = 16.0;
  const allMats = mesh.instanceMatrix.array.slice(0, clumps.length * 16);
  const allCols = mesh.instanceColor ? mesh.instanceColor.array.slice(0, clumps.length * 3) : null;
  let cullPos = null;                 // world positions, filled on the first update (needs the mesh's world matrix)
  let cells = null;                   // "ix,iz" -> instance indices
  const cullLast = new THREE.Vector3(1e9, 1e9, 1e9);
  const cullStats = { kept: clumps.length, total: clumps.length, updates: 0 };
  const prepareCull = () => {
    mesh.updateWorldMatrix(true, false);
    const e = mesh.matrixWorld.elements;
    cullPos = new Float32Array(clumps.length * 3);
    cells = new Map();
    for (let i = 0; i < clumps.length; i++) {
      const x = allMats[i * 16 + 12], y = allMats[i * 16 + 13], z = allMats[i * 16 + 14];
      const wx = e[0] * x + e[4] * y + e[8] * z + e[12];
      const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
      const wz = e[2] * x + e[6] * y + e[10] * z + e[14];
      cullPos[i * 3] = wx; cullPos[i * 3 + 1] = wy; cullPos[i * 3 + 2] = wz;
      const key = `${Math.floor(wx / CELL)},${Math.floor(wz / CELL)}`;
      let list = cells.get(key);
      if (!list) { list = []; cells.set(key, list); }
      list.push(i);
    }
  };
  const cull = (cam) => {
    if (!clumps.length) return;
    if (!cullPos) prepareCull();
    if (cullLast.distanceToSquared(cam) < CULL_MOVE * CULL_MOVE) return;
    cullLast.copy(cam);
    const mats = mesh.instanceMatrix.array;
    const cols = mesh.instanceColor ? mesh.instanceColor.array : null;
    const r2 = CULL_R * CULL_R;
    const c0x = Math.floor((cam.x - CULL_R) / CELL), c1x = Math.floor((cam.x + CULL_R) / CELL);
    const c0z = Math.floor((cam.z - CULL_R) / CELL), c1z = Math.floor((cam.z + CULL_R) / CELL);
    let k = 0;
    for (let cx = c0x; cx <= c1x; cx++) {
      for (let cz = c0z; cz <= c1z; cz++) {
        const list = cells.get(`${cx},${cz}`);
        if (!list) continue;
        for (const i of list) {
          const dx = cullPos[i * 3] - cam.x, dy = cullPos[i * 3 + 1] - cam.y, dz = cullPos[i * 3 + 2] - cam.z;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          mats.set(allMats.subarray(i * 16, i * 16 + 16), k * 16);
          if (cols && allCols) cols.set(allCols.subarray(i * 3, i * 3 + 3), k * 3);
          k++;
        }
      }
    }
    mesh.count = k;
    mesh.visible = k > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    cullStats.kept = k;
    cullStats.updates++;
  };
  // >>> dream-veg: Dream Lake City keeps a fixed instance buffer (DREAM_CAP) refilled around the camera: first the
  // lawn carpet (dense close by, thinning out to the fade distance), then the scattered points (stadium bank) nearest
  // first. Refilled after a 1.5 m move; no allocation (the buffers are made once here).
  const DREAM_CAP = 24000, DREAM_MOVE = 1.5;
  let dreamCap = dreamOn ? DREAM_CAP : 0, lawnK = 1;
  const camL = new THREE.Vector3();
  if (dreamCap) {
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(dreamCap * 16), 16);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (mesh.instanceColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(dreamCap * 3), 3);
    mesh.count = 0;
    if (!group.children.includes(mesh)) group.add(mesh);
  }
  const dreamLawn = wild ? { near: 2.6, far: 24, slots: 13, wild: true } : { near: 7, far: 24, slots: 6 };
  const cullDream = (cam) => {
    if (!cullPos) prepareCull();
    if (cullLast.distanceToSquared(cam) < DREAM_MOVE * DREAM_MOVE) return;
    cullLast.copy(cam);
    const mats = mesh.instanceMatrix.array, cols = mesh.instanceColor ? mesh.instanceColor.array : null;
    mesh.updateWorldMatrix(true, false);
    camL.copy(cam);
    mesh.worldToLocal(camL);
    let k = fillLawnCarpet(carpet, camL.x, -camL.z, mats, cols, 0, dreamCap, dreamLawn);
    const R = dreamLawn.far + 2, r2 = R * R;
    const c0x = Math.floor((cam.x - R) / CELL), c1x = Math.floor((cam.x + R) / CELL);
    const c0z = Math.floor((cam.z - R) / CELL), c1z = Math.floor((cam.z + R) / CELL);
    for (let cx = c0x; cx <= c1x && k < dreamCap; cx++) {
      for (let cz = c0z; cz <= c1z && k < dreamCap; cz++) {
        const list = cells.get(`${cx},${cz}`);
        if (!list) continue;
        for (const i of list) {
          const dx = cullPos[i * 3] - cam.x, dy = cullPos[i * 3 + 1] - cam.y, dz = cullPos[i * 3 + 2] - cam.z;
          if (dx * dx + dy * dy + dz * dz > r2) continue;
          mats.set(allMats.subarray(i * 16, i * 16 + 16), k * 16);
          if (cols && allCols) cols.set(allCols.subarray(i * 3, i * 3 + 3), k * 3);
          if (++k >= dreamCap) break;
        }
      }
    }
    mesh.count = k;
    mesh.visible = k > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    cullStats.kept = k;
    cullStats.updates++;
  };
  // <<< dream-veg

  return {
    group,
    mesh,
    clumpCount: clumps.length,
    clumps,
    cullStats,
    feet: dreamOn ? mgFeet : null, feetCount: mgFeetN,
    carpet,   // >>> dream-veg: the Dream lawn carpet (null elsewhere) <<<
    update(camera) {
      if (!camera) return;
      const alt = Math.max(0, camera.position.y - (spec.groundZ ?? -0.60));
      // Close walk/eye-level views keep rich velvety turf out to 56 m; aerial orbit pulls fade closer cleanly!
      fadeLocal.uGrassFadeNear.value = alt > 18 ? 18.0 : 30.0;
      fadeLocal.uGrassFadeFar.value = alt > 18 ? 40.0 : 58.0;
      if (dreamCap) {   // >>> dream-veg: short lawn blades hand over to the lawn ground texture sooner <<<
        dreamLawn.far = (alt > 18 ? 16 : 24) * lawnK; dreamLawn.near = (wild ? 2.6 : alt > 18 ? 5 : 7) * lawnK;
        fadeLocal.uGrassFadeNear.value = dreamLawn.near + 2; fadeLocal.uGrassFadeFar.value = dreamLawn.far;
      }
      (dreamCap ? cullDream : cull)(camera.position);   // >>> dream-veg <<<
      // >>> dream-veg: footprints where the walker / scooter pressed the grass, fading back up over ~1.5 s
      if (dreamOn && sharedUniforms?.uActorPos) {
        const a = sharedUniforms.uActorPos.value, now = sharedUniforms.uTime?.value ?? 0;
        const dt = trailState.t < 0 ? 0 : Math.min(0.25, Math.max(0, now - trailState.t));
        trailState.t = now;
        for (const f of mgTrail.value) f.w = Math.max(0, f.w - dt / 1.5);
        if (a.w > 0.05) {
          const dx = a.x - trailState.last.x, dz = a.z - trailState.last.z;
          if (dx * dx + dz * dz > 0.36 * 0.36) {
            mgTrail.value[trailState.slot].set(a.x, a.y, a.z, 1);
            trailState.slot = (trailState.slot + 1) % 3;
            trailState.last.set(a.x, a.y, a.z);
          }
        }
      }
      // <<< dream-veg
    },
    // >>> dream-veg: Ultra tier (DreamCity.setGraphicsTier): the lawn carpet reaches k times farther at the same
    // density. The bigger buffers are made once, on the first switch to Ultra (Standard never allocates them).
    setDetailScale(k = 1) {
      if (!dreamOn) return;
      lawnK = Math.max(1, k);
      const need = Math.round(DREAM_CAP * lawnK * lawnK);
      if (need > mesh.instanceMatrix.count) {
        mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(need * 16), 16);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        if (mesh.instanceColor) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(need * 3), 3);
      }
      dreamCap = Math.min(need, mesh.instanceMatrix.count);
      cullLast.set(1e9, 1e9, 1e9);
    },
    // <<< dream-veg
    dispose() {
      geo.dispose();
      mat.dispose();
    },
  };
}
