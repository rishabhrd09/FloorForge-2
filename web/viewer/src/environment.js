// Physical sky, sun, image-based lighting and lighting "grades" (day, golden hour, dusk, night, overcast).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

// Each daylight grade is authored against the analytic Preetham sky (whose radiance is pre-scaled by 0.04).
// Below the horizon the Preetham model breaks down, so blue hour and night use a measured-looking twilight
// gradient instead (deep blue zenith, warm afterglow toward the sun, pink anti-twilight band opposite).
// `punch` blends AgX's base look towards Blender's "Punchy" look; `probe` scales room light probes indoors.
export const GRADES = {
  day: {
    label: 'Daylight', elevation: null, turbidity: 1.85, rayleigh: 1.92, mie: .0024, mieG: .82, clouds: .36,
    sunColor: '#fff2dc', sun: 5.5, env: .14, exposure: .98, lamps: .06, fog: '#b5d6f2', fogDensity: .0014, indoor: 1.9,
    ground: '#5d7c46', bloom: .18, bounce: .40, punch: .58, probe: 1.25,
  },
  golden: {
    label: 'Golden hour', elevation: 7.5, turbidity: 4.5, rayleigh: 2.2, mie: .005, mieG: .86, clouds: .28,
    sunColor: '#ffb574', sun: 3.2, env: .35, exposure: .95, lamps: .45, fog: '#dcc3a8', fogDensity: .0032, indoor: 1.6,
    ground: '#6d644d', bloom: .35, bounce: .32, bounceColor: '#e2b98e', punch: .4, probe: 1.2,
  },
  sunset: {
    label: 'Sunset alpenglow', elevation: 2.2, sunColor: '#ff964f', sun: 2.1, env: .82, exposure: 1.12, lamps: .88,
    fog: '#cf7c90', fogDensity: .0022, indoor: 1.05, background: 1.0, ground: '#3e2d3b', bloom: .52, bounce: .30,
    bounceColor: '#f09468', skyBounceColor: '#e2a1cb', punch: .52, probe: 1.0,
    twilight: { zenith: '#22317d', horizon: '#ff7066', glow: '#ffad33', glowStrength: 1.65, glowWidth: .14, belt: '#e06fa8', ground: '#2a202d', level: 1.18 },
  },
  dusk: {
    label: 'Blue hour', elevation: -4, sunColor: '#8fa6d8', sun: .2, env: .95, exposure: 1.2, lamps: .75,
    fog: '#34405c', fogDensity: .004, indoor: .62, background: 1.0, ground: '#1d2229', bloom: .38, bounce: .06,
    bounceColor: '#8a7d6d', punch: .3, probe: .75,
    twilight: { zenith: '#0a1c4a', horizon: '#5a6f9c', glow: '#ff9148', glowStrength: .9, glowWidth: .075, belt: '#7d6c8e', ground: '#1c2027', level: 1 },
  },
  night: {
    label: 'Night', elevation: -18, sunColor: '#9fb4ff', sun: .05, env: .6, exposure: 1.6, lamps: .8,
    fog: '#0f141e', fogDensity: .005, indoor: .7, background: 1.0, ground: '#0b0d10', bloom: .48, moon: .15, bounce: .02,
    bounceColor: '#5a5046', punch: .25, probe: .75,
    twilight: { zenith: '#02050d', horizon: '#0d1320', glow: '#2a2118', glowStrength: .5, glowWidth: .08, belt: '#0d1320', ground: '#07080a', level: .55, halo: true },
  },
  aurora: {
    label: 'Aurora Borealis', elevation: -13, sunColor: '#7be8ca', sun: .20, env: .52, exposure: 1.16, lamps: .96,
    fog: '#061824', fogDensity: .00042, indoor: .85, background: 1.0, ground: '#040c14', bloom: .42, moon: .20, bounce: .05,
    bounceColor: '#368a7c', skyBounceColor: '#249888', punch: .48, probe: .82,
    twilight: { zenith: '#01040e', horizon: '#051f2e', glow: '#0c5e54', glowStrength: .55, glowWidth: .10, belt: '#1e103d', ground: '#03080e', level: .72, halo: false },
  },
  overcast: {
    label: 'Overcast', elevation: null, turbidity: 9.5, rayleigh: .9, mie: .012, mieG: .6, clouds: .85,
    sunColor: '#eef0f2', sun: .7, env: .5, exposure: 1.0, lamps: .25, fog: '#b9c0c4', fogDensity: .0055, indoor: 1.8,
    ground: '#5b6250', bloom: .2, bounce: .55, punch: .2, probe: 1.25,
  },
};

