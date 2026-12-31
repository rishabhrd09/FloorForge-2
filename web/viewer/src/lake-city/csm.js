// Opt-in safe 3-split texel-snapped Cascaded Shadow Maps for Bungalow Lake City.
// Never touches global THREE.ShaderChunk and chains cleanly onto existing material.onBeforeCompile hooks.
// Cascades store depth packed into RG8 (16-bit precision, half the memory of RGBA8). On High/Ultra C0/C1 are 2048^2
// and the valley-wide C2 (weight <= 0.28, beyond 86 m) is 1024^2; 3 x 1024^2 on Balanced.
// Covers the entire Golden Mile circuit including Ponte dei Fiori (x = -139) and Hohematte (y = -148 / z = +148).
import * as THREE from 'three';
import { clamp } from '../util.js';
import { chainCompile } from './pbr.js';
import { SunShadowCache } from './sun-shadow-cache.js';

export const CSM_SPLITS = [
  { radius: 22,  maxDist: 24,  driftSq: 4.0,   bias: 0.00045 }, // C0: razor-sharp hero / veranda / tire contact
  { radius: 78,  maxDist: 86,  driftSq: 64.0,  bias: 0.00085 }, // C1: street / bridge / promenade
  { radius: 240, maxDist: 280, driftSq: 576.0, bias: 0.00145 }, // C2: valley-wide (Ponte dei Fiori -139 .. Hohematte +148)
];

// Snap an orthographic light target onto light-space shadow texel increments to prevent shimmer on pan.
const _snapUp = new THREE.Vector3();
const _snapRight = new THREE.Vector3();
const _snapRealUp = new THREE.Vector3();
export function snapLightTarget(target, lightDir, radius, mapSize, out = new THREE.Vector3()) {
  const up = Math.abs(lightDir.y) > 0.96 ? _snapUp.set(0, 0, 1) : _snapUp.set(0, 1, 0);
  const right = _snapRight.crossVectors(up, lightDir).normalize();
  const realUp = _snapRealUp.crossVectors(lightDir, right).normalize();
  const texel = (2 * radius) / Math.max(1, mapSize);
  const lx = Math.round(target.dot(right) / texel) * texel;
  const ly = Math.round(target.dot(realUp) / texel) * texel;
  const lz = target.dot(lightDir);
  return out
    .copy(right).multiplyScalar(lx)
    .addScaledVector(realUp, ly)
    .addScaledVector(lightDir, lz);
}

