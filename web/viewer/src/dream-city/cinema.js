// Dream Lake City — Cinema & Animation Studio (live module; see ./index.js for the module contract).
//
// The city doubles as a film set. This module owns everything a director needs:
//   - a camera engine (./cinema-path.js): dolly / rail splines, orbits, tripod pans and an endless "slow pan" for
//     living postcards, with loop / ping-pong, 0.25x-2x speed and exact frame stepping (deterministic export);
//   - the authored rails of spec.dream.cinema.rails and the 58 postcard cameras of spec.presets;
//   - a path editor: keyframes captured from the live view, a canvas timeline (retime by dragging), five named shots
//     kept in localStorage, JSON import / export, and a 3D path gizmo drawn in the world (one LineSegments draw);
//   - framing aids (letterbox guides, thirds, title-safe, full-frame focal length) that are plain DOM and therefore
//     never part of an exported frame;
//   - export: PNG stills up to 4K, real-time WebM clips (MediaRecorder) and numbered PNG frame sequences written
//     through the File System Access API. Every browser API is feature-detected; nothing throws on file://.
//
// While a shot plays the camera belongs to cinema: interactive modes are left first, OrbitControls are parked, and any
// pointer / wheel input on the canvas (or stop()) hands the camera back exactly where it is.
import * as THREE from 'three';
import { useDreamStyles, addDreamStyles, dreamRoot, releaseDreamRoot, el, button, fmtClock } from './ui-kit.js';
import {
  EASES, MAX_KEYS, clamp, fovToFocal, focalToFov, sanitizeShot, normalizeKeyTimes, compileShot, isPlayable, sampleShot,
  orbitFromView, bakeKeys, clearShot,
} from './cinema-path.js';

const STORE_KEY = 'floorforge.dreamLakeCity.shots.v1';
const SHOT_SLOTS = 5;
const D2R = Math.PI / 180;
const MAX_STILL_PIXELS = 3840 * 2160; // VRAM guard: the post chain allocates ~45 bytes per output pixel
const EYE_CLEARANCE = 0.6;
const PATH_CLEAR_R = 0.8;       // m a played path keeps from any wall, rail, trunk or roof (camera colliders)
const CROWN_CELL = 8;           // m, tree-crown lookup grid
const GIZMO_SEGMENTS = 1400;
const SPEEDS = [0.25, 0.5, 1, 1.5, 2];
const EASE_LABEL = { linear: 'Linear', inout: 'Ease in-out', cinematic: 'Cinematic' };
const PAN_MODES = [
  ['orbit', 'Parallax orbit'], ['pan-left', 'Pan left'], ['pan-right', 'Pan right'],
  ['push-in', 'Push in'], ['pull-out', 'Pull out'], ['crane-up', 'Crane up'],
];
const DREAM_GROUPS = [
  ['Vrindavan', /vrindavan|mandir|mandapa|yamuna|kadamba/],
  ['Thun Avenue & New Bungalows', /thun|kamal|serenissima|akasha|alpenrose/],
  ['Mahals', /raj_niwas|surya_mahal/],
  ['Lakeside Dining', /neel/],
  ['Panorama', /./],
];
const CLASSIC_GROUPS = [
  ['Panoramas', /aerial|peak|descent|twin_lakes|panorama/],
  ['Aurora & Rain', /aurora|northern_lights|monsoon|rain/],
  ['Palaces & Heritage', /taj_|leela|bhojtal|palace/],
  ['Lakefront Villas', /hero_bungalow|lakefront|infinity_pool|villa_|villas_row/],
  ['Japan & Gardens', /lily|verde|bamboo|pagoda|hokkaido|sakura|koi/],
  ['Swiss & Alpine', /aare|hohematte|swiss/],
  ['Italian Lakes', /./],
];
const ICONS = {
  play: 'M4 2.5v11l9.5-5.5z', pause: 'M3.5 2.5h3.4v11H3.5zM9.1 2.5h3.4v11H9.1z', stop: 'M3.5 3.5h9v9h-9z',
  prev: 'M3.5 3h1.8v10H3.5zM13 3v10L6.2 8z', next: 'M10.7 3h1.8v10h-1.8zM3 3v10l6.8-5z',
  rec: 'M8 3a5 5 0 1 0 0 10A5 5 0 0 0 8 3z', plus: 'M7.1 2.5h1.8v4.6h4.6v1.8H8.9v4.6H7.1V8.9H2.5V7.1h4.6z',
  key: 'M8 1.8 14.2 8 8 14.2 1.8 8z', x: 'M4 2.9 8 6.9l4-4L13.1 4l-4 4 4 4-1.1 1.1-4-4-4 4L2.9 12l4-4-4-4z',
  left: 'M10.5 2.5 5 8l5.5 5.5 1.2-1.2L7.4 8l4.3-4.3z', right: 'M5.5 2.5 11 8l-5.5 5.5-1.2-1.2L8.6 8 4.3 3.7z',
  aim: 'M7.2 1h1.6v2.3a4.8 4.8 0 0 1 3.9 3.9H15v1.6h-2.3a4.8 4.8 0 0 1-3.9 3.9V15H7.2v-2.3a4.8 4.8 0 0 1-3.9-3.9H1V7.2h2.3a4.8 4.8 0 0 1 3.9-3.9zM8 4.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4z',
};

const CSS = `
.dlc-cin-panel{display:flex;flex-direction:column;gap:6px;padding:0 0 22px}
.dlc-cin-panel .dlc-h2{margin-top:18px;display:flex;align-items:center;gap:8px}
.dlc-cin-panel .dlc-h2::after{content:'';flex:1;height:1px;background:var(--dlc-line)}
.dlc-cin-hero{display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:12px;border:1px solid var(--dlc-line);background:linear-gradient(160deg,rgba(232,194,122,.16),rgba(28,38,52,.5))}
.dlc-cin-hero .dlc-btn{justify-content:center;text-align:center}
.dlc-cin-wide{width:100%;padding:10px 12px;font-size:13px}
.dlc-cin-nav{display:flex;gap:5px;flex-wrap:wrap}
.dlc-cin-ico{display:inline-block;vertical-align:-2px;fill:currentColor;flex:none}
.dlc-cin-ibtn{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 9px}

.dlc-cin-lbtn{display:inline-flex;align-items:center;justify-content:center;gap:6px}
.dlc-cin-ibtn.sq{width:30px;height:30px;padding:0;flex:none}
.dlc-cin-pcgrid{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.dlc-cin-pc{position:relative;padding:8px 30px 8px 10px;min-height:56px;display:flex;flex-direction:column;gap:5px;justify-content:space-between}
.dlc-cin-pc .dlc-card-title{font-size:12.5px;line-height:1.22}
.dlc-cin-pc .dlc-chip{align-self:flex-start;font-size:10px;padding:1px 7px}
.dlc-cin-pcadd{position:absolute;right:5px;top:5px;width:22px;height:22px;padding:0;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;opacity:.7}
.dlc-cin-pcadd:hover{opacity:1}
.dlc-cin-rail{display:grid;grid-template-columns:auto 1fr auto;gap:4px 10px;align-items:center}
.dlc-cin-rail .dlc-meter{grid-column:1/-1}
.dlc-cin-tl{display:block;width:100%;height:76px;border-radius:10px;border:1px solid var(--dlc-line);background:rgba(8,14,22,.6);cursor:pointer;touch-action:none;pointer-events:auto}
.dlc-cin-field{display:grid;grid-template-columns:86px 1fr 62px;align-items:center;gap:8px;min-height:28px}
.dlc-cin-field>.dlc-sub{white-space:nowrap}
.dlc-cin-field>.dlc-faint{text-align:right;font-variant-numeric:tabular-nums;font-size:11.5px;color:var(--dlc-dim)}
.dlc-cin-field.two{grid-template-columns:86px 1fr}
.dlc-cin-num{width:100%;min-width:0;font-variant-numeric:tabular-nums}
.dlc-cin-text{width:100%;min-width:0;user-select:text}
.dlc-cin-area{width:100%;min-height:92px;resize:vertical;font:11px/1.4 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;user-select:text}
.dlc-cin-keys{display:flex;flex-direction:column;gap:4px;max-height:190px}
.dlc-cin-key{display:grid;grid-template-columns:24px 1fr auto;align-items:center;gap:8px;padding:5px 9px;border-radius:9px;border:1px solid rgba(244,239,228,.1);background:var(--dlc-bg-2);cursor:pointer;pointer-events:auto;font-variant-numeric:tabular-nums}
.dlc-cin-key:hover{border-color:rgba(232,194,122,.5)}
.dlc-cin-key.is-active{border-color:var(--dlc-gold);background:rgba(232,194,122,.12)}
.dlc-cin-key b{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:rgba(232,194,122,.2);color:var(--dlc-gold-2);font:600 11px/1 var(--dlc-sans)}
.dlc-cin-box{display:flex;flex-direction:column;gap:7px;padding:10px;border-radius:11px;border:1px solid rgba(244,239,228,.1);background:rgba(10,16,24,.38)}
.dlc-cin-guides{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.dlc-cin-bar{position:absolute;background:rgba(3,6,10,.84)}
.dlc-cin-frame{position:absolute;box-shadow:0 0 0 1px rgba(246,223,174,.5)}
.dlc-cin-thirds{position:absolute;inset:0;background:
  linear-gradient(to right,transparent calc(33.333% - .5px),rgba(244,239,228,.42) calc(33.333% - .5px),rgba(244,239,228,.42) calc(33.333% + .5px),transparent calc(33.333% + .5px),transparent calc(66.667% - .5px),rgba(244,239,228,.42) calc(66.667% - .5px),rgba(244,239,228,.42) calc(66.667% + .5px),transparent calc(66.667% + .5px)),
  linear-gradient(to bottom,transparent calc(33.333% - .5px),rgba(244,239,228,.42) calc(33.333% - .5px),rgba(244,239,228,.42) calc(33.333% + .5px),transparent calc(33.333% + .5px),transparent calc(66.667% - .5px),rgba(244,239,228,.42) calc(66.667% - .5px),rgba(244,239,228,.42) calc(66.667% + .5px),transparent calc(66.667% + .5px))}
.dlc-cin-safe{position:absolute;inset:5%;border:1px dashed rgba(244,239,228,.5)}
.dlc-cin-safe.t{inset:10%;border-style:solid;border-color:rgba(232,194,122,.55)}
.dlc-cin-tag{position:absolute;left:8px;top:6px;font:600 10px/1 var(--dlc-sans);letter-spacing:.12em;color:rgba(246,223,174,.85);text-shadow:0 1px 3px rgba(0,0,0,.7)}
.dlc-cin-transport{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:8px 14px;width:min(560px,calc(100% - 32px));border-radius:999px}
.dlc-cin-transport .dlc-range{flex:1 1 auto;min-width:60px}
.dlc-cin-time{font-variant-numeric:tabular-nums;font-size:12px;color:var(--dlc-dim);white-space:nowrap}
.dlc-cin-tname{flex:0 0 auto;font:600 13px/1.1 var(--dlc-serif);color:var(--dlc-gold-2);max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dlc-cin-rec{position:absolute;left:16px;top:16px;display:flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;background:rgba(40,8,10,.82);border:1px solid rgba(255,120,110,.6);font:600 11.5px/1 var(--dlc-sans);letter-spacing:.1em;color:#ffd9d4;font-variant-numeric:tabular-nums}
.dlc-cin-rec i{width:9px;height:9px;border-radius:50%;background:#ff5a4f;animation:dlc-cin-blink 1.2s ease-in-out infinite}
.dlc-cin-job{position:absolute;left:50%;top:18px;transform:translateX(-50%);display:flex;flex-direction:column;gap:8px;padding:12px 16px;width:min(380px,calc(100% - 32px))}
@keyframes dlc-cin-blink{0%,100%{opacity:1}50%{opacity:.25}}
`;

const blankShot = (i) => ({ name: `Shot ${i + 1}`, kind: 'dolly', duration: 8, ease: 'cinematic', loop: 'none', keys: [], orbit: null, pan: null, userDuration: false });
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const fmtTime = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const softFloor = (z, min) => (z >= min + 0.4 ? z : min + 0.4 * Math.exp((z - min - 0.4) / 0.4));

function icon(name, size = 12) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 16 16');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'dlc-cin-ico');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONS[name]);
  s.appendChild(p);
  return s;
}