const TWILIGHT_VERT = /* glsl */`
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
  gl_Position.z = gl_Position.w;
}`;

const TWILIGHT_FRAG = /* glsl */`
uniform vec3 sunDir;
uniform vec3 zenith;
uniform vec3 horizon;
uniform vec3 glow;
uniform vec3 belt;
uniform vec3 ground;
uniform float glowWidth;
uniform float halo;
varying vec3 vWorld;
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  float h = d.y;
  float up = max(h, 0.0);
  vec2 sa = normalize(sunDir.xz + vec2(1e-5));
  vec2 da = normalize(d.xz + vec2(1e-5));
  float toward = dot(sa, da);
  // Sky dome: zenith to horizon, horizon band slightly thicker away from the sun.
  vec3 col = mix(zenith, horizon, pow(1.0 - up, 3.2));
  // Afterglow: warm, low and concentrated toward the sun's azimuth; broader and paler higher up.
  float az = pow(max(toward * .5 + .5, 0.0), 4.0);
  col += glow * az * exp(-up / glowWidth);
  col += glow * .18 * az * exp(-up / (glowWidth * 3.5));
  // Anti-twilight arch (Belt of Venus) opposite the sun, just above the horizon.
  float anti = pow(max(-toward * .5 + .5, 0.0), 3.0) * exp(-abs(up - .07) / .06);
  col += belt * anti * .6;
  // Settlement glow on every horizon at night.
  col += glow * halo * .35 * exp(-up / .05);
  if (h < 0.0) col = mix(horizon * .55, ground, smoothstep(0.0, .06, -h));
  gl_FragColor = vec4(col, 1.0);
}`;