export class LakeCityCSM {
  constructor(viewer, { mapSize = null } = {}) {
    this.viewer = viewer;
    const q = viewer?.qualityName || 'high';
    this.mapSize = mapSize || (q === 'performance' ? 1024 : q === 'balanced' ? 1024 : 2048);
    this.enabled = Boolean(viewer?.renderer && typeof viewer.renderer.render === 'function' && q !== 'performance');
    this.debugMode = false;
    this.cascades = [];
    this._fwd = new THREE.Vector3();
    this._sunDir = new THREE.Vector3(0.4, 0.7, 0.5).normalize();
    this._tmpTarget = new THREE.Vector3();
    this._snapped = new THREE.Vector3();
    this._prevClear = new THREE.Color();
    this._depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGDepthPacking });
    this.scheduler = null; // optional PassScheduler: at most one heavy off-screen pass per frame
    // Static/dynamic split of the camera-fitted sun shadow map (actor refreshes redraw only the moving casters).
    this.sunCache = this.enabled ? new SunShadowCache(viewer) : null;
    this.sunCache?.install();
    this._lastSunShadowFrame = -100;
    this._pendingCenters = CSM_SPLITS.map(() => new THREE.Vector3());
    this._depthMat.side = THREE.FrontSide;

    this.uniforms = {
      uCsmMatrices: { value: CSM_SPLITS.map(() => new THREE.Matrix4()) },
      uCsmSplits: { value: new THREE.Vector3(CSM_SPLITS[0].maxDist, CSM_SPLITS[1].maxDist, CSM_SPLITS[2].maxDist) },
      uCsmBiases: { value: new THREE.Vector3(CSM_SPLITS[0].bias, CSM_SPLITS[1].bias, CSM_SPLITS[2].bias) },
      uCsmSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() },
      uCsmTexel: { value: new THREE.Vector3(1, 1, 1) },
      uCsmActive: { value: 0 },
      uCsmDebug: { value: 0 },
      uCsmMap0: { value: null },
      uCsmMap1: { value: null },
      uCsmMap2: { value: null },
    };

    // Cascades render one after another, so same-sized cascades share a single 16-bit depth texture (the RG8 colour
    // already stores 16-bit packed depth, so DEPTH_COMPONENT16 loses nothing). This replaces three 24-bit depth
    // renderbuffers (36 MB at 2048^2) with 10 MB.
    this._sharedDepth = new Map();
    const sharedDepth = (size) => {
      let dt = this._sharedDepth.get(size);
      if (!dt) {
        dt = new THREE.DepthTexture(size, size, THREE.UnsignedShortType);
        dt.format = THREE.DepthFormat;
        dt.name = `vlc-csm-depth-${size}`;
        this._sharedDepth.set(size, dt);
      }
      return dt;
    };

    if (this.enabled) {
      for (let i = 0; i < CSM_SPLITS.length; i++) {
        const cfg = CSM_SPLITS[i];
        const size = i === 2 ? Math.min(this.mapSize, 1024) : this.mapSize;
        const rt = new THREE.WebGLRenderTarget(size, size, {
          type: THREE.UnsignedByteType,
          format: THREE.RGFormat,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
          depthBuffer: true,
          depthTexture: sharedDepth(size),
          stencilBuffer: false,
          generateMipmaps: false,
        });
        const cam = new THREE.OrthographicCamera(-cfg.radius, cfg.radius, cfg.radius, -cfg.radius, 1, cfg.radius * 4 + 160);
        this.uniforms.uCsmTexel.value.setComponent(i, 1 / size);
        this.cascades.push({
          ...cfg,
          size,
          lastRenderFrame: -100,
          rt,
          cam,
          lastCenter: new THREE.Vector3(1e9, 1e9, 1e9),
          lastSunDir: new THREE.Vector3(0, 0, 0),
          matrix: this.uniforms.uCsmMatrices.value[i],
        });
      }
      this.uniforms.uCsmMap0.value = this.cascades[0].rt.texture;
      this.uniforms.uCsmMap1.value = this.cascades[1].rt.texture;
      this.uniforms.uCsmMap2.value = this.cascades[2].rt.texture;
    }

    this._lastUpdateCount = 0;
  }

  setDebug(on) {
    this.debugMode = Boolean(on);
    this.uniforms.uCsmDebug.value = this.debugMode ? 1.0 : 0.0;
  }

  // Safely update the primary viewer DirectionalLight frustum with texel snapping and full Golden Mile reach.
  updatePrimarySunFrustum(force = false, frameCount = 0, movingActor = false) {
    const env = this.viewer?.env;
    const cam = this.viewer?.camera;
    const sm = this.viewer?.renderer?.shadowMap;
    if (!env?.sun?.shadow?.camera || !cam) return false;

    // Ensure shadow map uses 2048^2 when Lake City CSM is active (saves -25% texels over 4096^2).
    if (this.enabled && env.sun.shadow.mapSize.x > 2048) {
      env.sun.shadow.mapSize.set(2048, 2048);
      env.sun.shadow.map?.depthTexture?.dispose();
      env.sun.shadow.map?.dispose();
      env.sun.shadow.map = null;
    }
    if (this.enabled && this.ensureCompactSunShadowMap(env.sun)) {
      this.sunCache?.invalidate();
      force = true;
    }
    const cache = this.sunCache?.enabled ? this.sunCache : null;
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;

    const alt = cam.position.y;
    const desiredR = alt > 48 ? 245 : alt > 20 ? 128 : 48;
    // Lead shadow center forward along view direction without clamping out Ponte dei Fiori (-139) or Hohematte (+148)!
    this._fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const lead = alt > 48 ? 0 : desiredR * 0.42;
    const rawX = alt > 48 ? 0 : clamp(cam.position.x + this._fwd.x * lead, -220, 220);
    const rawZ = alt > 48 ? 48 : clamp(cam.position.z + this._fwd.z * lead, -195, 220);
    const lightDir = env.sunDir.y > 0.05
      ? this._sunDir.copy(env.sunDir)
      : this._sunDir.set(env.sunDir.x, 0.35, env.sunDir.z).normalize();

    this._tmpTarget.set(rawX, 0, rawZ);
    const mapSz = env.sun.shadow.mapSize.x || 2048;
    snapLightTarget(this._tmpTarget, lightDir, desiredR, mapSz, this._snapped);

    const prevT = (this._lastPrimaryT ||= new THREE.Vector3(1e9, 1e9, 1e9));
    const prevR = this._lastPrimaryR || 0;
    const rChanged = Math.abs(desiredR - prevR) > 10;
    const drifted = prevT.distanceToSquared(this._snapped) > (desiredR <= 52 ? 16 : 144);
    const sunMoved = !this._lastPrimarySun || this._lastPrimarySun.dot(lightDir) < 0.9998;

    const sched = this.scheduler;
    if (force || rChanged || drifted || sunMoved) {
      // Re-fit and re-render together. Pure drift can wait a frame for a free heavy-pass slot (the fit has margin).
      if (sched && !sched.request('sunShadow', { force: force || rChanged || sunMoved })) return false;
      this._lastSunShadowFrame = frameCount;
      this._lastPrimaryR = desiredR;
      prevT.copy(this._snapped);
      (this._lastPrimarySun ||= new THREE.Vector3()).copy(lightDir);
      const sc = env.sun.shadow.camera;
      sc.left = -desiredR; sc.right = desiredR;
      sc.top = desiredR; sc.bottom = -desiredR;
      sc.near = 1;
      sc.far = desiredR * 4 + 180;
      sc.updateProjectionMatrix();
      env.sunTarget.position.copy(this._snapped);
      env.sun.position.copy(this._snapped).addScaledVector(lightDir, desiredR * 2 + 65);
      env.sun.shadow.bias = desiredR <= 52 ? -0.00018 : -0.00028;
      env.sun.shadow.normalBias = desiredR <= 52 ? 0.022 : 0.048;
      if (!(cache && env.sun.castShadow && sm?.enabled && cache.request('full', now)) && sm) sm.needsUpdate = true;
      return true;
    }
    if (movingActor && sm && frameCount - this._lastSunShadowFrame >= 3) {
      // With the cache an actor refresh redraws only the moving casters (cost ~0.3 of a full pass); a static caster
      // that started moving forces one full refresh so its old shadow leaves the cache.
      if (sched && !sched.request('sunShadow', { cost: cache ? 0.3 : 1 })) return false;
      this._lastSunShadowFrame = frameCount;
      if (!(cache && env.sun.castShadow && sm.enabled && cache.request('actor', now))) sm.needsUpdate = true;
      return true;
    }
    return false;
  }

  // Dirty-only per-cascade depth shadow updates for C0/C1/C2 (only updates cascades whose center drifted).
  update(force = false, frameCount = 0, movingActor = false, hideObjects = []) {
    this.updatePrimarySunFrustum(force, frameCount, movingActor);
    if (!this.enabled || !this.cascades.length) return;
    const env = this.viewer?.env;
    const cam = this.viewer?.camera;
    const r = this.viewer?.renderer;
    if (!env || !cam || !r || env.sun.intensity <= 0.3) {
      this.uniforms.uCsmActive.value = 0;
      return;
    }

    const lightDir = env.sunDir.y > 0.05
      ? this._sunDir.copy(env.sunDir)
      : this._sunDir.set(env.sunDir.x, 0.35, env.sunDir.z).normalize();
    this.uniforms.uCsmSunDir.value.copy(lightDir);
    this._fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);

    const toRender = [];
    const due = [];
    let mustRender = force;
    for (let i = 0; i < this.cascades.length; i++) {
      const c = this.cascades[i];
      const lead = i === 2 ? 0 : c.radius * 0.55;
      const cx = i === 2 ? clamp(cam.position.x * 0.35, -180, 180) : clamp(cam.position.x + this._fwd.x * lead, -220, 220);
      const cz = i === 2 ? clamp(cam.position.z * 0.35 + 48, -170, 210) : clamp(cam.position.z + this._fwd.z * lead, -195, 220);
      this._tmpTarget.set(cx, 0, cz);
      snapLightTarget(this._tmpTarget, lightDir, c.radius, c.size, this._pendingCenters[i]);

      const drifted = c.lastCenter.distanceToSquared(this._pendingCenters[i]) > c.driftSq;
      const sunMoved = c.lastSunDir.dot(lightDir) < 0.9998;
      // With the sun shadow cache, moving casters get their shadows from the sun map (refreshed every third frame for
      // the cost of the moving casters alone) and stay out of C0, so C0 no longer re-renders just because they moved.
      const actorC0 = i === 0 && movingActor && !this.sunCache?.enabled && (frameCount - c.lastRenderFrame >= 4);
      if (force || drifted || sunMoved || actorC0) {
        due.push(i);
        if (sunMoved) mustRender = true;
      }
    }
    // The near cascade alone is a light pass (22 m frustum); anything wider counts as a full heavy pass.
    const cost = due.length === 1 && due[0] === 0 ? 0.5 : 1;
    const granted = due.length > 0 && (!this.scheduler || this.scheduler.request('csm', { cost, force: mustRender }));
    for (let k = 0; granted && k < due.length; k++) {
      const c = this.cascades[due[k]];
      this._snapped.copy(this._pendingCenters[due[k]]);
      c.lastRenderFrame = frameCount;
      {
        c.lastCenter.copy(this._snapped);
        c.lastSunDir.copy(lightDir);
        c.cam.position.copy(this._snapped).addScaledVector(lightDir, c.radius * 2 + 60);
        if (Math.abs(lightDir.y) > 0.96) c.cam.up.set(0, 0, 1);
        else c.cam.up.set(0, 1, 0);
        c.cam.lookAt(this._snapped);
        c.cam.updateMatrixWorld(true);
        c.cam.updateProjectionMatrix();
        c.matrix.multiplyMatrices(c.cam.projectionMatrix, c.cam.matrixWorldInverse);
        toRender.push(c);
      }
    }

    if (!toRender.length) {
      this.uniforms.uCsmActive.value = 1;
      return;
    }

    const prevRT = r.getRenderTarget();
    const prevOverride = this.viewer.scene.overrideMaterial;
    const prevBg = this.viewer.scene.background;
    const prevShadowAuto = r.shadowMap.autoUpdate;
    const prevClear = r.getClearColor(this._prevClear);
    const prevClearA = r.getClearAlpha();
    // Hide explicit non-shadow groups PLUS any non-shadow-casting, transparent, alpha-tested card, points, or line object
    // because scene.overrideMaterial ignores castShadow and alphaTest (preventing solid glass/foliage-quad shadows!).
    const hidden = [];
    for (let i = 0; i < hideObjects.length; i++) {
      const o = hideObjects[i];
      if (o && o.visible) { o.visible = false; hidden.push(o); }
    }
    this.viewer.scene.traverseVisible((o) => {
      if (o.isPoints || o.isLine) {
        o.visible = false; hidden.push(o);
      } else if (o.isMesh) {
        const m = o.material;
        const isBadOne = (mt) => !mt || mt.transparent || (mt.alphaTest > 0) || mt.isShaderMaterial;
        const isBadMat = Array.isArray(m) ? m.some(isBadOne) : isBadOne(m);
        if (!o.castShadow || isBadMat) {
          o.visible = false; hidden.push(o);
        }
      }
    });

    try {
      r.shadowMap.autoUpdate = false; r.shadowMap.partialScene = true;
      this.viewer.scene.background = null;
      this.viewer.scene.overrideMaterial = this._depthMat;
      r.setClearColor(0xffffff, 1);
      for (const c of toRender) {
        // C0 renders without the moving casters (see actorC0 above), so a stale copy of them never lingers in it.
        const dyn = c === this.cascades[0] && this.sunCache?.enabled ? this.sunCache.dynamicMeshes() : null;
        const hiddenDyn = [];
        if (dyn) for (const o of dyn) { if (o.visible) { o.visible = false; hiddenDyn.push(o); } }
        try {
          r.setRenderTarget(c.rt);
          r.clear(true, true, false);
          r.render(this.viewer.scene, c.cam);
        } finally {
          for (const o of hiddenDyn) o.visible = true;
        }
        this._lastUpdateCount++;
      }
      this.uniforms.uCsmActive.value = 1;
    } finally {
      this.viewer.scene.overrideMaterial = prevOverride;
      this.viewer.scene.background = prevBg;
      r.shadowMap.autoUpdate = prevShadowAuto; r.shadowMap.partialScene = false;
      r.setClearColor(prevClear, prevClearA);
      r.setRenderTarget(prevRT);
      for (let i = hidden.length - 1; i >= 0; i--) hidden[i].visible = true;
    }
  }

  // Chain a lightweight near-cascade shadow sharpener + debug cascade visualizer onto any PBR material.
  patchMaterial(material) {
    if (!material || material.userData?.__vlcCsmPatched || !material.isMeshStandardMaterial) return material;
    material.userData ||= {};
    material.userData.__vlcCsmPatched = true;
    const u = this.uniforms;
    return chainCompile(material, 'vlc-csm4', (shader) => {
      shader.uniforms.uCsmMatrices = u.uCsmMatrices;
      shader.uniforms.uCsmSplits = u.uCsmSplits;
      shader.uniforms.uCsmBiases = u.uCsmBiases;
      shader.uniforms.uCsmSunDir = u.uCsmSunDir;
      shader.uniforms.uCsmTexel = u.uCsmTexel;
      shader.uniforms.uCsmActive = u.uCsmActive;
      shader.uniforms.uCsmDebug = u.uCsmDebug;
      shader.uniforms.uCsmMap0 = u.uCsmMap0;
      shader.uniforms.uCsmMap1 = u.uCsmMap1;
      shader.uniforms.uCsmMap2 = u.uCsmMap2;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCsmWP;\nvarying vec3 vCsmWN;\nvarying float vCsmDist;')
        .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
vec4 _csmW = modelMatrix * vec4(transformed, 1.0);
vec3 _csmN = mat3(modelMatrix) * objectNormal;
#ifdef USE_INSTANCING
  _csmW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  _csmN = mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal;
#endif
vCsmWP = _csmW.xyz;
vCsmWN = normalize(_csmN);
vCsmDist = -(viewMatrix * _csmW).z;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vCsmWP;
varying vec3 vCsmWN;
varying float vCsmDist;
uniform mat4 uCsmMatrices[3];
uniform vec3 uCsmSplits;
uniform vec3 uCsmBiases;
uniform vec3 uCsmSunDir;
uniform vec3 uCsmTexel;
uniform float uCsmActive;
uniform float uCsmDebug;
uniform sampler2D uCsmMap0;
uniform sampler2D uCsmMap1;
uniform sampler2D uCsmMap2;
float _vlcUnpackDepth(const in vec4 v) {
  // RG8 packing (THREE.RGDepthPacking / packDepthToRG): 16-bit depth.
  return v.r * (255.0 / 256.0) + v.g * (1.0 / 256.0);
}
float _csmSample(sampler2D sMap, mat4 m, vec3 wp, float bias, float texel) {
  vec4 p = m * vec4(wp, 1.0);
  vec3 sc = (p.xyz / max(p.w, 1e-5)) * 0.5 + 0.5;
  if (sc.x < 0.005 || sc.x > 0.995 || sc.y < 0.005 || sc.y > 0.995 || sc.z <= 0.0 || sc.z > 0.999) return 1.0;
  float z = sc.z - bias;
  float t = texel * 1.15;
  float s = 0.0;
  s += step(z, _vlcUnpackDepth(texture2D(sMap, sc.xy)));
  s += step(z, _vlcUnpackDepth(texture2D(sMap, sc.xy + vec2(t, 0.0))));
  s += step(z, _vlcUnpackDepth(texture2D(sMap, sc.xy - vec2(t, 0.0))));
  s += step(z, _vlcUnpackDepth(texture2D(sMap, sc.xy + vec2(0.0, t))));
  s += step(z, _vlcUnpackDepth(texture2D(sMap, sc.xy - vec2(0.0, t))));
  return s * 0.2;
}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (uCsmActive > 0.5 && vCsmDist > 0.05 && vCsmDist < uCsmSplits.z) {
  float _csmVis = 1.0;
  float _csmWeight = 0.0;
  if (vCsmDist < uCsmSplits.x) {
    _csmVis = _csmSample(uCsmMap0, uCsmMatrices[0], vCsmWP + vCsmWN * 0.035, uCsmBiases.x, uCsmTexel.x);
    float _t01 = smoothstep(uCsmSplits.x * 0.84, uCsmSplits.x, vCsmDist);
    if (_t01 > 0.01) {
      float _c1 = _csmSample(uCsmMap1, uCsmMatrices[1], vCsmWP + vCsmWN * 0.09, uCsmBiases.y, uCsmTexel.y);
      _csmVis = mix(_csmVis, _c1, _t01);
    }
    _csmWeight = 0.44;
  } else if (vCsmDist < uCsmSplits.y) {
    _csmVis = _csmSample(uCsmMap1, uCsmMatrices[1], vCsmWP + vCsmWN * 0.09, uCsmBiases.y, uCsmTexel.y);
    float _t12 = smoothstep(uCsmSplits.y * 0.85, uCsmSplits.y, vCsmDist);
    if (_t12 > 0.01) {
      float _c2 = _csmSample(uCsmMap2, uCsmMatrices[2], vCsmWP + vCsmWN * 0.22, uCsmBiases.z, uCsmTexel.z);
      _csmVis = mix(_csmVis, _c2, _t12);
    }
    _csmWeight = 0.34;
  } else {
    _csmVis = _csmSample(uCsmMap2, uCsmMatrices[2], vCsmWP + vCsmWN * 0.22, uCsmBiases.z, uCsmTexel.z);
    _csmWeight = 0.28 * (1.0 - smoothstep(uCsmSplits.z * 0.86, uCsmSplits.z, vCsmDist));
  }
  // Gate by sun-facing angle so surfaces lit only by indoor lamps / streetlamps (facing away from sun) are never falsely darkened.
  float _sunFace = smoothstep(0.0, 0.16, dot(vCsmWN, uCsmSunDir));
  float _w = _csmWeight * _sunFace;
  reflectedLight.directDiffuse *= mix(1.0, 0.45 + 0.55 * _csmVis, _w);
  reflectedLight.directSpecular *= mix(1.0, _csmVis, _w * 1.15);
}`)
        .replace('#include <opaque_fragment>', `if (uCsmDebug > 0.5) {
  vec3 _ct = vCsmDist < uCsmSplits.x ? vec3(0.14, 0.85, 0.28)
           : vCsmDist < uCsmSplits.y ? vec3(0.95, 0.84, 0.14)
           : vCsmDist < uCsmSplits.z ? vec3(0.18, 0.54, 0.98)
           : vec3(0.92, 0.18, 0.22);
  outgoingLight = mix(outgoingLight * 0.55, _ct, 0.52);
}
#include <opaque_fragment>`);
    });
  }

  getStats() {
    return {
      enabled: this.enabled,
      mapSize: this.mapSize,
      splits: CSM_SPLITS.map((s) => s.maxDist),
      sizes: this.cascades.map((c) => c.size),
      totalTexels: this.enabled ? this.cascades.reduce((n, c) => n + c.size * c.size, 0) : 0,
      updates: this._lastUpdateCount,
      sunCache: this.sunCache?.getStats() ?? null,
    };
  }

  // PCF sun shadows only ever sample the depth texture, but Three gives the shadow target an unused RGBA8 colour
  // attachment (16 MB at 2048^2). Lake City supplies the same target with an R8 colour attachment instead (4 MB).
  // Returns true when it (re)created the map, so the caller can request a shadow refresh.
  ensureCompactSunShadowMap(sun) {
    const shadow = sun?.shadow;
    const renderer = this.viewer?.renderer;
    if (!shadow || !renderer || sun.isPointLight) return false;
    const cur = shadow.map;
    if (cur?.__vlcCompact) return false;
    if (cur) {
      cur.depthTexture?.dispose();
      cur.dispose();
    }
    const w = shadow.mapSize.x, h = shadow.mapSize.y;
    const rt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.UnsignedByteType,
      format: THREE.RedFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      stencilBuffer: false,
      generateMipmaps: false,
    });
    rt.texture.name = `${sun.name || 'sun'}.shadowMapColor`;
    // 16-bit depth when the static/dynamic cache is on (its depth-only copy must match the format for a blit): 5.7 mm
    // steps over the 372 m walk-mode depth range, far below the 6.7 cm shadow bias.
    const dt = new THREE.DepthTexture(w, h, this.sunCache?.enabled ? THREE.UnsignedShortType : THREE.UnsignedIntType);
    dt.format = THREE.DepthFormat;
    dt.name = `${sun.name || 'sun'}.shadowMap`;
    const reversed = renderer.state?.buffers?.depth?.getReversed?.() === true;
    dt.compareFunction = reversed ? THREE.GreaterEqualCompare : THREE.LessEqualCompare;
    dt.minFilter = THREE.LinearFilter;
    dt.magFilter = THREE.LinearFilter;
    rt.depthTexture = dt;
    rt.__vlcCompact = true;
    shadow.map = rt;
    shadow.camera.updateProjectionMatrix();
    return true;
  }

  dispose() {
    for (const c of this.cascades) c.rt.dispose();
    this.cascades.length = 0;
    for (const dt of this._sharedDepth?.values() || []) dt.dispose();
    this._sharedDepth?.clear();
    this._depthMat.dispose();
    this.sunCache?.dispose();
  }
}
