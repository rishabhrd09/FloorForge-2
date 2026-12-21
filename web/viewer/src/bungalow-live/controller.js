// Master interactive mode controller for Bungalow Part 2 ONLY (strictly opt-in via scene.bungalowInteractive.enabled).
// Orchestrates:
//   1. V4 Realistic Skinned Human Avatar (Nathan) with 2-bone Foot/Arm IK, spring inertialization,
//      athletic walk/sprint, wall-safe GTA chase camera & Sit Anywhere (chairs, sofas, beds, swings & lawn!).
//   2. GTA-style drivable & parkable Škoda Kylaq SUV with fixed-timestep 120 Hz Pacejka handling,
//      asymmetric spring-damper suspension, steering wheel IK, auto-gate, & choreographed enter/exit.
//   3. Interactive Front-Lawn Cricket mode with wooden stumps/bails, willow bat, 3D ball physics & scoreboard.
//   4. Aesthetic Private Bungalow Colony Street (12 exterior-only neighbor villas lining both sides of a 240 m avenue).
//   5. Non-overlapping rightmost option-bar docking (.tools in preview.html / .canvas-tools in Studio).
import * as THREE from 'three';
import { clamp, damp } from '../util.js';
import { RealisticAvatar } from './avatar.js';

// Driver's eye point in the driver-seat frame (seat faces local -Z): height above the seat anchor
// and distance ahead of it, just in front of the reclined driver's face.
// Driver's-eye camera, relative to the seat anchor. It sits at the back of the skull rather than
// on the face: the authored wheel is only 0.35 m ahead of the driver's eyes, which fills the frame.
const COCKPIT_EYE = { y: 1.27, forward: -0.05, pitch: -0.20, fov: 70 };
import { DrivableCar } from './drivable-car.js';
import { DELIVERY_TYPES, LawnCricketGame } from './cricket.js';
import { SeatManager } from './seats.js';
import { PrivateColonyStreet } from './colony-street.js';
import { LivingGardenAmbience } from './living-garden.js';
import { WINDOW_STYLES, WindowThemeController } from './window-themes.js';

const STYLE_ID = 'bp2-live-style-v2';
const CSS = `
.bplive-root{position:absolute;inset:0;pointer-events:none;z-index:5;font:500 12px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#f7f5f0}
/* Floating fallback (only when no host .tools or .canvas-tools bar exists) — docked top-right, NEVER centered! */
.bplive-toolbar.bplive-floating{position:absolute;right:16px;top:14px;pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px;border-radius:12px;background:rgba(19,24,23,.80);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(12px);box-shadow:0 8px 24px rgba(0,0,0,.28);max-width:calc(100% - 32px)}
/* Docked inline at the RIGHTMOST side of FloorForge's option bar (.tools or .canvas-tools) — ZERO overlapping! */
.bplive-toolbar.bplive-docked{margin-inline-start:auto;pointer-events:auto;display:inline-flex;flex-wrap:wrap;align-items:center;gap:5px;padding:0;background:transparent;border:none;box-shadow:none}
.bplive-group{display:inline-flex;align-items:center;gap:5px}
.bplive-sep{inline-size:1px;block-size:20px;border-inline-start:1px solid rgba(255,255,255,.24);margin:0 2px}
.bplive-docked .bplive-sep{border-inline-start-color:#b8c1b4;block-size:22px}
.bplive-btn{appearance:none;pointer-events:auto;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-inline-size:28px;min-block-size:30px;padding:5px 11px;border-radius:8px;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#f7f5f0;font:600 12px/1.2 system-ui,-apple-system,Segoe UI,sans-serif;letter-spacing:.01em;white-space:nowrap}
.bplive-btn[aria-pressed="true"]{background:#d9a85b;color:#141817;border-color:#f4d399;box-shadow:inset 0 0 0 1px rgba(20,24,23,.28)}
.bplive-docked .bplive-btn{min-block-size:34px;padding:7px 12px;border-radius:6px;border:1px solid #cfd5ca;background:#f9f8f1eb;color:#243b2d;font:600 13px/1.2 system-ui,-apple-system,Segoe UI,sans-serif}
.bplive-docked .bplive-btn[aria-pressed="true"]{background:#243b2d;color:#fff;border-color:#243b2d;box-shadow:inset 0 -2px 0 #d9a85b}
.bplive-btn[aria-disabled="true"]{opacity:.48;cursor:not-allowed}
.bplive-btn:focus-visible{outline:2px solid #ffe08a;outline-offset:2px}
.bplive-docked .bplive-btn:focus-visible{outline:3px solid #9d663f;outline-offset:2px}
@media (hover:hover){
  .bplive-btn:hover:not([aria-disabled="true"]){background:rgba(255,255,255,.18)}
  .bplive-btn[aria-pressed="true"]:hover{background:#e3b770}
  .bplive-docked .bplive-btn:hover:not([aria-disabled="true"]){background:#efede3;border-color:#aeb8a8}
  .bplive-docked .bplive-btn[aria-pressed="true"]:hover{background:#2d4a39}
}
@media (prefers-reduced-motion:no-preference){.bplive-btn,.bplive-prompt,.bplive-banner{transition:background-color .16s ease,border-color .16s ease,opacity .18s ease,transform .18s ease}}
@media (pointer:coarse){.bplive-btn,.bplive-docked .bplive-btn{min-inline-size:40px;min-block-size:40px;padding:8px 14px;font-size:13px}}
@media (forced-colors:active){.bplive-toolbar,.bplive-btn,.bplive-card,.bplive-prompt{border:1px solid ButtonText;forced-color-adjust:none}.bplive-btn[aria-pressed="true"]{background:Highlight;color:HighlightText;border-color:Highlight}}
.bplive-kbd{display:inline-block;padding:1px 5px;border-radius:4px;font:600 10px/1.3 system-ui;background:rgba(0,0,0,.26);border:1px solid rgba(255,255,255,.25);color:inherit}
.bplive-swatch{display:inline-block;width:10px;height:10px;border-radius:50%;border:1px solid rgba(0,0,0,.28);flex:none}
.bplive-docked .bplive-kbd{background:rgba(36,59,45,.10);border-color:rgba(36,59,45,.25)}
.bplive-docked .bplive-btn[aria-pressed="true"] .bplive-kbd{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.32)}
.bplive-prompt{position:absolute;left:50%;bottom:74px;transform:translateX(-50%);pointer-events:auto;cursor:pointer;padding:10px 18px;border-radius:10px;border:1px solid rgba(244,211,153,.78);background:rgba(18,26,23,.88);color:#fff;font:600 13px system-ui;backdrop-filter:blur(10px);box-shadow:0 8px 22px rgba(0,0,0,.35)}
.bplive-prompt[hidden]{display:none}
.bplive-card{position:absolute;right:16px;bottom:68px;pointer-events:auto;min-width:210px;max-width:320px;padding:11px 14px;border-radius:12px;background:rgba(18,24,23,.84);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(12px);box-shadow:0 10px 26px rgba(0,0,0,.32)}
.bplive-card[hidden]{display:none}
.bplive-speed{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:8px}
.bplive-speed strong{font-size:28px;font-weight:750;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.bplive-gear{display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;background:#d9a85b;color:#141817;font:750 14px system-ui}
.bplive-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px;align-items:center}
.bplive-meta{font-size:11px;opacity:.84;line-height:1.35}
.bplive-cricket-score{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:6px}
.bplive-cricket-score strong{font-size:24px;font-weight:750;font-variant-numeric:tabular-nums}
.bplive-banner{position:absolute;left:50%;top:72px;transform:translateX(-50%);padding:8px 20px;border-radius:999px;background:rgba(217,168,91,.96);color:#141817;font:800 18px/1.2 system-ui;letter-spacing:.06em;box-shadow:0 8px 24px rgba(0,0,0,.34)}
.bplive-banner[hidden]{display:none}
.bplive-select{min-block-size:28px;padding:3px 7px;border-radius:7px;border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.1);color:#f7f5f0;font:600 11px system-ui}
.bplive-select option{background:#18201e;color:#f7f5f0}
.bplive-sr-only{position:absolute;clip-path:inset(50%);overflow:hidden;width:1px;height:1px;margin:-1px;padding:0;border:0;white-space:nowrap}
`;

