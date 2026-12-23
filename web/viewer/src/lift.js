// Interactive multi-floor residential lift controller: center-opening sliding landing doors,
// smooth vertical cabin travel with solid walkable floor & walls via dynamic MeshBVH,
// keyboard shortcuts (F open/call, G/1/2 floor select), and an unobtrusive floating floor panel.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { buildBuckets } from './scene-builder.js';

const point = ([x, y, z]) => new THREE.Vector3(x, z, -y);

export function liftNodeIds(liftModel) {
  const ids = new Set();
  if (!liftModel) return ids;
  for (const id of liftModel.cabin?.ids || []) ids.add(id);
  for (const fl of liftModel.floors || []) {
    for (const id of fl.leftIds || []) ids.add(id);
    for (const id of fl.rightIds || []) ids.add(id);
  }
  return ids;
}

export class LiftController {
  constructor(viewer, model) {
    this.viewer = viewer;
    this.model = model;
    this.speed = model.speed || 1.55;
    this.doorSpeed = 1.45;
    this.baseZ = model.cabin?.baseZ ?? 0;
    this.shaftBounds = model.shaftBounds || null;
    this.target = null;
    this.walkVisible = false;
    this.panel = null;
    this.cabinMeshes = [];
    this.cabinLight = null;

    const nodes = new Map((viewer.data?.nodes || []).map((n) => [n.id, n]));
    const chunks = [];
    let offset = 0;

    // 1. Moving cabin assembly (floor, teak walls, rails, mirror, COP panel, roof, LED ceiling)
    this.cabinGroup = new THREE.Group();
    this.cabinGroup.name = 'ff-lift-cabin';
    viewer.root.add(this.cabinGroup);
    const cabinNodes = (model.cabin?.ids || []).map((id) => nodes.get(id)).filter(Boolean);
    for (const b of buildBuckets({ ...viewer.data, nodes: cabinNodes }, viewer.materials)) {
      const mesh = viewer.addBucket(b, this.cabinGroup);
      mesh.userData.liftCabin = true;
      this.cabinMeshes.push(mesh);
      if (!b.collide) continue;
      const source = mesh.geometry.attributes.position.array;
      chunks.push({ source, offset, matrix: this.cabinGroup.matrixWorld, kind: 'cabin' });
      offset += source.length;
    }

    // Warm interior cabin downlight that rides smoothly with the cabin across all floors
    if (this.shaftBounds) {
      const [x0, y0, x1, y1] = this.shaftBounds;
      this.cabinLight = new THREE.PointLight('#ffe4bc', 1.35, 4.5, 2);
      this.cabinLight.position.set(0.5 * (x0 + x1), this.baseZ + 2.15, -0.5 * (y0 + y1));
      this.cabinGroup.add(this.cabinLight);
    }

    // 2. Per-floor center-opening sliding landing doors
    this.floors = (model.floors || []).map((f) => {
      const doorStart = point(f.doorStart);
      const doorAxis = point(f.doorAxis).normalize();
      const leftGroup = new THREE.Group();
      const rightGroup = new THREE.Group();
      leftGroup.name = `ff-lift-f${f.floor}-left`;
      rightGroup.name = `ff-lift-f${f.floor}-right`;
      viewer.root.add(leftGroup);
      viewer.root.add(rightGroup);

      for (const [ids, group] of [[f.leftIds || [], leftGroup], [f.rightIds || [], rightGroup]]) {
        const list = ids.map((id) => nodes.get(id)).filter(Boolean);
        for (const b of buildBuckets({ ...viewer.data, nodes: list }, viewer.materials)) {
          const mesh = viewer.addBucket(b, group);
          mesh.userData.liftDoor = f.floor;
          if (!b.collide) continue;
          const source = mesh.geometry.attributes.position.array;
          chunks.push({ source, offset, matrix: group.matrixWorld, kind: 'door', floor: f.floor });
          offset += source.length;
        }
      }

      return {
        floor: f.floor,
        code: f.code ?? String(f.floor),
        label: f.label || `Floor ${f.floor}`,
        z: f.z,
        doorStart,
        doorAxis,
        doorWidth: f.doorWidth || 0.9144,
        doorHeight: f.doorHeight || 2.24,
        slideDist: f.slideDist || 0.44,
        open: 0,
        goal: 0,
        leftGroup,
        rightGroup,
      };
    });

    const initIdx = this.floors.findIndex((f) => f.floor === (model.initialFloor ?? 0));
    const initFloor = this.floors[initIdx >= 0 ? initIdx : 0];
    this.currentFloor = initFloor ? initFloor.floor : 0;
    this.targetFloor = this.currentFloor;
    this.pendingFloor = null;
    this.currentZ = initFloor ? initFloor.z : this.baseZ;
    this.state = 'idle'; // 'idle' | 'closing' | 'moving' | 'opening'

    if (offset) {
      this.geometry = new THREE.BufferGeometry();
      this.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(offset), 3));
      this.chunks = chunks;
      this.applyPose();
      this.syncGeometry();
      this.bvh = new MeshBVH(this.geometry, { maxLeafSize: 8 });
      if (viewer.walker) viewer.walker.dynamicBVHs.push(this.bvh);
    } else {
      this.chunks = [];
      this.applyPose();
    }

    this._mountPanel();
    this._syncPanel();
  }

  getFloor(floorIndex) {
    return this.floors.find((f) => f.floor === floorIndex) || null;
  }

  applyPose() {
    this.cabinGroup.position.set(0, this.currentZ - this.baseZ, 0);
    this.cabinGroup.updateMatrixWorld(true);
    for (const fl of this.floors) {
      const d = fl.slideDist * fl.open;
      fl.leftGroup.position.copy(fl.doorAxis).multiplyScalar(-d);
      fl.rightGroup.position.copy(fl.doorAxis).multiplyScalar(d);
      fl.leftGroup.updateMatrixWorld(true);
      fl.rightGroup.updateMatrixWorld(true);
    }
  }

  syncGeometry() {
    if (!this.geometry) return;
    const array = this.geometry.attributes.position.array;
    const p = new THREE.Vector3();
    for (const c of this.chunks) {
      for (let i = 0; i < c.source.length; i += 3) {
        p.fromArray(c.source, i).applyMatrix4(c.matrix).toArray(array, c.offset + i);
      }
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.bvh?.refit();
  }

  isWalkerInside() {
    const w = this.viewer.walker;
    if (!w || !this.shaftBounds) return false;
    const [x0, y0, x1, y1] = this.shaftBounds;
    const sx = w.position.x;
    const sy = -w.position.z;
    return sx >= x0 - 0.06 && sx <= x1 + 0.14
      && sy >= y0 - 0.06 && sy <= y1 + 0.06
      && Math.abs(w.position.y - this.currentZ) < 0.85;
  }

  isWalkerNear(maxDist = 2.6) {
    if (this.isWalkerInside()) return true;
    const w = this.viewer.walker;
    if (!w) return false;
    for (const fl of this.floors) {
      if (Math.abs(w.position.y - fl.z) > 0.8) continue;
      const mid = fl.doorStart.clone().addScaledVector(fl.doorAxis, fl.doorWidth * 0.5);
      const dx = w.position.x - mid.x;
      const dz = w.position.z - mid.z;
      if (Math.hypot(dx, dz) <= maxDist) return true;
    }
    return false;
  }

  _walkerInDoorway(fl) {
    const w = this.viewer.walker;
    if (!w) return false;
    if (Math.abs(w.position.y - fl.z) > 0.8) return false;
    const mid = fl.doorStart.clone().addScaledVector(fl.doorAxis, fl.doorWidth * 0.5);
    const dx = Math.abs(w.position.x - mid.x);
    const dz = Math.abs(w.position.z - mid.z);
    return dx < w.s.radius + 0.08 && dz < fl.doorWidth * 0.5 + w.s.radius;
  }

  _nudgeWalkerClearInside() {
    const w = this.viewer.walker;
    if (!w || !this.shaftBounds) return;
    const [x0, y0, x1, y1] = this.shaftBounds;
    const pad = w.s.radius + 0.07;
    w.position.x = Math.max(x0 + pad, Math.min(x1 - pad, w.position.x));
    const sy = Math.max(y0 + pad, Math.min(y1 - pad, -w.position.z));
    w.position.z = -sy;
  }

  callTo(floorIndex) {
    const dest = this.getFloor(floorIndex);
    if (!dest) return false;
    // Already parked on destination floor -> open its doors!
    if (this.state === 'idle' && this.currentFloor === floorIndex) {
      dest.goal = 1;
      this.state = dest.open >= 1 - 1e-4 ? 'idle' : 'opening';
      this.pendingFloor = null;
      this._syncPanel();
      return true;
    }
    if (this.state === 'opening' && this.currentFloor === floorIndex) {
      dest.goal = 1;
      this.pendingFloor = null;
      this._syncPanel();
      return true;
    }
    this.targetFloor = floorIndex;
    this.pendingFloor = floorIndex;
    const anyOpen = this.floors.some((f) => f.open > 1e-4);
    for (const f of this.floors) f.goal = 0;
    if (anyOpen) {
      if (this.isWalkerInside()) this._nudgeWalkerClearInside();
      this.state = 'closing';
    } else {
      this.state = 'moving';
    }
    this.viewer.dirty = true;
    this._syncPanel();
    return true;
  }

  toggleDoors() {
    if (this.state === 'moving') return false;
    const cur = this.getFloor(this.currentFloor);
    if (!cur) return false;
    if (cur.goal > 0.5) {
      cur.goal = 0;
      this.pendingFloor = null;
      this.state = 'closing';
    } else {
      cur.goal = 1;
      this.pendingFloor = null;
      this.state = 'opening';
    }
    this.viewer.dirty = true;
    this._syncPanel();
    return true;
  }

  findTarget(eye, direction) {
    const w = this.viewer.walker;
    if (!w) return null;
    let best = null;
    let bestScore = Infinity;
    for (const fl of this.floors) {
      if (Math.abs(w.position.y - fl.z) > 0.75) continue;
      const delta = eye.clone().sub(fl.doorStart);
      const along = Math.max(0.08, Math.min(fl.doorWidth - 0.08, delta.dot(fl.doorAxis)));
      const aim = fl.doorStart.clone().addScaledVector(fl.doorAxis, along);
      aim.y = Math.max(fl.doorStart.y + 0.15, Math.min(fl.doorStart.y + fl.doorHeight - 0.15, eye.y));
      const vec = aim.clone().sub(eye);
      const dist = vec.length();
      if (dist > 2.6 || dist < 0.05) continue;
      vec.divideScalar(dist);
      const align = vec.dot(direction);
      if (align < 0.52) continue;
      const ray = new THREE.Ray(eye, vec);
      if (w.bvh.raycastFirst(ray, THREE.DoubleSide, 0.04, dist - 0.14)) continue;
      const score = dist + (1 - align);
      if (score < bestScore) { bestScore = score; best = fl; }
    }
    return best;
  }

  prompt() {
    const cur = this.getFloor(this.currentFloor);
    const inside = this.isWalkerInside();
    if (this.state === 'moving' && (inside || this.isWalkerNear())) {
      const dest = this.getFloor(this.targetFloor);
      return {
        text: `Lift travelling to ${dest ? dest.label : `Floor ${this.targetFloor}`}…`,
        note: inside ? 'Ride in progress · doors open automatically on arrival' : `Cabin moving (${cur?.code ?? ''} → ${dest?.code ?? ''})`,
      };
    }
    if (inside && cur) {
      if (cur.goal < 0.5) {
        return { text: `Open lift doors · Floor ${cur.code}`, note: 'F or tap · press G, 1, or 2 (or click panel) to travel' };
      }
      return { text: `Inside lift · ${cur.label}`, note: 'Press G, 1, or 2 (or click panel) to travel · F closes doors' };
    }
    if (this.target) {
      const t = this.target;
      if (this.currentFloor !== t.floor) {
        return { text: `Call lift to ${t.label}`, note: `F or tap · cabin currently on Floor ${cur?.code ?? this.currentFloor}` };
      }
      const action = t.goal > 0.5 ? 'Close' : 'Open';
      return { text: `${action} lift doors · ${t.label}`, note: 'F or tap · walk inside & select G, 1, or 2 to travel' };
    }
    return null;
  }

  updateTarget() {
    const w = this.viewer.walker;
    if (!w) return false;
    const eye = w.eyePosition(new THREE.Vector3());
    const direction = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(w.pitch, w.yaw, 0, 'YXZ'));
    this.target = this.findTarget(eye, direction);
    const p = this.prompt();
    if (p) {
      this.viewer.hud?.setInteraction(p);
      return true;
    }
    return false;
  }

  interact() {
    const w = this.viewer.walker;
    if (!w || this.state === 'moving') return false;
    const eye = w.eyePosition(new THREE.Vector3());
    const direction = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(w.pitch, w.yaw, 0, 'YXZ'));
    this.target = this.findTarget(eye, direction);
    if (this.isWalkerInside()) {
      return this.toggleDoors();
    }
    if (this.target) {
      if (this.currentFloor !== this.target.floor) return this.callTo(this.target.floor);
      return this.toggleDoors();
    }
    return false;
  }

  handleKey(code) {
    if (!this.isWalkerInside() && !this.isWalkerNear()) return false;
    if (code === 'KeyG' || code === 'Digit0') return this.callTo(0);
    if (code === 'Digit1') return this.callTo(1);
    if (code === 'Digit2') return this.callTo(2);
    return false;
  }

  update(dt) {
    if (!dt || dt <= 0) return false;
    let changed = false;
    const inside = this.isWalkerInside();

    // 1. Animate landing doors
    if (this.state === 'closing' || this.state === 'opening') {
      for (const fl of this.floors) {
        if (fl.open === fl.goal) continue;
        const dir = Math.sign(fl.goal - fl.open);
        // Photo-eye safety check when closing
        if (dir < 0 && this._walkerInDoorway(fl)) {
          if (this.pendingFloor != null && inside) {
            this._nudgeWalkerClearInside();
          } else {
            fl.goal = 1;
            this.state = 'opening';
            changed = true;
            continue;
          }
        }
        const next = fl.open + dir * Math.min(Math.abs(fl.goal - fl.open), dt * this.doorSpeed);
        if (next !== fl.open) { fl.open = next; changed = true; }
      }
      if (this.state === 'closing' && this.floors.every((f) => f.open <= 1e-4)) {
        for (const f of this.floors) f.open = 0;
        if (this.pendingFloor != null && this.pendingFloor !== this.currentFloor) {
          this.state = 'moving';
        } else {
          this.pendingFloor = null;
          this.state = 'idle';
        }
        changed = true;
      } else if (this.state === 'opening') {
        const cur = this.getFloor(this.currentFloor);
        if (cur && cur.open >= 1 - 1e-4) {
          cur.open = 1;
          this.state = 'idle';
          changed = true;
        }
      }
    }

    // 2. Vertical cabin travel (moves cabin + updates BVH + smoothly carries rider!)
    let posed = false;
    if (this.state === 'moving') {
      const dest = this.getFloor(this.targetFloor);
      if (dest) {
        const rem = dest.z - this.currentZ;
        const dist = Math.abs(rem);
        const speed = Math.min(this.speed, Math.max(0.42, dist * 3.2));
        const step = Math.min(dist, speed * dt);
        const prevZ = this.currentZ;
        this.currentZ = dist <= 1e-4 ? dest.z : this.currentZ + Math.sign(rem) * step;
        const dz = this.currentZ - prevZ;

        this.applyPose();
        this.syncGeometry();
        posed = true;
        changed = true;

        const w = this.viewer.walker;
        if (inside && w) {
          w.position.y += dz;
          w.eyeY += dz;
          w.velocity.y = 0;
          w.onGround = true;
          this._nudgeWalkerClearInside();
        }

        if (Math.abs(this.currentZ - dest.z) <= 1e-4) {
          this.currentZ = dest.z;
          this.currentFloor = dest.floor;
          this.pendingFloor = null;
          for (const m of this.cabinMeshes) {
            if (m.userData?.bucket) m.userData.bucket.floor = this.currentFloor;
          }
          dest.goal = 1;
          this.state = 'opening';
          this.applyPose();
          this.syncGeometry();
          this.viewer.clearProbes?.();
        }
      } else {
        this.state = 'idle';
      }
    }

    if (changed && !posed) {
      this.applyPose();
      this.syncGeometry();
    }
    if (changed) this.viewer.dirty = true;
    this._syncPanel();
    return changed;
  }

  setWalkVisible(on) {
    this.walkVisible = Boolean(on);
    this._syncPanel();
  }

  _mountPanel() {
    if (typeof document === 'undefined') return;
    const host = this.viewer.canvas?.parentElement;
    if (!host) return;
    const el = document.createElement('div');
    el.className = 'ff-lift-panel';
    el.setAttribute('data-lift-panel', 'true');
    el.style.cssText = [
      'position:absolute', 'right:16px', 'bottom:82px', 'z-index:22',
      'display:none', 'flex-direction:column', 'gap:6px', 'min-width:214px',
      'padding:10px 12px', 'border-radius:12px',
      'background:rgba(20,18,16,0.84)', 'backdrop-filter:blur(10px)',
      'border:1px solid rgba(232,199,132,0.34)', 'color:#f7f2e8',
      'font:500 12px/1.35 system-ui,-apple-system,sans-serif',
      'box-shadow:0 10px 28px rgba(0,0,0,0.38)', 'pointer-events:auto',
    ].join(';');

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
    const title = document.createElement('span');
    title.textContent = 'RESIDENTIAL LIFT';
    title.style.cssText = 'font-size:10px;letter-spacing:0.12em;color:#e8c784;font-weight:700';
    const badge = document.createElement('span');
    badge.className = 'ff-lift-badge';
    badge.style.cssText = 'padding:2px 7px;border-radius:999px;background:rgba(232,199,132,0.18);color:#ffdf9e;font-weight:700;font-size:11px';
    head.append(title, badge);

    const status = document.createElement('div');
    status.className = 'ff-lift-status';
    status.style.cssText = 'font-size:11px;color:rgba(247,242,232,0.78)';

    const btnList = document.createElement('div');
    btnList.style.cssText = 'display:flex;flex-direction:column;gap:5px;margin-top:2px';
    const floorBtns = new Map();
    for (const fl of [...this.floors].reverse()) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.liftFloor = String(fl.floor);
      btn.style.cssText = [
        'display:flex', 'align-items:center', 'gap:8px', 'width:100%',
        'padding:6px 9px', 'border-radius:8px', 'cursor:pointer', 'text-align:left',
        'border:1px solid rgba(255,255,255,0.14)', 'background:rgba(255,255,255,0.06)',
        'color:#f7f2e8', 'font:600 12px/1.25 system-ui,-apple-system,sans-serif',
      ].join(';');
      const keyBadge = document.createElement('span');
      keyBadge.textContent = fl.code;
      keyBadge.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:rgba(232,199,132,0.22);color:#ffdf9e;font-weight:700;flex:0 0 22px';
      const lbl = document.createElement('span');
      lbl.textContent = fl.label;
      btn.append(keyBadge, lbl);
      btn.addEventListener('pointerdown', (e) => e.stopPropagation());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callTo(fl.floor);
        this.viewer.canvas?.focus?.();
      });
      btnList.appendChild(btn);
      floorBtns.set(fl.floor, btn);
    }

    const doorBtn = document.createElement('button');
    doorBtn.type = 'button';
    doorBtn.dataset.liftToggle = 'true';
    doorBtn.style.cssText = [
      'margin-top:2px', 'padding:6px 9px', 'border-radius:8px', 'cursor:pointer',
      'border:1px solid rgba(232,199,132,0.35)', 'background:rgba(232,199,132,0.14)',
      'color:#ffdf9e', 'font:600 11px/1.2 system-ui,-apple-system,sans-serif',
    ].join(';');
    doorBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    doorBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleDoors();
      this.viewer.canvas?.focus?.();
    });

    const hint = document.createElement('div');
    hint.textContent = 'Keys: F doors · G Ground · 1 First · 2 Second';
    hint.style.cssText = 'font-size:10px;color:rgba(247,242,232,0.58);text-align:center';

    el.append(head, status, btnList, doorBtn, hint);
    host.appendChild(el);
    this.panel = { el, badge, status, floorBtns, doorBtn };
  }

  _syncPanel() {
    if (!this.panel) return;
    const show = this.walkVisible && this.viewer.mode === 'walk' && (this.isWalkerInside() || this.isWalkerNear());
    this.panel.el.style.display = show ? 'flex' : 'none';
    if (!show) return;

    const cur = this.getFloor(this.currentFloor);
    const dest = this.getFloor(this.targetFloor);
    const arrow = this.state === 'moving' && dest ? (dest.z > this.currentZ ? ' ↑' : ' ↓') : '';
    this.panel.badge.textContent = `Floor ${cur?.code ?? this.currentFloor}${arrow}`;

    if (this.state === 'moving' && dest) {
      this.panel.status.textContent = `Travelling to ${dest.label}…`;
    } else if (this.state === 'closing') {
      this.panel.status.textContent = this.pendingFloor != null ? `Closing doors for Floor ${dest?.code ?? ''}…` : 'Closing doors…';
    } else if (this.state === 'opening') {
      this.panel.status.textContent = `Opening doors at ${cur?.label ?? ''}…`;
    } else if (cur && cur.open > 0.5) {
      this.panel.status.textContent = this.isWalkerInside() ? 'Doors open · pick a floor to ride' : `Doors open · step inside`;
    } else {
      this.panel.status.textContent = `Ready on Floor ${cur?.code ?? this.currentFloor}`;
    }

    for (const [fIdx, btn] of this.panel.floorBtns.entries()) {
      const isCur = fIdx === this.currentFloor && this.state !== 'moving';
      const isTarget = fIdx === this.targetFloor && (this.state === 'moving' || this.pendingFloor === fIdx);
      btn.style.background = isTarget
        ? 'rgba(232,199,132,0.28)'
        : isCur ? 'rgba(85,204,145,0.22)' : 'rgba(255,255,255,0.06)';
      btn.style.borderColor = isTarget
        ? 'rgba(255,223,158,0.85)'
        : isCur ? 'rgba(85,204,145,0.72)' : 'rgba(255,255,255,0.14)';
    }

    this.panel.doorBtn.disabled = this.state === 'moving';
    this.panel.doorBtn.style.opacity = this.state === 'moving' ? '0.45' : '1';
    this.panel.doorBtn.textContent = cur && cur.goal > 0.5 ? 'Close Doors (F)' : 'Open Doors (F)';
  }

  dispose() {
    if (this.bvh && this.viewer.walker?.dynamicBVHs) {
      this.viewer.walker.dynamicBVHs = this.viewer.walker.dynamicBVHs.filter((b) => b !== this.bvh);
    }
    this.geometry?.dispose();
    this.panel?.el?.remove();
    this.panel = null;
  }
}