function twilightSky() {
  const material = new THREE.ShaderMaterial({
    name: 'TwilightSky', side: THREE.BackSide, depthWrite: false,
    uniforms: {
      sunDir: { value: new THREE.Vector3(0, -.05, 1) }, zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
      glow: { value: new THREE.Color() }, belt: { value: new THREE.Color() }, ground: { value: new THREE.Color() },
      glowWidth: { value: .1 }, halo: { value: 0 },
    },
    vertexShader: TWILIGHT_VERT, fragmentShader: TWILIGHT_FRAG,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  mesh.scale.setScalar(900);
  return mesh;
}

export class Environment {
  constructor(renderer, scene, { quality = 'high' } = {}) {
    this.renderer = renderer;
    this.scene = scene;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sky = new Sky();
    this.sky.scale.setScalar(900);
    this.twilight = twilightSky();
    this.skyScene = new THREE.Scene();
    this.skyScene.add(this.sky);
    this.envGround = new THREE.Mesh(new THREE.CircleGeometry(800, 48), new THREE.MeshBasicMaterial({ color: '#555', side: THREE.DoubleSide }));
    this.envGround.rotation.x = -Math.PI / 2;
    this.envGround.position.y = -2;
    this.cubeSize = quality === 'performance' ? 256 : 512;
    // The backdrop only: one sky dome drawn into it (no depth), always seen magnified (no mip chain). The lighting has its own prefiltered map.
    this.cubeTarget = new THREE.WebGLCubeRenderTarget(this.cubeSize, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, depthBuffer: false });
    this.cubeCamera = new THREE.CubeCamera(.5, 2000, this.cubeTarget);
    this.envTarget = null;
    this.sun = new THREE.DirectionalLight('#ffffff', 3);
    this.sun.castShadow = true;
    this.sun.shadow.bias = -0.00015;
    this.sun.shadow.normalBias = .025;
    this.sun.shadow.radius = 3;
    this.sunTarget = new THREE.Object3D();
    this.sun.target = this.sunTarget;
    scene.add(this.sun, this.sunTarget);
    this.moon = new THREE.DirectionalLight('#9fb4ff', 0);
    scene.add(this.moon);
    // Stand-in for one-bounce light from floors and paving onto ceilings, soffits and undersides.
    this.bounce = new THREE.HemisphereLight('#dfe6ee', '#d9c7aa', .3);
    scene.add(this.bounce);
    this.fog = new THREE.FogExp2('#c9d6e0', .003);
    scene.fog = this.fog;
    this.sunDir = new THREE.Vector3(0.4, .7, .5).normalize();
    this.solarDir = this.sunDir.clone();
    this.center = new THREE.Vector3();
    this.radius = 30;
    this.gradeName = 'day';
    this.grade = GRADES.day;
    this.setShadowQuality(quality);
  }

  setShadowQuality(quality) {
    const size = quality === 'ultra' ? 4096 : quality === 'high' ? 4096 : quality === 'balanced' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  // Solar vector is in the scene's Z-up plan frame; convert to Three's Y-up world.
  setSite(solarVectorLocal, center, radius) {
    const [x, y, z] = solarVectorLocal;
    this.solarDir.set(x, z, -y).normalize();
    this.center.copy(center);
    this.radius = radius;
    const cam = this.sun.shadow.camera;
    cam.left = -radius; cam.right = radius; cam.top = radius; cam.bottom = -radius;
    cam.near = 1; cam.far = radius * 4 + 80;
    cam.updateProjectionMatrix();
  }

  sunDirectionFor(grade) {
    if (grade.elevation === null || grade.elevation === undefined) {
      const d = this.solarDir.clone();
      if (d.y < .2) { d.y = .2; d.normalize(); }
      return d;
    }
    const az = Math.atan2(this.solarDir.x, this.solarDir.z);
    const el = THREE.MathUtils.degToRad(grade.elevation);
    return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
  }

  setGrade(name, overrides = {}) {
    // a world may ask for its own version of a grade (Dream Lake City: rain falls from a closed grey sky)
    const grade = { ...(GRADES[name] || GRADES.day), ...(this.gradeOverrides?.[name] || {}), ...overrides };
    // How strongly the sky drawn here lights the world, against the photographed sky that may replace it (1 = as drawn).
    if (this.ownSkyLevel) grade.ownSky = this.ownSkyLevel[name] ?? 1;
    this.gradeName = GRADES[name] ? name : 'day';
    this.grade = grade;
    this.skyFromClock = false;
    const dir = this.sunDirectionFor(grade);
    this.sunDir.copy(dir);
    const u = this.sky.material.uniforms;
    if (grade.twilight) {
      const t = grade.twilight, tu = this.twilight.material.uniforms, k = t.level ?? 1;
      tu.sunDir.value.copy(dir);
      tu.zenith.value.set(t.zenith).multiplyScalar(k);
      tu.horizon.value.set(t.horizon).multiplyScalar(k);
      tu.glow.value.set(t.glow).multiplyScalar(k * (t.glowStrength ?? 1));
      tu.belt.value.set(t.belt).multiplyScalar(k);
      tu.ground.value.set(t.ground).multiplyScalar(k);
      tu.glowWidth.value = t.glowWidth ?? .1;
      tu.halo.value = t.halo ? 1 : 0;
      this.skyScene.remove(this.sky);
      this.skyScene.add(this.twilight);
    } else {
      u.turbidity.value = grade.turbidity;
      u.rayleigh.value = grade.rayleigh;
      u.mieCoefficient.value = grade.mie;
      u.mieDirectionalG.value = grade.mieG;
      u.sunPosition.value.copy(dir);
      if (u.cloudCoverage) { u.cloudCoverage.value = grade.clouds; u.cloudDensity.value = this.gradeName === 'overcast' ? .8 : .45; u.cloudScale.value = .00018; u.cloudElevation.value = .55; }
      this.skyScene.remove(this.twilight);
      this.skyScene.add(this.sky);
    }
    // Directional sun (or a faint twilight fill when the sun is below the horizon).
    const lightDir = dir.y > .05 ? dir : new THREE.Vector3(dir.x, .35, dir.z).normalize();
    this.sun.color.set(grade.sunColor);
    this.sun.intensity = grade.sun;
    this.sun.position.copy(this.center).addScaledVector(lightDir, this.radius * 2 + 40);
    this.sunTarget.position.copy(this.center);
    // Keep sun.castShadow invariant (true) across all moods so switching between day/golden
    // and dusk/night/aurora/Diwali NEVER flips NUM_DIR_LIGHT_SHADOWS (1 -> 0 -> 1) and triggers
    // ~180 mid-session PBR shader recompiles!
    this.sun.castShadow = true;
    this.moon.intensity = grade.moon || 0;
    this.bounce.intensity = grade.bounce ?? .3;
    this.bounce.color.set(grade.skyBounceColor || '#eef1f5');
    this.bounce.groundColor.set(grade.bounceColor || '#dfd0b8');
    this.moon.position.set(this.center.x - 30, this.center.y + 60, this.center.z + 20);
    this.moon.target = this.sunTarget;
    this.fog.color.set(grade.fog);
    this.fog.density = grade.fogDensity;
    this.envGround.material.color.set(grade.ground).multiplyScalar(grade.sun > 1 ? .45 : .08);
    this.renderSky();
    return grade;
  }

  // Smooth continuous time-of-day interpolation (eliminates abrupt mood snaps on sun scrubber).
  setContinuousTime(hour, { overridesByGrade = null, exrPMREMs = null, rebuildSky = true } = {}) {
    const h = Math.max(5.0, Math.min(22.5, Number(hour) || 12));
    // The last sky drawn was a set mood (rain, aurora): draw the clock's own again even if the hour hardly moved.
    if (!this.skyFromClock) rebuildSky = true;
    this.skyFromClock = true;
    const keys = [
      { h: 5.5,  grade: 'dusk',   el: -4.5, azOff: -1.45, sun: 0.22, env: 0.85, exp: 1.18, bounce: 0.12, lamps: 0.78, bloom: 0.34, punch: 0.28, sunCol: '#8fa6d8', fog: '#3a4a6b', fogD: 0.00072, ground: '#1d242e', bCol: '#8a7d6d', sCol: '#9eb4d6', turb: 5.5, ray: 2.3, mie: 0.006, mieG: 0.85 },
      { h: 6.7,  grade: 'sunset', el: 2.4,  azOff: -1.18, sun: 1.95, env: 0.72, exp: 1.08, bounce: 0.32, lamps: 0.62, bloom: 0.36, punch: 0.32, sunCol: '#ff9d5c', fog: '#d898a2', fogD: 0.00058, ground: '#4a3d42', bCol: '#e8a27c', sCol: '#dfc0d8', turb: 6.0, ray: 2.4, mie: 0.007, mieG: 0.87 },
      { h: 7.7,  grade: 'golden', el: 9.5,  azOff: -0.92, sun: 3.25, env: 0.56, exp: 1.03, bounce: 0.39, lamps: 0.28, bloom: 0.24, punch: 0.30, sunCol: '#ffc288', fog: '#e8d4be', fogD: 0.00050, ground: '#62684b', bCol: '#e0bc96', sCol: '#e2ebf4', turb: 4.0, ray: 2.1, mie: 0.0046, mieG: 0.85 },
      { h: 12.5, grade: 'day',    el: 44.0, azOff: -0.25, sun: 5.05, env: 0.52, exp: 1.02, bounce: 0.50, lamps: 0.04, bloom: 0.15, punch: 0.26, sunCol: '#fff8ec', fog: '#bddcf4', fogD: 0.00034, ground: '#597842', bCol: '#d9ccb2', sCol: '#e8f1fa', turb: 1.75, ray: 1.85, mie: 0.0022, mieG: 0.81 },
      { h: 16.0, grade: 'day',    el: 27.9, azOff: 0.0,   sun: 4.80, env: 0.52, exp: 1.04, bounce: 0.48, lamps: 0.06, bloom: 0.16, punch: 0.28, sunCol: '#fff2dc', fog: '#c4def3', fogD: 0.00038, ground: '#5d7c46', bCol: '#dfd0b8', sCol: '#eef1f5', turb: 1.85, ray: 1.92, mie: 0.0024, mieG: 0.82 },
      { h: 17.6, grade: 'golden', el: 7.5,  azOff: 0.18,  sun: 3.10, env: 0.56, exp: 1.02, bounce: 0.38, lamps: 0.45, bloom: 0.26, punch: 0.30, sunCol: '#ffb574', fog: '#ead2ba', fogD: 0.00048, ground: '#6d644d', bCol: '#e2b98e', sCol: '#e5e8f2', turb: 4.5, ray: 2.2, mie: 0.005, mieG: 0.86 },
      { h: 18.8, grade: 'sunset', el: 2.2,  azOff: 0.32,  sun: 2.00, env: 0.78, exp: 1.08, bounce: 0.34, lamps: 0.84, bloom: 0.38, punch: 0.34, sunCol: '#ff964f', fog: '#cf7c90', fogD: 0.00052, ground: '#3e2d3b', bCol: '#f09468', sCol: '#e2a1cb', turb: 6.2, ray: 2.4, mie: 0.007, mieG: 0.87 },
      { h: 20.0, grade: 'dusk',   el: -4.0, azOff: 0.48,  sun: 0.22, env: 0.90, exp: 1.18, bounce: 0.08, lamps: 0.82, bloom: 0.36, punch: 0.28, sunCol: '#8fa6d8', fog: '#394f7a', fogD: 0.00072, ground: '#1d2229', bCol: '#8a7d6d', sCol: '#889cc8', turb: 5.5, ray: 2.3, mie: 0.006, mieG: 0.85 },
      { h: 21.8, grade: 'night',  el: -18,  azOff: 0.65,  sun: 0.06, env: 0.58, exp: 1.48, bounce: 0.03, lamps: 0.90, bloom: 0.44, punch: 0.25, sunCol: '#9fb4ff', fog: '#10192b', fogD: 0.00090, ground: '#0b0d10', bCol: '#5a5046', sCol: '#384b70', turb: 4.0, ray: 1.5, mie: 0.004, mieG: 0.8 },
    ];
    // A world may tune hours of its own clock: lighting.clock = { '17.6': { el: 12, exp: 1.1 } } (nothing else reads it).
    const own = overridesByGrade?.clock;
    if (own) for (const k of keys) Object.assign(k, own[String(k.h)]);
    let a = keys[0], b = keys[0], t = 0;
    if (h >= keys[keys.length - 1].h) {
      a = b = keys[keys.length - 1];
      t = 0;
    } else if (h > keys[0].h) {
      for (let i = 0; i < keys.length - 1; i++) {
        if (h >= keys[i].h && h <= keys[i + 1].h) {
          a = keys[i]; b = keys[i + 1];
          const raw = (h - a.h) / Math.max(1e-4, b.h - a.h);
          t = raw * raw * (3 - 2 * raw);
          break;
        }
      }
    }
    const lerp = (x, y) => x + (y - x) * t;
    const lerpCol = (ca, cb) => new THREE.Color(ca).lerp(new THREE.Color(cb), t);
    const nearest = t < 0.5 ? a : b;
    const baseGrade = { ...(GRADES[nearest.grade] || GRADES.day), ...(overridesByGrade?.[nearest.grade] || {}) };
    const elDeg = lerp(a.el, b.el);
    const baseAz = Math.atan2(this.solarDir.x, this.solarDir.z);
    const az = baseAz + lerp(a.azOff, b.azOff);
    const el = THREE.MathUtils.degToRad(elDeg);
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();
    this.sunDir.copy(dir);
    this.gradeName = nearest.grade;

    const sunCol = lerpCol(a.sunCol, b.sunCol);
    const fogCol = lerpCol(a.fog, b.fog);
    const gndCol = lerpCol(a.ground, b.ground);
    const bCol = lerpCol(a.bCol, b.bCol);
    const sCol = lerpCol(a.sCol, b.sCol);
    const sunInt = lerp(a.sun, b.sun);
    const envInt = lerp(a.env, b.env);
    const levels = this.ownSkyLevel, ownSky = levels ? lerp(levels[a.grade] ?? 1, levels[b.grade] ?? 1) : 1;

    this.grade = {
      ...baseGrade,
      grade: nearest.grade,
      elevation: elDeg,
      sun: sunInt,
      env: envInt,
      ownSky,
      exposure: lerp(a.exp, b.exp),
      bounce: lerp(a.bounce, b.bounce),
      lamps: lerp(a.lamps, b.lamps),
      bloom: lerp(a.bloom, b.bloom),
      punch: lerp(a.punch, b.punch),
      fogDensity: lerp(a.fogD, b.fogD),
      turbidity: lerp(a.turb, b.turb),
      rayleigh: lerp(a.ray, b.ray),
      mie: lerp(a.mie, b.mie),
      mieG: lerp(a.mieG, b.mieG),
      sunColor: '#' + sunCol.getHexString(),
      fog: '#' + fogCol.getHexString(),
      ground: '#' + gndCol.getHexString(),
      bounceColor: '#' + bCol.getHexString(),
      skyBounceColor: '#' + sCol.getHexString(),
    };

    const lightDir = dir.y > 0.05 ? dir : new THREE.Vector3(dir.x, 0.35, dir.z).normalize();
    this.sun.color.copy(sunCol);
    this.sun.intensity = sunInt;
    this.sun.position.copy(this.center).addScaledVector(lightDir, this.radius * 2 + 40);
    this.sunTarget.position.copy(this.center);
    this.sun.castShadow = true;
    this.moon.intensity = elDeg < -6 ? Math.min(0.18, (-elDeg - 6) * 0.015) : 0;
    this.bounce.intensity = this.grade.bounce;
    this.bounce.color.copy(sCol);
    this.bounce.groundColor.copy(bCol);
    this.fog.color.copy(fogCol);
    this.fog.density = this.grade.fogDensity;

    const useTwilight = elDeg < 3.5;
    if (useTwilight) {
      const twA = (GRADES[a.grade]?.twilight) || (GRADES[b.grade]?.twilight) || GRADES.sunset.twilight;
      const twB = (GRADES[b.grade]?.twilight) || twA;
      const w = elDeg < 0 ? 1 : (1 - Math.max(0, elDeg / 3.5));
      const tu = this.twilight.material.uniforms;
      tu.sunDir.value.copy(dir);
      const lvl = lerp(twA.level ?? 1, twB.level ?? 1);
      const k = lvl * (0.65 + 0.35 * w);
      const gs = lerp(twA.glowStrength ?? 1, twB.glowStrength ?? 1);
      tu.zenith.value.set(twA.zenith).lerp(new THREE.Color(twB.zenith), t).multiplyScalar(k);
      tu.horizon.value.set(twA.horizon).lerp(new THREE.Color(twB.horizon), t).multiplyScalar(k);
      tu.glow.value.set(twA.glow).lerp(new THREE.Color(twB.glow), t).multiplyScalar(k * gs);
      tu.belt.value.set(twA.belt).lerp(new THREE.Color(twB.belt), t).multiplyScalar(k);
      tu.ground.value.set(twA.ground).lerp(new THREE.Color(twB.ground), t).multiplyScalar(k);
      tu.glowWidth.value = lerp(twA.glowWidth ?? 0.1, twB.glowWidth ?? 0.1);
      tu.halo.value = (t < 0.5 ? twA.halo : twB.halo) ? 1 : 0;
      this.skyScene.remove(this.sky);
      this.skyScene.add(this.twilight);
    } else {
      const u = this.sky.material.uniforms;
      u.turbidity.value = this.grade.turbidity;
      u.rayleigh.value = this.grade.rayleigh;
      u.mieCoefficient.value = this.grade.mie;
      u.mieDirectionalG.value = this.grade.mieG;
      u.sunPosition.value.copy(dir);
      if (u.cloudCoverage) { u.cloudCoverage.value = 0.34; u.cloudDensity.value = 0.45; }
      this.skyScene.remove(this.twilight);
      this.skyScene.add(this.sky);
    }
    this.envGround.material.color.copy(gndCol).multiplyScalar(sunInt > 1 ? 0.45 : 0.08);

    const lookupExr = (key) => {
      if (!exrPMREMs) return null;
      return typeof exrPMREMs.get === 'function' ? exrPMREMs.get(key) : exrPMREMs[key] || null;
    };
    const exrRT = !useTwilight ? lookupExr(nearest.grade) : null;
    if (rebuildSky) {
      this.renderSky();
      if (exrRT?.texture && !this.probe) {
        this.scene.environment = exrRT.texture;
      }
      this.scene.environmentIntensity = this.scene.environment === this.envTarget?.texture ? envInt * ownSky : envInt;
    } else if (exrRT?.texture && !this.probe) {
      this.scene.environment = exrRT.texture;
      this.scene.environmentIntensity = envInt;
    } else {
      this.scene.environmentIntensity = this.scene.environment === this.envTarget?.texture ? envInt * ownSky : envInt;
    }
    return this.grade;
  }

  applyExternalPMREM(rt, intensityScale = 1.0) {
    if (!rt?.texture || this.probe) return;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = (this.grade?.env ?? 0.5) * intensityScale;
  }

  renderSky() {
    const r = this.renderer;
    const u = this.sky.material.uniforms;
    // Background: full sky with sun disc. Environment: sky without the disc plus a darker ground hemisphere.
    u.showSunDisc.value = 1;
    this.skyScene.remove(this.envGround);
    this.cubeCamera.update(r, this.skyScene);
    this.scene.background = this.cubeTarget.texture;
    u.showSunDisc.value = 0;
    this.skyScene.add(this.envGround);
    const next = this.pmrem.fromScene(this.skyScene, 0, .5, 2000);
    this.skyScene.remove(this.envGround);
    u.showSunDisc.value = 1;
    this.envTarget?.dispose();
    this.envTarget = next;
    this.dropDepth(next);
    this.scene.environment = next.texture;
    this.scene.environmentIntensity = this.grade.env * (this.grade.ownSky ?? 1);
    this.scene.backgroundIntensity = this.grade.background ?? 1;
    this.probe = null;
  }

  // PMREMGenerator.fromScene leaves a depth buffer on the finished map (3 MB) that nothing uses again.
  dropDepth(target) {
    const r = this.renderer, p = r.properties?.get?.(target), gl = r.getContext?.();
    if (!p?.__webglDepthbuffer || Array.isArray(p.__webglDepthbuffer) || !p.__webglFramebuffer || Array.isArray(p.__webglFramebuffer) || !gl) return;
    const previous = r.getRenderTarget();
    r.state.bindFramebuffer(gl.FRAMEBUFFER, p.__webglFramebuffer);
    for (const at of [gl.DEPTH_ATTACHMENT, gl.DEPTH_STENCIL_ATTACHMENT]) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, null);
    r.state.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.deleteRenderbuffer(p.__webglDepthbuffer);
    p.__webglDepthbuffer = undefined;
    target.depthBuffer = false;
    r.setRenderTarget(previous);
  }

  // Local light probe for a room: a cube capture of the surroundings of `position`, lit by the current sun,
  // sky (through the windows) and lamps, prefiltered exactly like the sky environment so materials can
  // switch between them without recompiling. Indoors this replaces open-sky lighting with the room's own
  // warm bounce light, and glossy floors reflect walls and windows instead of the sky.
  captureProbe(position) {
    const r = this.renderer, scene = this.scene;
    if (!this.probeTarget) {
      this.probeTarget = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      this.probeCamera = new THREE.CubeCamera(.05, 600, this.probeTarget);
    }
    const saved = [scene.environment, scene.environmentIntensity, scene.background, scene.backgroundIntensity, r.shadowMap.autoUpdate, this.bounce.intensity], autoClear = r.autoClear;
    // The post chain leaves the renderer not clearing: a second room would be drawn into the depth and colour of the first.
    r.autoClear = true;
    scene.environment = this.envTarget.texture;
    scene.environmentIntensity = this.grade.env;
    // The sky seen through windows, without the sun disc, at the radiance it lights the scene with.
    scene.background = this.envTarget.texture;
    scene.backgroundIntensity = this.grade.env;
    this.bounce.intensity = (this.grade.bounce ?? .3) * .6;
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = true;
    this.probeCamera.position.copy(position);
    // Pass 1: the room lit by sun, lamps and a sky term reduced for the ceiling and walls that occlude it.
    scene.environmentIntensity = this.grade.env * .35;
    this.probeCamera.update(r, scene);
    const first = this.pmrem.fromCubemap(this.probeTarget.texture);
    // Pass 2: the room re-lit by its own first bounce (windows included), a one-probe radiosity step.
    scene.environment = first.texture;
    scene.environmentIntensity = 1;
    this.probeCamera.update(r, scene);
    first.dispose();
    [scene.environment, scene.environmentIntensity, scene.background, scene.backgroundIntensity, r.shadowMap.autoUpdate, this.bounce.intensity] = saved;
    r.autoClear = autoClear;
    const target = this.pmrem.fromCubemap(this.probeTarget.texture);
    target.stats = null;
    target.statsReady = this.probeStats().then((stats) => { target.stats = stats; return stats; });
    this.probeTarget.dispose();   // 5.5 MB used only here (the metering above has drawn from it already); three makes it again for the next room
    return target;
  }

  // Solid-angle-weighted mean radiance of the last probe capture: drives per-room auto exposure and white
  // balance, the way a camera meters a room. A 16x8 lat-long reduction of a coarse mip is read back
  // asynchronously, so entering a room never stalls the frame on a GPU readback.
  probeStats() {
    const r = this.renderer;
    if (this.statsSupported === undefined) this.statsSupported = r.extensions.has('EXT_color_buffer_float');
    if (!this.statsSupported) return Promise.resolve(null);
    if (!this.statsMaterial) {
      this.statsMaterial = new THREE.ShaderMaterial({
        uniforms: { cube: { value: null } }, depthTest: false, depthWrite: false,
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `uniform samplerCube cube;
void main() {
  vec2 uv = gl_FragCoord.xy / vec2(16.0, 8.0);
  float phi = uv.x * 6.2831853, th = uv.y * 3.1415927;
  vec3 d = vec3(sin(th) * cos(phi), cos(th), sin(th) * sin(phi));
  gl_FragColor = vec4(textureLod(cube, d, 4.0).rgb, 1.0);
}`,
      });
      this.statsScene = new THREE.Scene();
      this.statsScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.statsMaterial));
      this.statsCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    }
    const target = new THREE.WebGLRenderTarget(16, 8, { type: THREE.FloatType, depthBuffer: false, generateMipmaps: false });
    this.statsMaterial.uniforms.cube.value = this.probeTarget.texture;
    const previous = r.getRenderTarget();
    r.setRenderTarget(target);
    r.render(this.statsScene, this.statsCamera);
    r.setRenderTarget(previous);
    const b = new Float32Array(16 * 8 * 4);
    return r.readRenderTargetPixelsAsync(target, 0, 0, 16, 8, b).then(() => {
      target.dispose();
      let w = 0, R = 0, G = 0, B = 0;
      for (let y = 0; y < 8; y++) {
        const k = Math.sin((y + .5) / 8 * Math.PI);
        for (let x = 0; x < 16; x++) { const i = (y * 16 + x) * 4; R += b[i] * k; G += b[i + 1] * k; B += b[i + 2] * k; w += k; }
      }
      R /= w; G /= w; B /= w;
      const luminance = .2126 * R + .7152 * G + .0722 * B;
      return Number.isFinite(luminance) && luminance > 0 ? { r: R, g: G, b: B, luminance } : null;
    }).catch(() => { target.dispose(); this.statsSupported = false; return null; });
  }

  useProbe(target) {
    const texture = target ? target.texture : this.envTarget?.texture;
    if (!texture) return;
    if (this.scene.environment !== texture) this.scene.environment = texture;
    this.scene.environmentIntensity = target ? (this.grade.probe ?? 1) : this.grade.env * (this.grade.ownSky ?? 1);
    this.bounce.color.set(target ? '#f7f1e6' : (this.grade.skyBounceColor || '#eef1f5'));
    this.bounce.groundColor.set(target ? '#e8dcc8' : (this.grade.bounceColor || '#dfd0b8'));
    this.bounce.intensity = (this.grade.bounce ?? .3) * (target ? .42 : 1);
    this.probe = target || null;
  }

  dispose() {
    this.envTarget?.dispose();
    this.probeTarget?.dispose();
    this.statsMaterial?.dispose();
    this.twilight.geometry.dispose();
    this.twilight.material.dispose();
    this.cubeTarget.dispose();
    this.pmrem.dispose();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.envGround.geometry.dispose();
    this.envGround.material.dispose();
    this.sun.shadow.map?.dispose();
  }
}