const _ray = new THREE.Ray();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

export class BungalowLiveController {
  constructor(viewer, carNodes, config) {
    this.viewer = viewer;
    this.config = config || {};
    this.listeners = [];

    // Core subsystems
    this.avatar = new RealisticAvatar('nathan');
    viewer.root.add(this.avatar.group);

    this.car = carNodes.length ? new DrivableCar(viewer, carNodes, this.config.car || {}) : null;
    this.cricket = new LawnCricketGame(viewer, this.avatar, this.config.cricket || {});
    this.cricket.onStateChange = () => this._syncUI();
    this.seats = new SeatManager(viewer);

    // Aesthetic private well-planned colony street (12 exterior-only neighbor bungalows lining both sides!)
    this.colony = new PrivateColonyStreet(viewer);
    // Lively natural breeze, swaying tall trees, flowing grass waves, butterflies & drifting canopy leaves!
    this.livingGarden = new LivingGardenAmbience(viewer);
    // Optional live window-design theme switcher (Heritage Arches / Tirumala Coastal Blue / Vintage Peacock Blue)
    this.windowThemes = new WindowThemeController(viewer, this.config.panoramic || { windows: this.config.windows || [] });
    this.windowThemes.onChange = () => {
      this._syncUI();
      this.viewer.finishControls?.sync?.();
    };
    this.car?.applyVisibility();
    // Expand Walker horizontal bounds cleanly along the 220 m private colony street so Nathan can stroll down the avenue!
    if (viewer.walker?.bounds) {
      this._origWalkerBounds = { min: viewer.walker.bounds.min.clone(), max: viewer.walker.bounds.max.clone() };
      viewer.walker.bounds.min.x = Math.min(viewer.walker.bounds.min.x, -102);
      viewer.walker.bounds.max.x = Math.max(viewer.walker.bounds.max.x, 118);
      viewer.walker.bounds.max.z = Math.max(viewer.walker.bounds.max.z, 26.5);
    }

    // Interactive mode states (all OFF by default -> standard FloorForge experience is 100% preserved!)
    this.avatarMode = false;
    this.driving = false;
    this.cricketMode = false;
    this.seated = null;        // active seat state: { seat, blend, standingUp, swingPhase, swingVel, returnPos, returnYaw }
    this.carTransition = null; // choreographed GTA car enter/exit: { phase: 'enter'|'exit', t, duration, startPos, startYaw, endPos, endYaw }

    // Smooth GTA chase camera state
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.carCamYawOffset = 0;
    this.carCamPitch = 0.22;
    this.cockpitView = false;     // optional in-car driver's-eye camera (C / Inside View button)
    this.prevWalkerPos = new THREE.Vector3();
    this._promptAction = null;

    this._mountUI();
    this._bindEvents();
    const reqWin = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('windows') : null;
    if (reqWin && WINDOW_STYLES.some((s) => s.id === reqWin)) {
      this.windowThemes.setStyle(reqWin);
    }
    this._syncUI();
  }

  _findHostOptionBar() {
    const canvas = this.viewer.canvas;
    if (!canvas || typeof document === 'undefined') return null;
    // 1. Standalone preview.html option bar (<div class="tools"> right beside <canvas id="view">)
    const previewTools = canvas.parentElement?.querySelector(':scope > .tools');
    if (previewTools) return previewTools;
    // 2. FloorForge Studio option bar (<div class="canvas-tools"> inside #home-panel)
    const studioTools = canvas.closest?.('#home-panel')?.querySelector('.canvas-tools');
    if (studioTools) return studioTools;
    return null;
  }

  _mountUI() {
    const parent = this.viewer.canvas.parentElement;
    if (!parent || typeof document === 'undefined') return;
    if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      document.head.appendChild(style);
    }

    const hostBar = this._findHostOptionBar();
    const toolbar = document.createElement('div');
    toolbar.className = `bplive-toolbar ${hostBar ? 'bplive-docked' : 'bplive-floating'}`;
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('focusgroup', 'toolbar wrap');
    toolbar.setAttribute('aria-label', 'Bungalow Part 2 interactive modes');
    toolbar.innerHTML = `
      <span class="bplive-sep" role="separator" aria-orientation="vertical"></span>
      <div class="bplive-group" role="group" aria-label="Camera perspective">
        <button type="button" class="bplive-btn" data-act="avatar" aria-pressed="false" title="Toggle GTA third-person avatar mode (V)">
          <span>GTA Avatar</span><kbd class="bplive-kbd">V</kbd>
        </button>
      </div>
      <div class="bplive-group" role="group" aria-label="Activities">
        <button type="button" class="bplive-btn" data-act="drive" aria-pressed="false" title="Drive or park the Škoda Kylaq (G)">
          <span>Drive Car</span><kbd class="bplive-kbd">G</kbd>
        </button>
        <button type="button" class="bplive-btn" data-act="cricket" aria-pressed="false" title="Play cricket on the front lawn (K)">
          <span>Lawn Cricket</span><kbd class="bplive-kbd">K</kbd>
        </button>
        ${this.windowThemes?.schedule?.length ? `
        <button type="button" class="bplive-btn" data-act="windows" aria-pressed="false" title="Switch all bungalow windows between Heritage Arches, Tirumala Coastal Blue & Vintage Peacock Blue">
          <span class="bplive-swatch" data-el="win-swatch" style="background:#b89f74"></span>
          <span data-el="win-label">Windows: Heritage</span>
        </button>` : ''}
      </div>
    `;

