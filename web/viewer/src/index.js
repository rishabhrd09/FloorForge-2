/* FloorForge realistic walkthrough viewer.
   Offline Three.js renderer for the generated scene contract: physically based materials synthesised
   on the GPU, analytic sky + sun + image-based light, soft shadows, ambient occlusion, bloom, filmic grade,
   procedural planting and a first-person walk (WASD, mouse look, Shift run, Space jump, C crouch). */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, SMAAEffect, SMAAPreset, KernelSize } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import { TextureSynth } from './textures.js';
import { MaterialLibrary } from './materials.js';
import { Environment, GRADES } from './environment.js';
import { buildBuckets, visibilityClass } from './scene-builder.js';
import { Walker } from './walker.js';
import { ParkedVehicle } from './vehicle.js';
import { BungalowLiveController } from './bungalow-live/controller.js';
import { pitchFurnitureNodes } from './bungalow-live/cricket.js';
import { LakeCityController } from './lake-city/index.js';
import { OpeningController, describeOpenings } from './openings.js';
import { LiftController, liftNodeIds } from './lift.js';
import { GradeEffect } from './grade.js';
import { Vegetation } from './vegetation.js';
import { Hud } from './hud.js';
import { mountFinishControls } from './finish-controls.js';
import { buildContext } from './context.js';
import { exportPresentation } from './export.js';
import { frameBox } from './framing.js';
import { pointInPolygon, clamp } from './util.js';
import { LampSlots, TopN } from './light-fade.js';

const QUALITY = {
  ultra: { pixelRatio: 2, ao: true, aoHalf: false, aoMode: 'High', bloom: true, shadow: 'ultra', smaa: true, lights: 10, veg: 1.2, textures: 'high' },
  high: { pixelRatio: 1.5, ao: true, aoHalf: true, aoMode: 'Medium', bloom: true, shadow: 'high', smaa: true, lights: 8, veg: 1, textures: 'high' },
  balanced: { pixelRatio: 1, ao: true, aoHalf: true, aoMode: 'Low', bloom: true, shadow: 'balanced', smaa: true, lights: 6, veg: .6, textures: 'balanced' },
  performance: { pixelRatio: .75, ao: false, aoHalf: true, aoMode: 'Performance', bloom: false, shadow: 'performance', smaa: false, lights: 4, veg: .3, textures: 'performance' },
};
const ORDER = ['ultra', 'high', 'balanced', 'performance'];
const DIRECTED = new Set(['downlight', 'soffit', 'uplight']);
const NEAREST = (a, b) => a.d - b.d;
const WALK_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'ControlLeft', 'KeyE', 'KeyQ', 'KeyF']);

const s2t = (p) => new THREE.Vector3(p[0], p[2], -p[1]); // scene (Z-up) point -> Three (Y-up)
// Share of the frame the home fills: the studio's hero view keeps a little street around it; Focus fills the view.
const HERO_FILL = .84, FOCUS_FILL = .94;