export function buildCinema(ctx) {
  const { lc, viewer, spec, dream, city } = ctx;
  const hasDom = typeof document !== 'undefined';
  const cine = dream?.cinema || {};
  const presets = spec?.presets || [];
  const waterZ = spec?.lake?.waterZ ?? -1.35;
  const exportCfg = {
    resolutions: cine.export?.resolutions || [[1920, 1080], [2560, 1440], [3840, 2160]],
    fps: cine.export?.fps || [24, 30, 60],
    aspectGuides: cine.export?.aspectGuides || ['16:9', '2.39:1', '1:1', '9:16'],
  };
  const cam = viewer.camera;
  const canvas = viewer.canvas;

  const group = new THREE.Group();
  group.name = 'dream-cinema';

  // ---- state ------------------------------------------------------------------------------------------------------
  const shots = Array.from({ length: SHOT_SLOTS }, (_, i) => blankShot(i));
  let slot = 0;
  let selKey = -1;
  let editCompiled = null;
  let editSrc = null;
  let editDirty = true;
  const tp = { src: null, clock: 0, dir: 1, playing: false, speed: 1, fps: exportCfg.fps[0] || 24, cleanOnEnd: false };
  const pan = { on: false, mode: 'orbit', speed: 1, t: 0, k: 0, eye: [0, 0, 0], tgt: [0, 0, 0], fov: 46, dist: 30, yaw: 0, pitch: 0 };
  const frame = { guide: null, thirds: false, safe: false, drift: false };
  const exp = { res: -1, fps: exportCfg.fps[0] || 24, rec: null, seq: null, off: null, busy: false };
  const pose = { eye: [0, 0, 0], target: [0, 0, 0], fov: 46, roll: 0 };
  const listeners = [];
  const timers = new Set();
  const unsubs = [];
  let owning = false;
  let liveFov = cam?.fov || 46;
  let liveRoll = 0;
  let targetDist = 30;
  let manual = false; // a capture is driving the frame loop by hand
  let pcIndex = -1;
  let pcFilter = 'dream';
  let prewarm = false;
  let gizmoForce = null;
  let gizmoDirty = true;
  let studioCache = false;
  let studioCheck = 0;
  let disposed = false;
  let saveTimer = 0;
  const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _t = new THREE.Vector3();

  const shot = () => shots[slot];
  const ui = () => city?.modules?.ui;
  const notify = (text, ms = 3600) => { if (ui()?.toast) ui().toast(text, ms); else viewer.onStatus?.(text); };
  const on = (target, evt, fn, opts) => { if (!target?.addEventListener) return; target.addEventListener(evt, fn, opts); listeners.push([target, evt, fn, opts]); };
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const studioOpenStrict = () => ui()?.openDrawer?.() === 'cinema';

  // ---- postcards --------------------------------------------------------------------------------------------------
  const dreamIds = new Set(cine.postcardIds || presets.filter((p) => String(p.id).startsWith('dream_')).map((p) => p.id));
  const groupOf = (p, table) => (table.find(([, re]) => re.test(p.id)) || table[table.length - 1])[0];
  const postcardList = [];
  for (const [g] of DREAM_GROUPS) for (const p of presets) if (dreamIds.has(p.id) && groupOf(p, DREAM_GROUPS) === g) postcardList.push({ id: p.id, label: p.label, group: g, dream: true });
  for (const [g] of CLASSIC_GROUPS) for (const p of presets) if (!dreamIds.has(p.id) && groupOf(p, CLASSIC_GROUPS) === g) postcardList.push({ id: p.id, label: p.label, group: g, dream: false });
  const postcardApi = postcardList.map(({ id, label, group: g }) => ({ id, label, group: g }));

  // ---- camera plumbing --------------------------------------------------------------------------------------------
  /** Current view in plan space. The look-at point is the orbit pivot when it sits on the optical axis. */
  function currentView() {
    cam.getWorldDirection(_v1);
    let dist = targetDist;
    const ctl = viewer.controls;
    const player = lc.isInteractiveActive?.() ? city.state?.playerPos : null;
    const pivot = player || (ctl && viewer.mode !== 'walk' ? ctl.target : null);
    if (pivot) {
      _v2.copy(pivot).sub(cam.position);
      const along = _v2.dot(_v1);
      if (along > 0.5 && (player || along / Math.max(1e-6, _v2.length()) > 0.985)) dist = along;
    }
    dist = clamp(dist, 1.5, 900);
    const p = cam.position;
    return {
      eye: [p.x, -p.z, p.y], target: [p.x + _v1.x * dist, -(p.z + _v1.z * dist), p.y + _v1.y * dist],
      fov: exp.off ? liveFov : cam.fov, roll: liveRoll,
    };
  }

  // Exports letterbox the frame inside the canvas ("contain"), so what is exported was always fully on screen.
  const lensFov = (fov) => (exp.off && exp.off.tan < 1 ? 2 * Math.atan(Math.tan(fov * D2R * 0.5) * exp.off.tan) / D2R : fov);

  function setLens(fov) {
    liveFov = clamp(fov, 8, 110);
    const f = lensFov(liveFov);
    if (Math.abs(cam.fov - f) > 1e-4) { cam.fov = f; cam.updateProjectionMatrix(); }
  }

  function refreshEngine() {
    lc._syncShowcaseWalkIn?.(cam.position);
    lc._updateLightPool?.(true);
    lc._updateAdaptiveShadow?.(true);
    lc.water?.invalidateReflection?.();
  }

  /** Place the camera (plan-space pose). `cut` = discontinuous move: light pool / shadows / reflection re-sync now. */
  function applyPose(p, cut = false, safe = true) {
    const x = p.eye[0], y = p.eye[1];
    let z = p.eye[2];
    if (safe) {
      const land = ctx.sampler?.landHeight?.(x, y);
      z = softFloor(z, Math.max(Number.isFinite(land) ? land + EYE_CLEARANCE : -1e9, waterZ + 0.45));
    }
    cam.position.set(x, z, -y);
    cam.up.set(0, 1, 0);
    _t.set(p.target[0], p.target[2], -p.target[1]);
    cam.lookAt(_t);
    liveRoll = p.roll || 0;
    if (liveRoll) cam.rotateZ(-liveRoll * D2R);
    targetDist = clamp(cam.position.distanceTo(_t), 1.5, 900);
    setLens(p.fov);
    viewer.dirty = true;
    if (cut) refreshEngine();
  }

  /** Leave avatar / vehicle / walk modes so the free camera can be driven (as city.setCamera does). */
  function freeCamera() {
    if (lc.isInteractiveActive?.()) lc.exitAllInteractive?.();
    if (viewer.mode === 'walk') viewer.leaveWalk?.();
    viewer.mode = 'solid';
    viewer.focus = false; viewer.sideView = false; viewer.fitHeld = null; viewer.zoomAnim = null;
    if (viewer._tour) viewer.tour = false;
  }

  // Put the orbit pivot back on the optical axis so OrbitControls resume from this exact frame.
  function syncPivot() {
    const ctl = viewer.controls;
    if (!ctl) return;
    if (liveRoll) { cam.up.set(0, 1, 0); cam.getWorldDirection(_v1); cam.lookAt(_t.copy(cam.position).add(_v1)); liveRoll = 0; }
    cam.getWorldDirection(_v1);
    ctl.target.copy(cam.position).addScaledVector(_v1, clamp(targetDist, ctl.minDistance || 1.5, (ctl.maxDistance || 160) * 0.92));
    ctl.update();
  }

  function takeCamera() {
    if (owning) return;
    freeCamera();
    owning = true;
    const ctl = viewer.controls;
    if (ctl) ctl.enabled = false;
  }

  function releaseCamera() {
    if (!owning) return;
    owning = false;
    const ctl = viewer.controls;
    if (ctl) ctl.enabled = true;
    syncPivot();
    viewer.settle = performance.now();
    viewer.dirty = true;
  }

  // ---- shots, storage ---------------------------------------------------------------------------------------------
  function loadStore() {
    try {
      const raw = globalThis.localStorage?.getItem(STORE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      (data.shots || []).slice(0, SHOT_SLOTS).forEach((s, i) => {
        const clean = sanitizeShot(s, `Shot ${i + 1}`);
        if (clean) shots[i] = { ...clean, userDuration: Boolean(s.userDuration) };
        else if (s?.name) shots[i].name = String(s.name).slice(0, 40);
      });
      slot = clamp(Math.round(Number(data.active) || 0), 0, SHOT_SLOTS - 1);
    } catch { /* private mode / corrupt entry: start with empty shots */ }
  }

  function saveStoreNow() {
    if (saveTimer) { clearTimeout(saveTimer); timers.delete(saveTimer); saveTimer = 0; }
    try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify({ v: 1, active: slot, shots })); } catch { /* storage unavailable */ }
  }

  const saveStore = () => { if (!saveTimer) saveTimer = later(() => { saveTimer = 0; saveStoreNow(); }, 500); };

  function editSource() {
    if (editDirty) {
      editCompiled = compileShot(shot());
      editSrc = editCompiled ? { id: `shot-${slot + 1}`, label: shot().name, shot: shot(), compiled: editCompiled, isRail: false } : null;
      editDirty = false; gizmoDirty = true;
    }
    return editSrc;
  }

  /** Call after any edit of the active shot. */
  function touchShot({ keys = false } = {}) {
    editDirty = true;
    gizmoDirty = true;
    if (tp.src && !tp.src.isRail) {
      const src = editSource();
      if (!src || (tp.playing && !isPlayable(src.compiled))) { stop(); tp.src = src; } else { tp.src = src; tp.clock = Math.min(tp.clock, src.shot.duration); }
    }
    saveStore();
    if (keys) syncKeys();
    syncEditor();
    viewer.dirty = true;
  }

  function autoDuration(s) {
    if (!s.userDuration) s.duration = clamp(6 * Math.max(1, s.keys.length - 1) + (s.keys.length > 2 ? 0 : 2), 8, 120);
  }

  // ---- playback ---------------------------------------------------------------------------------------------------
  function applyAt(cut) {
    const src = tp.src;
    if (!src) return;
    ensureClear(src.compiled);
    sampleShot(src.compiled, tp.clock / src.shot.duration, pose);
    if (frame.drift) {
      // Stabilised "breathing" drift: a few centimetres and a tenth of a degree, slow enough to read as a held frame.
      const t = tp.clock;
      pose.eye[2] += Math.sin(t * 0.83) * 0.022;
      pose.target[0] += Math.sin(t * 0.61 + 1.3) * targetDist * 0.0016;
      pose.target[2] += Math.sin(t * 0.47 + 0.4) * targetDist * 0.0012;
    }
    applyPose(pose, cut);
  }

  function useEditSource() {
    const src = editSource();
    if (tp.src === src) return src;
    if (tp.playing) { haltPlayback('stop'); releaseCamera(); }
    if (tp.src?.id !== src?.id) { tp.clock = 0; tp.dir = 1; }
    tp.src = src;
    return src;
  }

  function haltPlayback(type) {
    if (!tp.playing) return;
    tp.playing = false;
    city.emit?.('rail', { type, id: tp.src?.id });
    if (exp.rec?.auto) stopRecording();
  }

  function restoreClean() {
    if (!tp.cleanOnEnd) return;
    tp.cleanOnEnd = false;
    city.setCleanCinema?.(false);
  }

  function startSource(src, from = null) {
    if (exp.seq) return false;
    if (!src || !isPlayable(src.compiled)) {
      notify('Add two keyframes first — frame a view and press \\ (or switch the shot to Orbit).');
      return false;
    }
    if (pan.on) slowPan(false);
    if (tp.playing) haltPlayback('stop');
    if (tp.src?.id !== src.id) { tp.clock = 0; tp.dir = 1; }
    tp.src = src;
    if (from != null) { tp.clock = from; tp.dir = 1; }
    if (tp.clock >= src.shot.duration - 1e-4 && tp.dir > 0) tp.clock = 0;
    takeCamera();
    tp.playing = true;
    applyAt(true);
    city.emit?.('rail', { type: 'play', id: src.id });
    syncPlayState();
    return true;
  }

  function play() {
    const src = tp.src?.isRail ? tp.src : useEditSource();
    return startSource(src);
  }

  function pause() {
    if (!tp.playing) return false;
    tp.playing = false;
    if (exp.rec?.auto) stopRecording();
    releaseCamera();
    syncPlayState();
    return true;
  }

  /** Stop everything cinema is driving and hand the camera back where it is. */
  function stop({ keepClock = false } = {}) {
    if (exp.seq) exp.seq.cancel = true;
    haltPlayback('stop');
    if (pan.on) { pan.on = false; }
    releaseCamera();
    if (!keepClock) {
      tp.clock = 0; tp.dir = 1;
      if (tp.src?.isRail) tp.src = null;
    }
    restoreClean();
    syncPlayState();
    return true;
  }

  function seek(t01) {
    if (exp.seq) return false;
    const src = tp.src?.isRail ? tp.src : useEditSource();
    if (!src) return false;
    tp.clock = clamp(Number(t01) || 0, 0, 1) * src.shot.duration;
    if (!owning) { if (pan.on) slowPan(false); freeCamera(); }
    applyAt(true);
    if (!owning) syncPivot();
    gizmoDirty = true;
    syncPlayState();
    return true;
  }

  const seekEdit = (t01) => { if (tp.src?.isRail) stop(); return seek(t01); };

  /** Step whole frames of the chosen fps (the same grid frame-sequence export renders). */
  function stepFrame(n = 1) {
    const src = tp.src?.isRail ? tp.src : useEditSource();
    if (!src) return false;
    if (tp.playing) pause();
    const f = clamp(Math.round(tp.clock * tp.fps) + n, 0, Math.floor(src.shot.duration * tp.fps + 1e-6));
    return seek(f / tp.fps / src.shot.duration);
  }

  function finishShot() {
    tp.playing = false;
    city.emit?.('rail', { type: 'end', id: tp.src?.id });
    if (exp.rec?.auto) stopRecording();
    releaseCamera();
    restoreClean();
    syncPlayState();
  }

  function advance(dt) {
    const src = tp.src;
    const d = src.shot.duration;
    const loop = exp.rec?.auto ? 'none' : src.shot.loop;
    let cut = false, done = false;
    tp.clock += dt * tp.speed * tp.dir;
    if (tp.clock >= d) {
      if (loop === 'loop') { tp.clock %= d; cut = true; } else if (loop === 'pingpong') { tp.clock = Math.max(0, 2 * d - tp.clock); tp.dir = -1; } else { tp.clock = d; done = true; }
    } else if (tp.clock <= 0 && tp.dir < 0) {
      tp.clock = Math.min(d, -tp.clock); tp.dir = 1;
    }
    applyAt(cut);
    if (done) finishShot();
  }

  // ---- path clearance (cinema-path.js clearShot) --------------------------------------------------------------------
  // A played path is checked once against the city: the camera colliders the chase cameras already use (walls, rails,
  // bridges, tree trunks: lake-city _cameraColliderBVHs), the tree crowns of the planted forest, the terrain and the
  // lake. Plan space in, plan space out; scene = (x, z, -y).
  const _cp = new THREE.Vector3(), _cr = new THREE.Ray(), _cd = new THREE.Vector3(), _hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  let crownGrid = null;
  const colliders = () => (typeof lc._cameraColliderBVHs === 'function' ? lc._cameraColliderBVHs() : []).filter((b) => b?.closestPointToPoint);
  const crowns = () => {
    if (crownGrid) return crownGrid;
    crownGrid = new Map();
    for (const t of lc.forest?.trees || []) {
      if (!(t.cr > 0.6) || !Number.isFinite(t.cy)) continue;
      // the crown: from its underside up; a narrow conifer stands taller than it is wide
      const narrow = /cypress|fir|poplar/.test(t.species || '');
      const c = { x: t.x, y: -t.z, z0: t.cy - t.y0 > 0.3 ? t.cy : t.y0 + 0.3, r: t.cr, top: t.cy + t.cr * (narrow ? 5 : 2) };
      for (let gx = Math.floor((c.x - c.r) / CROWN_CELL); gx <= Math.floor((c.x + c.r) / CROWN_CELL); gx++) {
        for (let gy = Math.floor((c.y - c.r) / CROWN_CELL); gy <= Math.floor((c.y + c.r) / CROWN_CELL); gy++) {
          const k = gx * 73856093 ^ gy * 19349663;
          (crownGrid.get(k) || crownGrid.set(k, []).get(k)).push(c);
        }
      }
    }
    return crownGrid;
  };
  // correction a plan-space eye point needs (out = [dx, dy, dz])
  const clearProbe = (x, y, z, out, bvhs) => {
    _cp.set(x, z, -y);
    let deep = 0;
    for (const b of bvhs) {
      const h = b.closestPointToPoint(_cp, _hit, 0, PATH_CLEAR_R);
      if (!h || h.distance >= PATH_CLEAR_R || PATH_CLEAR_R - h.distance <= deep) continue;
      deep = PATH_CLEAR_R - h.distance;
      _cd.subVectors(_cp, h.point);
      const l = _cd.length();
      if (l > 1e-4) { out[0] = _cd.x / l * deep; out[1] = -_cd.z / l * deep; out[2] = _cd.y / l * deep; } else { out[0] = 0; out[1] = 0; out[2] = deep; }
    }
    const land = ctx.sampler?.landHeight?.(x, y);
    const floor = Math.max(Number.isFinite(land) ? land + EYE_CLEARANCE + 0.2 : -1e9, waterZ + 0.6);
    if (z + out[2] < floor) out[2] = floor - z;
    const list = crowns().get(Math.floor(x / CROWN_CELL) * 73856093 ^ Math.floor(y / CROWN_CELL) * 19349663);
    if (list) for (const c of list) {
      const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy), R = c.r + 0.4;
      if (d >= R || z < c.z0 - 0.4 || z > c.top + 0.5) continue;
      const side = R - d, up = c.top + 0.6 - z;
      if (side < up && side < 3 && d > 1e-3) { out[0] += dx / d * side; out[1] += dy / d * side; } else out[2] = Math.max(out[2], up);
    }
    return out;
  };
  // lift a straight segment needs to pass over the first solid it would go through (0 when it is clear)
  const clearCross = (ax, ay, az, bx, by, bz, bvhs) => {
    _cp.set(ax, az, -ay); _cd.set(bx - ax, bz - az, -(by - ay));
    const len = _cd.length();
    if (len < 1e-4) return 0;
    _cr.set(_cp, _cd.divideScalar(len));
    for (const b of bvhs) {
      const h = b.raycastFirst(_cr, THREE.DoubleSide, 0, len);
      if (!h) continue;
      // the top of what was hit, straight above the hit point
      _cr.origin.set(h.point.x, Math.max(az, bz) + 60, h.point.z); _cr.direction.set(0, -1, 0);
      let top = h.point.y;
      for (const b2 of bvhs) { const t = b2.raycastFirst(_cr, THREE.DoubleSide, 0, 60 + Math.max(az, bz) - h.point.y + 0.5); if (t) top = Math.max(top, t.point.y); }
      return clamp(top + 1.2 - Math.max(az, bz), 0.3, 40);
    }
    return 0;
  };
  // The showcase houses mount their colliders only as the player comes near (lake-city/villas.js), so a path planned
  // from afar would not see them: their bounding boxes (spec showcase entries, villa-local, as the collider is built)
  // stand in, as cover from the ground to the top of the house.
  let houses = null;
  const houseBoxes = () => houses ||= (spec?.villas || []).flatMap((v) => {
    const en = v.showcaseId ? spec.showcaseVillas?.villas?.[v.showcaseId] : null;
    if (!en?.min || !en?.size || !v.center) return [];
    const zg = ctx.sampler?.landHeight?.(v.center[0], v.center[1]) ?? 0;
    return [{ x: v.center[0], y: v.center[1], c: Math.cos(v.yaw || 0), s: Math.sin(v.yaw || 0), u0: en.min[0] - 1, u1: en.min[0] + en.size[0] + 1,
      v0: en.min[1] - 1, v1: en.min[1] + en.size[1] + 1, z0: zg + en.min[2] - 1, top: zg + en.min[2] + en.size[2] }];
  });
  // in the open, 0; under a roof, floor or deck, the lift that takes the lens 1.5 m over the top of it
  const clearCovered = (x, y, z, bvhs) => {
    let lift = 0;
    for (const h of houseBoxes()) {
      const dx = x - h.x, dy = y - h.y, u = dx * h.c + dy * h.s, v = -dx * h.s + dy * h.c;
      if (u > h.u0 && u < h.u1 && v > h.v0 && v < h.v1 && z > h.z0 && z < h.top + 1.5) lift = Math.max(lift, h.top + 1.5 - z);
    }
    if (lift > 0) return lift;
    _cr.origin.set(x, z, -y); _cr.direction.set(0, 1, 0);
    let under = -Infinity;
    for (const b of bvhs) { const h = b.raycastFirst(_cr, THREE.DoubleSide, 0, 30); if (h) under = Math.max(under, h.point.y); }
    if (under === -Infinity) return 0;
    _cr.origin.set(x, under + 40, -y); _cr.direction.set(0, -1, 0);
    let top = under;
    for (const b of bvhs) { const h = b.raycastFirst(_cr, THREE.DoubleSide, 0, 40); if (h) top = Math.max(top, h.point.y); }
    return Math.max(0, top + 1.5 - z);
  };
  function ensureClear(c) {
    if (!c || c.clearInfo !== undefined) return;
    const bvhs = colliders();
    c.clearInfo = clearShot(c, (x, y, z, out) => clearProbe(x, y, z, out, bvhs), (ax, ay, az, bx, by, bz) => clearCross(ax, ay, az, bx, by, bz, bvhs),
      { covered: (x, y, z) => clearCovered(x, y, z, bvhs) });
    gizmoDirty = true;
  }

  // ---- authored rails ---------------------------------------------------------------------------------------------
  const railSources = new Map();
  for (const r of cine.rails || []) {
    const s = sanitizeShot(r, r.label || r.id);
    const compiled = s && compileShot(s);
    if (compiled) railSources.set(r.id, { id: r.id, label: r.label || r.id, shot: s, compiled, isRail: true, grade: r.grade || null, hour: r.hour ?? null, story: Boolean(r.story) });
  }
  const railApi = [...railSources.values()].map((r) => ({ id: r.id, label: r.label, kind: r.shot.kind, duration: r.shot.duration }));

  function applyMood(m) {
    if (m.hour != null) lc.setTimeOfDay?.(m.hour);
    else if (m.grade && viewer.gradeName !== m.grade) { viewer.setGrade?.(m.grade); lc.updateLighting?.(viewer.gradeName); }
    if (m.story) city.setStoryMode?.(true);
  }

  function playRail(id) {
    const src = railSources.get(id);
    if (!src) return false;
    applyMood(src);
    const ok = startSource(src, 0);
    if (ok) viewer.onStatus?.(`Camera rail · ${src.label}`);
    return ok;
  }

  /** Copy an authored rail into the active shot so it can be edited. */
  function editRail(id) {
    const src = railSources.get(id);
    if (!src) return false;
    const s = shot();
    const r = src.shot;
    Object.assign(s, {
      name: src.label.replace(/\s*\(.*\)$/, ''), kind: r.kind === 'pan' ? 'dolly' : r.kind, duration: r.duration, userDuration: true, ease: r.ease, loop: 'none',
      keys: r.kind === 'orbit' ? [] : (r.kind === 'pan' ? bakeKeys(src.compiled, 5) : r.keys.map((k) => ({ ...k, eye: [...k.eye], target: [...k.target] }))),
      orbit: r.orbit ? { ...r.orbit, center: [...r.orbit.center] } : null, pan: null,
    });
    selKey = -1;
    if (tp.src?.isRail) stop();
    touchShot({ keys: true });
    notify(`“${s.name}” copied into shot ${slot + 1} — edit away.`);
    return true;
  }

  // ---- path editor ------------------------------------------------------------------------------------------------
  function addKeyframe() {
    const s = shot();
    if (s.keys.length >= MAX_KEYS) { notify(`A shot holds up to ${MAX_KEYS} keyframes.`); return -1; }
    const v = currentView();
    const key = { t: 1, eye: v.eye.map((c) => +c.toFixed(3)), target: v.target.map((c) => +c.toFixed(3)), fov: +v.fov.toFixed(2), roll: +v.roll.toFixed(2), ease: 'linear' };
    const n = s.keys.length;
    const f = tp.src && !tp.src.isRail ? tp.clock / s.duration : 1;
    let index;
    if (n >= 2 && f > 0.02 && f < 0.98 && !s.keys.some((k) => Math.abs(k.t - f) < 0.02)) {
      key.t = f; // insert at the playhead
      index = s.keys.findIndex((k) => k.t > f);
      s.keys.splice(index, 0, key);
    } else {
      for (const k of s.keys) k.t *= n > 0 ? (n - 1) / n : 1;
      if (n === 1) s.keys[0].t = 0;
      key.t = n ? 1 : 0;
      s.keys.push(key);
      index = n;
      autoDuration(s);
      if (tp.src && !tp.src.isRail) tp.clock = s.duration;
    }
    selKey = index;
    touchShot({ keys: true });
    const hint = s.kind === 'orbit' ? ' (switch the shot to Dolly or Rail to ride the keys)' : (s.keys.length === 1 ? ' — move the camera and add another' : '');
    notify(`Keyframe ${index + 1} added${hint}`, 2200);
    return index;
  }

  function updateKeyframe(i = selKey) {
    const k = shot().keys[i];
    if (!k) return false;
    const v = currentView();
    k.eye = v.eye.map((c) => +c.toFixed(3)); k.target = v.target.map((c) => +c.toFixed(3)); k.fov = +v.fov.toFixed(2); k.roll = +v.roll.toFixed(2);
    selKey = i;
    touchShot({ keys: true });
    notify(`Keyframe ${i + 1} re-captured`, 1800);
    return true;
  }

  function removeKeyframe(i = selKey) {
    const s = shot();
    if (!s.keys[i]) return false;
    s.keys.splice(i, 1);
    normalizeKeyTimes(s.keys);
    autoDuration(s);
    selKey = Math.min(i, s.keys.length - 1);
    touchShot({ keys: true });
    return true;
  }

  function clearKeyframes() {
    const s = shot();
    s.keys = []; s.orbit = null; s.pan = null;
    if (s.kind === 'orbit') s.kind = 'dolly';
    selKey = -1;
    touchShot({ keys: true });
    return true;
  }

  /** Swap a key's camera with its neighbour (the times stay put): reorders the path. */
  function moveKeyframe(i, dir) {
    const ks = shot().keys;
    const j = i + dir;
    if (!ks[i] || !ks[j]) return false;
    const ti = ks[i].t, tj = ks[j].t;
    [ks[i], ks[j]] = [ks[j], ks[i]];
    ks[i].t = ti; ks[j].t = tj;
    selKey = j;
    touchShot({ keys: true });
    return true;
  }

  function selectKey(i, go = true) {
    const s = shot();
    if (!s.keys[i]) { selKey = -1; syncKeys(); return false; }
    selKey = i;
    gizmoDirty = true;
    if (go) {
      if (s.kind === 'orbit') { freeCamera(); if (pan.on) slowPan(false); if (tp.playing) stop({ keepClock: true }); applyPose(s.keys[i], true); syncPivot(); } else {
        const src = useEditSource();
        seek(src?.compiled?.T ? src.compiled.T[i] : s.keys[i].t);
      }
    }
    syncKeys();
    return true;
  }

  function setKeyTime(i, t) {
    const ks = shot().keys;
    if (!ks[i] || i === 0 || i === ks.length - 1) return false;
    ks[i].t = clamp(t, ks[i - 1].t + 0.01, ks[i + 1].t - 0.01);
    touchShot();
    return true;
  }

  function setKeyProp(i, prop, value) {
    const k = shot().keys[i];
    if (!k) return false;
    if (prop === 'fov') k.fov = clamp(Number(value) || k.fov, 8, 110);
    else if (prop === 'roll') k.roll = clamp(Number(value) || 0, -45, 45);
    else if (prop === 'ease' && EASES.includes(value)) k.ease = value;
    else return false;
    touchShot({ keys: prop !== 'roll' });
    if (!tp.playing && tp.src && !tp.src.isRail) { applyAt(false); if (!owning) syncPivot(); }
    return true;
  }

  function setDuration(sec) {
    const s = shot();
    const frac = s.duration > 0 ? tp.clock / s.duration : 0;
    s.duration = clamp(Number(sec) || s.duration, 1, 600);
    s.userDuration = true;
    if (tp.src && !tp.src.isRail) tp.clock = frac * s.duration;
    touchShot();
    return s.duration;
  }

  function orbitFromCurrentView(sweepDeg) {
    const s = shot();
    const v = currentView();
    s.orbit = orbitFromView(v.eye, v.target, v.fov, sweepDeg ?? s.orbit?.sweepDeg ?? 90);
    s.orbit.radius = +s.orbit.radius.toFixed(2); s.orbit.height = +s.orbit.height.toFixed(2); s.orbit.startDeg = +s.orbit.startDeg.toFixed(2);
    s.kind = 'orbit';
    if (!s.userDuration) s.duration = 24;
    touchShot({ keys: true });
    return s.orbit;
  }

  function setKind(kind) {
    const s = shot();
    if (!['dolly', 'orbit', 'rail'].includes(kind)) return false;
    if (kind === 'orbit' && !s.orbit) { orbitFromCurrentView(); return true; }
    if (s.kind === 'orbit' && kind !== 'orbit' && !s.userDuration) autoDuration(s);
    s.kind = kind;
    touchShot({ keys: true });
    return true;
  }

  function setOrbitProp(prop, value) {
    const o = shot().orbit;
    if (!o) return false;
    const v = value === '' || value == null ? null : Number(value);
    if (['radiusEnd', 'heightEnd', 'fovEnd'].includes(prop)) o[prop] = Number.isFinite(v) ? v : null;
    else if (Number.isFinite(v)) o[prop] = v;
    if (o.radius < 0.5) o.radius = 0.5;
    touchShot();
    if (!tp.playing && tp.src && !tp.src.isRail) { applyAt(false); if (!owning) syncPivot(); }
    return true;
  }

  /** Turn an orbit into editable dolly keys. */
  function bakeOrbit(count = 5) {
    const s = shot();
    const c = s.kind === 'orbit' ? compileShot(s) : null;
    if (!c) return false;
    s.keys = bakeKeys(c, count);
    s.kind = 'dolly';
    selKey = 0;
    touchShot({ keys: true });
    return true;
  }

  function setLoop(mode) {
    shot().loop = mode === true ? 'loop' : (['loop', 'pingpong'].includes(mode) ? mode : 'none');
    touchShot();
    return shot().loop;
  }

  function setEase(id) {
    if (!EASES.includes(id)) return false;
    shot().ease = id;
    touchShot();
    return true;
  }

  function setSpeed(x) { tp.speed = clamp(Number(x) || 1, 0.25, 2); syncEditor(); return tp.speed; }
  function setFps(f) { tp.fps = exp.fps = exportCfg.fps.includes(Number(f)) ? Number(f) : tp.fps; syncEditor(); syncExport(); return tp.fps; }

  function selectShot(i) {
    i = clamp(Math.round(i), 0, SHOT_SLOTS - 1);
    if (i === slot) return slot;
    if (tp.src && !tp.src.isRail) { stop(); tp.src = null; }
    slot = i;
    selKey = -1;
    editDirty = true; gizmoDirty = true;
    saveStore();
    syncKeys(); syncEditor();
    return slot;
  }

  function exportJSON() {
    const list = shots.map((s, i) => ({ slot: i, ...s })).filter((s) => s.keys.length || s.orbit);
    return JSON.stringify({ format: 'floorforge.dreamLakeCity.shots', version: 1, city: spec?.slug || 'dream-lake-city', active: slot, shots: list }, null, 1);
  }

  function importJSON(str) {
    let data;
    try { data = typeof str === 'string' ? JSON.parse(str) : str; } catch { return false; }
    if (!data || typeof data !== 'object') return false;
    const list = Array.isArray(data.shots) ? data.shots : [data.shot || data];
    let loaded = 0;
    let first = -1;
    const single = list.length === 1 && !Number.isInteger(list[0]?.slot);
    list.slice(0, SHOT_SLOTS).forEach((raw, n) => {
      const i = single ? slot : clamp(Number.isInteger(raw?.slot) ? raw.slot : n, 0, SHOT_SLOTS - 1);
      const clean = sanitizeShot(raw, `Shot ${i + 1}`);
      if (!clean) return;
      if (clean.kind === 'pan') { clean.keys = bakeKeys(compileShot(clean), 5); clean.kind = 'dolly'; clean.pan = null; }
      shots[i] = { ...clean, userDuration: true };
      if (first < 0) first = i;
      loaded++;
    });
    if (!loaded) return false;
    if (tp.src && !tp.src.isRail) stop();
    slot = single ? slot : (Number.isInteger(data.active) && shots[data.active]?.keys ? clamp(data.active, 0, SHOT_SLOTS - 1) : first);
    selKey = -1;
    touchShot({ keys: true });
    saveStoreNow();
    return true;
  }

  // ---- slow pan (endless living-postcard moves) ---------------------------------------------------------------------
  function slowPan(onOrMode, opts = {}) {
    let want = onOrMode;
    if (typeof onOrMode === 'string') { opts = { ...opts, mode: onOrMode }; want = true; }
    if (opts.mode && PAN_MODES.some(([id]) => id === opts.mode)) pan.mode = opts.mode;
    if (opts.speed != null) pan.speed = clamp(Number(opts.speed) || 1, 0.1, 6);
    if (!want) {
      if (pan.on) { pan.on = false; releaseCamera(); restoreClean(); syncPlayState(); }
      return false;
    }
    if (exp.seq) return false;
    if (tp.playing) { haltPlayback('stop'); }
    const v = currentView();
    takeCamera();
    pan.on = true; pan.t = 0; pan.k = 0;
    pan.eye = v.eye; pan.tgt = v.target; pan.fov = v.fov;
    const dx = v.target[0] - v.eye[0], dy = v.target[1] - v.eye[1], dz = v.target[2] - v.eye[2];
    pan.dist = Math.max(1.5, Math.hypot(dx, dy, dz));
    pan.yaw = Math.atan2(dy, dx);
    pan.pitch = Math.asin(clamp(dz / pan.dist, -1, 1));
    syncPlayState();
    return true;
  }

  function advancePan(dt) {
    pan.t += dt;
    pan.k += dt * pan.speed * (1 - Math.exp(-pan.t / 1.4)); // speed fades in over the first seconds
    const k = pan.k, e = pan.eye, g = pan.tgt;
    pose.fov = pan.fov; pose.roll = 0;
    pose.eye[0] = e[0]; pose.eye[1] = e[1]; pose.eye[2] = e[2];
    pose.target[0] = g[0]; pose.target[1] = g[1]; pose.target[2] = g[2];
    if (pan.mode === 'pan-left' || pan.mode === 'pan-right') {
      const yaw = pan.yaw + (pan.mode === 'pan-left' ? 1 : -1) * 0.8 * D2R * k;
      const cp = Math.cos(pan.pitch);
      pose.target[0] = e[0] + Math.cos(yaw) * cp * pan.dist;
      pose.target[1] = e[1] + Math.sin(yaw) * cp * pan.dist;
    } else if (pan.mode === 'push-in' || pan.mode === 'pull-out') {
      const d = pan.mode === 'push-in' ? Math.max(1.5, pan.dist * Math.exp(-0.012 * k)) : Math.min(Math.max(pan.dist * 6, 60), pan.dist * Math.exp(0.012 * k));
      const s = d / pan.dist;
      pose.eye[0] = g[0] + (e[0] - g[0]) * s; pose.eye[1] = g[1] + (e[1] - g[1]) * s; pose.eye[2] = g[2] + (e[2] - g[2]) * s;
    } else if (pan.mode === 'crane-up') {
      pose.eye[2] = e[2] + Math.min(40, 0.1 * k);
    } else {
      // Parallax orbit about the look-at point: ~6 degrees a minute at 1x.
      const r = Math.hypot(e[0] - g[0], e[1] - g[1]);
      const a = Math.atan2(e[1] - g[1], e[0] - g[0]) + 0.1 * D2R * k;
      pose.eye[0] = g[0] + Math.cos(a) * r; pose.eye[1] = g[1] + Math.sin(a) * r;
    }
    applyPose(pose, false);
  }

  // ---- postcards --------------------------------------------------------------------------------------------------
  function gotoPostcard(id) {
    const i = postcardList.findIndex((p) => p.id === id);
    const p = presets.find((x) => x.id === id);
    if (i < 0 || !p) return false;
    if (tp.playing || pan.on) stop({ keepClock: true });
    let ok = false;
    if (lc.applyPreset) ok = lc.applyPreset(id) !== false;
    else { freeCamera(); applyPose({ eye: p.eye, target: p.target, fov: p.fov || 48, roll: 0 }, true, false); syncPivot(); ok = true; }
    if (!ok) return false;
    liveFov = cam.fov; liveRoll = 0;
    targetDist = clamp(Math.hypot(p.target[0] - p.eye[0], p.target[1] - p.eye[1], p.target[2] - p.eye[2]), 1.5, 900);
    if (p.story) city.setStoryMode?.(true);
    pcIndex = i;
    syncPostcards();
    syncFrame();
    return true;
  }

  function stepPostcard(dir) {
    const n = postcardList.length;
    if (!n) return false;
    const i = pcIndex < 0 ? (dir > 0 ? 0 : n - 1) : (pcIndex + dir + n) % n;
    return gotoPostcard(postcardList[i].id);
  }

  // ---- 3D path gizmo (one LineSegments draw; only while the studio is open and nothing plays) ----------------------
  const gizmoGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array(GIZMO_SEGMENTS * 6);
  const gCol = new Float32Array(GIZMO_SEGMENTS * 6);
  gizmoGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3).setUsage(THREE.DynamicDrawUsage));
  gizmoGeo.setAttribute('color', new THREE.BufferAttribute(gCol, 3).setUsage(THREE.DynamicDrawUsage));
  gizmoGeo.setDrawRange(0, 2);
  const gizmoMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false });
  const gizmo = new THREE.LineSegments(gizmoGeo, gizmoMat);
  gizmo.name = 'dream-cinema-path-gizmo';
  gizmo.frustumCulled = false;
  gizmo.renderOrder = 60;
  gizmo.visible = false;
  gizmo.castShadow = false;
  group.add(gizmo);
  let gN = 0;
  let gizmoSize = 1.4;
  let gizmoMask = 0;
  const C_PATH = [1.0, 0.76, 0.32], C_TGT = [0.3, 0.62, 0.7], C_KEY = [1.0, 0.9, 0.68], C_SEL = [1.0, 1.0, 1.0], C_HEAD = [0.55, 0.95, 1.0], C_DIM = [0.6, 0.48, 0.24];
  const gp = { eye: [0, 0, 0], target: [0, 0, 0], fov: 46, roll: 0 };

  function gLine(a, b, c) {
    if (gN >= GIZMO_SEGMENTS) return;
    const o = gN * 6;
    gPos[o] = a[0]; gPos[o + 1] = a[2]; gPos[o + 2] = -a[1];
    gPos[o + 3] = b[0]; gPos[o + 4] = b[2]; gPos[o + 5] = -b[1];
    gCol[o] = gCol[o + 3] = c[0]; gCol[o + 1] = gCol[o + 4] = c[1]; gCol[o + 2] = gCol[o + 5] = c[2];
    gN++;
  }

  // Small wire camera frustum at a key: 4 rays, the frame, and an "up" tick.
  function gFrustum(eye, target, fov, size, c) {
    let fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2];
    const fl = Math.hypot(fx, fy, fz) || 1;
    fx /= fl; fy /= fl; fz /= fl;
    let rx = fy, ry = -fx; // right = forward x up(z)
    const rl = Math.hypot(rx, ry) || 1;
    rx /= rl; ry /= rl;
    const ux = ry * fz, uy = -rx * fz, uz = rx * fy - ry * fx;
    const hh = Math.tan(fov * D2R * 0.5) * size, hw = hh * (frameAspect() || 16 / 9);
    const cx = eye[0] + fx * size, cy = eye[1] + fy * size, cz = eye[2] + fz * size;
    const corner = (sx, sy) => [cx + rx * hw * sx + ux * hh * sy, cy + ry * hw * sx + uy * hh * sy, cz + uz * hh * sy];
    const q = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
    for (let i = 0; i < 4; i++) { gLine(eye, q[i], c); gLine(q[i], q[(i + 1) % 4], c); }
    gLine(q[3], [cx + ux * hh * 1.5, cy + uy * hh * 1.5, cz + uz * hh * 1.5], c);
    gLine(q[2], [cx + ux * hh * 1.5, cy + uy * hh * 1.5, cz + uz * hh * 1.5], c);
    gLine(eye, [eye[0] + fx * Math.min(fl, size * 3.2), eye[1] + fy * Math.min(fl, size * 3.2), eye[2] + fz * Math.min(fl, size * 3.2)], C_DIM);
  }

  function gDiamond(p, r, c) {
    const pts = [[p[0] + r, p[1], p[2]], [p[0], p[1] + r, p[2]], [p[0] - r, p[1], p[2]], [p[0], p[1] - r, p[2]]];
    const top = [p[0], p[1], p[2] + r], bot = [p[0], p[1], p[2] - r];
    for (let i = 0; i < 4; i++) { gLine(pts[i], pts[(i + 1) % 4], c); gLine(pts[i], top, c); gLine(pts[i], bot, c); }
  }

  // Keys the camera is sitting on: their wire frustum would only scribble across the lens, so it is left out.
  function nearKeys() {
    const s = shot();
    if (s.kind === 'orbit') return 0;
    const p = cam.position, r2 = gizmoSize * gizmoSize * 2.6;
    let mask = 0;
    for (let i = 0; i < s.keys.length; i++) {
      const e = s.keys[i].eye;
      const dx = e[0] - p.x, dy = e[2] - p.y, dz = -e[1] - p.z;
      if (dx * dx + dy * dy + dz * dz < r2) mask |= 1 << i;
    }
    return mask;
  }

  function rebuildGizmo() {
    gizmoDirty = false;
    gN = 0;
    const s = shot();
    const src = editSource();
    const c = src?.compiled || null;
    let size = 1.4;
    if (c && isPlayable(c)) {
      const lin = { ...c, ease: 'linear' };
      const steps = c.kind === 'orbit' ? 72 : Math.min(360, (c.n - 1) * 18);
      const a = [0, 0, 0], ta = [0, 0, 0];
      let length = 0;
      for (let i = 0; i <= steps; i++) {
        sampleShot(lin, i / steps, gp);
        if (i) {
          length += Math.hypot(gp.eye[0] - a[0], gp.eye[1] - a[1], gp.eye[2] - a[2]);
          gLine(a, gp.eye, C_PATH);
          if (c.kind !== 'orbit' && i % 2 === 0) gLine(ta, gp.target, C_TGT);
        }
        a[0] = gp.eye[0]; a[1] = gp.eye[1]; a[2] = gp.eye[2];
        if (i % 2 === 0) { ta[0] = gp.target[0]; ta[1] = gp.target[1]; ta[2] = gp.target[2]; }
      }
      size = clamp(length * 0.035, 0.9, 6);
      if (c.kind === 'orbit') {
        const o = s.orbit;
        gDiamond(o.center, size * 0.5, C_TGT);
        for (const u of [0, 0.5, 1]) { sampleShot(lin, u, gp); gFrustum(gp.eye, gp.target, gp.fov, size, u === 0 ? C_SEL : C_KEY); }
        sampleShot(lin, 0, gp); gLine(o.center, gp.eye, C_DIM);
        sampleShot(lin, 1, gp); gLine(o.center, gp.eye, C_DIM);
      }
    }
    gizmoSize = size;
    gizmoMask = nearKeys();
    if (s.kind !== 'orbit') s.keys.forEach((k, i) => { if (!(gizmoMask & (1 << i))) gFrustum(k.eye, k.target, k.fov, i === selKey ? size * 1.25 : size, i === selKey ? C_SEL : C_KEY); });
    // Playhead marker where the camera would be at the current time (only when the camera has been moved off it).
    if (c && isPlayable(c) && tp.src && !tp.src.isRail) {
      sampleShot(c, tp.clock / s.duration, gp);
      if (Math.hypot(gp.eye[0] - cam.position.x, gp.eye[2] - cam.position.y, -gp.eye[1] - cam.position.z) > size * 1.6) gDiamond(gp.eye, size * 0.32, C_HEAD);
    }
    if (!gN) { gPos.fill(0, 0, 6); gCol.fill(0, 0, 6); }
    gizmoGeo.setDrawRange(0, Math.max(2, gN * 2));
    gizmoGeo.attributes.position.needsUpdate = true;
    gizmoGeo.attributes.color.needsUpdate = true;
  }

  function studioOpen(time) {
    const u = ui();
    if (u?.openDrawer) return u.openDrawer() === 'cinema';
    if (time - studioCheck > 0.3 || time < studioCheck) { studioCheck = time; studioCache = Boolean(panel?.root?.isConnected && panel.root.offsetParent); }
    return studioCache;
  }

  function updateGizmo(time) {
    const s = shot();
    const has = s.keys.length > 0 || (s.kind === 'orbit' && s.orbit);
    const want = Boolean(has && (gizmoForce ?? studioOpen(time)) && gizmoForce !== false && !tp.playing && !pan.on && !city.cleanCinema && !manual && !exp.off);
    if (want && !gizmoDirty && nearKeys() !== gizmoMask) gizmoDirty = true;
    if (want && gizmoDirty) rebuildGizmo();
    const vis = want || prewarm;
    if (gizmo.visible !== vis) { gizmo.visible = vis; viewer.dirty = true; }
  }

  // ---- DOM overlays (guides, transport, REC chip, export progress) ---------------------------------------------------
  let releaseStyles = () => {};
  let root = null;
  const dom = {};
  let panel = null;
  let resizeObs = null;

  const guideAspect = () => { if (!frame.guide) return 0; const [a, b] = frame.guide.split(':').map(Number); return a > 0 && b > 0 ? a / b : 0; };
  function frameAspect() { return guideAspect() || (canvas?.clientHeight ? canvas.clientWidth / canvas.clientHeight : 16 / 9); }

  function ibtn(name, title, onClick, cls = 'sm') {
    const b = button('', { cls: `dlc-cin-ibtn ${cls}`, title, onClick });
    b.setAttribute('aria-label', title);
    b.appendChild(icon(name));
    return b;
  }

  function buildOverlays() {
    if (!hasDom) return;
    root = dreamRoot(viewer);
    if (!root) return;
    releaseStyles = useDreamStyles();
    addDreamStyles('cinema', CSS);
    dom.guides = el('div', 'dlc-cin-guides', null, { hidden: true });
    dom.bars = [0, 1, 2, 3].map(() => el('div', 'dlc-cin-bar'));
    dom.frame = el('div', 'dlc-cin-frame');
    dom.thirds = el('div', 'dlc-cin-thirds', null, { hidden: true });
    dom.safeA = el('div', 'dlc-cin-safe', null, { hidden: true });
    dom.safeT = el('div', 'dlc-cin-safe t', null, { hidden: true });
    dom.tag = el('div', 'dlc-cin-tag');
    dom.frame.append(dom.thirds, dom.safeA, dom.safeT, dom.tag);
    dom.guides.append(...dom.bars, dom.frame);

    dom.transport = el('div', 'dlc-panel dlc-cin-transport', null, { hidden: true });
    dom.tPlay = ibtn('play', 'Play / pause', () => (tp.playing ? pause() : play()), 'sq primary');
    dom.tStop = ibtn('stop', 'Stop and hand the camera back', () => stop(), 'sq ghost');
    dom.tName = el('span', 'dlc-cin-tname');
    dom.tScrub = el('input', 'dlc-range plain', null, { type: 'range', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Scrub the shot' });
    dom.tScrub.oninput = () => seek(Number(dom.tScrub.value) / 1000);
    dom.tScrub.onchange = () => dom.tScrub.blur();
    dom.tTime = el('span', 'dlc-cin-time', '0:00 / 0:00');
    dom.transport.append(dom.tPlay, dom.tStop, dom.tName, dom.tScrub, dom.tTime);

    dom.rec = el('div', 'dlc-cin-rec', null, { hidden: true });
    dom.recText = el('span', null, 'REC 0:00');
    dom.rec.append(el('i'), dom.recText);

    dom.job = el('div', 'dlc-panel dlc-cin-job', null, { hidden: true });
    dom.jobText = el('div', 'dlc-sub', '');
    dom.jobMeter = el('i');
    const meter = el('div', 'dlc-meter');
    meter.appendChild(dom.jobMeter);
    dom.jobCancel = button('Cancel export', { cls: 'sm ghost', onClick: () => { if (exp.seq) exp.seq.cancel = true; } });
    dom.job.append(dom.jobText, meter, dom.jobCancel);

    root.append(dom.guides, dom.transport, dom.rec, dom.job);
    for (const n of [dom.transport, dom.job]) for (const evt of ['pointerdown', 'wheel', 'dblclick']) on(n, evt, (e) => e.stopPropagation());
    if (typeof ResizeObserver !== 'undefined' && canvas) { resizeObs = new ResizeObserver(() => layoutGuides()); resizeObs.observe(canvas); } else on(globalThis, 'resize', layoutGuides);
  }

  function layoutGuides() {
    if (!dom.guides) return;
    const show = Boolean(frame.guide || frame.thirds || frame.safe) && !city.cleanCinema;
    dom.guides.hidden = !show;
    if (!show || !canvas) return;
    const cr = canvas.getBoundingClientRect(), rr = root.getBoundingClientRect();
    const ox = cr.left - rr.left, oy = cr.top - rr.top, cw = cr.width, ch = cr.height;
    const a = guideAspect();
    let fw = cw, fh = ch;
    if (a) { if (a > cw / ch) fh = cw / a; else fw = ch * a; }
    const fx = ox + (cw - fw) / 2, fy = oy + (ch - fh) / 2;
    const rects = [[ox, oy, cw, fy - oy], [ox, fy + fh, cw, oy + ch - fy - fh], [ox, fy, fx - ox, fh], [fx + fw, fy, ox + cw - fx - fw, fh]];
    dom.bars.forEach((b, i) => {
      const [x, y, w, h] = rects[i];
      b.hidden = !a || w < 0.5 || h < 0.5;
      Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${Math.max(0, w)}px`, height: `${Math.max(0, h)}px` });
    });
    Object.assign(dom.frame.style, { left: `${fx}px`, top: `${fy}px`, width: `${fw}px`, height: `${fh}px` });
    dom.thirds.hidden = !frame.thirds;
    dom.safeA.hidden = dom.safeT.hidden = !frame.safe;
    dom.tag.textContent = frame.guide || '';
  }

  function setAspectGuide(id) {
    frame.guide = id && exportCfg.aspectGuides.includes(id) ? id : null;
    gizmoDirty = true;
    layoutGuides();
    syncFrame(); syncExport();
    viewer.dirty = true;
    return frame.guide;
  }

  function setFrameAid(name, onOff) {
    if (!['thirds', 'safe', 'drift'].includes(name)) return false;
    frame[name] = onOff == null ? !frame[name] : Boolean(onOff);
    layoutGuides();
    syncFrame();
    return frame[name];
  }

  /** Live lens: full-frame focal length in mm (or pass { fov }). */
  function setFocalLength(mm) {
    const fov = typeof mm === 'object' ? mm.fov : focalToFov(mm);
    if (!Number.isFinite(fov)) return false;
    setLens(fov);
    if (viewer.mode === 'walk') viewer.walkFov = liveFov;
    viewer.dirty = true;
    syncFrame();
    return liveFov;
  }

  function syncTransport() {
    if (!dom.transport) return;
    const src = tp.src;
    const active = Boolean(src && (tp.playing || tp.clock > 1e-3)) && !pan.on;
    const show = (active || pan.on) && !city.cleanCinema && !exp.seq && !studioOpenStrict();
    if (dom.transport.hidden === show) dom.transport.hidden = !show;
    if (dom.rec) { const r = Boolean(exp.rec); if (dom.rec.hidden === r) dom.rec.hidden = !r; }
    if (!show) return;
    const playIcon = tp.playing ? 'pause' : 'play';
    if (dom.tPlay.dataset.icon !== playIcon) { dom.tPlay.dataset.icon = playIcon; dom.tPlay.replaceChildren(icon(playIcon)); }
    dom.tPlay.disabled = pan.on;
    const name = pan.on ? `Slow pan · ${(PAN_MODES.find(([id]) => id === pan.mode) || [])[1] || ''}` : (src?.label || '').replace(/\s*\(.*\)$/, '');
    if (dom.tName.textContent !== name) dom.tName.textContent = name;
    const d = src?.shot.duration || 0;
    const text = pan.on ? fmtClock(pan.t) : `${fmtClock(tp.clock)} / ${fmtClock(d)}`;
    if (dom.tTime.textContent !== text) dom.tTime.textContent = text;
    dom.tScrub.disabled = pan.on;
    if (!pan.on && d && document.activeElement !== dom.tScrub) dom.tScrub.value = String(Math.round((tp.clock / d) * 1000));
  }

  // ---- still capture / recording / frame sequence ---------------------------------------------------------------------
  function glMaxDim() {
    const r = viewer.renderer;
    let m = r?.capabilities?.maxTextureSize || 4096;
    try {
      const gl = r.getContext();
      const vp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);
      if (vp) m = Math.min(m, vp[0], vp[1]);
      m = Math.min(m, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || m);
    } catch { /* keep the texture limit */ }
    return m;
  }

  /** Output size for a still / clip: scale number (canvas multiples), '4k', or [w, h]; cropped to the aspect guide. */
  function outputSize(mode) {
    const cw = Math.max(1, canvas.clientWidth), ch = Math.max(1, canvas.clientHeight);
    const a = guideAspect();
    let w, h;
    const box = mode === '4k' ? [3840, 2160] : (Array.isArray(mode) ? mode : null);
    if (box) {
      const [rw, rh] = box;
      const aa = a || rw / rh;
      if (aa >= rw / rh) { w = rw; h = rw / aa; } else if (aa >= 1) { h = rh; w = rh * aa; } else { w = rh; h = rh / aa; }
    } else {
      const s = clamp(Number(mode) || 1, 0.25, 8);
      w = cw; h = ch;
      if (a) { if (a > cw / ch) h = cw / a; else w = ch * a; }
      w *= s; h *= s;
    }
    return [even(w), even(h)];
  }

  function fitsGpu(w, h) {
    const m = glMaxDim();
    return w <= m && h <= m && w * h <= MAX_STILL_PIXELS * 1.02;
  }

  function beginOffscreen(w, h) {
    const r = viewer.renderer;
    if (!r || !viewer.composer || !viewer.resize) return false;
    if (viewer.resized) viewer.resize();
    const ca = Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight);
    if (!exp.off) liveFov = cam.fov;
    exp.off = { w, h, tan: Math.min(1, ca / (w / h)), fit: canvas.style.objectFit };
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    viewer.composer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.fov = lensFov(liveFov);
    cam.updateProjectionMatrix();
    const gl = r.getContext();
    return gl.drawingBufferWidth === w && gl.drawingBufferHeight === h && !gl.isContextLost?.();
  }

  function endOffscreen() {
    if (!exp.off) return;
    canvas.style.objectFit = exp.off.fit || '';
    exp.off = null;
    cam.fov = liveFov;
    viewer.resize?.(); // restores pixel ratio, drawing buffer, composer targets and camera aspect in one place
    cam.updateProjectionMatrix();
    lc.water?.invalidateReflection?.();
    viewer.dirty = true;
  }

  // One frame of the viewer's own loop, driven by hand (identical order: world update, vegetation, lights, composer).
  function renderManual(dt) {
    manual = true;
    try {
      viewer.time = (viewer.time || 0) + dt;
      if (viewer.mode === 'solid') { viewer.adapt?.(dt); viewer.updateProbe?.(); }
      lc.water?.invalidateReflection?.();
      if (lc.updateWorld && lc.group?.visible !== false) lc.updateWorld(dt, viewer.time);
      viewer.vegetation?.update?.(viewer.time, cam);
      viewer.updateLights?.(false, null, dt);
      viewer.composer.render(dt);
    } finally { manual = false; }
  }

  const grabPng = () => new Promise((resolve) => {
    try { if (canvas.toBlob) canvas.toBlob((b) => resolve(b), 'image/png'); else resolve(null); } catch { resolve(null); }
  });

  function download(blob, name) {
    if (!hasDom || !blob || typeof URL === 'undefined' || !URL.createObjectURL) return false;
    try {
      const url = URL.createObjectURL(blob);
      const a = el('a', null, null, { href: url, download: name, style: { display: 'none' } });
      document.body.appendChild(a);
      a.click();
      a.remove();
      later(() => URL.revokeObjectURL(url), 5000);
      return true;
    } catch { return false; }
  }

  const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
  const slug = (s) => String(s || 'shot').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'shot';

  async function renderStill(w, h) {
    let blobP = null;
    let ok = false;
    const gl = viewer.renderer.getContext();
    const gizmoWas = gizmo.visible;
    gizmo.visible = false;
    try {
      ok = beginOffscreen(w, h);
      if (ok) {
        while (gl.getError() !== gl.NO_ERROR) { /* drain stale errors */ }
        renderManual(1 / 60);
        ok = gl.getError() !== gl.OUT_OF_MEMORY && !gl.isContextLost?.();
        if (ok) blobP = grabPng(); // the bitmap is snapshotted synchronously; only the PNG encode is deferred
      }
    } catch (err) {
      ok = false;
      console.warn('[dream-city] still capture failed', err);
    } finally {
      endOffscreen();
      gizmo.visible = gizmoWas;
    }
    const blob = ok ? await blobP : null;
    return blob || null;
  }

  /** PNG of the current view at 1x / 2x canvas size or '4k' (3840 wide); honours the aspect guide. Resolves to a report. */
  async function captureStill(scale = 1, { download: save = true } = {}) {
    if (exp.busy || exp.seq || !viewer.composer || !viewer.resize || !canvas?.toBlob) {
      if (!exp.busy && !exp.seq) notify('Still capture is not available in this browser.');
      return { ok: false, reason: exp.busy || exp.seq ? 'busy' : 'unsupported' };
    }
    exp.busy = true;
    const wanted = String(scale).toLowerCase() === '4k' || scale === 4 ? '4k' : (Array.isArray(scale) ? scale : (Number(scale) || 1));
    const ladder = wanted === '4k' ? ['4k', 2, 1] : (Array.isArray(wanted) ? [wanted, 2, 1] : (wanted > 1 ? [wanted, Math.max(1, wanted / 2), 1] : [wanted]));
    let result = { ok: false, reason: 'failed' };
    try {
      for (let i = 0; i < ladder.length; i++) {
        const [w, h] = outputSize(ladder[i]);
        if (!fitsGpu(w, h)) continue;
        const blob = await renderStill(w, h);
        if (!blob) continue;
        const name = `dream-lake-city-${w}x${h}-${stamp()}.png`;
        result = { ok: true, width: w, height: h, bytes: blob.size, blob, name, fellBack: i > 0, requested: wanted === '4k' ? '4k' : String(wanted) };
        if (save) download(blob, name);
        notify(i > 0
          ? `This GPU could not render ${wanted === '4k' ? '4K' : `${wanted}x`} — saved ${w}×${h} instead.`
          : `Still saved · ${w}×${h} PNG (${(blob.size / 1048576).toFixed(1)} MB)`);
        break;
      }
      if (!result.ok) notify('The still could not be captured on this device.');
    } finally { exp.busy = false; }
    return result;
  }

  function recorderMime() {
    const MR = globalThis.MediaRecorder;
    if (!MR || !canvas?.captureStream) return null;
    const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4;codecs=avc1.640028', 'video/mp4'];
    return types.find((t) => { try { return MR.isTypeSupported?.(t); } catch { return false; } }) || '';
  }

  const exportSupport = () => ({
    still: Boolean(viewer.composer && viewer.resize && canvas?.toBlob),
    record: recorderMime() !== null,
    sequence: Boolean(viewer.composer && viewer.resize && canvas?.toBlob && typeof globalThis.showDirectoryPicker === 'function'),
  });

  const chosenSize = () => (exp.res >= 0 && exportCfg.resolutions[exp.res] ? outputSize(exportCfg.resolutions[exp.res]) : outputSize(1));

  /** Record the shot in real time (canvas.captureStream + MediaRecorder). Auto-stops at the end of the shot. */
  function startRecording({ fps = exp.fps, size = exp.res >= 0 ? chosenSize() : null, download: save = true } = {}) {
    if (exp.rec || exp.seq || exp.busy) return false;
    const mime = recorderMime();
    if (mime === null) { notify('Clip recording needs MediaRecorder — try a Chromium or Firefox based browser.'); return false; }
    const src = tp.src?.isRail ? tp.src : useEditSource();
    const auto = Boolean(src && isPlayable(src.compiled)) && !pan.on;
    let rec;
    try {
      if (size && fitsGpu(size[0], size[1])) {
        if (!beginOffscreen(size[0], size[1])) { endOffscreen(); size = null; } else canvas.style.objectFit = 'contain';
      } else size = null;
      const stream = canvas.captureStream(fps);
      const px = size ? size[0] * size[1] : canvas.width * canvas.height;
      const opts = { videoBitsPerSecond: Math.round(clamp(px * 8, 8e6, 6e7)) };
      if (mime) opts.mimeType = mime;
      const mr = new globalThis.MediaRecorder(stream, opts);
      const chunks = [];
      rec = exp.rec = { mr, stream, chunks, auto, size, t0: performance.now(), save, done: null, last: '' };
      rec.done = new Promise((resolve) => {
        mr.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
        mr.onerror = () => resolve(null);
        mr.onstop = () => {
          try { stream.getTracks().forEach((t) => t.stop()); } catch { /* already ended */ }
          const type = (mr.mimeType || mime || 'video/webm').split(';')[0];
          const blob = chunks.length ? new Blob(chunks, { type }) : null;
          const name = `dream-lake-city-${slug(src?.label)}-${stamp()}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
          if (blob && rec.save && !disposed) { download(blob, name); notify(`Clip saved · ${name} (${(blob.size / 1048576).toFixed(1)} MB)`); }
          resolve(blob ? { blob, bytes: blob.size, name, type } : null);
        };
      });
      mr.start(1000);
    } catch (err) {
      console.warn('[dream-city] recording failed to start', err);
      exp.rec = null;
      endOffscreen();
      notify('Recording could not start in this browser.');
      return false;
    }
    if (auto) startSource(src, 0);
    syncPlayState();
    return true;
  }

  /** Stop the recorder; resolves to { blob, bytes, name, type } (or null). */
  function stopRecording() {
    const rec = exp.rec;
    if (!rec) return Promise.resolve(null);
    exp.rec = null;
    try { if (rec.mr.state !== 'inactive') rec.mr.stop(); } catch { /* recorder already stopped */ }
    if (rec.size) endOffscreen();
    syncPlayState();
    return rec.done;
  }

  /**
   * Deterministic frame-sequence export: every frame of the shot at `fps`, rendered at `size` and written as
   * frame_00001.png … through a directory handle (File System Access API) or an `onFrame(blob, index, name)` sink.
   */
  async function exportSequence({ fps = exp.fps, size = chosenSize(), dir = null, onFrame = null, maxFrames = 0 } = {}) {
    if (exp.seq || exp.rec || exp.busy) return { ok: false, reason: 'busy' };
    const src = tp.src?.isRail ? tp.src : useEditSource();
    if (!src || !isPlayable(src.compiled)) { notify('Build a shot first: add two keyframes or choose an authored rail.'); return { ok: false, reason: 'no-shot' }; }
    if (!viewer.composer || !viewer.resize || !canvas?.toBlob) { notify('Frame export is not available in this browser.'); return { ok: false, reason: 'unsupported' }; }
    if (!dir && !onFrame) {
      if (typeof globalThis.showDirectoryPicker !== 'function') {
        notify('Frame-sequence export needs the File System Access API: open the studio over http(s) in Chrome or Edge. Record clip and Capture still work everywhere.', 7000);
        return { ok: false, reason: 'unsupported' };
      }
      try { dir = await globalThis.showDirectoryPicker({ mode: 'readwrite', id: 'dream-lake-city-frames' }); } catch { return { ok: false, reason: 'cancelled' }; }
    }
    let [w, h] = size;
    if (!fitsGpu(w, h)) { [w, h] = outputSize(2); notify(`This GPU cannot render the chosen size — exporting ${w}×${h}.`); }
    const d = src.shot.duration;
    const total = Math.floor(d * fps + 1e-6) + 1;
    const count = maxFrames > 0 ? Math.min(total, maxFrames) : total;
    const seq = exp.seq = { cancel: false, i: 0, n: count, w, h };
    const wasPaused = viewer.paused;
    const keep = { clock: tp.clock, playing: tp.playing };
    let written = 0;
    let error = null;
    if (tp.playing) haltPlayback('stop');
    if (pan.on) slowPan(false);
    const gizmoWas = gizmo.visible;
    gizmo.visible = false;
    viewer.paused = true; // freeze the viewer's own loop: every frame below is rendered by hand
    takeCamera();
    syncPlayState();
    try {
      if (!beginOffscreen(w, h)) throw new Error('offscreen size rejected');
      canvas.style.objectFit = 'contain';
      const gl = viewer.renderer.getContext();
      for (let i = 0; i < count && !seq.cancel && !disposed; i++) {
        seq.i = i;
        tp.clock = Math.min(d, i / fps);
        applyAt(false);
        lc._updateAdaptiveShadow?.(true);
        renderManual(1 / fps);
        if (gl.isContextLost?.()) throw new Error('WebGL context lost');
        const blob = await grabPng();
        if (!blob) throw new Error('frame could not be read');
        const name = `frame_${String(i + 1).padStart(5, '0')}.png`;
        if (onFrame) await onFrame(blob, i, name);
        if (dir) {
          const fh = await dir.getFileHandle(name, { create: true });
          const ws = await fh.createWritable();
          await ws.write(blob);
          await ws.close();
        }
        written++;
        if (dom.job) {
          dom.jobText.textContent = `Rendering frame ${i + 1} / ${count} · ${w}×${h} · ${fps} fps`;
          dom.jobMeter.style.width = `${(((i + 1) / count) * 100).toFixed(1)}%`;
        }
      }
      if (dir && written) {
        const fh = await dir.getFileHandle('shot.json', { create: true });
        const ws = await fh.createWritable();
        await ws.write(JSON.stringify({ format: 'floorforge.dreamLakeCity.sequence', shot: src.shot, fps, width: w, height: h, frames: written,
          ffmpeg: `ffmpeg -framerate ${fps} -i frame_%05d.png -c:v libx264 -pix_fmt yuv420p -crf 14 ${slug(src.label)}.mp4` }, null, 1));
        await ws.close();
      }
    } catch (err) {
      error = String(err?.message || err);
      console.warn('[dream-city] frame-sequence export stopped', err);
    } finally {
      exp.seq = null;
      viewer.paused = wasPaused;
      endOffscreen();
      gizmo.visible = gizmoWas;
      tp.clock = keep.clock;
      if (!disposed) { applyAt(true); releaseCamera(); syncPlayState(); }
    }
    const ok = !error && written === count;
    notify(ok ? `Frame sequence saved · ${written} PNG frames at ${w}×${h}, ${fps} fps`
      : (seq.cancel ? `Export cancelled after ${written} frames.` : `Export stopped after ${written} frames (${error || 'unknown error'}).`), 6000);
    return { ok, frames: written, total: count, width: w, height: h, fps, cancelled: seq.cancel, error };
  }

  // ---- panel --------------------------------------------------------------------------------------------------------
  const noop = () => {};
  let syncPostcards = noop, syncRails = noop, syncEditor = noop, syncKeys = noop, syncPanUi = noop, syncFrame = noop, syncExport = noop, drawTimeline = noop;

  function syncPlayState() {
    syncTransport();
    syncRails();
    syncEditor();
    syncPanUi();
    syncExport();
    if (dom.job) dom.job.hidden = !exp.seq;
    gizmoDirty = true;
    viewer.dirty = true;
  }

  function seg(options, onPick, cls = 'sm') {
    const row = el('div', 'dlc-row');
    const btns = options.map(([id, label, title]) => {
      const b = button(label, { cls, title, onClick: () => onPick(id) });
      row.appendChild(b);
      return [id, b];
    });
    return { el: row, set(v) { for (const [id, b] of btns) { const o = id === v; b.classList.toggle('is-on', o); b.setAttribute('aria-pressed', o ? 'true' : 'false'); } } };
  }

  function field(label, control, readout) {
    const row = el('div', readout === undefined ? 'dlc-cin-field two' : 'dlc-cin-field');
    row.append(el('span', 'dlc-sub', label), control);
    if (readout !== undefined) row.appendChild(readout);
    return row;
  }

  function range(min, max, step, onInput) {
    const r = el('input', 'dlc-range plain', null, { type: 'range', min, max, step });
    r.oninput = () => onInput(Number(r.value));
    r.onchange = () => r.blur();
    return r;
  }

  function numInput(min, max, step, onChange) {
    const n = el('input', 'dlc-input dlc-cin-num', null, { type: 'number', min, max, step });
    n.onchange = () => { onChange(n.value); n.blur(); };
    n.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') n.blur(); };
    return n;
  }

  function select(options, onChange) {
    const s = el('select', 'dlc-select');
    for (const [v, label] of options) s.appendChild(el('option', null, label, { value: String(v) }));
    s.onchange = () => { onChange(s.value); s.blur(); };
    return s;
  }

  const setVal = (input, v) => { if (hasDom && document.activeElement !== input && input.value !== String(v)) input.value = String(v); };

  function mountPanel(container) {
    if (!hasDom || !container) return null;
    panel?.root?.remove();
    panel?.ro?.disconnect();
    const P = panel = { root: el('div', 'dlc-cin-panel'), sections: {} };
    const section = (id, title) => { const h = el('div', 'dlc-h2', title); P.sections[id] = h; P.root.appendChild(h); return h; };
    for (const evt of ['pointerdown', 'wheel', 'dblclick', 'contextmenu']) on(P.root, evt, (e) => e.stopPropagation());

    // -- hero: Clean Cinema ------------------------------------------------------------------------------------------
    const hero = el('div', 'dlc-cin-hero');
    hero.append(
      button('Clean Cinema Mode', { cls: 'primary dlc-cin-wide', kbd: 'Z', title: 'Hide every panel, button and prompt — only the film remains. Esc or Z brings the studio back.', onClick: () => city.setCleanCinema?.(true) }),
      el('div', 'dlc-sub', 'Frame a view, press \\ to drop keyframes, then play, record or export up to 4K.'),
    );
    const nav = el('div', 'dlc-cin-nav');
    for (const [id, label] of [['postcards', 'Postcards'], ['rails', 'Rails'], ['path', 'Path editor'], ['pan', 'Slow pan'], ['frame', 'Frame'], ['export', 'Export']]) {
      nav.appendChild(button(label, { cls: 'sm ghost', onClick: () => P.sections[id]?.scrollIntoView?.({ block: 'start', behavior: 'smooth' }) }));
    }
    P.root.append(hero, nav);

    // -- postcards -------------------------------------------------------------------------------------------------
    section('postcards', 'Postcard cameras');
    const filters = [['dream', `Dream Lake City · ${postcardList.filter((p) => p.dream).length}`], ...DREAM_GROUPS.map(([g]) => [g, g]), ['classic', `Classic · ${postcardList.filter((p) => !p.dream).length}`], ...CLASSIC_GROUPS.map(([g]) => [g, g])]
      .filter(([id]) => id === 'dream' || id === 'classic' || postcardList.some((p) => p.group === id));
    const pcSeg = seg(filters, (id) => { pcFilter = id; P.pcBuilt = null; syncPostcards(); });
    const pcNav = el('div', 'dlc-row');
    P.pcNow = el('span', 'dlc-sub dlc-grow', 'Pick a postcard, or step through them');
    pcNav.append(button('Prev', { cls: 'sm', kbd: '[', onClick: () => stepPostcard(-1) }), button('Next', { cls: 'sm', kbd: ']', onClick: () => stepPostcard(1) }), P.pcNow);
    P.pcGrid = el('div', 'dlc-cin-pcgrid');
    P.pcCards = new Map();
    P.root.append(pcSeg.el, pcNav, P.pcGrid);
    syncPostcards = () => {
      pcSeg.set(pcFilter);
      if (P.pcBuilt !== pcFilter) {
        P.pcBuilt = pcFilter;
        P.pcCards.clear();
        const list = postcardList.filter((p) => (pcFilter === 'dream' ? p.dream : pcFilter === 'classic' ? !p.dream : p.group === pcFilter));
        P.pcGrid.replaceChildren(...list.map((p) => {
          const card = el('div', 'dlc-card is-click dlc-cin-pc', null, { title: `${p.label} — click to fly there`, role: 'button' });
          card.append(el('div', 'dlc-card-title', p.label), el('span', p.dream ? 'dlc-chip gold' : 'dlc-chip', p.group));
          const add = button('', { cls: 'ghost dlc-cin-pcadd', title: 'Go there and add it as a keyframe', onClick: () => { if (gotoPostcard(p.id)) addKeyframe(); } });
          add.setAttribute('aria-label', `Add ${p.label} as a keyframe`);
          add.appendChild(icon('plus', 11));
          card.appendChild(add);
          card.onclick = () => gotoPostcard(p.id);
          P.pcCards.set(p.id, card);
          return card;
        }));
      }
      const cur = postcardList[pcIndex];
      for (const [id, card] of P.pcCards) card.classList.toggle('is-active', id === cur?.id);
      P.pcNow.textContent = cur ? `${pcIndex + 1} / ${postcardList.length} · ${cur.label}` : `${postcardList.length} cameras · click a card to fly there`;
    };

    // -- authored rails ------------------------------------------------------------------------------------------------
    section('rails', 'Authored camera rails');
    const railList = el('div', 'dlc-list');
    P.rails = [...railSources.values()].map((r) => {
      const card = el('div', 'dlc-card is-click dlc-cin-rail', null, { title: `Play “${r.label}”`, role: 'button' });
      const playB = ibtn('play', `Play ${r.label}`, () => (tp.src?.id === r.id && tp.playing ? pause() : (tp.src?.id === r.id && tp.clock > 0 && tp.clock < r.shot.duration ? play() : playRail(r.id))), 'sq primary');
      const body = el('div', 'dlc-col', null, { style: { gap: '4px' } });
      const chips = el('div', 'dlc-row', null, { style: { gap: '5px' } });
      chips.append(el('span', 'dlc-chip gold', r.shot.kind), el('span', 'dlc-chip', `${Math.round(r.shot.duration)} s`));
      if (r.grade) chips.appendChild(el('span', 'dlc-chip', r.grade));
      body.append(el('div', 'dlc-card-title', r.label.replace(/\s*\(.*\)$/, '')), chips);
      const edit = button('Edit copy', { cls: 'sm ghost', title: 'Copy this rail into the active shot of the path editor', onClick: () => editRail(r.id) });
      const bar = el('i');
      const meter = el('div', 'dlc-meter', null, { hidden: true });
      meter.appendChild(bar);
      card.append(playB, body, edit, meter);
      card.onclick = () => playRail(r.id);
      railList.appendChild(card);
      return { r, card, playB, bar, meter };
    });
    if (!P.rails.length) railList.appendChild(el('div', 'dlc-faint', 'This city ships without authored rails.'));
    P.root.appendChild(railList);
    syncRails = () => {
      for (const it of P.rails) {
        const active = tp.src?.id === it.r.id;
        it.card.classList.toggle('is-active', active);
        it.meter.hidden = !active;
        const ic = active && tp.playing ? 'pause' : 'play';
        if (it.playB.dataset.icon !== ic) { it.playB.dataset.icon = ic; it.playB.replaceChildren(icon(ic)); }
        if (active) it.bar.style.width = `${((tp.clock / it.r.shot.duration) * 100).toFixed(1)}%`;
      }
    };

    // -- path editor ---------------------------------------------------------------------------------------------------
    section('path', 'Path editor & keyframe timeline');
    const shotSeg = seg(shots.map((_, i) => [i, String(i + 1), `Shot slot ${i + 1}`]), (i) => selectShot(i), 'sm');
    const nameIn = el('input', 'dlc-input dlc-cin-text', null, { type: 'text', maxLength: 40, 'aria-label': 'Shot name', placeholder: 'Shot name' });
    nameIn.onchange = () => { shot().name = nameIn.value.trim().slice(0, 40) || `Shot ${slot + 1}`; nameIn.blur(); touchShot(); };
    nameIn.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') nameIn.blur(); };
    const shotRow = el('div', 'dlc-row', null, { style: { flexWrap: 'nowrap' } });
    shotSeg.el.style.flexWrap = 'nowrap';
    nameIn.style.flex = '1 1 auto';
    shotRow.append(shotSeg.el, nameIn);
    const kindSeg = seg([['dolly', 'Dolly spline', 'Free camera through every keyframe, honouring key times'], ['rail', 'Rail', 'The same track ridden at one constant speed'], ['orbit', 'Orbit', 'Circle a subject — generated from the current view']], (k) => setKind(k));

    const tl = el('canvas', 'dlc-cin-tl', null, { 'aria-label': 'Keyframe timeline: drag the playhead to scrub, drag a diamond to retime a keyframe' });
    P.tl = tl;
    const transport = el('div', 'dlc-row');
    P.playB = ibtn('play', 'Play / pause the shot (Enter)', () => (tp.playing && !tp.src?.isRail ? pause() : startSource(useEditSource())), 'sq primary');
    P.timeEl = el('span', 'dlc-cin-time dlc-grow', '0:00.0 / 0:08.0');
    transport.append(
      ibtn('prev', 'Previous frame (,)', () => stepFrame(-1), 'sq'), P.playB, ibtn('next', 'Next frame (.)', () => stepFrame(1), 'sq'),
      ibtn('stop', 'Stop and rewind', () => stop(), 'sq ghost'), P.timeEl,
    );
    const addB = button('Add keyframe', { cls: 'primary', kbd: '\\', title: 'Capture the current view as a keyframe (at the playhead, or appended)', onClick: () => addKeyframe() });
    addB.classList.add('dlc-cin-lbtn');
    addB.prepend(icon('key', 11));
    transport.appendChild(addB);

    const durIn = numInput(1, 600, 0.5, (v) => setDuration(v));
    const durRange = range(2, 120, 0.5, (v) => setDuration(v));
    const easeSel = select(EASES.map((e) => [e, EASE_LABEL[e]]), (v) => setEase(v));
    const loopSel = select([['none', 'Play once'], ['loop', 'Loop'], ['pingpong', 'Ping-pong']], (v) => setLoop(v));
    const speedSel = select(SPEEDS.map((s) => [s, `${s}×`]), (v) => setSpeed(v));
    const fpsSel = select(exportCfg.fps.map((f) => [f, `${f} fps`]), (v) => setFps(v));
    const opts = el('div', 'dlc-cin-box');
    const pair = (a, b) => { const r = el('div', 'dlc-row', null, { style: { flexWrap: 'nowrap' } }); a.style.flex = b.style.flex = '1 1 0'; a.style.minWidth = b.style.minWidth = '0'; r.append(a, b); return r; };
    opts.append(field('Duration', durRange, durIn), field('Shot ease', pair(easeSel, loopSel)), field('Speed · step', pair(speedSel, fpsSel)));

    // keys
    P.keyHint = el('div', 'dlc-faint', '');
    P.keyList = el('div', 'dlc-cin-keys dlc-scroll');
    P.keyBox = el('div', 'dlc-cin-box', null, { hidden: true });
    P.keyTitle = el('div', 'dlc-card-title', 'Keyframe');
    const kTime = numInput(0, 600, 0.1, (v) => { const s = shot(); if (setKeyTime(selKey, Number(v) / s.duration)) seekEdit(s.keys[selKey].t); else syncKeys(); });
    const kLensOut = el('span', 'dlc-faint', '');
    const kLens = range(12, 135, 1, (mm) => { setKeyProp(selKey, 'fov', focalToFov(mm)); });
    const kRollOut = el('span', 'dlc-faint', '');
    const kRoll = range(-20, 20, 0.5, (deg) => { setKeyProp(selKey, 'roll', deg); kRollOut.textContent = `${deg.toFixed(1)}°`; });
    const kEase = select(EASES.map((e) => [e, e === 'linear' ? 'Even speed' : EASE_LABEL[e]]), (v) => setKeyProp(selKey, 'ease', v));
    const kBtns = el('div', 'dlc-row');
    const kEarlier = ibtn('left', 'Swap with the previous keyframe', () => moveKeyframe(selKey, -1), 'sq sm');
    const kLater = ibtn('right', 'Swap with the next keyframe', () => moveKeyframe(selKey, 1), 'sq sm');
    kBtns.append(
      button('Re-capture', { cls: 'sm', title: 'Replace this keyframe with the current view', onClick: () => updateKeyframe(selKey) }),
      kEarlier, kLater,
      el('span', 'dlc-grow'),
      button('Delete', { cls: 'sm ghost', title: 'Delete this keyframe', onClick: () => removeKeyframe(selKey) }),
    );
    P.keyBox.append(P.keyTitle, field('Time (s)', kTime, el('span', 'dlc-faint', '')), field('Lens', kLens, kLensOut), field('Roll', kRoll, kRollOut), field('Leaving ease', kEase), kBtns);

    // orbit
    P.orbitBox = el('div', 'dlc-cin-box', null, { hidden: true });
    const oIn = {};
    const oField = (prop, label, min, max, step, ph) => { const n = numInput(min, max, step, (v) => setOrbitProp(prop, v)); if (ph) n.placeholder = ph; oIn[prop] = n; return field(label, n, el('span', 'dlc-faint', prop.startsWith('fov') ? '°' : (prop.endsWith('Deg') ? '°' : 'm'))); };
    const oBtns = el('div', 'dlc-row');
    oBtns.append(
      button('Orbit from current view', { cls: 'sm', title: 'Centre on what you are looking at, start from where you stand', onClick: () => orbitFromCurrentView() }),
      button('Reverse', { cls: 'sm ghost', title: 'Flip the direction of travel', onClick: () => setOrbitProp('sweepDeg', -(shot().orbit?.sweepDeg || 90)) }),
      button('Bake to keys', { cls: 'sm ghost', title: 'Convert the orbit into five editable dolly keyframes', onClick: () => bakeOrbit(5) }),
    );
    P.orbitBox.append(el('div', 'dlc-card-title', 'Orbit'), oField('radius', 'Radius', 0.5, 900, 0.5), oField('height', 'Eye height', -5, 400, 0.5), oField('sweepDeg', 'Sweep', -1440, 1440, 5),
      oField('radiusEnd', 'End radius', 0.5, 900, 0.5, 'same'), oField('heightEnd', 'End height', -5, 400, 0.5, 'same'), oBtns);

    // shot actions
    const cleanPlay = button('Play in Clean Cinema Mode', { cls: 'primary dlc-cin-wide', title: 'Hide the whole interface, play the shot, then bring the studio back', onClick: () => playClean() });
    const io = el('div', 'dlc-row');
    const area = el('textarea', 'dlc-input dlc-cin-area', null, { hidden: true, spellcheck: false, placeholder: 'Paste shot JSON here, then press “Load pasted JSON”', 'aria-label': 'Shot JSON' });
    area.onkeydown = (e) => e.stopPropagation();
    const loadB = button('Load pasted JSON', { cls: 'sm primary', onClick: () => { const ok = importJSON(area.value); notify(ok ? 'Shots imported.' : 'That is not valid shot JSON.'); if (ok) { area.hidden = loadB.hidden = true; } } });
    loadB.hidden = true;
    io.append(
      button('Copy JSON', { cls: 'sm', title: 'Copy all shots to the clipboard', onClick: () => copyJSON(area, loadB) }),
      button('Download .json', { cls: 'sm', onClick: () => download(new Blob([exportJSON()], { type: 'application/json' }), `dream-lake-city-shots-${stamp()}.json`) }),
      button('Import…', { cls: 'sm', title: 'Paste shot JSON', onClick: () => { area.hidden = loadB.hidden = !area.hidden; if (!area.hidden) area.value = ''; } }),
      el('span', 'dlc-grow'),
      button('Clear shot', { cls: 'sm ghost', title: 'Remove every keyframe of this shot', onClick: () => clearKeyframes() }),
    );
    P.root.append(shotRow, kindSeg.el, tl, transport, opts, P.keyHint, P.keyList, P.keyBox, P.orbitBox, cleanPlay, io, area, loadB);

    syncKeys = () => {
      const s = shot();
      const orbit = s.kind === 'orbit';
      P.keyList.hidden = orbit || !s.keys.length;
      P.orbitBox.hidden = !orbit || !s.orbit;
      if (!orbit) {
        P.keyList.replaceChildren(...s.keys.map((k, i) => {
          const row = el('div', i === selKey ? 'dlc-cin-key is-active' : 'dlc-cin-key', null, { role: 'button', title: 'Select and jump to this keyframe' });
          const go = ibtn('aim', `Jump to keyframe ${i + 1}`, () => selectKey(i), 'sq sm ghost');
          row.append(el('b', null, String(i + 1)), el('span', 'dlc-sub', `${(k.t * s.duration).toFixed(1)} s · ${Math.round(fovToFocal(k.fov))} mm${k.ease !== 'linear' ? ` · ${EASE_LABEL[k.ease].toLowerCase()}` : ''}`), go);
          row.onclick = () => selectKey(i);
          return row;
        }));
      }
      const k = orbit ? null : s.keys[selKey];
      P.keyBox.hidden = !k;
      if (k) {
        P.keyTitle.textContent = `Keyframe ${selKey + 1} of ${s.keys.length}`;
        setVal(kTime, (k.t * s.duration).toFixed(2));
        kTime.disabled = s.kind === 'rail' || selKey === 0 || selKey === s.keys.length - 1;
        setVal(kLens, Math.round(clamp(fovToFocal(k.fov), 12, 135)));
        kLensOut.textContent = `${Math.round(fovToFocal(k.fov))} mm`;
        setVal(kRoll, k.roll || 0);
        kRollOut.textContent = `${(k.roll || 0).toFixed(1)}°`;
        setVal(kEase, k.ease);
        kEase.disabled = s.kind === 'rail' || selKey === s.keys.length - 1;
        kEarlier.disabled = selKey === 0;
        kLater.disabled = selKey === s.keys.length - 1;
      }
      if (orbit && s.orbit) for (const [prop, input] of Object.entries(oIn)) setVal(input, s.orbit[prop] == null ? '' : +Number(s.orbit[prop]).toFixed(2));
      P.keyHint.textContent = orbit
        ? 'Orbit circles the look-at point of the view it was created from.'
        : (s.keys.length === 0 ? 'No keyframes yet. Frame a view (or pick a postcard) and press \\ — two keys make a move.'
          : s.keys.length === 1 ? 'One keyframe. Move the camera and press \\ again.'
            : `${s.keys.length} keyframes · drag a diamond on the timeline to retime it.`);
      drawTimeline();
    };

    syncEditor = () => {
      const s = shot();
      shotSeg.set(slot);
      setVal(nameIn, s.name);
      kindSeg.set(s.kind);
      setVal(durIn, +s.duration.toFixed(2));
      setVal(durRange, s.duration);
      setVal(easeSel, s.ease);
      setVal(loopSel, s.loop);
      setVal(speedSel, tp.speed);
      setVal(fpsSel, tp.fps);
      const mine = Boolean(tp.src && !tp.src.isRail);
      const ic = mine && tp.playing ? 'pause' : 'play';
      if (P.playB.dataset.icon !== ic) { P.playB.dataset.icon = ic; P.playB.replaceChildren(icon(ic)); }
      const clock = mine ? tp.clock : 0;
      P.timeEl.textContent = `${fmtTime(clock)} / ${fmtTime(s.duration)} · f${Math.round(clock * tp.fps)}`;
      cleanPlay.disabled = !isPlayable(editSource()?.compiled);
      drawTimeline();
    };

    // timeline (canvas 2D): ruler in seconds, key diamonds, playhead, loop band
    const tlState = { w: 0, h: 0, drag: null, last: -1 };
    const TL_PAD = 14;
    const keyTimes = () => { const s = shot(); const c = s.kind === 'orbit' ? null : editSource()?.compiled; return s.kind === 'orbit' ? [] : s.keys.map((k, i) => (c?.T ? c.T[i] : k.t)); };
    drawTimeline = () => {
      const g = tl.getContext?.('2d');
      if (!g || !tl.isConnected) return;
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
      const w = tl.clientWidth, h = tl.clientHeight;
      if (!w || !h) return;
      if (tl.width !== Math.round(w * dpr) || tl.height !== Math.round(h * dpr)) { tl.width = Math.round(w * dpr); tl.height = Math.round(h * dpr); }
      tlState.w = w; tlState.h = h;
      const s = shot();
      const d = s.duration;
      const x0 = TL_PAD, x1 = w - TL_PAD, span = x1 - x0;
      const X = (t) => x0 + t * span;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      // track
      g.fillStyle = s.loop === 'none' ? 'rgba(244,239,228,.07)' : 'rgba(232,194,122,.16)';
      g.beginPath(); g.roundRect?.(x0, 34, span, 22, 6); if (!g.roundRect) g.rect(x0, 34, span, 22); g.fill();
      if (s.loop !== 'none') { g.fillStyle = 'rgba(246,223,174,.8)'; g.font = '600 9px system-ui,sans-serif'; g.textAlign = 'right'; g.fillText(s.loop === 'loop' ? 'LOOP' : 'PING-PONG', x1 - 6, 68); }
      // ruler
      const pps = span / d;
      const steps = [0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120];
      const minor = steps.find((st) => st * pps >= 7) || 120;
      const major = steps.find((st) => st * pps >= 44 && st >= minor) || 120;
      g.strokeStyle = 'rgba(244,239,228,.3)'; g.fillStyle = 'rgba(244,239,228,.62)'; g.lineWidth = 1;
      g.font = '500 9.5px system-ui,sans-serif'; g.textAlign = 'center';
      g.beginPath();
      for (let t = 0; t <= d + 1e-6; t += minor) {
        const x = Math.round(X(t / d)) + 0.5;
        const big = Math.abs(t / major - Math.round(t / major)) < 1e-6;
        g.moveTo(x, big ? 17 : 23); g.lineTo(x, 29);
        if (big) g.fillText(t >= 60 ? fmtClock(t) : `${+t.toFixed(2)}s`, Math.min(Math.max(x, x0 + 8), x1 - 8), 12);
      }
      g.stroke();
      // keys
      const times = keyTimes();
      times.forEach((t, i) => {
        const x = X(t), y = 45, r = i === selKey ? 7 : 5.5;
        g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath();
        g.fillStyle = i === selKey ? '#fff6e2' : '#e8c27a'; g.fill();
        g.strokeStyle = 'rgba(20,14,4,.7)'; g.stroke();
      });
      if (s.kind === 'orbit' && s.orbit) {
        g.strokeStyle = '#e8c27a'; g.lineWidth = 2; g.beginPath(); g.moveTo(X(0), 45); g.lineTo(X(1), 45); g.stroke(); g.lineWidth = 1;
        g.fillStyle = 'rgba(244,239,228,.62)'; g.textAlign = 'center'; g.fillText(`orbit · ${Math.round(s.orbit.sweepDeg)}° sweep`, (x0 + x1) / 2, 68);
      }
      // playhead
      const mine = tp.src && !tp.src.isRail;
      const px = Math.round(X(mine ? tp.clock / d : 0)) + 0.5;
      tlState.last = px;
      g.strokeStyle = '#9fe6f5'; g.fillStyle = '#9fe6f5';
      g.beginPath(); g.moveTo(px, 16); g.lineTo(px, h - 6); g.stroke();
      g.beginPath(); g.moveTo(px - 5, 14); g.lineTo(px + 5, 14); g.lineTo(px, 21); g.closePath(); g.fill();
    };
    const tlTime = (e) => { const r = tl.getBoundingClientRect(); return clamp((e.clientX - r.left - TL_PAD) / Math.max(1, r.width - TL_PAD * 2), 0, 1); };
    tl.onpointerdown = (e) => {
      e.preventDefault(); e.stopPropagation();
      const r = tl.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const span = r.width - TL_PAD * 2;
      const times = keyTimes();
      let hit = -1, best = 9;
      times.forEach((t, i) => { const dx = Math.abs(TL_PAD + t * span - x); if (dx < best && y > 30) { best = dx; hit = i; } });
      try { tl.setPointerCapture?.(e.pointerId); } catch { /* synthetic pointer */ }
      if (hit >= 0) {
        selectKey(hit);
        tlState.drag = { key: hit, retime: shot().kind === 'dolly' && hit > 0 && hit < times.length - 1, moved: false, x };
      } else { tlState.drag = { key: -1 }; seekEdit(tlTime(e)); }
    };
    tl.onpointermove = (e) => {
      const dg = tlState.drag;
      if (!dg) return;
      if (dg.key < 0) { seekEdit(tlTime(e)); return; }
      const r = tl.getBoundingClientRect();
      if (!dg.retime || (!dg.moved && Math.abs(e.clientX - r.left - dg.x) < 3)) return;
      dg.moved = true;
      if (setKeyTime(dg.key, tlTime(e))) { tp.clock = shot().keys[dg.key].t * shot().duration; syncKeys(); }
    };
    const tlEnd = (e) => { if (tlState.drag?.moved) saveStore(); tlState.drag = null; try { tl.releasePointerCapture?.(e.pointerId); } catch { /* not captured */ } };
    tl.onpointerup = tlEnd; tl.onpointercancel = tlEnd;
    if (typeof ResizeObserver !== 'undefined') { P.ro = new ResizeObserver(() => drawTimeline()); P.ro.observe(tl); }

    // -- slow pan -----------------------------------------------------------------------------------------------------
    section('pan', 'Slow pan · living postcards');
    const panSeg = seg(PAN_MODES.map(([id, label]) => [id, label]), (id) => { pan.mode = id; if (pan.on) slowPan(true); syncPanUi(); });
    const panOut = el('span', 'dlc-faint', '1×');
    const panRange = range(0.25, 4, 0.25, (v) => { pan.speed = v; panOut.textContent = `${v}×`; });
    const panB = button('Start slow pan', { cls: 'primary dlc-cin-wide', title: 'A gentle endless move from the current view. Any drag or scroll on the canvas stops it.', onClick: () => slowPan(!pan.on) });
    P.root.append(panSeg.el, field('Speed', panRange, panOut), panB, el('div', 'dlc-faint', 'Runs until you stop it — pair it with Clean Cinema Mode for a living wallpaper.'));
    syncPanUi = () => {
      panSeg.set(pan.mode);
      setVal(panRange, pan.speed);
      panOut.textContent = `${pan.speed}×`;
      panB.firstChild.nodeValue = pan.on ? 'Stop slow pan' : 'Start slow pan';
      panB.classList.toggle('is-on', pan.on);
    };

    // -- frame --------------------------------------------------------------------------------------------------------
    section('frame', 'Frame & lens');
    const guideSeg = seg([[null, 'Off'], ...exportCfg.aspectGuides.map((g) => [g, g])], (id) => setAspectGuide(id));
    const aidRow = el('div', 'dlc-row');
    const thirdsB = button('Rule of thirds', { cls: 'sm', onClick: () => setFrameAid('thirds') });
    const safeB = button('Title-safe', { cls: 'sm', onClick: () => setFrameAid('safe') });
    const driftB = button('Stabilised drift', { cls: 'sm', title: 'A barely visible breathing drift on played shots (off by default)', onClick: () => setFrameAid('drift') });
    aidRow.append(thirdsB, safeB, driftB);
    const lensOut = el('span', 'dlc-faint', '');
    const lensRange = range(12, 135, 1, (mm) => setFocalLength(mm));
    P.lensNote = el('div', 'dlc-faint', '');
    P.root.append(field('Aspect guide', guideSeg.el), aidRow, field('Focal length', lensRange, lensOut), P.lensNote);
    syncFrame = () => {
      guideSeg.set(frame.guide);
      thirdsB.classList.toggle('is-on', frame.thirds);
      safeB.classList.toggle('is-on', frame.safe);
      driftB.classList.toggle('is-on', frame.drift);
      const fov = exp.off ? liveFov : cam.fov;
      const mm = fovToFocal(fov);
      setVal(lensRange, Math.round(clamp(mm, 12, 135)));
      lensOut.textContent = `${Math.round(mm)} mm`;
      P.lensNote.textContent = `Full-frame equivalent · ${fov.toFixed(1)}° vertical field of view. Guides are overlays only — they never appear in exports.`;
    };

    // -- export -------------------------------------------------------------------------------------------------------
    section('export', 'Capture & export');
    const sup = exportSupport();
    const resSel = select([[-1, 'Canvas size'], ...exportCfg.resolutions.map(([w, h], i) => [i, `${w} × ${h}${w >= 3840 ? ' · 4K UHD' : w >= 2560 ? ' · QHD' : ' · Full HD'}`])], (v) => { exp.res = Number(v); syncExport(); });
    const fpsSel2 = select(exportCfg.fps.map((f) => [f, `${f} fps`]), (v) => setFps(v));
    P.sizeNote = el('div', 'dlc-faint', '');
    const stillRow = el('div', 'dlc-row');
    const stillBtns = [[1, '1×'], [2, '2×'], ['4k', '4K']].map(([s, label]) => button(label, { cls: 'sm', title: s === '4k' ? 'Render the view at 3840 px wide' : `Render the view at ${s}× the canvas size`, onClick: () => { captureStill(s); } }));
    stillRow.append(el('span', 'dlc-sub', 'Capture still (PNG)'), el('span', 'dlc-grow'), ...stillBtns);
    const recB = button('Record clip', { cls: 'dlc-cin-wide', title: 'Play the shot from the start and record it in real time (WebM). Stops by itself at the end.', onClick: () => (exp.rec ? stopRecording() : startRecording()) });
    recB.classList.add('dlc-cin-lbtn');
    recB.prepend(icon('rec', 11));
    const seqB = button('Export PNG frame sequence…', { cls: 'dlc-cin-wide', title: 'Render every frame of the shot at the chosen size into a folder — true 4K film work', onClick: () => { exportSequence(); } });
    P.exportNote = el('div', 'dlc-faint', '');
    P.root.append(field('Resolution', resSel), field('Frame rate', fpsSel2), P.sizeNote, stillRow, recB, seqB, P.exportNote);
    syncExport = () => {
      setVal(resSel, exp.res);
      setVal(fpsSel2, exp.fps);
      const [w, h] = chosenSize();
      const src = tp.src?.isRail ? tp.src : editSource();
      const playable = isPlayable(src?.compiled);
      const frames = playable ? Math.floor(src.shot.duration * exp.fps + 1e-6) + 1 : 0;
      P.sizeNote.textContent = `Output ${w} × ${h}${frame.guide ? ` (${frame.guide} guide)` : ''}${playable ? ` · “${src.label.replace(/\s*\(.*\)$/, '')}” = ${frames} frames` : ''}`;
      for (const b of stillBtns) b.disabled = !sup.still || exp.busy || Boolean(exp.seq);
      recB.disabled = !sup.record || Boolean(exp.seq);
      recB.lastChild.nodeValue = exp.rec ? 'Stop recording' : 'Record clip';
      recB.classList.toggle('is-on', Boolean(exp.rec));
      seqB.disabled = !sup.sequence || !playable || Boolean(exp.seq) || Boolean(exp.rec);
      P.exportNote.textContent = [
        sup.record ? '' : 'Clip recording is not supported by this browser.',
        sup.sequence ? 'Frame sequences are rendered frame by frame, so they stay smooth at any resolution.'
          : 'Frame-sequence export needs the File System Access API (Chrome or Edge, opened over http/https).',
      ].filter(Boolean).join(' ');
    };

    container.appendChild(P.root);
    syncPanel();
    return P.root;
  }

  function copyJSON(area, loadB) {
    const text = exportJSON();
    const fallback = () => { if (area) { area.hidden = false; if (loadB) loadB.hidden = false; area.value = text; area.select?.(); } notify('Clipboard is unavailable here — the JSON is in the box below.'); };
    try {
      const p = globalThis.navigator?.clipboard?.writeText?.(text);
      if (p?.then) p.then(() => notify('Shots copied to the clipboard as JSON.'), fallback); else fallback();
    } catch { fallback(); }
  }

  function syncPanel() {
    if (!panel) return;
    syncPostcards(); syncRails(); syncKeys(); syncEditor(); syncPanUi(); syncFrame(); syncExport();
    layoutGuides();
    syncTransport();
  }

  /** Hide the whole interface, play the active shot, and bring the interface back at the end (unless it loops). */
  function playClean() {
    const src = tp.src?.isRail ? tp.src : useEditSource();
    if (!src || !isPlayable(src.compiled)) return startSource(src);
    const wasClean = Boolean(city.cleanCinema);
    city.setCleanCinema?.(true);
    const ok = startSource(src, 0);
    tp.cleanOnEnd = ok && !wasClean && src.shot.loop === 'none';
    if (!ok && !wasClean) city.setCleanCinema?.(false);
    return ok;
  }

  // ---- input ----------------------------------------------------------------------------------------------------------
  function onKey(e) {
    const k = e.key;
    if (k === '[') { stepPostcard(-1); return true; }
    if (k === ']') { stepPostcard(1); return true; }
    if (k === '\\') { addKeyframe(); return true; }
    if (!studioOpenStrict()) return false;
    if (k === 'Enter') { if (tp.playing) pause(); else play(); return true; }
    if (k === ',' || k === '<') { stepFrame(k === '<' ? -tp.fps : -1); return true; }
    if (k === '.' || k === '>') { stepFrame(k === '>' ? tp.fps : 1); return true; }
    return false;
  }

  // Any camera gesture on the canvas takes the camera back from a playing shot / slow pan.
  const onUserCamera = () => { if (owning && !exp.seq && (tp.playing || pan.on)) stop({ keepClock: true }); };
  on(canvas, 'pointerdown', onUserCamera, { passive: true });
  on(canvas, 'wheel', onUserCamera, { passive: true });

  // ---- per frame --------------------------------------------------------------------------------------------------------
  let uiClock = -1;
  function update(dt, time) {
    if (manual) return;
    if (owning && (lc.isInteractiveActive?.() || viewer.mode === 'walk')) {
      // Something else (teleport, quest, vehicle) took the player into an interactive mode: let go without a fight.
      owning = false;
      tp.playing = false; pan.on = false;
      if (exp.rec?.auto) stopRecording();
      restoreClean();
      syncPlayState();
    }
    const rec = exp.rec;
    if (rec) {
      if (rec.size) {
        const gl = viewer.renderer.getContext();
        if (gl.drawingBufferWidth !== rec.size[0] || gl.drawingBufferHeight !== rec.size[1]) { beginOffscreen(rec.size[0], rec.size[1]); canvas.style.objectFit = 'contain'; }
      }
      const txt = `REC ${fmtClock((performance.now() - rec.t0) / 1000)}`;
      if (rec.last !== txt && dom.recText) { rec.last = txt; dom.recText.textContent = txt; }
      if (performance.now() - rec.t0 > 600000) stopRecording(); // ten-minute safety stop for free recordings
    }
    if (tp.playing && tp.src) advance(dt);
    else if (pan.on) advancePan(dt);
    updateGizmo(time);
    if (tp.playing || pan.on) {
      const q = Math.floor((pan.on ? pan.t : tp.clock) * 10);
      if (q !== uiClock) {
        uiClock = q;
        syncTransport();
        if (panel && studioOpen(time)) {
          if (tp.src?.isRail) syncRails(); else if (tp.playing && tp.src && panel.timeEl) { panel.timeEl.textContent = `${fmtTime(tp.clock)} / ${fmtTime(tp.src.shot.duration)} · f${Math.round(tp.clock * tp.fps)}`; drawTimeline(); }
        }
      }
    }
  }

  // ---- boot ---------------------------------------------------------------------------------------------------------------
  loadStore();
  buildOverlays();
  if (city?.on) {
    unsubs.push(city.on('cinema', (clean) => {
      layoutGuides(); syncTransport(); gizmoDirty = true;
      if (!clean) tp.cleanOnEnd = false;
    }));
  }

  return {
    group,
    update,
    onKey,
    setPrewarmVisible(v) { prewarm = Boolean(v); gizmo.visible = prewarm || gizmo.visible; if (!prewarm) updateGizmo(0); },
    // postcards
    postcards: () => postcardApi,
    gotoPostcard,
    nextPostcard: () => stepPostcard(1),
    prevPostcard: () => stepPostcard(-1),
    // rails + transport
    rails: () => railApi,
    playRail,
    editRail,
    play, pause, stop, seek, stepFrame,
    isPlaying: () => tp.playing,
    playClean,
    setSpeed, setFps,
    // path editor
    keyframes: () => shot().keys.map((k) => ({ ...k, eye: [...k.eye], target: [...k.target] })),
    addKeyframe, updateKeyframe, removeKeyframe, clearKeyframes, moveKeyframe, selectKeyframe: selectKey,
    setKeyTime, setKeyProp, setDuration, setKind, setLoop, setEase, setOrbitProp, orbitFromCurrentView, bakeOrbit,
    shots: () => shots.map((s, i) => ({ slot: i, name: s.name, kind: s.kind, duration: s.duration, keys: s.keys.length, active: i === slot })),
    selectShot,
    exportJSON, importJSON,
    setGizmoVisible(v) { gizmoForce = v == null ? null : Boolean(v); gizmoDirty = true; viewer.dirty = true; },
    // slow pan, framing, export
    slowPan,
    setAspectGuide, setFrameAid, setFocalLength,
    captureStill,
    startRecording, stopRecording,
    exportSequence,
    exportSupport,
    /** Bake (if not yet done) and report the clearance of the active shot or rail: { samples, corrected, maxShift, ... }. */
    clearance(id) { const src = id ? railSources.get(id) : (tp.src || editSource()); if (!src) return null; ensureClear(src.compiled); return src.compiled.clearInfo || null; },
    mountPanel, syncPanel,
    telemetry() {
      const s = shot();
      const src = tp.src;
      return {
        playing: tp.playing, kind: src ? src.shot.kind : s.kind, keys: s.keys.length, t: src ? +(tp.clock / src.shot.duration).toFixed(4) : 0, recording: Boolean(exp.rec),
        source: src?.id || null, shot: slot + 1, slowPan: pan.on ? pan.mode : null, guide: frame.guide, owning, exporting: exp.seq ? `${exp.seq.i + 1}/${exp.seq.n}` : null,
        gizmo: gizmo.visible, gizmoSegments: gN, postcards: postcardList.length, rails: railApi.length,
        pathClear: src?.compiled?.clearInfo || null,
      };
    },
    dispose() {
      disposed = true;
      if (exp.seq) exp.seq.cancel = true;
      if (exp.rec) { exp.rec.save = false; stopRecording(); }
      tp.playing = false; pan.on = false;
      if (owning) releaseCamera();
      if (exp.off) endOffscreen();
      restoreClean();
      saveStoreNow();
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const [t, evt, fn, opts] of listeners) t.removeEventListener(evt, fn, opts);
      listeners.length = 0;
      for (const u of unsubs) u?.();
      unsubs.length = 0;
      resizeObs?.disconnect();
      panel?.ro?.disconnect();
      panel?.root?.remove();
      panel = null;
      for (const n of [dom.guides, dom.transport, dom.rec, dom.job]) n?.remove();
      releaseStyles();
      releaseDreamRoot(viewer);
      gizmo.removeFromParent();
      gizmoGeo.dispose();
      gizmoMat.dispose();
    },
  };
}