    const root = document.createElement('div');
    root.className = 'bplive-root';
    root.innerHTML = `
      <div class="bplive-banner" data-el="banner" hidden></div>
      <button type="button" class="bplive-prompt" data-el="action-prompt" hidden></button>
      <div class="bplive-card" data-el="drive-card" hidden aria-label="Vehicle dashboard">
        <div class="bplive-speed">
          <div><strong data-el="speed">0</strong> <span>km/h</span></div>
          <span class="bplive-gear" data-el="gear">P</span>
        </div>
        <div class="bplive-meta">W/S Drive &amp; Reverse · A/D Steer · Space Brake · C Inside view · Gate opens automatically</div>
        <div class="bplive-row">
          <button type="button" class="bplive-btn" data-act="cockpit" aria-pressed="false">Inside View <kbd class="bplive-kbd">C</kbd></button>
          <button type="button" class="bplive-btn" data-act="exit-car">Park &amp; Step Out <kbd class="bplive-kbd">G</kbd></button>
          <button type="button" class="bplive-btn" data-act="reset-car">Reset Driveway</button>
        </div>
      </div>
      <div class="bplive-card" data-el="cricket-card" hidden aria-label="Lawn cricket scoreboard">
        <div class="bplive-cricket-score">
          <strong data-el="c-score">0/0</strong>
          <span class="bplive-meta" data-el="c-overs">0.0 ov</span>
        </div>
        <div class="bplive-meta" data-el="c-event">Press B to bowl · Space / Click to swing</div>
        <div class="bplive-row">
          <button type="button" class="bplive-btn" data-act="c-bat" aria-pressed="true">Bat</button>
          <button type="button" class="bplive-btn" data-act="c-bowl" aria-pressed="false">Bowl</button>
          <select class="bplive-select" data-el="c-delivery" aria-label="Delivery type">
            ${DELIVERY_TYPES.map((t) => `<option value="${t}">${t[0].toUpperCase() + t.slice(1)}</option>`).join('')}
          </select>
        </div>
        <div class="bplive-row">
          <button type="button" class="bplive-btn" data-act="c-deliver">Bowl <kbd class="bplive-kbd">B</kbd></button>
          <button type="button" class="bplive-btn" data-act="c-swing">Swing <kbd class="bplive-kbd">Space</kbd></button>
          <button type="button" class="bplive-btn" data-act="c-reset">Reset</button>
        </div>
      </div>
      <p class="bplive-sr-only" role="status" aria-live="polite" data-el="live-status"></p>
    `;

    // Dock toolbar cleanly at the RIGHTMOST side of the option bar (zero overlap!), or floating top-right if standalone
    if (hostBar) {
      hostBar.appendChild(toolbar);
      this._dockedToBar = hostBar;
    } else {
      // Remove leading divider when floating standalone
      toolbar.querySelector('.bplive-sep')?.remove();
      root.prepend(toolbar);
      this._dockedToBar = null;
    }
    parent.appendChild(root);

    this.ui = root;
    this.toolbar = toolbar;
    this.btnAvatar = toolbar.querySelector('[data-act="avatar"]');
    this.btnDrive = toolbar.querySelector('[data-act="drive"]');
    this.btnCricket = toolbar.querySelector('[data-act="cricket"]');
    this.btnWindows = toolbar.querySelector('[data-act="windows"]');
    this.winLabel = toolbar.querySelector('[data-el="win-label"]');
    this.winSwatch = toolbar.querySelector('[data-el="win-swatch"]');
    this.actionPrompt = root.querySelector('[data-el="action-prompt"]');
    this.driveCard = root.querySelector('[data-el="drive-card"]');
    this.cricketCard = root.querySelector('[data-el="cricket-card"]');
    this.banner = root.querySelector('[data-el="banner"]');
    this.speedEl = root.querySelector('[data-el="speed"]');
    this.gearEl = root.querySelector('[data-el="gear"]');
    this.cScoreEl = root.querySelector('[data-el="c-score"]');
    this.cOversEl = root.querySelector('[data-el="c-overs"]');
    this.cEventEl = root.querySelector('[data-el="c-event"]');
    this.cBatBtn = root.querySelector('[data-act="c-bat"]');
    this.cBowlBtn = root.querySelector('[data-act="c-bowl"]');
    this.cDeliverySel = root.querySelector('[data-el="c-delivery"]');
    this.liveStatus = root.querySelector('[data-el="live-status"]');