function detectQuality() {
  const coarse = matchMedia?.('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 700;
  const mem = navigator.deviceMemory || 8;
  if (coarse || small || mem <= 3) return 'balanced';
  return 'high';
}

class FloorForgeViewer {
  constructor(canvas, { onStatus = () => {}, quality = 'auto', hudInset = 16 } = {}) {
    this.canvas = canvas;
    this.onStatus = onStatus;
    this.qualityName = quality === 'auto' ? detectQuality() : quality;
    this.autoQuality = quality === 'auto';
    this.q = QUALITY[this.qualityName];
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false });
    if (!renderer.capabilities.isWebGL2) throw Error('WebGL2 is unavailable. The drawing and project exports still work.');
    this.renderer = renderer;
    this.gl = renderer.getContext();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.localClippingEnabled = true;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(43, 1, .05, 1500);
    this.camera.rotation.order = 'YXZ';
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = .08;
    this.controls.maxPolarAngle = Math.PI * .495;
    this.controls.minDistance = 1.5;
    this.controls.maxDistance = 160;
    this.controls.addEventListener('change', () => { this.dirty = true; });
    this.controls.addEventListener('start', () => { this.tour = false; this.interacting = true; this.zoomAnim = null; this.fitHeld = null; });
    this.controls.addEventListener('end', () => { this.interacting = false; this.settle = performance.now(); });
    this.env = new Environment(renderer, this.scene, { quality: this.q.shadow });
    this.synth = new TextureSynth(renderer, { quality: this.q.textures });
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.meshes = [];
    this.lightPool = [];
    this.probes = new Map();
    this.mode = 'solid';
    this.floor = 0;
    this.gradeName = 'day';
    this.clay = false;
    this._tour = false;
    this.dirty = true;
    this.keys = new Set();
    this.input = { forward: 0, strafe: 0, run: false, jump: false, crouch: false };
    this.listeners = [];
    this.frames = 0;
    this.frameTimes = [];
    this.lastTick = performance.now();
    this.time = 0;
    this.disposed = false;
    this.buildComposer();
    this.bindInput();
    this.resizeObserver = new ResizeObserver(() => { this.resized = true; this.dirty = true; });
    this.resizeObserver.observe(canvas);
    this.hud = new Hud(canvas, { onLock: () => this.lock(), onJump: () => { this.input.jump = true; }, onInteract: () => this.interactOpening(), inset: hudInset });
    const loop = () => { if (this.disposed) return; this.raf = requestAnimationFrame(loop); this.tick(); };
    this.raf = requestAnimationFrame(loop);
  }

  // ---------- rendering pipeline ----------
  buildComposer() {
    this.composer?.dispose();
    const r = this.renderer;
    this.composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType, multisampling: 0, stencilBuffer: false });
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.aoPass = null;
    if (this.q.ao) {
      this.aoPass = new N8AOPostPass(this.scene, this.camera, 512, 512);
      this.aoPass.setQualityMode(this.q.aoMode);
      Object.assign(this.aoPass.configuration, { aoRadius: 1.1, distanceFalloff: .45, intensity: 2.6, halfRes: this.q.aoHalf, gammaCorrection: false, transparencyAware: false, color: new THREE.Color(0, 0, 0) });
      this.composer.addPass(this.aoPass);
      this._aoTransparency();
    }
    this.gradeEffect = new GradeEffect();
    this.bloom = this.q.bloom ? new BloomEffect({ mipmapBlur: true, luminanceThreshold: .95, luminanceSmoothing: .25, intensity: .3, radius: .72 }) : null;
    const effects = this.bloom ? [this.bloom, this.gradeEffect] : [this.gradeEffect];
    this.composer.addPass(new EffectPass(this.camera, ...effects));
    const smaa = this.q.smaa ? new SMAAEffect({ preset: SMAAPreset.HIGH }) : null;
    if (smaa) this.composer.addPass(new EffectPass(this.camera, smaa));
    this._trimTargets(smaa);
    this.resized = true;
  }

  // The scene pass is the only one that draws into a depth buffer, and always into the composer's input buffer. What the
  // libraries allocate beside that is never read: a depth texture on the output buffer, four colour channels on the
  // target that only carries the depth copy, two unused channels of the edge mask, depth behind the half-size AO inputs.
  // The bloom threshold is a first, soft-edged step before thirteen-tap blurs: packed floats hold it in half the space.
  _trimTargets(smaa) {
    const c = this.composer, stable = c.depthRenderTarget;
    if (c.outputBuffer.depthTexture) { c.outputBuffer.depthTexture.dispose(); c.outputBuffer.depthTexture = null; }
    c.outputBuffer.depthBuffer = false;
    if (stable) { stable.texture.format = THREE.RedFormat; stable.texture.generateMipmaps = false; }
    if (this.aoPass?.depthDownsampleTarget) this.aoPass.depthDownsampleTarget.depthBuffer = false;
    if (smaa) smaa.renderTargetEdges.texture.format = THREE.RGFormat;
    const lum = this.bloom?.luminancePass?.renderTarget;
    if (lum && this.renderer.extensions.has('EXT_color_buffer_float')) { lum.texture.type = THREE.UnsignedInt101111Type; lum.texture.format = THREE.RGBFormat; }
  }

  // N8AO decides for itself to draw every transparent object twice more each frame, into two full-size targets, as soon
  // as the scene holds one (the `transparencyAware: false` above is already its value then, so it does not switch the
  // search off). In the Lake City worlds that is dozens of draws and three walks over thousands of objects.
  _aoTransparency() {
    if (!this.aoPass) return;
    if (!this._lcOptimized) { this.aoPass.autoDetectTransparency = true; return; } // other scenes keep N8AO's own choice
    this.aoPass.configuration.transparencyAware = false;
    this.aoPass.autoDetectTransparency = false;
  }

  setQualityPreference(name) {
    if (name !== 'auto' && !QUALITY[name]) return;
    this.autoQuality = name === 'auto';
    this.frameTimes.length = 0;
    this.setQuality(this.autoQuality ? detectQuality() : name);
  }

  setQuality(name) {
    if (!QUALITY[name] || name === this.qualityName) return;
    this.qualityName = name;
    this.q = QUALITY[name];
    this.env.setShadowQuality(this.q.shadow);
    this.buildComposer();
    this.applyGrade();
    this.vegetation?.setDensity(this.q.veg);
    this.rebuildLightPool();
    this.dirty = true;
    this.onStatus(`Rendering quality: ${name}`);
  }

  resize() {
    const c = this.canvas;
    const w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight);
    const nativeRatio = window.devicePixelRatio || 1;
    // Supersample fine window frames even on a 1× monitor when Ultra is selected.
    let ratio = this.qualityName === 'ultra'
      ? Math.min(this.q.pixelRatio, Math.max(1.5, nativeRatio), Math.max(1, Math.sqrt(8294400 / (w*h))))
      : Math.min(nativeRatio, this.q.pixelRatio);
    if (this.lakeCity?.group?.visible && this.qualityName !== 'ultra' && !this.paused) {
      ratio = Math.min(ratio, 1.25);
    }
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.resized = false;
    // A framing the visitor has not touched since it was set follows the canvas (large view, full screen, rotation).
    if (this.fitHeld && this.mode !== 'walk') this.fitHouse({ ...this.fitHeld, animate: false });
  }

  // ---------- scene ----------
  _sceneStepPrepare(data, building) {
    if (data.up !== 'Z' || data.units !== 'm') throw Error('Scene must use Z-up metres.');
    if (this.mode === 'walk') this.leaveWalk();
    this.highlightRoom(null);
    this.clearScene();
    this.data = data;
    this.H = data.floor_height;
    const isLC = Boolean(data.lakeCityWorld?.enabled);
    this._lcOptimized = isLC;
    this._aoTransparency();
    // Lake City opt-in: synthesised normal maps use two-channel RG8 targets (half the memory, same precision).
    this.synth.packedNormals = isLC;
    this.materials = new MaterialLibrary(this.synth, data.materials, isLC ? {
      compactPool: true,
      maxTexSize: this.qualityName === 'ultra' ? 1024 : 512,
    } : {});
    const descriptors = describeOpenings(data, data.opening_model || building);
    const movingIds = new Set(descriptors.flatMap(d => d.parts.flatMap(p => p.ids)));
    const liftIds = liftNodeIds(data.lift_model);
    // Bungalow Part 2 only: garden furniture standing on the lawn cricket strip is built as its own
    // group so the cricket mode can clear it off the pitch while a match is on (empty elsewhere).
    const looseNodes = pitchFurnitureNodes(data);
    const looseIds = new Set(looseNodes.map(n => n.id));
    const panCfg = data.bungalowInteractive?.panoramic;
    const bp2WinIds = new Set(panCfg?.heritageOpeningIds || (data.bungalowInteractive?.windows || []).map(w => w.id));
    const bp2HideIds = new Set(panCfg?.hideNodeIds || []);
    const heritageWinNodes = (bp2WinIds.size || bp2HideIds.size)
      ? data.nodes.filter(n => !movingIds.has(n.id) && !liftIds.has(n.id) && n.owner !== 'parked-car' && !looseIds.has(n.id)
          && (bp2HideIds.has(n.id) || (bp2WinIds.has(n.owner) && n.role !== 'curtain')))
      : [];
    const heritageWinNodeIds = new Set(heritageWinNodes.map(n => n.id));
    const staticNodes = data.nodes.filter(n => !movingIds.has(n.id) && !liftIds.has(n.id) && n.owner !== 'parked-car'
      && !looseIds.has(n.id) && !heritageWinNodeIds.has(n.id));
    this.finishChoices = {};
    for (const group of data.finishOptions || []) {
      this.finishChoices[group.id] = group.default;
      for (const option of group.options) if (option.nodes) staticNodes.push(...option.nodes);
    }
    const buckets = buildBuckets({ ...data, nodes: staticNodes }, this.materials);
    const collision = [];
    for (const b of buckets) {
      this.addBucket(b);
      // Finish variants share a single fixed walking envelope.
      if (b.collide && this.finishActive(b)) collision.push(b.geometry);
    }
    this.heritageWindowsGroup = null;
    if (heritageWinNodes.length) {
      this.heritageWindowsGroup = new THREE.Group();
      this.heritageWindowsGroup.name = 'bp2-heritage-windows';
      this.root.add(this.heritageWindowsGroup);
      for (const b of buildBuckets({ ...data, nodes: heritageWinNodes }, this.materials)) {
        this.addBucket(b, this.heritageWindowsGroup);
        if (b.collide) collision.push(b.geometry);
      }
    }
    this.pitchFurniture = null;
    if (looseNodes.length) {
      this.pitchFurniture = new THREE.Group();
      this.pitchFurniture.name = 'bp2-pitch-furniture';
      this.root.add(this.pitchFurniture);
      for (const b of buildBuckets({ ...data, nodes: looseNodes }, this.materials)) {
        this.addBucket(b, this.pitchFurniture);
        if (b.collide) collision.push(b.geometry);
      }
    }
    return { isLC, descriptors, collision };
  }

  _sceneStepHeroVegetation(data, { isLC }) {
    // Site bounds, sun and shadow frustum.
    const [x0, y0, z0, x1, y1] = data.bounds;
    this.boundsScene = data.bounds;
    const center = s2t([(x0 + x1) / 2, (y0 + y1) / 2, 0]);
    const radius = Math.hypot(x1 - x0, y1 - y0) * .5 + 4;
    this.center = center; this.radius = radius;
    // The reference garden/court need the same sun shadows as the house. This
    // presentation bound does not affect house scale, orbit framing or walking.
    const lightSite = data.presentation?.shadowContext;
    this.env.setSite(data.solar?.vector_local || [.4, -.5, .75],
      lightSite ? s2t(lightSite.center) : center, lightSite?.radiusM || radius);
    if (isLC) {
      // Lake City replaces groundMesh & context with carved continuous valley terrain: skip 16 MiB hidden ground texture & colony context build!
      const stubGeo = new THREE.PlaneGeometry(2, 2);
      stubGeo.rotateX(-Math.PI / 2);
      const stubMat = new THREE.MeshBasicMaterial({ visible: false });
      this.groundMesh = new THREE.Mesh(stubGeo, stubMat);
      this.groundMesh.position.set(this.center.x, z0 - .16, this.center.z);
      this.groundMesh.visible = false;
      this.groundMesh.userData.ground = true;
      this.root.add(this.groundMesh);
    } else {
      this.addGround();
    }
    // Procedural planting, lawns and indoor plants (seeded, deterministic).
    this.vegetation = new Vegetation(this, data, isLC ? { density: this.q.veg, variants: 1, mergeOutdoor: true, calibrateDielectric: true } : { density: this.q.veg });
    this.root.add(this.vegetation.group);
    // Viewer-only neighbourhood context (not part of the design or exports).
    if (isLC) {
      this.context = new THREE.Group();
      this.context.name = 'context-skipped-lake-city';
      this.context.visible = false;
      this.root.add(this.context);
    } else {
      this.context = buildContext(this, data);
      this.root.add(this.context);
    }
    this.footprint = data.footprint;
    this.topZ = data.storeys * data.floor_height;
  }

  _sceneStepHeroWalkerAndOpenings(data, { isLC, descriptors, collision }) {
    const [x0, y0, z0, x1, y1, z1] = data.bounds;
    // Walking physics on the actual geometry.
    this.groundMesh.updateMatrixWorld(true);
    const terrainCollision = isLC ? null : this.groundMesh.geometry.clone().applyMatrix4(this.groundMesh.matrixWorld).toNonIndexed();
    const merged = this.mergeForCollision([...collision, ...(terrainCollision ? [terrainCollision] : []), ...(this.context.userData.walkSurfaces || [])]);
    terrainCollision?.dispose();
    const pad = 7.5;
    this.walker = new Walker(merged, {
      min: new THREE.Vector3(x0 - pad, z0 - 2, -(y1 + pad)),
      max: new THREE.Vector3(x1 + pad, z1 + 10, -(y0 - pad)),
    });
    this.walker.respawn = () => this.spawn('arrival');
    this.openings = new OpeningController(this, descriptors);
    this.lift = data.lift_model ? new LiftController(this, data.lift_model) : null;
  }

  _sceneStepHeroSolidBatch({ isLC }) {
    if (isLC) this._buildLakeCitySolidBatch();
  }

  _sceneStepHeroWorld(data, prep) {
    this._sceneStepHeroVegetation(data, prep);
    this._sceneStepHeroWalkerAndOpenings(data, prep);
    this._sceneStepHeroSolidBatch(prep);
  }

  _sceneStepFinalize(data, started) {
    this.rooms = (data.rooms || []).map((r) => ({ ...r }));
    this.rebuildLightPool();
    this.setGrade(this.gradeName);
    this.siteMode = 'proposed';
    this.floor = 0;
    this.mode = this.mode === 'walk' ? 'solid' : this.mode;
    this.reset();
    this.applyVisibility();
    if (data.finishOptions?.length) this.finishControls = mountFinishControls(this);
    if (this.lakeCity) {
      if (this.lakeCity.prewarmShadersSliced) this.lakeCity.prewarmShadersSliced();
      else this.lakeCity.prewarmShaders?.();
    }
    this.onModeChange?.(this.mode);
    this.onFloorChange?.(this.floor);
    this.dirty = true;
    const ms = Math.round(performance.now() - started);
    this.onStatus(`${data.nodes.length.toLocaleString()} objects · ${this.meshes.length} merged surfaces · ${this.vegetation.count} plants · realistic render ready in ${ms} ms`);
  }

  setScene(data, building = data.opening_model) {
    this._sceneLoadSeq = (this._sceneLoadSeq || 0) + 1;
    this._sceneLoading = false;
    const started = performance.now();
    const prep = this._sceneStepPrepare(data, building);
    this._sceneStepHeroWorld(data, prep);
    const carNodes = data.nodes.filter(n => n.owner === 'parked-car');
    if (prep.isLC) {
      this.bungalowLive = null;
      this.vehicle = null;
      // Avoid duplicate cold-boot renderSky(): seed defaultHero grade before the single setGrade() call below.
      const initGrade = data.lakeCityWorld.defaultHero?.grade;
      if (initGrade && GRADES[initGrade]) this.gradeName = initGrade;
      this.lakeCity = new LakeCityController(this, data.lakeCityWorld);
      this.resized = true;
    } else if (data.bungalowInteractive?.enabled) {
      this.lakeCity = null;
      this.bungalowLive = new BungalowLiveController(this, carNodes, data.bungalowInteractive);
      this.vehicle = this.bungalowLive.car;
    } else {
      this.lakeCity = null;
      this.bungalowLive = null;
      this.vehicle = carNodes.length ? new ParkedVehicle(this, carNodes) : null;
    }
    this._sceneStepFinalize(data, started);
  }

  async setSceneAsync(data, building = data.opening_model, { onProgress = null, shouldAbort = null } = {}) {
    const seq = (this._sceneLoadSeq = (this._sceneLoadSeq || 0) + 1);
    const isAborted = () => this._sceneLoadSeq !== seq || this.disposed || Boolean(shouldAbort?.());
    const yieldStep = () => (globalThis.scheduler?.yield ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0)));
    const started = performance.now();
    // Pause intermediate RAF renders while building across yielded chunks so half-built geometry
    // (such as ~485 unmerged hero meshes before Lake City solid-batching) never uploads or compiles dead shaders!
    this._sceneLoading = true;
    try {
      if (isAborted()) return false;
      onProgress?.('Building hero house geometry…');
      const prep = this._sceneStepPrepare(data, building);
      await yieldStep();
      if (isAborted()) return false;

      onProgress?.('Planting hero garden…');
      this._sceneStepHeroVegetation(data, prep);
      await yieldStep();
      if (isAborted()) return false;

      onProgress?.('Preparing walkable rooms & openings…');
      this._sceneStepHeroWalkerAndOpenings(data, prep);
      await yieldStep();
      if (isAborted()) return false;

      if (prep.isLC) {
        onProgress?.('Batching hero surfaces…');
        this._sceneStepHeroSolidBatch(prep);
        await yieldStep();
        if (isAborted()) return false;
      }

      const carNodes = data.nodes.filter(n => n.owner === 'parked-car');
      if (prep.isLC) {
        this.bungalowLive = null;
        this.vehicle = null;
        const initGrade = data.lakeCityWorld.defaultHero?.grade;
        if (initGrade && GRADES[initGrade]) this.gradeName = initGrade;
        const lc = await LakeCityController.createAsync(this, data.lakeCityWorld, {
          onProgress,
          yieldFn: yieldStep,
          isAborted,
        });
        if (!lc || isAborted()) return false;
        this.lakeCity = lc;
        this.resized = true;
      } else if (data.bungalowInteractive?.enabled) {
        this.lakeCity = null;
        this.bungalowLive = new BungalowLiveController(this, carNodes, data.bungalowInteractive);
        this.vehicle = this.bungalowLive.car;
      } else {
        this.lakeCity = null;
        this.bungalowLive = null;
        this.vehicle = carNodes.length ? new ParkedVehicle(this, carNodes) : null;
      }
      await yieldStep();
      if (isAborted()) return false;

      onProgress?.('Lighting & camera framing…');
      this._sceneStepFinalize(data, started);
      return true;
    } finally {
      if (this._sceneLoadSeq === seq) this._sceneLoading = false;
    }
  }

  addBucket(b, parent = this.root) {
    const clipped = b.cls === 'clip', mat = this.materials.get(b.material, clipped);
    const material = b.doubleSided && mat.side !== THREE.DoubleSide ? this.doubleSided(mat, b.material, clipped) : mat;
    const mesh = new THREE.Mesh(b.geometry, material);
    mesh.castShadow = !b.transparent && !this.data.materials[b.material]?.emission;
    mesh.receiveShadow = !b.transparent;
    mesh.userData = { bucket: b, baseMaterial: material };
    if (b.transparent) mesh.renderOrder = 2;
    parent.add(mesh); this.meshes.push(mesh);
    return mesh;
  }

  get hasCar() { return Boolean(this.vehicle); }
  get carVisible() { return Boolean(this.vehicle?.visible); }
  setCarVisible(visible) { return this.vehicle?.setVisible(visible) ?? false; }

  interactOpening() {
    if (this.mode !== 'walk') return false;
    if (this.lift?.interact()) {
      this.canvas.focus?.();
      return true;
    }
    const result = this.openings?.interact() || false;
    if (result && this._lcSolidGroup) this._rebuildLakeCityOpeningBatch();
    this.canvas.focus?.();
    return result;
  }

  // Opt-in solid-mode vertex-color batcher for Bungalow Lake City:
  // Collapses ~438 Villa Aurelia static + resting-opening draw calls down to ~28 without changing colors, normals, or dollhouse cutaway!
  _mergeHeroMeshes(meshEntries, targetGroup, tag) {
    const WET_MATS = new Set(['hb-hex', 'hb-hex-yellow', 'bp2-step-stone', 'lc-limestone', 'floor-red-oxide']);
    const themeSrcMats = new Set();
    for (const grp of this.data?.finishOptions || []) {
      for (const opt of grp.options || []) {
        for (const srcKey of Object.keys(opt.materialMap || {})) themeSrcMats.add(srcKey);
      }
    }
    const groups = new Map();
    for (const entry of meshEntries) {
      const m = entry.mesh;
      const b = m.userData.bucket;
      const mat = m.userData.baseMaterial;
      if (!b || !mat || !m.geometry?.attributes?.position?.count) continue;
      const isWet = WET_MATS.has(b.material);
      const isEmissive = Boolean(this.data.materials[b.material]?.emission);
      const isGlass = Boolean(b.transparent || mat.transparent);
      const canVC = !isEmissive && !isGlass && (!mat.map || mat.userData?.compactNeutral);
      const rQ = Math.round((mat.roughness ?? 0.8) * 3) / 3;
      const mRaw = mat.metalness ?? 0;
      const mQ = mRaw >= 0.7 ? 0.92 : mRaw >= 0.2 ? 0.45 : 0;
      const cQ = mat.isMeshPhysicalMaterial ? Math.round((mat.clearcoat ?? 0) * 2) / 2 : 0;
      const ds = mat.side === THREE.DoubleSide ? 1 : 0;
      const glBin = (mat.opacity ?? 0.3) < 0.55 ? 'clear' : String(Math.round((mat.opacity ?? 0.3) * 10));
      const key = isWet && canVC ? `wetvc|${mat.userData?.compactKind || 'flat'}|${mat.map?.uuid || 'none'}`
        : isWet ? `wet|${b.material}|${ds}`
        : isEmissive ? `em|${b.material}`
        : isGlass ? `gl|${glBin}|${ds}`
        : canVC ? `vc|${mat.userData?.compactKind || 'flat'}|${mat.map?.uuid || 'none'}|${rQ}|${mQ}|${cQ}`
        : `mat|${b.material}|${ds}`;
      if (!groups.has(key)) groups.set(key, { key, entries: [], sample: m, mat, isWet, isEmissive, isGlass, canVC, bMat: b.material, ds, rQ, mQ, cQ, foldDS: canVC || isEmissive });
      groups.get(key).entries.push(entry);
    }
    const created = [];
    const v = new THREE.Vector3(), n = new THREE.Vector3(), nMat = new THREE.Matrix3();
    for (const g of groups.values()) {
      let totalV = 0;
      for (const e of g.entries) {
        const cnt = e.mesh.geometry.attributes.position.count;
        const dup = g.foldDS && e.mesh.userData.baseMaterial?.side === THREE.DoubleSide;
        totalV += dup ? cnt * 2 : cnt;
      }
      if (!totalV) continue;
      const pos = new Float32Array(totalV * 3);
      const nor = new Float32Array(totalV * 3);
      const uv = new Float32Array(totalV * 2);
      const col = g.canVC ? new Float32Array(totalV * 3) : null;
      const themeSpans = [];
      let off = 0;
      for (const e of g.entries) {
        const geo = e.mesh.geometry;
        const gp = geo.attributes.position, gn = geo.attributes.normal, guv = geo.attributes.uv;
        const mw = e.worldMatrix;
        if (mw) nMat.getNormalMatrix(mw);
        const mc = e.mesh.userData.baseMaterial.color;
        const bMatName = e.mesh.userData.bucket?.material;
        const dup = g.foldDS && e.mesh.userData.baseMaterial?.side === THREE.DoubleSide;
        for (let i = 0; i < gp.count; i++) {
          if (mw) {
            v.fromBufferAttribute(gp, i).applyMatrix4(mw);
            pos[(off + i) * 3] = v.x; pos[(off + i) * 3 + 1] = v.y; pos[(off + i) * 3 + 2] = v.z;
            if (gn) { n.fromBufferAttribute(gn, i).applyMatrix3(nMat).normalize(); nor[(off + i) * 3] = n.x; nor[(off + i) * 3 + 1] = n.y; nor[(off + i) * 3 + 2] = n.z; }
          } else {
            pos[(off + i) * 3] = gp.getX(i); pos[(off + i) * 3 + 1] = gp.getY(i); pos[(off + i) * 3 + 2] = gp.getZ(i);
            if (gn) { nor[(off + i) * 3] = gn.getX(i); nor[(off + i) * 3 + 1] = gn.getY(i); nor[(off + i) * 3 + 2] = gn.getZ(i); }
          }
          if (guv) { uv[(off + i) * 2] = guv.getX(i); uv[(off + i) * 2 + 1] = guv.getY(i); }
          if (col) { col[(off + i) * 3] = mc.r; col[(off + i) * 3 + 1] = mc.g; col[(off + i) * 3 + 2] = mc.b; }
        }
        const baseOff = off;
        off += gp.count;
        if (dup) {
          // Emit reversed-winding back faces with flipped normals so DoubleSide parts merge cleanly into FrontSide batches
          for (let t = 0; t + 2 < gp.count; t += 3) {
            const srcOrder = [t, t + 2, t + 1];
            for (let k = 0; k < 3; k++) {
              const si = baseOff + srcOrder[k];
              const di = off + t + k;
              pos[di * 3] = pos[si * 3]; pos[di * 3 + 1] = pos[si * 3 + 1]; pos[di * 3 + 2] = pos[si * 3 + 2];
              nor[di * 3] = -nor[si * 3]; nor[di * 3 + 1] = -nor[si * 3 + 1]; nor[di * 3 + 2] = -nor[si * 3 + 2];
              uv[di * 2] = uv[si * 2]; uv[di * 2 + 1] = uv[si * 2 + 1];
              if (col) { col[di * 3] = col[si * 3]; col[di * 3 + 1] = col[si * 3 + 1]; col[di * 3 + 2] = col[si * 3 + 2]; }
            }
          }
          off += gp.count;
        }
        if (col && bMatName && themeSrcMats.has(bMatName)) {
          themeSpans.push({ bMat: bMatName, start: baseOff, count: off - baseOff });
        }
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      bg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (col) bg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      bg.computeBoundingSphere();
      bg.computeBoundingBox();

      let outMat;
      let ownedMat = false;
      if (g.canVC) {
        const src = g.mat;
        outMat = g.cQ > 0
          ? new THREE.MeshPhysicalMaterial({
              vertexColors: true, color: '#ffffff',
              map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null,
              normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1),
              roughness: g.isWet ? (src.roughness ?? 0.78) : g.rQ, metalness: g.mQ, clearcoat: g.cQ, clearcoatRoughness: src.clearcoatRoughness ?? 0.12,
              envMapIntensity: src.envMapIntensity ?? 1, side: THREE.FrontSide,
            })
          : new THREE.MeshStandardMaterial({
              vertexColors: true, color: '#ffffff',
              map: src.map || null, normalMap: src.normalMap || null, roughnessMap: src.roughnessMap || null,
              normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1),
              roughness: g.isWet ? (src.roughness ?? 0.78) : g.rQ, metalness: g.mQ,
              envMapIntensity: src.envMapIntensity ?? 1, side: THREE.FrontSide,
            });
        outMat.name = `hero-${tag}-${g.isWet ? 'wet-' : ''}${g.mat.userData?.compactKind || 'flat'}`;
        if (g.isWet) outMat.userData = { ...outMat.userData, heroWetMat: g.bMat };
        ownedMat = true;
      } else {
        outMat = g.mat.clone();
        outMat.clippingPlanes = null;
        outMat.clipShadows = false;
        if (g.foldDS) outMat.side = THREE.FrontSide;
        outMat.userData = { ...g.mat.userData, heroWetMat: g.isWet ? g.bMat : null };
        if (g.isEmissive) this.materials.emissive.push(outMat);
        ownedMat = true;
      }
      const mesh = new THREE.Mesh(bg, outMat);
      mesh.castShadow = !g.isGlass && !g.isEmissive && g.entries.some((e) => e.mesh.castShadow);
      mesh.receiveShadow = !g.isGlass && !g.isEmissive;
      if (g.isGlass) mesh.renderOrder = 2;
      mesh.name = `hero-solid-${tag}-${g.bMat}`;
      mesh.userData = {
        baseMaterial: outMat, ownedMat, heroWetMat: g.isWet ? g.bMat : null, transparent: g.isGlass,
        ...(themeSpans.length ? { themeSpans } : {}),
        ...(!g.canVC && themeSrcMats.has(g.bMat) ? { themeMat: g.bMat } : {}),
      };
      targetGroup.add(mesh);
      created.push(mesh);
    }
    return created;
  }

  _buildLakeCitySolidBatch() {
    this._disposeLakeCitySolidBatch();
    this._lcOpeningMeshSet = new Set();
    for (const item of this.openings?.items || []) {
      for (const part of item.parts) {
        part.group.traverse((o) => { if (o.isMesh) this._lcOpeningMeshSet.add(o); });
      }
    }
    this._lcSolidGroup = new THREE.Group();
    this._lcSolidGroup.name = 'hero-solid-merged';
    const staticEntries = this.meshes
      .filter((m) => !this._lcOpeningMeshSet.has(m))
      .map((mesh) => ({ mesh, worldMatrix: null }));
    this._lcStaticMerged = this._mergeHeroMeshes(staticEntries, this._lcSolidGroup, 'static');
    this._lcOpeningGroup = new THREE.Group();
    this._lcOpeningGroup.name = 'hero-openings-resting';
    this._lcSolidGroup.add(this._lcOpeningGroup);
    this._lcOpeningMerged = [];
    this._lcActiveOpenMeshes = new Set();
    this._rebuildLakeCityOpeningBatch();
    this.root.add(this._lcSolidGroup);
  }

  _rebuildLakeCityOpeningBatch() {
    if (!this._lcOpeningGroup) return;
    const disposedMats = new Set();
    for (const m of this._lcOpeningMerged || []) {
      m.geometry?.dispose();
      if (m.userData?.ownedMat && m.userData.baseMaterial) {
        disposedMats.add(m.userData.baseMaterial);
        m.userData.baseMaterial.dispose();
      }
    }
    if (disposedMats.size && Array.isArray(this.materials?.emissive)) {
      this.materials.emissive = this.materials.emissive.filter((em) => !disposedMats.has(em));
    }
    this._lcOpeningGroup.clear();
    this._lcOpeningMerged = [];
    this._lcActiveOpenMeshes = new Set();
    this.root.updateMatrixWorld(true);
    const invRoot = this.root.matrixWorld.clone().invert();
    const resting = [];
    for (const item of this.openings?.items || []) {
      const atRest = Math.abs(item.value - item.initial) < 1e-4 && Math.abs(item.goal - item.initial) < 1e-4;
      for (const part of item.parts) {
        part.group.updateMatrixWorld(true);
        part.group.traverse((o) => {
          if (!o.isMesh) return;
          if (atRest) resting.push({ mesh: o, worldMatrix: invRoot.clone().multiply(o.matrixWorld) });
          else this._lcActiveOpenMeshes.add(o);
        });
      }
    }
    this._lcOpeningMerged = this._mergeHeroMeshes(resting, this._lcOpeningGroup, 'open');
    this.lakeCity?.onHeroOpeningBatchRebuilt?.(this._lcOpeningGroup);
    if (this._debugView && this._debugView !== 'none') {
      this._applyDebugToGroup(this._lcOpeningGroup, this._debugView);
    }
    this.applyVisibility();
  }

  _disposeLakeCitySolidBatch() {
    if (!this._lcSolidGroup) return;
    this.root.remove(this._lcSolidGroup);
    for (const list of [this._lcStaticMerged || [], this._lcOpeningMerged || []]) {
      for (const m of list) {
        m.geometry?.dispose();
        if (m.userData?.ownedMat) m.userData.baseMaterial?.dispose();
      }
    }
    this._lcSolidGroup = null;
    this._lcOpeningGroup = null;
    this._lcStaticMerged = [];
    this._lcOpeningMerged = [];
    this._lcOpeningMeshSet = null;
    this._lcActiveOpenMeshes = null;
  }

  highlightRoom(id) {
    if (this.roomHighlight) {
      this.root.remove(this.roomHighlight);
      this.roomHighlight.traverse((object) => { object.geometry?.dispose(); object.material?.dispose(); });
      this.roomHighlight = null;
    }
    this.selectedRoomId = null;
    const room = id && this.data?.rooms?.find((item) => item.id === id);
    if (!room) { this.dirty = true; return; }
    const shape = new THREE.Shape(room.polygon.map(([x, y]) => new THREE.Vector2(x, y)));
    const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({
      color: '#55cc91', transparent: true, opacity: .48, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = room.floor * this.H + .04;
    mesh.renderOrder = 100;
    this.roomHighlight = mesh;
    this.selectedRoomId = id;
    this.root.add(mesh);
    this.setFloor(room.floor);
    this.setMode('dollhouse');
    this.dirty = true;
  }

  doubleSided(mat, name, clipped) {
    const key = name + (clipped ? '|clip' : '') + '|ds';
    this._ds ||= new Map();
    if (!this._ds.has(key)) { const m = mat.clone(); m.side = THREE.DoubleSide; if (mat.onBeforeCompile) { m.onBeforeCompile = mat.onBeforeCompile; m.customProgramCacheKey = mat.customProgramCacheKey; } this._ds.set(key, m); }
    return this._ds.get(key);
  }

  mergeForCollision(geometries) {
    let count = 0;
    for (const g of geometries) count += g.attributes.position.count;
    const pos = new Float32Array(count * 3);
    let o = 0;
    for (const g of geometries) { pos.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
    const merged = new THREE.BufferGeometry();
    merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return merged;
  }

  // Distant ground that fades into atmospheric haze so the site never floats in a void.
  addGround() {
    const [x0, y0, z0] = this.data.bounds;
    const synthGrass = this.synth.make('grass', { base: '#5f7a3c', alt: '#a39a5c' });
    const g = new THREE.CircleGeometry(900, 64);
    const uv = g.attributes.uv; const pos = g.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 2.4, pos.getY(i) / 2.4);
    const m = new THREE.MeshStandardMaterial({ map: synthGrass.map, normalMap: synthGrass.normalMap, roughnessMap: synthGrass.roughnessMap, color: '#9aa27f' });
    m.name = 'ground';
    const ground = new THREE.Mesh(g, m);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(this.center.x, z0 - .16, this.center.z);
    ground.receiveShadow = true;
    ground.userData.ground = true;
    this.root.add(ground);
    this.groundMesh = ground;
  }

  clearScene() {
    this.finishControls?.dispose();
    this.finishControls = null;
    this.clearProbes();
    this.setDebugView?.('none');
    this._disposeLakeCitySolidBatch?.();
    this.lift?.dispose(); this.lift = null;
    this.openings?.dispose(); this.openings = null;
    if (this.lakeCity) { this.lakeCity.dispose(); this.lakeCity = null; }
    if (this.bungalowLive) { this.bungalowLive.dispose(); this.bungalowLive = null; this.vehicle = null; }
    else { this.vehicle?.dispose(); this.vehicle = null; }
    this.heritageWindowsGroup = null;
    this.hud?.setInteraction(null);
    for (const m of this.meshes) m.geometry.dispose();
    this.meshes = [];
    this.vegetation?.dispose();
    this.vegetation = null;
    this.context?.userData.dispose?.();
    this.context = null;
    if (this.groundMesh) { this.groundMesh.geometry.dispose(); this.groundMesh.material.dispose(); this.groundMesh = null; }
    this.root.clear();
    this.walker?.dispose();
    this.walker = null;
    this.materials?.dispose();
    this._ds?.forEach((m) => m.dispose());
    this._ds = new Map();
    if (this._debugMatCache) {
      this._debugMatCache.forEach((m) => m.dispose?.());
      this._debugMatCache.clear();
    }
    this.synth?.clearCache?.();
    this.pitchFurniture = null;
    for (const l of this.lightPool) { this.scene.remove(l); if (l.target) this.scene.remove(l.target); }
    this.lightPool = [];
    this._fittings = null;
  }

  // ---------- lights ----------
  // Fixture lights are pooled: the nearest fittings to the visitor (or orbit target) are live. Recessed and
  // soffit downlights are downward spotlights, so they pool light on floors and walls and leave the ceiling
  // around them dark, as real downlights do; garden uplights point up; other fittings radiate all round.
  rebuildLightPool() {
    for (const l of this.lightPool) { this.scene.remove(l); if (l.target) this.scene.remove(l.target); }
    this.lightPool = [];
    if (!this.data) return;
    const lights = this.data.lights || [];
    const maxLights = this.lakeCity ? Math.min(4, this.q.lights) : this.q.lights;
    const n = Math.min(maxLights, lights.length);
    const directed = lights.filter((l) => DIRECTED.has(l.kind)).length;
    const spots = Math.min(directed, Math.round(n * .6)), points = Math.min(n - spots, lights.length - directed);
    for (let i = 0; i < spots + points; i++) {
      const l = i < spots ? new THREE.SpotLight('#ffd7a8', 0, 9, 1.0, .75, 2) : new THREE.PointLight('#ffd7a8', 0, 9, 2);
      l.castShadow = false;
      this.scene.add(l);
      if (l.target) this.scene.add(l.target);
      this.lightPool.push(l);
    }
    this.spotCount = spots;
    this.lightKey = '';
    this._fittings = null;
    if (this.lakeCity) this._prepareFittings(lights, spots);
  }

  // Lake City worlds: lights change fittings by fading (light-fade.js), ranked without per-frame garbage.
  _prepareFittings(lights, spots) {
    const list = lights.map((l) => ({ l, p: s2t(l.position), directed: DIRECTED.has(l.kind), up: l.kind === 'uplight', color: new THREE.Color(l.color || '#ffdfae'), d: 0 }));
    const write = (light, s) => {
      light.position.copy(s.p);
      light.color.copy(s.color);
      light.distance = s.l.power_w > 20 ? 11 : 7;
      if (light.isSpotLight) {
        light.angle = s.up ? .55 : 1.0;
        light.target.position.set(s.p.x, s.p.y + (s.up ? 3 : -3), s.p.z);
        light.target.updateMatrixWorld();
      }
      return (s.l.power_w || 10) * .9 * this._lampNow;
    };
    this._fittings = {
      list, near: [], spots: new LampSlots(this.lightPool.slice(0, spots), write), points: new LampSlots(this.lightPool.slice(spots), write),
      topSpot: new TopN(Math.max(1, spots)), topPoint: new TopN(Math.max(1, this.lightPool.length - spots)),
    };
    this._lampNow = this.lampLevel();
  }

  // The same choice as updateLights below. With `dt` (the frame loop) lamps cross-fade and a lit one is preferred a
  // little; without it (camera cuts, grades, captures, probes) the change is immediate.
  _updateFittings(force, origin, dt) {
    const F = this._fittings, eye = origin || this.camera.position, walk = this.mode === 'walk';
    const at = walk ? eye : this.controls.target;
    this._lampNow = this.lampLevel();
    const cut = dt === null;
    if (!origin && at.distanceToSquared(this.center) > 2304 && eye.distanceToSquared(this.center) > 2304) {
      if (cut) { F.spots.clear(); F.points.clear(); } else if (this.lightKey !== 'lc-far') { F.spots.want(F.near, 0); F.points.want(F.near, 0); }
      this.lightKey = 'lc-far';
      if (this._lightsAt) this._lightsAt.set(1e9, 1e9, 1e9);
    } else if (force || cut || !this._lightsAt || this._lightsAt.distanceToSquared(at) >= .0625) {
      const jump = cut || !this._lightsAt || (this.lightKey !== 'lc-far' && this._lightsAt.distanceToSquared(at) > 36);
      this.lightKey = 'lc-near';
      if (!origin) (this._lightsAt ||= new THREE.Vector3()).copy(at);
      const near = F.near;
      near.length = 0;
      for (const s of F.list) {
        s.d = s.p.distanceTo(at);
        if (walk && Math.abs(s.p.y - eye.y) > 2.6) s.d += 20; // prefer fittings on the visitor's own level
        if (!jump && (s.directed ? F.spots : F.points).holds(s)) s.d *= .85;
        near.push(s);
      }
      near.sort(NEAREST);
      if (walk && this.walker) {
        // Lights cast no shadows: a fitting the visitor (or the middle of the room) cannot see would leak through a wall.
        const room = this.probeRoom || this.roomAt(eye);
        const middle = room ? this.probePosition(room) : null;
        for (let i = 0; i < near.length && i < 24; i++) {
          if (!this.walker.sees(near[i].p, eye) && !(middle && this.walker.sees(near[i].p, middle))) near[i].d += 60;
        }
      }
      F.topSpot.reset(); F.topPoint.reset();
      for (const s of near) (s.directed ? F.topSpot : F.topPoint).offer(s, -s.d);
      F.spots.want(F.topSpot.items, F.topSpot.count, jump);
      F.points.want(F.topPoint.items, F.topPoint.count, jump);
    }
    if (!cut) { F.spots.step(dt); F.points.step(dt); }
  }

  // `origin` overrides the visitor's eye, e.g. to light a room probe capture from the room's own fittings.
  updateLights(force = false, origin = null, dt = null) {
    const lights = this.data?.lights || [];
    if (!this.lightPool.length || !lights.length) return;
    if (this._fittings) { this._updateFittings(force, origin, dt); return; }
    const eye = origin || this.camera.position;
    const level = this.lampLevel();
    const walk = this.mode === 'walk';
    // Re-rank fittings only once the viewpoint has moved 25 cm (the ranking sorts every fitting and ray-casts).
    const at = walk ? eye : this.controls.target;
    if (this.lakeCity && !origin && at.distanceToSquared(this.center) > 2304 && eye.distanceToSquared(this.center) > 2304) {
      if (this.lightKey !== 'lc-far') {
        for (const l of this.lightPool) l.intensity = 0;
        this.lightKey = 'lc-far';
      }
      return;
    }
    if (!force && !origin && this._lightsAt && this._lightsAt.distanceToSquared(at) < .0625) return;
    if (!origin) (this._lightsAt ||= new THREE.Vector3()).copy(at);
    const scored = lights.map((l, i) => {
      const p = s2t(l.position);
      let d = p.distanceTo(walk ? eye : this.controls.target);
      if (walk && Math.abs(p.y - eye.y) > 2.6) d += 20; // prefer fittings on the visitor's own level
      return { i, p, d, l };
    }).sort((a, b) => a.d - b.d);
    if (walk && this.walker) {
      // Lights do not cast shadows, so a fitting behind a wall would leak through it: when walking, only
      // fittings with a line of sight to the visitor or to the middle of the current room stay candidates.
      const room = this.probeRoom || this.roomAt(eye);
      const middle = room ? this.probePosition(room) : null;
      for (const s of scored.slice(0, 24)) {
        if (!this.walker.sees(s.p, eye) && !(middle && this.walker.sees(s.p, middle))) s.d += 60;
      }
      scored.sort((a, b) => a.d - b.d);
    }
    // Outside, the up-lights nearest the camera (washing a boundary wall or a tree) keep a few spot slots; the
    // rest go to the fittings nearest the point being looked at, as before.
    let spots = [];
    if (!walk && this.spotCount > 3) {
      spots = scored.filter((s) => s.l.kind === 'uplight').map((s) => ({ ...s, e: s.p.distanceTo(eye) }))
        .filter((s) => s.e < 16).sort((a, b) => a.e - b.e).slice(0, Math.min(3, this.spotCount >> 1));
    }
    const taken = new Set(spots.map((s) => s.i));
    spots = spots.concat(scored.filter((s) => DIRECTED.has(s.l.kind) && !taken.has(s.i)).slice(0, this.spotCount - spots.length));
    const points = scored.filter((s) => !DIRECTED.has(s.l.kind)).slice(0, this.lightPool.length - this.spotCount);
    const key = spots.map((s) => s.i).join(',') + '/' + points.map((s) => s.i).join(',') + '|' + level + (origin ? '|probe' : '');
    if (!force && key === this.lightKey) return;
    this.lightKey = key;
    const assign = (s, light) => {
      light.position.copy(s.p);
      light.color.set(s.l.color || '#ffdfae');
      light.intensity = (s.l.power_w || 10) * .9 * level;
      light.distance = s.l.power_w > 20 ? 11 : 7;
      if (light.isSpotLight) {
        const up = s.l.kind === 'uplight';
        light.angle = up ? .55 : 1.0;
        light.target.position.set(s.p.x, s.p.y + (up ? 3 : -3), s.p.z);
        light.target.updateMatrixWorld();
      }
    };
    spots.forEach((s, k) => assign(s, this.lightPool[k]));
    for (let k = spots.length; k < this.spotCount; k++) this.lightPool[k].intensity = 0;
    points.forEach((s, k) => assign(s, this.lightPool[this.spotCount + k]));
    for (let k = this.spotCount + points.length; k < this.lightPool.length; k++) this.lightPool[k].intensity = 0;
  }

  // ---------- grades ----------
  lampLevel() {
    const base = GRADES[this.gradeName].lamps;
    const profile = this.data?.presentation?.interior;
    if (!profile || !['walk', 'solid'].includes(this.mode) || !['day', 'overcast'].includes(this.gradeName)) return base;
    return Math.max(base, clamp(profile.dayLampLevel ?? base, 0, 1) * (this.indoor || 0));
  }

  setGrade(name) {
    this.gradeName = GRADES[name] ? name : ({ golden: 'golden', dusk: 'dusk' }[name] || 'day');
    this.clearProbes();
    this.metered = null;
    this.env.setGrade(this.gradeName, this.data?.presentation?.lighting?.[this.gradeName]);
    this.applyGrade();
    if (this.lakeCity) this.lakeCity._lastSkyRebuildHour = -9; // the sky is no longer the clock's: the next hour chosen must draw its own
    this.lakeCity?.updateLighting(this.gradeName);
    this.dirty = true;
  }

  // Camera-like adaptation: a visitor indoors sees a brighter, warmer-balanced exposure, as a phone camera would.
  isIndoors(p) {
    const scIn = this.lakeCity?.villas?.findInsideShowcase?.(p.x, -p.z, p.y);
    if (scIn && scIn.floorIdx < 2) return true;
    if (!this.footprint) return false;
    const x = p.x, y = -p.z, z = p.y;
    if (z > this.topZ) return z < this.topZ + 2.5 && this.rooms.some(r => r.floor === this.data.roof_level && r.kind === 'stair' && pointInPolygon(x, y, r.polygon));
    if (!pointInPolygon(x, y, this.footprint)) return false;
    const floor = clamp(Math.floor(z / this.H), 0, this.data.storeys - 1);
    const open = this.lakeCity?.krishna ? 'courtyard' : 'terrace';   // (the aangan of Nand Bhavan lies under the open sky)
    for (const r of this.rooms) if ((r.kind === 'terrace' || r.kind === open) && r.floor === floor && pointInPolygon(x, y, r.polygon)) return false;
    return true;
  }

  // Indoor metering target for a room, from its probe: exposure so the room's mean radiance (windows included)
  // sits at a bright interior key, and white-balance gains that neutralise most, not all, of its colour cast.
  meterRoom() {
    const g = GRADES[this.gradeName];
    const lit = this.gradeName === 'dusk' || this.gradeName === 'night';
    const stats = this.env.probe?.stats;
    const warmDefault = this.data?.presentation?.interior ? [1.06, 1.0, 0.92] : [1, 1, 1];
    if (!stats) return { exposure: g.exposure * (g.indoor ?? 1.5), balance: warmDefault };
    const key = lit ? .22 : .68;
    const exposure = clamp(Math.pow(key / stats.luminance, .85) * Math.pow(g.exposure, .15), g.exposure * .06, g.exposure * 4);
    const strength = lit ? .55 : .7, bias = lit ? .12 : .06;
    let gr = Math.pow(stats.g / stats.r, strength) * (1 + bias), gb = Math.pow(stats.g / stats.b, strength) * (1 - bias);
    gr = clamp(gr, .75, 1.4); gb = clamp(gb, .7, 1.4);
    const norm = .2126 * gr + .7152 + .0722 * gb;
    return { exposure, balance: [gr / norm, 1 / norm, gb / norm] };
  }

  baseWarmth() {
    const base = this.data?.presentation?.lighting?.[this.gradeName]?.warmth ?? (this.gradeName === 'golden' ? .45 : this.gradeName === 'dusk' ? .05 : this.gradeName === 'night' ? -.15 : .05);
    const extW = this.data?.presentation?.exterior?.warmth ?? base;
    const intW = this.data?.presentation?.interior?.warmth ?? extW;
    if (this.gradeName === 'day' || this.gradeName === 'overcast') {
      const inside = this.indoor || 0;
      return extW + (intW - extW) * inside;
    }
    return base;
  }

  adapt(dt) {
    const target = (this.mode === 'walk' || this.mode === 'solid') && this.isIndoors(this.camera.position) ? 1 : 0;
    const prev = this.indoor || 0;
    this.indoor = Math.abs(target - prev) < .002 ? target : prev + (target - prev) * (1 - Math.exp(-2.2 * dt));
    // Eye/camera adaptation between rooms.
    const meter = this.meterRoom();
    const fresh = !this.metered;
    const m = this.metered || (this.metered = { exposure: meter.exposure, balance: [...meter.balance] });
    const k = 1 - Math.exp(-2.5 * dt);
    const changed = fresh || Math.abs(meter.exposure - m.exposure) > 1e-3 || meter.balance.some((v, i) => Math.abs(v - m.balance[i]) > 1e-3);
    if (changed) {
      m.exposure += (meter.exposure - m.exposure) * k;
      m.balance = m.balance.map((v, i) => v + (meter.balance[i] - v) * k);
    }
    if (changed || Math.abs(this.indoor - prev) > 1e-4 || this._adaptDirty) { this._adaptDirty = false; this.applyGrade(true); }
  }

  applyGrade(adapting = false) {
    const g = (this.env?.grade && this.env.gradeName === this.gradeName)
      ? this.env.grade
      : { ...GRADES[this.gradeName], ...(this.data?.presentation?.lighting?.[this.gradeName] || {}) };
    const debugNeutral = this._debugView && ['albedo', 'albedo_fc', 'roughness', 'normals'].includes(this._debugView);
    const inside = this.indoor || 0;
    const m = this.metered || this.meterRoom();
    const profile = this.data?.presentation?.interior;
    const daylight = this.gradeName === 'day' || this.gradeName === 'overcast';
    const scale = (daylight ? profile?.daylightExposureScale : undefined) ?? profile?.exposureScale ?? 1;
    const expScale = 1 + (scale - 1) * inside;
    const exposure = debugNeutral ? 1.0 : (g.exposure + (m.exposure - g.exposure) * inside) * expScale;
    this.gradeEffect.set('exposure', exposure);
    // Bloom only what the exposed image renders near white, whatever the metered exposure.
    if (this.bloom) this.bloom.luminanceMaterial.threshold = debugNeutral ? 100 : (.95 / exposure);
    this.gradeEffect.set('warmth', debugNeutral ? 0 : this.baseWarmth());
    this.gradeEffect.uniforms.get('balance').value.set(...(debugNeutral ? [1, 1, 1] : m.balance.map((v) => 1 + (v - 1) * inside)));
    const extProfile = this.data?.presentation?.exterior;
    const baseContrast = debugNeutral ? 1.0 : (this.gradeName === 'overcast' ? 1.0 : (extProfile?.contrast ?? 1.03));
    const punch = debugNeutral ? 0.0 : (g.punch ?? extProfile?.punch ?? .3);
    this.gradeEffect.set('contrast', debugNeutral ? 1.0 : (baseContrast + ((profile?.contrast ?? baseContrast) - baseContrast) * inside));
    this.gradeEffect.set('saturation', debugNeutral ? 1.0 : (this.gradeName === 'overcast' ? .96 : 1.0));
    this.gradeEffect.set('punch', debugNeutral ? 0.0 : (punch + ((profile?.punch ?? punch) - punch) * inside));
    this.gradeEffect.set('vignette', debugNeutral ? 0.0 : (.22 + ((profile?.vignette ?? .22) - .22) * inside));
    this.gradeEffect.set('raw', debugNeutral ? 1.0 : 0.0);
    if (this.bloom) this.bloom.intensity = debugNeutral ? 0 : g.bloom;
    this.materials?.setLampLevel(this.lampLevel());
    // (while the eye adapts, the frame loop's own updateLights follows the lamp level)
    if (!adapting || !this._fittings) this.updateLights(true);
  }

  // ---------- room light probes ----------
  // The room (scene rooms metadata) containing a Three-space point, on the storey the point stands on.
  // Storey a standing height (feet, Three Y) belongs to; half-way up the stair still counts as the lower floor.
  levelOf(y) { return clamp(Math.floor((y + .6) / this.H), 0, this.data.roof_level ?? this.data.storeys - 1); }

  roomAt(p) {
    if (!this.rooms?.length) return null;
    const sx = p.x, sy = -p.z;
    const floor = this.levelOf(p.y);
    for (const r of this.rooms) if (r.floor === floor && pointInPolygon(sx, sy, r.polygon) && !(r.holes || []).some(h => pointInPolygon(sx, sy, h))) return r;
    return null;
  }

  probePosition(room) {
    // Area centroid of the room polygon at standing eye height; fall back to the visitor if it lies outside.
    const poly = room.polygon;
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length];
      const k = x0 * y1 - x1 * y0;
      a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k;
    }
    let x = cx / (3 * a), y = cy / (3 * a);
    if (!Number.isFinite(x) || !pointInPolygon(x, y, poly)) { x = this.camera.position.x; y = -this.camera.position.z; }
    return new THREE.Vector3(x, room.floor * this.H + 1.45, -y);
  }

  // Each room's light map is 6 MB, so a lake world keeps the six rooms seen last; maps of another time of day go first.
  _trimProbes(keep) {
    const drop = (k) => { this.probes.get(k).dispose(); this.probes.delete(k); };
    if (this.probes.size > keep) for (const k of [...this.probes.keys()]) if (this.probes.size > keep && !k.endsWith('|' + this.gradeName)) drop(k);
    while (this.probes.size > keep) drop(this.probes.keys().next().value);
  }

  // Indoors in walk or interior camera mode, light each room with its own captured probe (cached per room and grade).
  updateProbe() {
    let target = null;
    if ((this.mode === 'walk' || this.mode === 'solid') && (this.indoor || 0) >= .5 && !this.clay) {
      const pos = this.mode === 'walk' && this.walker ? this.walker.position : this.camera.position;
      const room = this.roomAt(pos) || this.probeRoom;
      if (room && room.kind !== 'terrace') {
        this.probeRoom = room;
        const key = room.id + '|' + this.gradeName;
        target = this.probes.get(key);
        if (target) { this.probes.delete(key); this.probes.set(key, target); }
        else {
          // Glowing lamp shades are already represented by their point lights; keep them out of the capture
          // so a pendant hanging near the probe point cannot dominate the room's light.
          // Light the capture with the fittings around the room's middle, not wherever the visitor came from.
          const lamps = this.lampLevel(), at = this.probePosition(room), F = this._fittings;
          const lit = F && [F.spots.save(), F.points.save()];
          this.materials.setLampLevel(lamps * .04, 0);
          this.updateLights(true, at);
          target = this.env.captureProbe(at);
          target.statsReady?.then(() => { this._adaptDirty = true; this.dirty = true; });
          this.materials.setLampLevel(lamps);
          if (lit) { F.spots.restore(lit[0]); F.points.restore(lit[1]); } else this.updateLights(true);
          this.probes.set(key, target);
          this._trimProbes(this._lcOptimized ? 6 : 16);
        }
      }
    } else if ((this.indoor || 0) < .5) this.probeRoom = null;
    if (target !== this.env.probe) { this.env.useProbe(target); this.dirty = true; }
  }

  clearProbes() {
    this.env.useProbe(null);
    for (const t of this.probes.values()) t.dispose();
    this.probes.clear();
    this.probeRoom = null;
  }

  // ---------- visibility / cutaway ----------
  finishActive(bucket) {
    return !bucket.finishGroup || this.finishChoices[bucket.finishGroup] === bucket.finishValue;
  }

  setFinishes(changes) {
    const groups = this.data?.finishOptions || [];
    const replacements = new Map();
    for (const [key, value] of Object.entries(changes)) {
      const group = groups.find(g => g.id === key);
      const option = group?.options.find(o => o.id === value);
      if (!option) return false;
      // Palettes share geometry and texture coordinates. Use the original bucket key
      // on each selection so switching back never depends on the previous colour.
      for (const [src, dest] of Object.entries(option.materialMap || {})) {
        if (!this.data.materials[dest]) return false;
        replacements.set(src, value === group.default ? src : dest);
      }
    }
    if (replacements.size) {
      for (const mesh of this.meshes) {
        const b = mesh.userData.bucket;
        const name = replacements.get(b.material);
        if (!name) continue;
        const clipped = b.cls === 'clip', mat = this.materials.get(name, clipped);
        const next = b.doubleSided && mat.side !== THREE.DoubleSide ? this.doubleSided(mat, name, clipped) : mat;
        mesh.userData.baseMaterial = next;
        if (!this.clay) mesh.material = next;
      }
      // Keep Lake City's solid merged batch synchronized in-place (zero extra draws, zero shader compiles!).
      if (this._lcSolidGroup) {
        this._lcSolidGroup.traverse((o) => {
          if (!o.isMesh) return;
          const spans = o.userData?.themeSpans;
          if (spans?.length && o.geometry?.attributes?.color) {
            const colAttr = o.geometry.attributes.color;
            const arr = colAttr.array;
            const stride = colAttr.itemSize;
            const isU8 = Boolean(colAttr.normalized && arr instanceof Uint8Array);
            let touched = false;
            for (const sp of spans) {
              const dest = replacements.get(sp.bMat);
              if (!dest) continue;
              const c = this.materials.get(dest, false).color;
              const end = Math.min(colAttr.count, sp.start + sp.count);
              if (isU8) {
                const r = Math.round(Math.min(1, Math.max(0, c.r)) * 255);
                const g = Math.round(Math.min(1, Math.max(0, c.g)) * 255);
                const b = Math.round(Math.min(1, Math.max(0, c.b)) * 255);
                for (let i = sp.start; i < end; i++) {
                  const p = i * stride;
                  arr[p] = r; arr[p + 1] = g; arr[p + 2] = b;
                }
              } else {
                for (let i = sp.start; i < end; i++) {
                  const p = i * stride;
                  arr[p] = c.r; arr[p + 1] = c.g; arr[p + 2] = c.b;
                }
              }
              touched = true;
            }
            if (touched) colAttr.needsUpdate = true;
          } else if (o.userData?.themeMat && replacements.has(o.userData.themeMat)) {
            const dest = replacements.get(o.userData.themeMat);
            const mat = o.userData.baseMaterial || o.material;
            if (mat?.color) mat.color.copy(this.materials.get(dest, false).color);
          }
        });
      }
    }
    Object.assign(this.finishChoices, changes);
    this.lakeCity?.applyInteriorTheme?.(this.finishChoices);
    this.bungalowLive?.windowThemes?.syncLiveMaterials();
    this.applyVisibility();
    this.clearProbes();
    this.renderer.shadowMap.needsUpdate = true;
    this.finishControls?.sync();
    return true;
  }

  applyVisibility() {
    if (!this.data) return;
    const existingOnly = this.siteMode === 'existing';
    const cut = this.mode === 'dollhouse' || this.mode === 'plan';
    const H = this.H;
    const f = this.floor;
    const overlooksBelow = this.mode === 'dollhouse' && (this.data.rooms || []).some(r => r.floor === f && r.kind === 'void');
    this.materials.clipPlane.constant = cut ? f * H + 1.22 : 1e6;
    const useSolidBatch = Boolean(this._lcSolidGroup && !cut && !existingOnly);
    if (this._lcSolidGroup) this._lcSolidGroup.visible = useSolidBatch;
    for (const mesh of this.meshes) {
      if (useSolidBatch) {
        mesh.visible = Boolean(this._lcActiveOpenMeshes?.has(mesh));
        continue;
      }
      const b = mesh.userData.bucket;
      let visible = !existingOnly;
      if (visible && cut) {
        if (b.floor > f) visible = false;
        else if (b.cls === 'overhead' || b.cls === 'opening') visible = false;
        else if (b.floor >= 0 && b.floor < f && !overlooksBelow && !(b.cls === 'clip' && b.roles.includes('wall')) && b.cls !== 'floor') visible = false;
      }
      if (!existingOnly && cut && f === this.data.roof_level && b.floor === f - 1 && b.roles.includes('roof')) visible = true;
      mesh.visible = visible && this.finishActive(b) && (!mesh.userData.vehicle || this.carVisible);
    }
    this.vegetation?.setCutaway(cut, f, H);
    if (this.vegetation?.group) this.vegetation.group.visible = !existingOnly && !this.clay;
    if (this.context?.userData?.existingPlotGroup) {
      this.context.userData.existingPlotGroup.visible = existingOnly;
    }
    if (this.groundMesh) this.groundMesh.visible = !this.lakeCity?.group?.visible;
    this.bungalowLive?.windowThemes?.applyVisibility(cut, f);
    this.dirty = true;
  }

  setSiteMode(mode = 'proposed') {
    this.siteMode = mode === 'existing' ? 'existing' : 'proposed';
    this.applyVisibility();
    this.onStatus(this.siteMode === 'existing' ? 'Existing site condition · reference comparison mode' : 'Proposed Tirumala home · colony context active');
  }

  setNamedCamera(name) {
    const cam = this.data?.cameras?.[name];
    if (!cam) return false;
    if (cam.finishChoices) this.setFinishes(cam.finishChoices);
    if (cam.hideCar && this.carVisible) this.setCarVisible(false);
    if (cam.openGates) {
      for (const item of this.openings?.items || []) {
        if (cam.openGates.includes(item.id)) item.goal = 1;
      }
    }
    if (this.mode === 'walk' && !cam.walker) {
      // An orbit camera has no safe foot position; do not let the next physics frame
      // silently snap its view back to the previous walking position.
      this.setMode('solid');
      this.onModeChange?.('solid');
    }
    if (cam.enter_walk) {
      this.floor = cam.floor || 0;
      this.onFloorChange?.(this.floor);
      if (this.mode !== 'walk') {
        this.setMode('walk');
        this.onModeChange?.('walk');
      }
    }
    this.zoomAnim = null;
    this.fitHeld = null;
    this.sideView = false;
    this.showContext(true);
    this.camera.fov = cam.fov || 52;
    this.camera.updateProjectionMatrix();
    if (this.mode === 'walk' && this.walker && cam.walker) {
      // Named cameras store an eye point; walking physics stores the feet.
      const feet = s2t(cam.walker.position);
      const eyeHeight = (cam.eye_height_above_ffl_m || this.walker.s.eye) % this.H;
      feet.y -= eyeHeight;
      this.walker.teleport(feet, cam.walker.yaw_rad, cam.walker.pitch_rad || 0);
      if (cam.enter_walk) { this.floor=cam.floor || 0; this.onFloorChange?.(this.floor); }
      this.camera.position.copy(this.walker.eyePosition(new THREE.Vector3()));
      this.camera.rotation.set(this.walker.pitch, this.walker.yaw, 0);
      this.hudUpdate();
      if (!this.lift?.updateTarget()) this.openings?.updateTarget();
      if (cam.enter_walk) {
        this.lock();
        // A room jump should settle exposure at the destination, rather than
        // spending its first frames with the previous exterior's metering.
        this.indoor = this.isIndoors(this.camera.position) ? 1 : 0;
        this.metered = null;
        this.updateProbe();
        this.adapt(2);
      }
    } else {
      const eye = s2t(cam.position);
      const tgt = s2t(cam.target);
      this.controls.target.copy(tgt);
      this.camera.position.copy(eye);
      this.camera.up.set(0, 1, 0);
      this.camera.lookAt(tgt);
      this.controls.update();
      this.indoor = this.isIndoors(this.camera.position) ? 1 : 0;
      this.metered = null;
      this.updateProbe();
      this.adapt(2);
    }
    this.dirty = true;
    return true;
  }

  setClay(on = true) {
    if (this._lcOptimized) {
      this.setDebugView(on ? 'clay' : 'none');
      return;
    }
    this.clay = Boolean(on);
    this.clearProbes();
    for (const mesh of this.meshes) {
      const b = mesh.userData.bucket;
      mesh.material = this.clay ? (b.transparent ? mesh.userData.baseMaterial : b.cls === 'clip' ? this.materials.clayClip : this.materials.clay) : mesh.userData.baseMaterial;
    }
    if (this.vegetation) this.vegetation.group.visible = !this.clay;
    this.dirty = true;
    this.onStatus(this.clay ? 'Neutral clay · planting hidden' : 'Geometry screened · regulatory and structural approval remain open.');
  }

  _makeDebugMaterial(src, mode) {
    if (!src || src.isShaderMaterial || src.isPointsMaterial || src.isLineBasicMaterial) return src;
    this._debugMatCache ||= new Map();
    const key = `${mode}|${src.uuid}`;
    if (this._debugMatCache.has(key)) return this._debugMatCache.get(key);
    let m;
    if (mode === 'clay') {
      m = new THREE.MeshStandardMaterial({
        color: '#d8d4cb', roughness: 0.90, metalness: 0.0,
        alphaTest: src.alphaTest || 0, map: src.alphaTest > 0 ? src.map : null,
        side: src.side ?? THREE.FrontSide,
      });
      if (src.alphaTest > 0 && src.map) {
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D( map, vMapUv );
  diffuseColor.a *= sampledDiffuseColor.a;
#endif`);
        };
        m.customProgramCacheKey = () => 'ff-dbg-clay-alpha';
      }
    } else if (mode === 'normals') {
      m = new THREE.MeshNormalMaterial({
        side: src.side ?? THREE.FrontSide,
        normalMap: src.normalMap || null,
        normalScale: src.normalScale ? src.normalScale.clone() : new THREE.Vector2(1, 1),
        fog: false,
      });
    } else if (mode === 'roughness') {
      const rVal = src.roughness ?? 0.8;
      m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(rVal, rVal, rVal),
        map: src.roughnessMap || null,
        side: src.side ?? THREE.FrontSide,
        fog: false,
      });
      if (src.roughnessMap) {
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#ifdef USE_MAP
  float _rv = texture2D( map, vMapUv ).g * diffuseColor.r;
  diffuseColor.rgb = vec3(_rv);
#endif`);
        };
        m.customProgramCacheKey = () => 'ff-dbg-rough';
      }
    } else if (mode === 'albedo' || mode === 'albedo_fc') {
      const isEm = (src.emissiveIntensity || 0) > 0.08 && src.emissive && (src.emissive.r + src.emissive.g + src.emissive.b) > 0.05;
      const isMetal = (src.metalness ?? 0) >= 0.65;
      m = new THREE.MeshBasicMaterial({
        color: src.color ? src.color.clone() : new THREE.Color('#ffffff'),
        vertexColors: Boolean(src.vertexColors),
        map: src.map || null,
        alphaTest: src.alphaTest || 0,
        side: src.side ?? THREE.FrontSide,
        fog: false,
      });
      if (mode === 'albedo_fc') {
        m.onBeforeCompile = (sh) => {
          sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{
  float _y = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  vec3 _fc = ${isEm ? 'vec3(0.95, 0.02, 0.90)' : isMetal ? 'vec3(0.01, 0.78, 0.95)'
    : '(_y < 0.03 ? vec3(0.0, 0.02, 1.0) : _y > 0.85 ? vec3(1.0, 0.01, 0.0) : vec3(0.02, 0.14 + 0.55 * _y, 0.03))'};
  outgoingLight = _fc;
}
#include <opaque_fragment>`);
        };
        m.customProgramCacheKey = () => `ff-dbg-fc-${isEm ? 1 : 0}-${isMetal ? 1 : 0}`;
      }
    } else {
      m = src;
    }
    // Lake City adapts its debug materials (per-vertex roughness/metalness of merged draws, packed normal maps).
    if (m !== src && this.lakeCity?.decorateDebugMaterial) m = this.lakeCity.decorateDebugMaterial(m, src, mode) || m;
    this._debugMatCache.set(key, m);
    return m;
  }

  _applyDebugToGroup(root, mode) {
    if (!root) return;
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      if (o.userData?.transparent || o.material.transparent) return;
      if (o.name === 'vlc-mountain-amphitheatre' && (mode === 'albedo' || mode === 'albedo_fc')) {
        if (o.userData.__dbgOrigMat !== undefined) {
          o.material = o.userData.__dbgOrigMat;
        }
        return;
      }
      if (o.userData.__dbgOrigMat === undefined) o.userData.__dbgOrigMat = o.material;
      const orig = o.userData.__dbgOrigMat;
      if (mode === 'none') {
        o.material = orig;
        delete o.userData.__dbgOrigMat;
      } else {
        o.material = mode === 'cascades' ? orig : this._makeDebugMaterial(orig, mode);
      }
    });
  }

  get debugView() {
    return this._debugView || 'none';
  }

  // Toggleable lookdev diagnostic view: 'none' | 'clay' | 'albedo' | 'albedo_fc' | 'roughness' | 'normals' | 'cascades'
  setDebugView(mode = 'none') {
    const valid = new Set(['none', 'clay', 'albedo', 'albedo_fc', 'roughness', 'normals', 'cascades']);
    const next = valid.has(mode) ? mode : 'none';
    this._debugView = next;
    this.clay = next === 'clay';
    this.clearProbes();
    this._applyDebugToGroup(this.root, next);
    if (this.lakeCity?.csm) this.lakeCity.csm.setDebug(next === 'cascades');
    if (this.aoPass) this.aoPass.enabled = (next === 'none' || next === 'clay' || next === 'cascades');
    if (next === 'none' && this._debugMatCache) {
      for (const m of this._debugMatCache.values()) m.dispose?.();
      this._debugMatCache.clear();
    }
    if (this.data) this.applyGrade();
    this.lakeCity?.syncDebugUI?.(next);
    this.dirty = true;
    const labels = {
      none: 'Lit PBR · AgX filmic grade',
      clay: 'Lookdev · Neutral matte clay',
      albedo: 'Lookdev · Unlit linear albedo',
      albedo_fc: 'Lookdev · Dielectric albedo [0.03..0.85] (blue=low, green=ok, red=high)',
      roughness: 'Lookdev · Roughness map (black=mirror, white=matte)',
      normals: 'Lookdev · Surface normals',
      cascades: 'Lookdev · Shadow cascades (green=C0 24m, yellow=C1 86m, blue=C2 280m)',
    };
    this.onStatus(labels[next]);
    return next;
  }

  // ---------- cameras ----------
  orbitTo(targetScene, theta, phi, distance) {
    // Placing the camera outright ends any glide still under way (its destination belongs to the previous view).
    this.zoomAnim = null;
    const t = s2t(targetScene);
    // Views are composed for landscape frames; step back on a portrait (phone) canvas so the house still fits.
    const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    if (aspect > 0) distance *= clamp(1.35 / aspect, 1, 1.8);
    const eye = new THREE.Vector3(
      t.x + distance * Math.cos(phi) * Math.cos(theta),
      t.y + distance * Math.sin(phi),
      t.z - distance * Math.cos(phi) * Math.sin(theta),
    );
    this.controls.target.copy(t);
    this.camera.position.copy(eye);
    this.camera.up.set(0, 1, 0);
    this.controls.update();
    this.dirty = true;
  }

  reset() {
    if (!this.data) return;
    this.sideView = false;
    this.showContext(this.contextWanted());
    if (this.mode === 'walk') { this.spawn('arrival'); return; }
    if (this.lakeCity && this.mode === 'solid' && !this.focus) {
      const firstOpen = !this.lakeCity._heroInitDone;
      this.lakeCity._heroInitDone = true;
      this.lakeCity.applyDefaultHero({ applyGrade: firstOpen });
      return;
    }
    const key = this.mode === 'dollhouse' || this.mode === 'plan' ? 'dollhouse' : 'hero';
    const c = this.data.cameras[key];
    const d = [c.position[0] - c.target[0], c.position[1] - c.target[1], c.position[2] - c.target[2]];
    const dist = Math.hypot(...d);
    // The hero is photographed from the sunlit side (see heroDirection); the plan looks straight down.
    let { theta, phi } = key === 'hero' ? this.heroDirection() : { theta: Math.atan2(d[1], d[0]), phi: Math.asin(d[2] / dist) };
    if (this.mode === 'plan') { phi = 1.52; theta = this.overheadTheta(); }
    // The dollhouse looks down a diagonal turned so the home's long side runs across the screen.
    else if (key === 'dollhouse') theta = this.acrossTheta(theta);
    this.camera.fov = this.mode === 'plan' ? 30 : c.fov || 43;
    this.camera.updateProjectionMatrix();
    this.controls.enabled = true;
    this.orbitTo(c.target, theta, phi, dist);
    // The stored camera sets the direction; the distance is fitted so the home itself, not the street, fills the view.
    this.fitHouse({ fill: this.focus ? FOCUS_FILL : key === 'hero' ? HERO_FILL : .9, animate: false });
  }

  setMode(mode) {
    if (!['solid', 'dollhouse', 'plan', 'walk', 'tour'].includes(mode)) return;
    const prev = this.mode;
    this._tour = mode === 'tour';
    this.mode = mode === 'tour' ? 'solid' : mode;
    if (prev === 'walk' && this.mode !== 'walk') this.leaveWalk();
    this.applyVisibility();
    if (this.mode === 'walk') { this.fitHeld = null; this.showContext(true); this.enterWalk(); }
    else {
      this.reset();
      this.onStatus({ solid: 'Exterior · physically based daylight', dollhouse: 'Dollhouse · roof lifted on the selected floor', plan: 'Plan · the selected floor from above' }[this.mode]);
    }
    this.applyGrade();
  }

  // The neighbourhood stands aside for the side elevations, whose cameras would otherwise look out from
  // inside the neighbours' houses, and in Focus, which shows the home alone.
  showContext(on) {
    if (this.lakeCity) {
      this.lakeCity.setVisible(on);
      return;
    }
    if (this.bungalowLive?.colony) {
      if (this.context && this.context.visible) this.context.visible = false;
      if (this.bungalowLive.colony.group.visible !== on) { this.bungalowLive.colony.group.visible = on; this.dirty = true; }
      if (this.bungalowLive.livingGarden?.group) {
        const lgOn = this.mode === 'walk' || this.mode === 'solid';
        if (this.bungalowLive.livingGarden.group.visible !== lgOn) this.bungalowLive.livingGarden.group.visible = lgOn;
      }
      return;
    }
    if (this.context && this.context.visible !== on) { this.context.visible = on; this.dirty = true; }
  }

  contextWanted() {
    if (this.lakeCity && ['dollhouse', 'plan'].includes(this.mode)) return false;
    if (this.data?.context?.style === 'tirumala-colony' && ['dollhouse','plan'].includes(this.mode)) return false;
    return this.mode === 'walk' || (!this.focus && !this.sideView);
  }

  // Focus: the home on its own (street and neighbours set aside), framed to fill the whole view from the current
  // direction; every view, mode and reset keeps that framing until Focus is switched off.
  setFocus(on = true) {
    if (!this.data) return;
    this.focus = Boolean(on);
    if (this.focus && this.mode === 'walk') { this.setMode('solid'); this.onModeChange?.('solid'); }
    this.showContext(this.contextWanted());
    if (this.focus && this.mode !== 'walk') { this._tour = false; this.controls.autoRotate = false; this.fitHouse({ fill: FOCUS_FILL }); }
    this.onStatus(this.focus ? 'Focus · the home alone, filling the view · drag to orbit, scroll or double-click to look closer' : 'Focus off · street and neighbours back in view');
  }

  get tour() { return this._tour; }
  set tour(on) { this._tour = Boolean(on); this.controls.autoRotate = this._tour; this.controls.autoRotateSpeed = .55; this.dirty = true; }

  setFloor(f) {
    if (!this.data) return;
    if (this.mode === 'walk') { this.onStatus(this.lift ? 'Use the staircase or residential lift (F / G·1·2) to change floor while walking.' : 'Use the staircase to change floor while walking.'); this.onFloorChange?.(this.floor); return; }
    this.floor = clamp(Number(f) || 0, 0, this.data.roof_level ?? this.data.storeys - 1);
    this.applyVisibility();
  }

  setView(name = 'hero') {
    if (!this.data) return;
    if (this.mode === 'walk') this.leaveWalk();
    this._tour = false; this.controls.autoRotate = false;
    this.mode = 'solid';
    this.applyVisibility();
    if (name === 'hero') { this.reset(); this.onStatus('Hero view · physically based daylight'); return; }
    if (name === 'aerial' && this.lakeCity && !this.focus) {
      this.lakeCity.applyPreset('twin_lakes_interlaken_aerial', { applyMood: false });
      return;
    }
    this.sideView = name === 'left' || name === 'right';
    this.showContext(this.contextWanted());
    const fp = this.data.footprint, xs = fp.map((p) => p[0]), ys = fp.map((p) => p[1]);
    const W = Math.max(...xs) - Math.min(...xs), D = Math.max(...ys) - Math.min(...ys), H = this.H;
    // Aim at the middle of the elevation's height, so single-storey homes are framed as well as G+1.
    const top = H * this.data.storeys;
    const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, Math.min(top * .55 + .1, 4.2)];
    const side = W / 2 + Math.max(D * .8, (top + .9) * 1.8);
    const bal = this.balcony();
    const hero = this.heroDirection();
    // The elevations, the aerial and the top view are fitted to the home; the close-ups keep their set distance.
    const views = {
      front: { target: [mid[0], -.2, mid[2]], theta: -Math.PI / 2, phi: .2, distance: Math.max(W, D) * 1.05, fit: .88 },
      // Side elevations: far enough back to hold the whole flank and its full height in frame.
      left: { target: [mid[0], D * .42, top * .45], theta: Math.PI, phi: .15, distance: side, fit: .88 },
      right: { target: [mid[0], D * .42, top * .45], theta: 0, phi: .15, distance: side, fit: .88 },
      // High three-quarter view over the roof, its terraces and the garden.
      aerial: { target: [mid[0], mid[1], top * .4], theta: hero.theta, phi: .66, distance: 30, fit: .9 },
      // Straight down onto the roof, terraces and garden, the long side of the plot across the screen.
      // (a long lens, so the roof does not loom over the garden as it would through a wide one).
      top: { target: [mid[0], mid[1], top * .5], theta: this.overheadTheta(), phi: 1.52, distance: 30, fit: .95, site: true, fov: 24 },
      entrance: { target: [this.data.entry[0], -.65, 1.65], theta: -Math.PI / 2, phi: .12, distance: 7.2 },
      balcony: bal && { target: [bal.x, bal.y - .2, bal.z + 1.25], theta: -Math.PI / 2, phi: .3, distance: 6.8 },
    };
    const v = views[name] || views.front;
    this.camera.fov = v.fov || 43; this.camera.updateProjectionMatrix();
    this.orbitTo(v.target, v.theta, v.phi, v.distance);
    this.fitHeld = null;
    if (v.fit) this.fitHouse({ fill: this.focus ? FOCUS_FILL : v.fit, site: v.site, animate: false });
    this.onStatus(`${name === 'top' ? 'Top' : name[0].toUpperCase() + name.slice(1)} view · physically based daylight`);
  }

  // Direction of the hero photograph: the street-side three-quarter view, mirrored toward the sun.
  heroDirection() {
    const c = this.data.cameras.hero;
    const d = [c.position[0] - c.target[0], c.position[1] - c.target[1], c.position[2] - c.target[2]];
    const sun = this.data.solar?.vector_local;
    if (sun && Math.abs(sun[0]) > .2 && Math.sign(sun[0]) !== Math.sign(d[0])) d[0] = -d[0];
    return { theta: Math.atan2(d[1], d[0]), phi: Math.asin(d[2] / Math.hypot(...d)) };
  }

  // Azimuth for looking straight down: the plot's long side runs along the canvas's long side, with the street at
  // the bottom (or on the left when a deep plot is shown across a landscape screen), so the plan uses the width.
  overheadTheta() {
    const [x0, y0, , x1, y1] = this.data.bounds;
    const landscape = this.canvas.clientWidth >= this.canvas.clientHeight;
    return (y1 - y0 > x1 - x0) === landscape ? 0 : -Math.PI / 2;
  }

  // A three-quarter azimuth on the same side as `theta` (street side, left or right) that turns the plot's long
  // side 30 degrees off the screen's long side instead of 60, so the home spreads across the width.
  acrossTheta(theta) {
    const [x0, y0, , x1, y1] = this.data.bounds;
    const landscape = this.canvas.clientWidth >= this.canvas.clientHeight;
    const off = (y1 - y0 > x1 - x0) === landscape ? Math.PI / 3 : Math.PI / 6;
    return Math.cos(theta) >= 0 ? -Math.PI / 2 + off : -Math.PI / 2 - off;
  }

  // World box of the home as drawn: every storey on show with its porch, terraces and roof (not the garden, walls,
  // street or planting), or the whole plot with `site`. A dollhouse cut is framed at the height of its cut.
  houseBox({ site = false } = {}) {
    const box = new THREE.Box3(), b = new THREE.Box3();
    for (const m of this.meshes) {
      const k = m.userData.bucket;
      if ((!m.visible && !this._lcSolidGroup?.visible) || k.floor < 0) continue;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(b.copy(m.geometry.boundingBox));
    }
    if (!box.isEmpty()) {
      if (site) { const [x0, y0, z0, x1, y1] = this.data.bounds; box.union(b.set(s2t([x0, y1, z0]), s2t([x1, y0, z0]))); }
      if (this.mode === 'dollhouse' || this.mode === 'plan') box.max.y = Math.min(box.max.y, this.floor * this.H + 1.3);
      return box;
    }
    return null;
  }

  // Frame the home: keep the camera's viewing direction and move the camera (along and across its line of sight)
  // to the closest spot from which the whole box fills `fill` of the frame, clear of the toolbars laid over the
  // canvas (`frameInsets`, CSS pixels). The exact solve lives in framing.js.
  fitHouse({ fill = .9, site = false, animate = true, hold = true } = {}) {
    if (!this.data || this.mode === 'walk') return false;
    const box = this.houseBox({ site });
    if (!box) return false;
    const cam = this.camera, w = Math.max(1, this.canvas.clientWidth), h = Math.max(1, this.canvas.clientHeight);
    if (Math.abs(cam.aspect - w / h) > 1e-3) { cam.aspect = w / h; cam.updateProjectionMatrix(); this.resized = true; }
    const from = this.zoomAnim ? { target: this.zoomAnim.toTarget, pos: this.zoomAnim.toPos } : { target: this.controls.target, pos: cam.position };
    const i = this.frameInsets || {}, px = (v, n) => 2 * clamp(v || 0, 0, n * .3) / n;
    const fit = frameBox(box.min.toArray(), box.max.toArray(), from.target.clone().sub(from.pos).toArray(), {
      fov: cam.fov, aspect: w / h, fill, up: cam.up.toArray(), minReach: this.controls.minDistance,
      window: [-1 + px(i.left, w), 1 - px(i.right, w), -1 + px(i.bottom, h), 1 - px(i.top, h)],
    });
    const pos = new THREE.Vector3(...fit.position), target = new THREE.Vector3(...fit.target);
    if (animate) {
      this.zoomAnim = { t0: performance.now(), fromTarget: this.controls.target.clone(), toTarget: target, fromPos: cam.position.clone(), toPos: pos };
    } else {
      this.zoomAnim = null;
      this.controls.target.copy(target);
      cam.position.copy(pos);
      cam.lookAt(target);
      this.controls.update();
    }
    this.fitHeld = hold ? { fill, site } : null;
    this.dirty = true;
    return true;
  }


  // The street-facing balcony (deck centre, front edge and deck level), or null on homes without one.
  balcony() {
    const slabs = (this.data?.nodes || []).filter((n) => n.role === 'balcony');
    if (!slabs.length) return null;
    const x = slabs.reduce((a, n) => a + n.position[0], 0) / slabs.length;
    const y = Math.min(...slabs.map((n) => n.position[1] - Math.abs(n.scale[1]) / 2));
    const z = Math.max(...slabs.map((n) => n.position[2] + Math.abs(n.scale[2]) / 2));
    return { x, y, z };
  }

  // ---------- walking ----------
  enterWalk() {
    this.controls.enabled = false;
    this.controls.autoRotate = false;
    this._tour = false;
    this.camera.fov = this.walkFov || 62;
    this.camera.updateProjectionMatrix();
    if (this.floor === this.data.roof_level) { this.floor = 0; this.onFloorChange?.(0); }
    const scSpawn = this.lakeCity?.getNearbyShowcaseWalkSpawn?.(this.camera?.position, this.controls?.target);
    if (scSpawn && this.walker) {
      this.walker.teleport(scSpawn.pos, scSpawn.yaw, 0);
      const eye = this.walker.eyePosition(new THREE.Vector3());
      this.camera.position.copy(eye);
      this.camera.rotation.set(0, this.walker.yaw, 0);
      this.onStatus(`Walk in · ${scSpawn.title} · Walk freely through rooms & up the stairs to the terrace`);
    } else {
      this.spawn(this.floor > 0 ? 'floor' : 'arrival');
      this.onStatus('Walk · drag the view to look · cursor stays free · ↑/↓ forward/back · ←/→ turn · A/D sideways · Shift run · Space jump · C crouch · F open/close · Esc to pause');
    }
    this.hud.show(true);
    this.lift?.setWalkVisible(true);
    this.hud.el.querySelector('.ff-tip').textContent = this.lift
      ? 'Walk up the stairs or ride the lift (F doors · G / 1 / 2 floors)'
      : this.data.storeys > 1 || this.data.roof_level != null
      ? 'Walk up the stairs to change floor' : 'F opens doors · drag to look around';
    this.hudUpdate();
    this.canvas.focus?.();
  }

  leaveWalk() {
    this.lakeCity?.onLeaveWalk();
    this.bungalowLive?.onLeaveWalk();
    this.indoor = 0; this._adaptDirty = true;
    this.env.useProbe(null);
    this.probeRoom = null;
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    this.keys.clear();
    this.lift?.setWalkVisible(false);
    this.hud.show(false);
    this.controls.enabled = true;
  }

  spawn(which = 'arrival') {
    if (!this.walker) return;
    const w = this.data.walk || {};
    let spot = null;
    if (which === 'floor') spot = (w.floors || []).find((s) => s.floor === this.floor);
    if (!spot && which === 'arrival') spot = w.arrival;
    if (!spot) {
      const [x0, y0] = this.data.bounds;
      const ex = this.data.entry[0];
      spot = which === 'floor'
        ? { position: [this.data.cameras.interior.position[0], this.data.cameras.interior.position[1] + 1, this.floor * this.H], yaw_deg: 0 }
        : { position: [ex, y0 + 1.1, -.45], yaw_deg: 0 };
    }
    const p = s2t(spot.position);
    p.y += .5;
    const yaw = THREE.MathUtils.degToRad(spot.yaw_deg || 0);
    this.walker.teleport(p, yaw, 0);
    this.floor = this.levelOf(this.walker.position.y);
    this.dirty = true;
  }

  lock() {
    if (this.mode !== 'walk') return;
    // Walking keeps the system cursor free. Drag on the canvas to look around.
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    this.canvas.focus?.();
    this.hud.setLocked(true);
  }

  bindInput() {
    const c = this.canvas;
    const on = (target, name, fn, opt) => { target.addEventListener(name, fn, opt); this.listeners.push(() => target.removeEventListener(name, fn, opt)); };
    let drag = null;
    on(c, 'pointerdown', (e) => {
      if (this.mode !== 'walk') return;
      c.focus?.();
      this.lock();
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== 'mouse' };
      if (drag.touch) {
        const rect = c.getBoundingClientRect();
        if (e.clientX - rect.left < rect.width * .38 && e.clientY - rect.top > rect.height * .45) drag.stick = { x: e.clientX, y: e.clientY };
      }
      try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    on(c, 'pointermove', (e) => {
      if (this.mode !== 'walk' || !this.walker) return;
      if (this.bungalowLive?.driving || this.bungalowLive?.cricketMode || this.lakeCity?.isInteractiveActive?.()) return;
      if (document.pointerLockElement === c) {
        this.walker.yaw -= e.movementX * .0022;
        this.walker.pitch = clamp(this.walker.pitch - e.movementY * .0022, -1.45, 1.45);
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      if (drag.stick) {
        const dx = (e.clientX - drag.stick.x) / 60, dy = (e.clientY - drag.stick.y) / 60;
        this.touchMove = { forward: clamp(-dy, -1, 1), strafe: clamp(dx, -1, 1) };
        return;
      }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      this.walker.yaw -= dx * .0042;
      this.walker.pitch = clamp(this.walker.pitch - dy * .0036, -1.45, 1.45);
    });
    const end = (e) => { if (drag && drag.id === e.pointerId) { if (drag.stick) this.touchMove = null; drag = null; } };
    on(c, 'pointerup', end);
    on(c, 'pointercancel', end);
    on(c, 'dblclick', (e) => { if (this.zoomToPoint(e.clientX, e.clientY)) e.preventDefault(); });
    on(c, 'wheel', (e) => {
      this.zoomAnim = null;
      if (this.mode !== 'walk') return;
      e.preventDefault();
      this.walkFov = clamp((this.walkFov || 62) + e.deltaY * .02, 38, 85);
      this.camera.fov = this.walkFov; this.camera.updateProjectionMatrix();
    }, { passive: false });
    const editable = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
    on(window, 'keydown', (e) => {
      if (this.mode !== 'walk' || editable(e.target)) return;
      const lcActive = Boolean(this.lakeCity?.isInteractiveActive?.());
      const blActive = Boolean(this.bungalowLive?.driving || this.bungalowLive?.avatarMode || this.bungalowLive?.cricketMode);
      const focused = document.activeElement === c || document.pointerLockElement === c || lcActive || blActive;
      if (!focused) return;
      if (e.code === 'Escape') {
        this.keys.clear(); this.touchMove = null; drag = null;
        if (lcActive) { e.preventDefault(); this.lakeCity.exitToOrbit(); return; }
        c.blur(); this.hud.setLocked(false); return;
      }
      if (!e.repeat && this.lift?.handleKey(e.code)) { e.preventDefault(); return; }
      if (WALK_KEYS.has(e.code)) { e.preventDefault(); this.keys.add(e.code); if (e.code === 'Space' && !e.repeat) this.input.jump = true; if (e.code === 'KeyF' && !e.repeat) this.interactOpening(); }
    });
    on(window, 'keyup', (e) => { this.keys.delete(e.code); });
    on(window, 'blur', () => this.keys.clear());
    on(c, 'blur', () => { this.keys.clear(); this.touchMove=null; drag=null; });
    on(document, 'pointerlockchange', () => { this.hud.setLocked(document.pointerLockElement === c); });
    on(document, 'visibilitychange', () => { this.lastTick = performance.now(); });
  }

  readInput() {
    const k = this.keys;
    const i = this.input;
    const lcActive = Boolean(this.lakeCity?.isInteractiveActive?.());
    i.forward = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    i.strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    i.turn = (k.has('ArrowLeft') || k.has('KeyQ') ? 1 : 0) - (k.has('ArrowRight') || (!lcActive && k.has('KeyE')) ? 1 : 0);
    if (this.touchMove) { i.forward = this.touchMove.forward; i.strafe = this.touchMove.strafe; }
    i.run = k.has('ShiftLeft') || k.has('ShiftRight');
    i.crouch = k.has('KeyC') || k.has('ControlLeft');
    return i;
  }

  hudUpdate() {
    if (!this.walker || !this.hud.visible) return;
    const p = this.walker.position;
    const scIn = this.lakeCity?.villas?.findInsideShowcase?.(p.x, -p.z, p.y);
    if (scIn) {
      this.hud.setLocation(scIn.placement.title, scIn.floorLabel);
      return;
    }
    const level = p.y;
    const floor = this.levelOf(level);
    const room = level < -.2 ? null : this.roomAt(p);
    let label = room ? room.name : null;
    if (!label) label = level > this.H * .5 ? 'Terrace' : this.isIndoors(p) ? 'Hall' : -p.z < this.data.bounds[1] ? 'Street' : 'Garden';
    this.hud.setLocation(label, floor === this.data.roof_level ? `Roof terrace · level ${floor}` : floor === 0 ? 'Ground floor' : floor === 1 ? 'First floor' : `Level ${floor}`);
  }

  // ---------- frame ----------
  tick() {
    const now = performance.now();
    // Opt-in frame cap (Dream Lake City "Cool & quiet" mode): skip vsync ticks until the cap interval has elapsed.
    if (this.frameCapMs && now - this.lastTick < this.frameCapMs - 1.5) return;
    const dt = Math.min(.05, Math.max(0, (now - this.lastTick) / 1000));
    this.lastTick = now;
    this.time += dt;
    if (!this.data || this.paused || this._tabPaused || this._sceneLoading) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    if (this.canvas?.isConnected && (this.canvas.clientWidth === 0 || this.canvas.clientHeight === 0)) return;
    if (this.resized) this.resize();
    this.openings?.update(dt);
    const liftMoved = this.lift?.update(dt) || false;
    if (this._lcActiveOpenMeshes?.size && this.openings?.items) {
      const anyActive = this.openings.items.some((it) => Math.abs(it.value - it.initial) >= 1e-4 || Math.abs(it.goal - it.initial) >= 1e-4);
      if (!anyActive) this._rebuildLakeCityOpeningBatch();
    }
    let render = this.dirty || liftMoved;
    if (this.mode === 'walk' && this.walker) {
      if (this.lakeCity?.updateWalkFrame(dt) || this.bungalowLive?.updateWalkFrame(dt)) {
        render = true;
      } else {
        this.walker.update(dt, this.readInput());
        const eye = this.walker.eyePosition(new THREE.Vector3());
        this.camera.position.copy(eye);
        this.camera.rotation.set(this.walker.pitch, this.walker.yaw, this.walker.roll());
        const f = this.levelOf(this.walker.position.y);
        if (f !== this.floor) { this.floor = f; this.onFloorChange?.(f); }
        this.hudUpdate();
        const liftPrompted = this.lift?.updateTarget() || false;
        if (!liftPrompted) this.openings?.updateTarget();
        this.adapt(dt);
        this.updateProbe();
        render = true;
      }
    } else {
      if (this.zoomAnim) this.stepZoom(now);
      if (this.controls.enabled) this.controls.update(dt);
      if (this.mode === 'solid') {
        this.adapt(dt);
        this.updateProbe();
      }
      if (this._tour || this.interacting || this.zoomAnim || performance.now() - (this.settle || 0) < 1200) render = true;
    }
    const bp2Animated = Boolean(this.bungalowLive && (this.mode === 'walk' || this.mode === 'solid'));
    if ((this.lakeCity && this.lakeCity.group.visible) || bp2Animated) render = true;
    if (!render) return;
    if (this.lakeCity && this.lakeCity.group.visible) this.lakeCity.updateWorld(dt, this.time);
    if (bp2Animated) this.bungalowLive.updateWorld(dt, this.time);
    this.vegetation?.update(this.time, this.camera);
    this.updateLights(false, null, dt);
    const t0 = performance.now();
    this.composer.render(dt);
    this.frames++;
    this.dirty = false;
    this.trackPerformance(performance.now() - t0, dt);
  }

  trackPerformance(ms, dt) {
    if (!this.autoQuality) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > 1 / 24) {
      const next = ORDER[ORDER.indexOf(this.qualityName) + 1];
      if (next) this.setQuality(next);
      else this.autoQuality = false;
    } else if (this.frames > 400) this.autoQuality = false;
  }

  // ---------- capture ----------
  // ---------- zoom ----------
  // factor < 1 moves in, > 1 moves out: the orbit camera glides along its line of sight (optionally onto a
  // new focus point); in walk mode the lens narrows or widens instead.
  zoom(factor, focus = null) {
    if (!this.data) return;
    if (this.mode === 'walk') {
      this.walkFov = clamp((this.walkFov || 62) * factor, 30, 90);
      this.camera.fov = this.walkFov; this.camera.updateProjectionMatrix(); this.dirty = true;
      return;
    }
    this._tour = false; this.controls.autoRotate = false; this.fitHeld = null;
    // Repeated presses build on the glide already under way.
    const from = this.zoomAnim ? { target: this.zoomAnim.toTarget, pos: this.zoomAnim.toPos } : { target: this.controls.target, pos: this.camera.position };
    const target = focus ? focus.clone() : from.target.clone();
    const dir = from.pos.clone().sub(from.target);
    const distance = clamp(dir.length() * factor, this.controls.minDistance, this.controls.maxDistance);
    this.zoomAnim = { t0: performance.now(), fromTarget: this.controls.target.clone(), toTarget: target,
      fromPos: this.camera.position.clone(), toPos: target.clone().add(dir.normalize().multiplyScalar(distance)) };
    this.dirty = true;
  }

  stepZoom(now) {
    const a = this.zoomAnim, k = clamp((now - a.t0) / 420, 0, 1), e = 1 - Math.pow(1 - k, 3);
    this.controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
    this.camera.position.lerpVectors(a.fromPos, a.toPos, e);
    if (k >= 1) { this.zoomAnim = null; this.settle = performance.now(); }
  }

  // Double-click (or double-tap) a spot on the house to glide in and orbit around it.
  zoomToPoint(clientX, clientY) {
    if (this.mode === 'walk' || !this.data) return false;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    const targets = this._lcSolidGroup?.visible
      ? [...(this._lcStaticMerged || []), ...(this._lcOpeningMerged || []), ...this.meshes.filter((m) => m.visible)]
      : this.meshes.filter((m) => m.visible);
    const hit = ray.intersectObjects(targets, false)[0];
    if (!hit) return false;
    this.zoom(.5, hit.point);
    return true;
  }

  // PNG of the current view. With a width larger than the canvas, the frame is re-rendered at that size (same
  // framing) for a large, print-ready still.
  async snapshot({ width = 0 } = {}) {
    if (this.resized) this.resize();
    const c = this.canvas, w0 = Math.max(1, c.clientWidth), h0 = Math.max(1, c.clientHeight);
    const max = Math.min(this.renderer.capabilities.maxTextureSize || 4096, 7680);
    const W = Math.min(Math.round(width), max), H = Math.round(W * h0 / w0);
    const large = W > c.width && H <= max;
    if (large) {
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(W, H, false);
      this.composer.setSize(W, H, false);
    }
    this.vegetation?.update(this.time, this.camera);
    this.composer.render(0);
    const blob = await new Promise((resolve) => c.toBlob(resolve, 'image/png'));
    if (large) { this.resize(); this.dirty = true; }
    return blob;
  }

  async record(seconds = 12) {
    if (!this.canvas.captureStream || !window.MediaRecorder) throw Error('Video recording is unavailable in this browser.');
    const stream = this.canvas.captureStream(30);
    const type = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12000000 });
    const chunks = [];
    const wasTour = this._tour;
    if (this.mode !== 'walk') this.tour = true;
    return new Promise((resolve, reject) => {
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onerror = reject;
      rec.onstop = () => { this.tour = wasTour; stream.getTracks().forEach((t) => t.stop()); resolve(new Blob(chunks, { type: 'video/webm' })); };
      rec.start();
      setTimeout(() => rec.stop(), seconds * 1000);
    });
  }

  // Binary glTF of what the viewer draws (textures, planting, lawn, optional context) for offline renderers.
  exportPresentation(options) { return exportPresentation(this, options); }

  // Debug/automation hook used by the capture harness and tests.
  debugState() {
    const w = this.walker;
    return { mode: this.mode, floor: this.floor, quality: this.qualityName, grade: this.gradeName, debugView: this._debugView || 'none', frames: this.frames,
      walker: w ? { x: w.position.x, y: w.position.y, z: w.position.z, yaw: w.yaw, onGround: w.onGround, crouching: w.crouching } : null,
      lift: this.lift ? { floor: this.lift.currentFloor, targetFloor: this.lift.targetFloor, z: Number(this.lift.currentZ.toFixed(3)), state: this.lift.state, inside: this.lift.isWalkerInside(), doors: this.lift.floors.map((fl) => Number(fl.open.toFixed(2))) } : null,
      camera: this.camera.position.toArray() };
  }

  destroy() {
    this.disposed = true;
    this._sceneLoadSeq = (this._sceneLoadSeq || 0) + 1;
    this.clearProbes();
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.listeners.forEach((fn) => fn());
    this.clearScene();
    this.hud.dispose();
    this.controls.dispose();
    this.composer.dispose();
    this.env.dispose();
    this.synth.dispose();
    this.renderer.dispose();
  }
}

FloorForgeViewer.GRADES = GRADES;
window.FloorForgeViewer = FloorForgeViewer;
window.FloorForgeMath = { pointIn: (p, poly) => pointInPolygon(p[0], p[1], poly) };
export { FloorForgeViewer, visibilityClass };