    // Conditional roving-tabindex fallback ONLY when native focusgroup is absent (per modern-web-guidance toolbar guide)
    if (typeof HTMLElement !== 'undefined' && !('focusGroup' in HTMLElement.prototype)) {
      const items = [...this.toolbar.querySelectorAll('button')];
      items.forEach((b, i) => { b.tabIndex = i === 0 ? 0 : -1; });
      const onFocusIn = ({ target }) => {
        if (items.includes(target)) items.forEach((b) => { b.tabIndex = b === target ? 0 : -1; });
      };
      const onKey = (e) => {
        const idx = items.indexOf(document.activeElement);
        if (idx < 0) return;
        const rtl = getComputedStyle(this.toolbar).direction === 'rtl';
        const steps = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 };
        let next = -1;
        if (e.key in steps) next = (idx + steps[e.key] + items.length) % items.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = items.length - 1;
        if (next >= 0) { e.preventDefault(); items[next].focus(); }
      };
      this.toolbar.addEventListener('focusin', onFocusIn);
      this.toolbar.addEventListener('keydown', onKey);
      this.listeners.push(() => {
        this.toolbar.removeEventListener('focusin', onFocusIn);
        this.toolbar.removeEventListener('keydown', onKey);
      });
    }

    const bindClick = (el, fn) => {
      if (!el) return;
      const h = (e) => { e.preventDefault(); e.stopPropagation(); fn(); this.viewer.canvas.focus?.(); };
      el.addEventListener('click', h);
      this.listeners.push(() => el.removeEventListener('click', h));
    };
    bindClick(this.btnAvatar, () => this.setAvatarMode(!this.avatarMode));
    bindClick(this.btnDrive, () => this.toggleDriving());
    bindClick(this.btnCricket, () => this.setCricketMode(!this.cricketMode));
    bindClick(this.btnWindows, () => this.cycleWindowStyle());
    bindClick(this.actionPrompt, () => this._runPromptAction());
    this.btnCockpit = root.querySelector('[data-act="cockpit"]');
    bindClick(this.btnCockpit, () => this.setCockpitView(!this.cockpitView));
    bindClick(root.querySelector('[data-act="exit-car"]'), () => this.exitCar());
    bindClick(root.querySelector('[data-act="reset-car"]'), () => { this.car?.resetToDriveway(); this._announce('Car reset to driveway'); });
    bindClick(this.cBatBtn, () => this.cricket.setRole('batting'));
    bindClick(this.cBowlBtn, () => this.cricket.setRole('bowling'));
    bindClick(root.querySelector('[data-act="c-deliver"]'), () => this.cricket.startDelivery());
    bindClick(root.querySelector('[data-act="c-swing"]'), () => this._triggerCricketPrimary());
    bindClick(root.querySelector('[data-act="c-reset"]'), () => this.cricket.resetMatch());
    if (this.cDeliverySel) {
      const ch = () => { this.cricket.setDeliveryMode(this.cDeliverySel.value); this.viewer.canvas.focus?.(); };
      this.cDeliverySel.addEventListener('change', ch);
      this.listeners.push(() => this.cDeliverySel.removeEventListener('change', ch));
    }
  }

  _bindEvents() {
    const c = this.viewer.canvas;
    const on = (target, name, fn, opt) => {
      target.addEventListener(name, fn, opt);
      this.listeners.push(() => target.removeEventListener(name, fn, opt));
    };
    const editable = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);

    on(window, 'keydown', (e) => {
      if (editable(e.target)) return;
      const focused = document.activeElement === c || document.pointerLockElement === c || this.driving || this.cricketMode || this.avatarMode;
      if (!focused) return;
      if (e.code === 'KeyV' && !e.repeat) { e.preventDefault(); this.setAvatarMode(!this.avatarMode); return; }
      if (e.code === 'KeyK' && !e.repeat) { e.preventDefault(); this.setCricketMode(!this.cricketMode); return; }
      if (e.code === 'KeyG' && !e.repeat) { e.preventDefault(); this.toggleDriving(); return; }
      if (e.code === 'KeyC' && !e.repeat && this.driving) { e.preventDefault(); this.setCockpitView(!this.cockpitView); return; }
      if (e.code === 'KeyX' && !e.repeat && !this.driving && !this.cricketMode && !this.carTransition) {
        e.preventDefault();
        if (this.seated) this.standUp();
        else this.sitNearbyOrGround();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat && this.car && (this.driving || this._nearCar())) {
        e.preventDefault();
        this.toggleDriving();
        return;
      }
      if (this.cricketMode) {
        if (e.code === 'KeyB' && !e.repeat) { e.preventDefault(); this.cricket.startDelivery(); return; }
        if (e.code === 'Space' && !e.repeat) { e.preventDefault(); this._triggerCricketPrimary(); return; }
      }
    });

    let carDrag = null;
    on(c, 'pointerdown', (e) => {
      if (this.driving) carDrag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      else if (this.cricketMode && e.button === 0) this._triggerCricketPrimary();
    });
    on(c, 'pointermove', (e) => {
      if (!this.driving || !carDrag || carDrag.id !== e.pointerId) return;
      const dx = e.clientX - carDrag.x, dy = e.clientY - carDrag.y;
      carDrag.x = e.clientX; carDrag.y = e.clientY;
      this.carCamYawOffset -= dx * 0.005;
      this.carCamPitch = clamp(this.carCamPitch + dy * 0.004, 0.06, 0.72);
    });
    const endDrag = (e) => { if (carDrag && carDrag.id === e.pointerId) carDrag = null; };
    on(c, 'pointerup', endDrag);
    on(c, 'pointercancel', endDrag);
  }

  _announce(msg) {
    if (this.liveStatus) this.liveStatus.textContent = msg;
    this.viewer.onStatus?.(msg);
  }

  _nearCar() {
    if (!this.car || !this.car.visible || !this.viewer.walker) return false;
    return this.car.distanceToPoint(this.viewer.walker.position) < 3.8 && this.viewer.walker.position.y < 0.8;
  }

  _runPromptAction() {
    if (this._promptAction === 'car') this.enterCar();
    else if (this._promptAction === 'stand') this.standUp();
    else if (this._promptAction === 'sit') this.sitNearbyOrGround();
  }

  _triggerCricketPrimary() {
    if (!this.cricketMode) return;
    if (this.cricket.role === 'bowling') {
      this.cricket.startDelivery();
    } else {
      const k = this.viewer.keys;
      const dir = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0);
      const loft = k.has('KeyW') || k.has('ArrowUp') || k.has('ShiftLeft') || k.has('ShiftRight');
      this.cricket.triggerSwing(dir, loft);
    }
  }

  // ---- Sit Anywhere (Chair, Sofa, Bed, Veranda Jhoola/Swing & Lawn!) ----
  sitNearbyOrGround() {
    if (!this.viewer.walker) return false;
    if (!this.avatarMode) this.setAvatarMode(true);
    const w = this.viewer.walker;
    const seat = this.seats.findNearest(w.position, 2.05) || this.seats.makeGroundSeat(w.position, w.yaw);
    return this.sitAt(seat);
  }

  sitAt(seat) {
    if (!seat || !this.viewer.walker) return false;
    if (this.driving) this.exitCar({ instant: true });
    if (this.cricketMode) this.setCricketMode(false);
    if (!this.avatarMode) this.setAvatarMode(true);
    const w = this.viewer.walker;
    this.seated = {
      seat,
      blend: 0,
      standingUp: false,
      swingPhase: 0,
      swingAmp: seat.style === 'swing' ? 0.14 : 0,
      startPos: w.position.clone(),
      startYaw: w.yaw,
      returnPos: w.position.clone(),
      returnYaw: seat.yaw,
    };
    this._syncUI();
    this._announce(
      seat.style === 'swing'
        ? `Relaxing on ${seat.label} · W/S gently swing, X or Space to stand up`
        : `Sitting on ${seat.label} · Press X, Space, or WASD to stand up`,
    );
    this.viewer.dirty = true;
    return true;
  }

  standUp(instant = false) {
    if (!this.seated) return;
    if (instant) {
      const ret = this.seated.returnPos;
      const yaw = this.seated.returnYaw;
      this.seated = null;
      this.viewer.walker?.teleport(ret, yaw, 0);
      this._syncUI();
      return;
    }
    this.seated.standingUp = true;
    this._syncUI();
    this._announce('Standing up');
  }

  setWindowStyle(styleId) {
    if (!this.windowThemes?.setStyle(styleId)) return false;
    const meta = WINDOW_STYLES.find((s) => s.id === styleId);
    if (meta) this._announce(`Window design: ${meta.label}`);
    return true;
  }

  cycleWindowStyle() {
    if (!this.windowThemes) return 'heritage';
    const next = this.windowThemes.cycleStyle();
    const meta = WINDOW_STYLES.find((s) => s.id === next);
    if (meta) this._announce(`Window design: ${meta.label}`);
    return next;
  }

  // ---- Mode Transitions ----
  setAvatarMode(on) {
    on = Boolean(on);
    if (on) {
      if (this.cricketMode) this.setCricketMode(false);
      if (this.viewer.mode !== 'walk') {
        this.viewer.setMode('walk');
        this.viewer.onModeChange?.('walk');
      }
      this.viewer.lock();
      this.avatarMode = true;
      this.avatar.setVisible(true);
      this.avatar.visualYaw = this.viewer.walker.yaw;
      this.prevWalkerPos.copy(this.viewer.walker.position);
      const cross = this.viewer.hud.el.querySelector('.ff-cross');
      if (cross) cross.style.display = 'none';
      this._announce('GTA Avatar active · WASD move, Shift sprint, X sit anywhere (chair/sofa/bed/swing/lawn), G drive car, K lawn cricket');
    } else {
      if (this.seated) this.standUp(true);
      if (this.driving || this.carTransition) this.exitCar({ instant: true });
      if (this.cricketMode) this.setCricketMode(false);
      this.avatarMode = false;
      this.avatar.setVisible(false);
      const cross = this.viewer.hud.el.querySelector('.ff-cross');
      if (cross) cross.style.display = '';
      this._announce('Standard first-person view restored');
    }
    this._syncUI();
    this.viewer.dirty = true;
  }

  toggleDriving() {
    if (!this.car) return;
    if (this.driving || this.carTransition?.phase === 'enter') this.exitCar();
    else this.enterCar();
  }

  enterCar({ instant = false } = {}) {
    if (!this.car) return;
    if (this.seated) this.standUp(true);
    if (this.cricketMode) this.setCricketMode(false);
    if (!this.car.visible) this.car.setVisible(true);
    if (this.viewer.mode !== 'walk') {
      this.viewer.setMode('walk');
      this.viewer.onModeChange?.('walk');
    }
    this.viewer.lock();
    this.avatarMode = true;
    const cross = this.viewer.hud.el.querySelector('.ff-cross');
    if (cross) cross.style.display = 'none';

    if (instant) {
      this.carTransition = null;
      this._finishAttachToCar();
      return;
    }

    // Smooth choreographed GTA-style driver-door entry (approach -> door handle IK -> duck -> seat settle!)
    const sockets = this.car.getDriverEntrySockets();
    const w = this.viewer.walker;
    const dist = w.position.distanceTo(sockets.standPos);
    const startPos = dist < 4.5 ? w.position.clone() : sockets.standPos.clone();
    const startYaw = dist < 4.5 ? w.yaw : sockets.faceCarYaw;

    this.viewer.root.add(this.avatar.group);
    this.avatar.setVisible(true);
    this.avatar.group.position.copy(startPos);
    this.avatar.visualYaw = startYaw;
    this.car.setEngine(true);
    this.driving = false;
    this.carTransition = {
      phase: 'enter',
      t: 0,
      duration: 0.72,
      startPos,
      startYaw,
      dipped: false,
    };
    this._syncUI();
    this._announce('Getting into Škoda Kylaq…');
    this.viewer.dirty = true;
  }

  _finishAttachToCar() {
    this.driving = true;
    this.carTransition = null;
    this.car.setEngine(true);
    this.car.driverSeat.add(this.avatar.group);
    this.avatar.group.position.set(0, 0, 0);
    this.avatar.group.rotation.set(0, 0, 0);
    this.avatar.setVisible(true);
    this.carCamYawOffset = 0;
    this.carCamPitch = 0.22;
    this._syncUI();
    this._announce('Driving Škoda Kylaq · W/S drive & reverse, A/D steer, Space brake, G park & step out');
    this.viewer.dirty = true;
  }

  exitCar({ instant = false } = {}) {
    this.avatar.setFirstPerson(false);
    if ((!this.driving && !this.carTransition) || !this.car) return;
    this.driving = false;
    this.car.speed = 0;
    this.car.latSpeed = 0;
    this.car.braking = false;
    this.car.setEngine(false);
    this.car.syncWalkerCollider();

    const spot = this.car.exitPosition();
    const faceYaw = this.car.yaw + Math.PI;
    const sockets = this.car.getDriverEntrySockets();

    this.viewer.root.add(this.avatar.group);
    this.avatar.setVisible(this.avatarMode);

    if (instant) {
      this.carTransition = null;
      this._finishDetachFromCar(spot, faceYaw);
      return;
    }

    // Natural choreographed step-out from driver seat onto driveway/street with subtle SUV suspension rebound!
    this.car.applySuspensionDip(-0.65);
    this.carTransition = {
      phase: 'exit',
      t: 0,
      duration: 0.56,
      startPos: sockets.seatWorld.clone(),
      startYaw: sockets.seatedYaw,
      endPos: spot.clone(),
      endYaw: faceYaw,
    };
    this._syncUI();
    this._announce('Parking Škoda Kylaq & stepping out…');
    this.viewer.dirty = true;
  }

  _finishDetachFromCar(spot, faceYaw) {
    this.carTransition = null;
    this.viewer.walker.teleport(spot, faceYaw, 0);
    this.avatar.group.position.copy(this.viewer.walker.position);
    this.avatar.visualYaw = faceYaw;
    this.avatar.setVisible(this.avatarMode);
    this.prevWalkerPos.copy(this.viewer.walker.position);
    this.viewer.camera.fov = this.viewer.walkFov || 62;
    this.viewer.camera.updateProjectionMatrix();
    this._syncUI();
    this._announce('Car parked · stepped outside on foot');
    this.viewer.dirty = true;
  }

  setCricketMode(on) {
    on = Boolean(on);
    if (on) {
      if (this.seated) this.standUp(true);
      if (this.driving || this.carTransition) this.exitCar({ instant: true });
      if (this.viewer.mode !== 'walk') {
        this.viewer.setMode('walk');
        this.viewer.onModeChange?.('walk');
      }
      this.viewer.lock();
      this.avatarMode = true;
      this.cricketMode = true;
      this.viewer.root.add(this.avatar.group);
      this.cricket.enter('batting');
      this.viewer.walker.teleport(this.cricket.batterPos, this.cricket.pitchYawToBowler, 0);
      const cross = this.viewer.hud.el.querySelector('.ff-cross');
      if (cross) cross.style.display = 'none';
      this._announce('Lawn Cricket active on Bungalow Part 2 front lawn · Press B to bowl, Space or click to bat');
    } else {
      if (!this.cricketMode) return;
      this.cricketMode = false;
      this.cricket.leave();
      if (this.avatarMode && this.viewer.walker) {
        const stand = this.cricket.batterPos.clone();
        this.viewer.walker.teleport(stand, this.cricket.pitchYawToBowler, 0);
        this.avatar.setVisible(true);
      }
      this._announce('Lawn Cricket closed · free exploration resumed');
    }
    this._syncUI();
    this.viewer.dirty = true;
  }

  onLeaveWalk() {
    if (this.seated) this.standUp(true);
    if (this.driving || this.carTransition) this.exitCar({ instant: true });
    if (this.cricketMode) this.setCricketMode(false);
    this.avatarMode = false;
    this.avatar.setVisible(false);
    const cross = this.viewer.hud?.el?.querySelector('.ff-cross');
    if (cross) cross.style.display = '';
    this._syncUI();
  }

  // Optional in-car view: the camera sits at the driver's eyes looking over the wheel and bonnet.
  // The preference is remembered between drives; the chase camera stays the default.
  setCockpitView(on) {
    this.cockpitView = Boolean(on);
    this.avatar.setFirstPerson(this.cockpitView && this.driving);
    this.carCamYawOffset = 0;
    this.camPos.set(0, 0, 0);
    this._syncUI();
    this._announce(this.cockpitView ? 'Inside driver view · move the mouse to look around, C for chase camera' : 'Chase camera');
  }

  _syncUI() {
    if (!this.ui) return;
    const isDriving = this.driving || this.carTransition?.phase === 'enter';
    this.btnAvatar.setAttribute('aria-pressed', String(this.avatarMode && !isDriving && !this.cricketMode));
    this.btnDrive.setAttribute('aria-pressed', String(isDriving));
    this.btnCricket.setAttribute('aria-pressed', String(this.cricketMode));
    if (this.btnWindows && this.windowThemes) {
      const meta = WINDOW_STYLES.find((s) => s.id === this.windowThemes.style) || WINDOW_STYLES[0];
      this.btnWindows.setAttribute('aria-pressed', String(meta.id !== 'heritage'));
      if (this.winLabel) this.winLabel.textContent = `Windows: ${meta.shortLabel}`;
      if (this.winSwatch) this.winSwatch.style.background = meta.swatch;
    }
    this.driveCard.hidden = !this.driving;
    this.btnCockpit?.setAttribute('aria-pressed', String(this.cockpitView && this.driving));
    this.cricketCard.hidden = !this.cricketMode;

    // Smart contextual bottom prompt (Car Entry / Stand Up / Sit on nearby Chair, Sofa, Bed, Swing or Lawn!)
    let promptText = '';
    let promptAct = null;
    if (!this.driving && !this.cricketMode && !this.carTransition && this.viewer.mode === 'walk') {
      if (this.seated) {
        promptText = `Stand up from ${this.seated.seat.label} · Press X`;
        promptAct = 'stand';
      } else if (this._nearCar()) {
        promptText = 'Drive Škoda Kylaq · Press G';
        promptAct = 'car';
      } else if (this.avatarMode && this.viewer.walker) {
        const nearSeat = this.seats.findNearest(this.viewer.walker.position, 2.05);
        if (nearSeat) {
          promptText = `Sit on ${nearSeat.label} · Press X`;
          promptAct = 'sit';
        } else {
          const sx = this.viewer.walker.position.x, sy = -this.viewer.walker.position.z;
          const onLawn = sx >= 4.2 && sx <= 21.6 && sy >= -11.4 && sy <= -3.0;
          if (onLawn) {
            promptText = 'Relax on Front Lawn · Press X';
            promptAct = 'sit';
          }
        }
      }
    }
    this._promptAction = promptAct;
    if (promptText) {
      this.actionPrompt.textContent = promptText;
      this.actionPrompt.hidden = false;
    } else {
      this.actionPrompt.hidden = true;
    }

    if (this.driving && this.car) {
      this.speedEl.textContent = String(this.car.speedKmh());
      this.gearEl.textContent = this.car.gearLabel();
    }
    if (this.cricketMode) {
      this.cScoreEl.textContent = `${this.cricket.score.runs}/${this.cricket.score.wickets}`;
      const over = this.cricket.overText();
      this.cOversEl.textContent = `${this.cricket.oversText()} ov${over ? ` · This over: ${over}` : ''} · 4s:${this.cricket.score.fours} 6s:${this.cricket.score.sixes}`;
      this.cEventEl.textContent = this.cricket.lastEvent;
      this.cBatBtn.setAttribute('aria-pressed', String(this.cricket.role === 'batting'));
      this.cBowlBtn.setAttribute('aria-pressed', String(this.cricket.role === 'bowling'));
      if (this.cricket.badgeTimer > 0 && this.cricket.lastBadge) {
        this.banner.textContent = this.cricket.lastBadge;
        this.banner.hidden = false;
      } else {
        this.banner.hidden = true;
      }
    } else {
      this.banner.hidden = true;
    }
  }

  _solveChaseCamera(pivot, desiredPos, minClear = 0.65) {
    _vA.subVectors(desiredPos, pivot);
    const maxDist = _vA.length();
    if (maxDist < 0.1) return desiredPos;
    _vA.divideScalar(maxDist);
    _ray.origin.copy(pivot);
    _ray.direction.copy(_vA);
    let bestDist = maxDist;
    const surfaces = this.viewer.walker?.surfaces || [];
    for (const bvh of surfaces) {
      const hit = bvh.raycastFirst(_ray, THREE.DoubleSide, 0.18, maxDist);
      if (hit && hit.distance - 0.24 < bestDist) {
        bestDist = Math.max(minClear, hit.distance - 0.24);
      }
    }
    return _vB.copy(pivot).addScaledVector(_vA, bestDist);
  }

  updateWalkFrame(dt) {
    const v = this.viewer;
    const w = v.walker;
    if (!w) return false;
    this.colony?.updateLighting();

    // 0. Choreographed GTA Car Enter / Exit Sequence (smooth motion warping + door handle IK + cabin dip!)
    if (this.carTransition && this.car) {
      const tr = this.carTransition;
      tr.t += dt / tr.duration;
      const p = clamp(tr.t, 0, 1);
      const ease = p * p * (3 - 2 * p);
      const sockets = this.car.getDriverEntrySockets();

      if (tr.phase === 'enter') {
        // Motion-warp Nathan cleanly from approach point -> beside door -> driver seat cushion!
        const midPos = sockets.standPos;
        const curPos = p < 0.35
          ? tr.startPos.clone().lerp(midPos, p / 0.35)
          : midPos.clone().lerp(sockets.seatWorld, (p - 0.35) / 0.65);
        const targetYaw = p < 0.40 ? sockets.faceCarYaw : sockets.seatedYaw;
        const curYaw = tr.startYaw + Math.atan2(Math.sin(targetYaw - tr.startYaw), Math.cos(targetYaw - tr.startYaw)) * ease;
        this.avatar.group.position.copy(curPos);
        this.avatar.group.rotation.set(0, curYaw, 0);
        this.avatar.updateCarTransition(dt, { phase: 'enter', t: p, handleWorld: sockets.handlePos });
        if (p > 0.62 && !tr.dipped) {
          tr.dipped = true;
          this.car.applySuspensionDip(1.0);
        }
        this.car.update(dt, { throttle: 0, steer: 0, handbrake: true });
        if (p >= 1) this._finishAttachToCar();
      } else {
        // Smooth exit from driver seat -> stand point beside door!
        const curPos = tr.startPos.clone().lerp(tr.endPos, ease);
        const curYaw = tr.startYaw + Math.atan2(Math.sin(tr.endYaw - tr.startYaw), Math.cos(tr.endYaw - tr.startYaw)) * ease;
        this.avatar.group.position.copy(curPos);
        this.avatar.group.rotation.set(0, curYaw, 0);
        this.avatar.updateCarTransition(dt, { phase: 'exit', t: p, handleWorld: sockets.handlePos });
        this.car.update(dt, { throttle: 0, steer: 0, handbrake: true });
        if (p >= 1) this._finishDetachFromCar(tr.endPos, tr.endYaw);
      }

      // Smooth cinematic tracking camera during car enter/exit
      const look = this.avatar.group.position.clone().add(new THREE.Vector3(0, 1.15, 0));
      const camGoal = this.car.position.clone().add(new THREE.Vector3(
        -Math.sin(this.car.yaw) * 4.4 + Math.cos(this.car.yaw) * 2.2,
        2.15,
        -Math.cos(this.car.yaw) * 4.4 - Math.sin(this.car.yaw) * 2.2,
      ));
      if (this.camPos.lengthSq() < 0.01) this.camPos.copy(camGoal);
      else this.camPos.lerp(camGoal, 1 - Math.exp(-7 * dt));
      v.camera.position.copy(this.camPos);
      v.camera.lookAt(look);
      v.adapt(dt);
      return true;
    }

    // 1. Driving Mode (fixed-timestep 120 Hz Pacejka SUV + 2-bone Steering Wheel IK + GTA Chase Cam)
    if (this.driving && this.car) {
      const k = v.keys;
      const throttle = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      const steer = (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) - (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0);
      const handbrake = k.has('Space');
      this.car.update(dt, { throttle, steer, handbrake });
      // from inside, the hands ride higher on the rim (about 9 and 3) so they stay in view
      this.car.gripDrop = damp(this.car.gripDrop, this.cockpitView ? 0.06 : 0.50, 6, dt);
      const wheelTargets = this.car.getSteeringWheelTargets();
      this.avatar.updateSeatedDrive(dt, this.car.steer, this.car.speed, this.car.latAccel, this.car.longAccel, wheelTargets);

      w.position.copy(this.car.position);
      w.yaw = this.car.yaw + Math.PI;

      this.avatar.setFirstPerson(this.cockpitView);
      if (this.cockpitView) {
        // Driver's-eye camera: just ahead of the face at eye height, glance left/right with the mouse.
        this.carCamYawOffset = clamp(this.carCamYawOffset, -1.25, 1.25);
        if (Math.abs(this.car.speed) > 0.6) this.carCamYawOffset = damp(this.carCamYawOffset, 0, 0.9, dt);
        this.car.chassisGroup.updateMatrixWorld(true);
        const cq = this.car.chassisGroup.getWorldQuaternion(new THREE.Quaternion());
        const eye = this.car.driverSeat.localToWorld(new THREE.Vector3(0, COCKPIT_EYE.y, -COCKPIT_EYE.forward));
        const lookYaw = this.carCamYawOffset + this.car.steer * 0.10;
        const lookPitch = COCKPIT_EYE.pitch - (this.carCamPitch - 0.22) * 0.9;
        const dir = new THREE.Vector3(Math.sin(lookYaw) * Math.cos(lookPitch), Math.sin(lookPitch), Math.cos(lookYaw) * Math.cos(lookPitch)).applyQuaternion(cq);
        v.camera.position.copy(eye);
        this.camPos.copy(eye);
        v.camera.lookAt(eye.clone().add(dir));
        const fov = COCKPIT_EYE.fov + Math.min(5, Math.abs(this.car.speed) * 0.3);
        if (Math.abs(v.camera.fov - fov) > 0.1) { v.camera.fov = damp(v.camera.fov, fov, 6, dt); v.camera.updateProjectionMatrix(); }
        const locIn = this.car.position.z > 13.7 ? 'Colony Avenue · Inside view' : 'Driveway · Inside view';
        v.hud.setLocation(locIn, `${this.car.speedKmh()} km/h · Gear ${this.car.gearLabel()}`);
        this._syncUI();
        v.adapt(dt);
        return true;
      }
      if (Math.abs(this.car.speed) > 0.6) {
        this.carCamYawOffset = damp(this.carCamYawOffset, 0, 2.4, dt);
      }
      // Subtle lead-into-turn look-ahead just like GTA VI!
      const turnLead = this.car.steer * clamp(this.car.speed * 0.06, -0.35, 0.35);
      const camYaw = this.car.yaw + this.carCamYawOffset - turnLead * 0.25;
      const dist = 5.45 + Math.min(1.8, Math.abs(this.car.speed) * 0.11);
      const height = 1.98 + Math.sin(this.carCamPitch) * 2.75;
      const targetPos = new THREE.Vector3(
        this.car.position.x - Math.sin(camYaw) * dist,
        this.car.position.y + height,
        this.car.position.z - Math.cos(camYaw) * dist,
      );
      const lookAt = new THREE.Vector3(
        this.car.position.x + Math.sin(this.car.yaw + turnLead * 0.35) * 1.6,
        this.car.position.y + 1.08,
        this.car.position.z + Math.cos(this.car.yaw + turnLead * 0.35) * 1.6,
      );
      const kCam = 1 - Math.exp(-8.5 * dt);
      if (this.camPos.lengthSq() < 0.01) this.camPos.copy(targetPos);
      else this.camPos.lerp(targetPos, kCam);
      v.camera.position.copy(this.camPos);
      v.camera.lookAt(lookAt);
      const targetFov = 56 + Math.min(10, Math.abs(this.car.speed) * 0.68);
      if (Math.abs(v.camera.fov - targetFov) > 0.1) {
        v.camera.fov = damp(v.camera.fov, targetFov, 5, dt);
        v.camera.updateProjectionMatrix();
      }
      const loc = this.car.position.z > 13.7 ? 'Colony Avenue · Driving' : 'Driveway · Driving';
      v.hud.setLocation(loc, `${this.car.speedKmh()} km/h · Gear ${this.car.gearLabel()}`);
      this._syncUI();
      v.adapt(dt);
      return true;
    }

    // 2. Lawn Cricket Mode
    if (this.cricketMode) {
      const input = v.readInput();
      this.cricket.update(dt, input);
      const desiredPos = new THREE.Vector3();
      const desiredLook = new THREE.Vector3();
      this.cricket.cameraPose(desiredPos, desiredLook);
      const kCam = 1 - Math.exp(-4.5 * dt);
      if (this.camPos.lengthSq() < 0.01) {
        this.camPos.copy(desiredPos);
        this.camLook.copy(desiredLook);
      } else {
        this.camPos.lerp(desiredPos, kCam);
        this.camLook.lerp(desiredLook, kCam);
      }
      v.camera.position.copy(this.camPos);
      v.camera.lookAt(this.camLook);
      const cFov = this.cricket.cameraFov();
      if (Math.abs(v.camera.fov - cFov) > 0.05) {
        v.camera.fov = damp(v.camera.fov, cFov, 4, dt);
        v.camera.updateProjectionMatrix();
      }
      v.hud.setLocation('Front Lawn · Cricket', `${this.cricket.score.runs}/${this.cricket.score.wickets} (${this.cricket.oversText()} ov)`);
      this._syncUI();
      v.adapt(dt);
      return true;
    }

    // 3. Sit-Anywhere Relaxing Mode (Chairs, Sofas, Beds, Veranda Jhoola Swing & Front Lawn!)
    if (this.seated && this.avatarMode) {
      const s = this.seated;
      const k = v.keys;
      const movePressed = k.has('KeyA') || k.has('KeyD') || k.has('Space')
        || (s.seat.style !== 'swing' && (k.has('KeyW') || k.has('KeyS') || k.has('ArrowUp') || k.has('ArrowDown')));
      if (movePressed && s.blend > 0.45) s.standingUp = true;

      if (s.standingUp) {
        s.blend = Math.max(0, s.blend - dt * 2.6);
        if (s.blend <= 0.01) {
          this.standUp(true);
          return true;
        }
      } else {
        s.blend = Math.min(1, s.blend + dt * 2.4);
      }

      // Live gentle pendulum swinging when seated on a veranda/garden jhoola!
      let swingAngle = 0;
      const swayOffset = new THREE.Vector3();
      if (s.seat.style === 'swing') {
        const pump = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
        s.swingAmp = clamp(damp(s.swingAmp, pump !== 0 ? 0.26 : 0.13, 1.5, dt), 0.06, 0.30);
        s.swingPhase += dt * 2.15;
        swingAngle = Math.sin(s.swingPhase) * s.swingAmp * s.blend;
        const fwdX = -Math.sin(s.seat.yaw), fwdZ = -Math.cos(s.seat.yaw);
        swayOffset.set(fwdX * Math.sin(swingAngle) * 0.42, (1 - Math.cos(swingAngle)) * 0.25, fwdZ * Math.sin(swingAngle) * 0.42);
      }

      const ease = s.blend * s.blend * (3 - 2 * s.blend);
      const curPos = s.startPos.clone().lerp(s.seat.position, ease).add(swayOffset);
      const yawDiff = Math.atan2(Math.sin(s.seat.yaw - s.startYaw), Math.cos(s.seat.yaw - s.startYaw));
      const curYaw = s.startYaw + yawDiff * ease;

      this.avatar.setVisible(true);
      this.avatar.group.position.copy(curPos);
      this.avatar.group.rotation.set(0, curYaw, 0);
      this.avatar.visualYaw = curYaw;
      this.avatar.updateSeatedRelax(dt, {
        style: s.seat.style,
        blend: s.blend,
        lookYaw: clamp(Math.atan2(Math.sin(w.yaw - curYaw), Math.cos(w.yaw - curYaw)), -1.1, 1.1),
        lookPitch: w.pitch,
        swingAngle,
        seatTop: this.seats.measureSeatTop(s.seat),
      });

      // Cinematic warm 3/4 seated camera that smoothly orbits when user looks around!
      const camYaw = w.yaw;
      const fx = -Math.sin(camYaw), fz = -Math.cos(camYaw);
      const pivot = curPos.clone().add(new THREE.Vector3(0, s.seat.style === 'lawn' ? 0.72 : 1.08, 0));
      const desiredCam = pivot.clone().add(new THREE.Vector3(-fx * 2.45 + fz * 0.65, 0.48, -fz * 2.45 - fx * 0.65));
      const safeCam = this._solveChaseCamera(pivot, desiredCam, 0.72);
      if (this.camPos.lengthSq() < 0.01) this.camPos.copy(safeCam);
      else this.camPos.lerp(safeCam, 1 - Math.exp(-9 * dt));
      v.camera.position.copy(this.camPos);
      v.camera.lookAt(pivot);

      v.hud.setLocation(s.seat.label, s.seat.style === 'swing' ? 'SWINGING · X TO STAND' : 'RELAXING · X TO STAND');
      this._syncUI();
      v.adapt(dt);
      return true;
    }

    // 4. Third-Person GTA Avatar Walking & Athletic Sprinting Mode (with real 5-stage Stair Foot-IK!)
    if (this.avatarMode) {
      const input = v.readInput();
      const prevYaw = w.yaw;
      w.update(dt, input);
      const dPos = w.position.clone().sub(this.prevWalkerPos);
      const realVel = {
        x: dt > 1e-4 ? dPos.x / dt : w.velocity.x,
        y: dt > 1e-4 ? dPos.y / dt : w.velocity.y,
        z: dt > 1e-4 ? dPos.z / dt : w.velocity.z,
      };
      this.prevWalkerPos.copy(w.position);
      const turnRate = dt > 1e-4 ? Math.atan2(Math.sin(w.yaw - prevYaw), Math.cos(w.yaw - prevYaw)) / dt : 0;

      this.avatar.setVisible(true);
      this.avatar.updateLocomotion(dt, {
        position: w.position,
        yaw: w.yaw,
        pitch: w.pitch,
        velocity: realVel,
        onGround: w.onGround,
        crouching: w.crouching,
        running: input.run,
        turnRate,
        walker: w,
      });

      // Dynamic GTA over-the-right-shoulder chase camera (subtle FOV widening & pull-back when sprinting!)
      const hSpeed = Math.hypot(realVel.x, realVel.z);
      const sprintFactor = input.run && hSpeed > 2.2 ? clamp((hSpeed - 2.0) / 2.8, 0, 1) : 0;
      const shoulderY = w.position.y + (w.crouching ? 1.12 : 1.54);
      const fx = -Math.sin(w.yaw), fz = -Math.cos(w.yaw);
      const rx = Math.cos(w.yaw), rz = -Math.sin(w.yaw);
      const pitch = clamp(w.pitch, -0.85, 0.75);
      const pivot = new THREE.Vector3(w.position.x + rx * 0.24, shoulderY, w.position.z + rz * 0.24);
      const desiredDist = 2.80 + sprintFactor * 0.50;
      const horiz = Math.cos(pitch) * desiredDist;
      const vert = -Math.sin(pitch) * desiredDist + 0.36;
      const desiredCam = new THREE.Vector3(pivot.x - fx * horiz, pivot.y + vert, pivot.z - fz * horiz);
      const safeCam = this._solveChaseCamera(pivot, desiredCam, 0.72);
      const kCam = 1 - Math.exp(-15 * dt);
      if (this.camPos.lengthSq() < 0.01 || this.camPos.distanceTo(safeCam) > 5) this.camPos.copy(safeCam);
      else this.camPos.lerp(safeCam, kCam);

      const lookTarget = new THREE.Vector3(pivot.x + fx * 4.5, pivot.y + Math.sin(pitch) * 3.8 - 0.12, pivot.z + fz * 4.5);
      v.camera.position.copy(this.camPos);
      v.camera.lookAt(lookTarget);

      const targetWalkFov = (v.walkFov || 62) + sprintFactor * 5.0;
      if (Math.abs(v.camera.fov - targetWalkFov) > 0.12) {
        v.camera.fov = damp(v.camera.fov, targetWalkFov, 6, dt);
        v.camera.updateProjectionMatrix();
      }

      const f = v.levelOf(w.position.y);
      if (f !== v.floor) { v.floor = f; v.onFloorChange?.(f); }
      v.hudUpdate();
      v.openings?.updateTarget();
      v.adapt(dt);
      v.updateProbe();
      this._syncUI();
      return true;
    }

    // 5. Standard first-person walk mode: still show proximity car prompt when near the car!
    this._syncUI();
    return false;
  }

  updateWorld(dt, time) {
    this.colony?.updateLighting();
    const actor = this.driving && this.car
      ? this.car.position
      : (this.viewer.mode === 'walk' && this.viewer.walker ? this.viewer.walker.position : null);
    this.livingGarden?.update(dt, time, actor);
  }

  dispose() {
    this.listeners.forEach((fn) => fn());
    this.listeners = [];
    if (this._origWalkerBounds && this.viewer.walker?.bounds) {
      this.viewer.walker.bounds.min.copy(this._origWalkerBounds.min);
      this.viewer.walker.bounds.max.copy(this._origWalkerBounds.max);
    }
    this.windowThemes?.dispose();
    this.livingGarden?.dispose();
    this.colony?.dispose();
    this.cricket?.dispose();
    this.avatar?.dispose();
    this.car?.dispose();
    this.toolbar?.remove();
    this.ui?.remove();
  }
}
