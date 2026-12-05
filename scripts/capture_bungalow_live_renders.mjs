// Capture V4 visual verification renders of Bungalow Part 2's live interactive modes:
//   1. Realistic Skinned V4 Nathan close-up portrait (casual round-neck T-shirt, bare athletic arms, short neat hair, bright blue eyes)
//   2. GTA third-person athletic run/walk across front-entry veranda (with rightmost docked option bar -> ZERO overlap!)
//   3. Sit Anywhere: relaxing & swinging on the Veranda Jhoola
//   4. Sit Anywhere: sitting cross-legged on the lush Front Lawn
//   5. GTA third-person walking indoors in the Drawing Hall
//   6. GTA driving the Škoda Kylaq down the Aesthetic Private Colony Street (neighbor villas on BOTH sides!)
//   7. Parked & stepped outside beside the Škoda Kylaq on the private colony street
//   8. Front-Lawn Cricket mode — batting stance & lofted drive action!
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE ||
  '/Users/rishabh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright/index.mjs'
);

const OUT_DIR = resolve(ROOT, 'evidence/bungalow-part-2');
const SCENE_PATH = resolve(ROOT, 'examples/gallery/bungalow-part-2/scene.json');
const VIEWER_PATH = resolve(ROOT, 'web/viewer.js');
mkdirSync(OUT_DIR, { recursive: true });

const W = 1440, H = 900;
const viewerCode = readFileSync(VIEWER_PATH, 'utf8');
const sceneJson = readFileSync(SCENE_PATH, 'utf8');

// Include preview.html's exact .tools bar so we verify rightmost docking & ZERO button overlap visually!
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Bungalow Part 2 Live V4</title>
<style>
  *,*::before,*::after{box-sizing:border-box;transition:none!important;}
  body{margin:0;background:#1a1e1c;overflow:hidden;font:14px/1.5 system-ui}
  .tools{position:absolute;left:18px;top:16px;right:18px;z-index:6;display:flex;gap:6px;flex-wrap:wrap;align-items:center}
  .tools>button{font:inherit;border:1px solid #cfd5ca;padding:7px 12px;border-radius:6px;background:#f9f8f1eb;color:#243b2d;cursor:pointer}
  .tools>button.active{background:#243b2d;color:#fff;border-color:#243b2d}
</style></head>
<body>
<div id="wrap" style="position:relative;width:${W}px;height:${H}px">
  <div class="tools">
    <button type="button">Exterior</button>
    <button type="button" class="active">Walk in</button>
    <button type="button">Dollhouse</button>
    <button type="button">Drawing</button>
    <button type="button">Ground floor</button>
    <button type="button">Hide car</button>
    <button type="button">Save PNG</button>
    <button type="button">Blender GLB</button>
  </div>
  <canvas id="c" tabindex="0" style="width:100%;height:100%;display:block;outline:none"></canvas>
</div>
<script>${viewerCode.replace(/<\/script/gi, '<\\/script')}</script>
<script id="scene" type="application/json">${sceneJson.replace(/</g, '\\u003c')}</script>
<script>
window.__errors = [];
addEventListener('error', (e) => window.__errors.push(String(e.message)));
const data = JSON.parse(document.getElementById('scene').textContent);
const v = window.v = new FloorForgeViewer(document.getElementById('c'), { quality: 'high', hudInset: 64 });
v.frameInsets = { top: 64, bottom: 0, left: 0, right: 0 };
v.setScene(data);
v.paused = true;
window.renderNow = async () => {
  v.resize();
  v.adapt(30);
  v.updateProbe();
  if (v.env.probe && v.env.probe.statsReady) await v.env.probe.statsReady;
  v.adapt(30);
  v.vegetation?.update(v.time, v.camera);
  v.updateLights(true);
  v.composer.render(1 / 60);
};
</script></body></html>`;

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.setContent(html, { waitUntil: 'load', timeout: 300000 });

  // Verify toolbar docked cleanly at the rightmost side of .tools with ZERO overlap!
  const overlapCheck = await page.evaluate(() => {
    const bar = document.querySelector('.tools');
    const tb = bar?.querySelector('.bplive-toolbar');
    if (!tb) return { ok: false, reason: 'Toolbar not docked inside .tools' };
    const buttons = [...bar.querySelectorAll('button')];
    for (let i = 0; i < buttons.length; i++) {
      const a = buttons[i].getBoundingClientRect();
      for (let j = i + 1; j < buttons.length; j++) {
        const b = buttons[j].getBoundingClientRect();
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 1 && oy > 1) return { ok: false, reason: `Overlap between ${buttons[i].textContent} and ${buttons[j].textContent}` };
      }
    }
    const glbRect = buttons.find((b) => b.textContent.includes('Blender GLB')).getBoundingClientRect();
    const tbRect = tb.getBoundingClientRect();
    return { ok: tbRect.left >= glbRect.right - 2, tbLeft: tbRect.left, glbRight: glbRect.right };
  });
  console.log('Toolbar rightmost dock check:', overlapCheck);
  if (!overlapCheck.ok) throw new Error('Toolbar dock check failed: ' + JSON.stringify(overlapCheck));

  // Shots 1a-1f: studio-style inspection of Nathan on the sunlit veranda from every angle the
  // third-person camera can reach: portrait, front face, 3/4 face, rear head/neck/back, full body.
  // Camera offsets are in the avatar's own frame: forward (in front of the face), right, up.
  const AVATAR_SHOTS = [
    ['live-avatar-portrait.png', { f: 1.42, r: -0.42, u: 1.50, lookU: 1.44, fov: 36 }],
    ['live-avatar-face-front.png', { f: 0.62, r: 0.0, u: 1.66, lookU: 1.655, fov: 30 }],
    ['live-avatar-face-34.png', { f: 0.50, r: 0.40, u: 1.67, lookU: 1.655, fov: 30 }],
    ['live-avatar-face-profile.png', { f: 0.02, r: 0.66, u: 1.66, lookU: 1.65, fov: 30 }],
    ['live-avatar-rear-head.png', { f: -0.80, r: 0.16, u: 1.70, lookU: 1.56, fov: 34 }],
    ['live-avatar-rear-body.png', { f: -2.55, r: 0.35, u: 1.25, lookU: 0.95, fov: 40 }],
    ['live-avatar-full-front.png', { f: 2.55, r: 0.45, u: 1.20, lookU: 0.93, fov: 40 }],
    ['live-avatar-full-side.png', { f: 0.25, r: -2.60, u: 1.15, lookU: 0.93, fov: 40 }],
    ['live-avatar-hand-grip.png', { f: 0.55, r: 0.75, u: 1.0, lookU: 0.86, lookR: 0.21, fov: 26, grip: 1 }],
  ];
  mkdirSync(join(OUT_DIR, 'gait'), { recursive: true });
  for (const [file, cam] of (process.env.BP2_SHOTS === 'gait' ? [] : AVATAR_SHOTS)) {
    await page.evaluate(async (cam) => {
      const v = window.v, live = v.bungalowLive;
      const yaw = Math.PI * 0.88;
      v.setGrade('day');
      live.setAvatarMode(true);
      v.walker.teleport(v.walker.position.clone().set(2.45, 0.02, 0.55), yaw, 0);
      live.avatar.visualYaw = yaw;
      live.avatar.yawSpring.velocity = 0;
      live.avatar.idleTime = 0.4;
      live.avatar.blinkTimer = 9;
      live.avatar.speedBlend = 0;
      live.avatar.updateLocomotion(0.016, {
        position: v.walker.position, yaw, pitch: 0.0,
        velocity: { x: 0, y: 0, z: 0 }, onGround: true,
      });
      v.hud.el.style.display = 'none';
      live.ui.style.display = 'none';
      document.querySelector('.tools').style.display = 'none';
      const p = live.avatar.group.position;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      v.camera.fov = cam.fov;
      v.camera.updateProjectionMatrix();
      v.camera.position.set(p.x + fx * cam.f + rx * cam.r, p.y + cam.u, p.z + fz * cam.f + rz * cam.r);
      live.avatar.setGrip(cam.grip || 0, cam.grip || 0);
      const lr = cam.lookR || 0;
      v.camera.lookAt(p.x + rx * lr, p.y + cam.lookU, p.z + rz * lr);
      await window.renderNow();
      v.hud.el.style.display = '';
      live.ui.style.display = '';
      document.querySelector('.tools').style.display = '';
    }, cam);
    await page.locator('#wrap').screenshot({ path: join(OUT_DIR, file), timeout: 180000 });
    console.log('Captured ' + file);
  }
  // Walk and sprint cycle strips (8 phases each, side and front) for judging the gait frame by frame.
  if (process.env.BP2_SHOTS === 'gait' || !process.env.BP2_SHOTS) {
    for (const [mode, speed, running] of [['walk', 1.7, false], ['run', 4.6, true]]) {
      for (const view of ['side', 'front']) {
        for (let k = 0; k < 8; k++) {
          await page.evaluate(async ({ k, speed, running, view }) => {
            const v = window.v, live = v.bungalowLive, av = live.avatar;
            const yaw = Math.PI * 0.88;                      // same clear veranda spot as the inspection shots
            live.setAvatarMode(true);
            v.walker.teleport(v.walker.position.clone().set(2.45, 0.02, 0.55), yaw, 0);
            const vel = { x: -Math.sin(yaw) * speed, y: 0, z: -Math.cos(yaw) * speed };
            av.visualYaw = yaw; av.yawSpring.velocity = 0; av.turnSpring = { value: 0, velocity: 0 };
            for (let i = 0; i < 40; i++) av.updateLocomotion(1 / 60, { position: v.walker.position, yaw, velocity: vel, onGround: true, running });
            av.walkPhase = (k / 8) * Math.PI * 2;
            av.updateLocomotion(1e-5, { position: v.walker.position, yaw, velocity: vel, onGround: true, running });
            v.hud.el.style.display = 'none'; live.ui.style.display = 'none';
            document.querySelector('.tools').style.display = 'none';
            const p = av.group.position;
            v.camera.fov = 30; v.camera.updateProjectionMatrix();
            const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
            if (view === 'side') v.camera.position.set(p.x - rx * 4.4 + fx * 0.2, p.y + 1.0, p.z - rz * 4.4 + fz * 0.2);
            else v.camera.position.set(p.x + fx * 4.4 + rx * 0.5, p.y + 1.0, p.z + fz * 4.4 + rz * 0.5);
            v.camera.lookAt(p.x, p.y + 0.92, p.z);
            await window.renderNow();
            v.hud.el.style.display = ''; live.ui.style.display = '';
            document.querySelector('.tools').style.display = '';
          }, { k, speed, running, view });
          await page.locator('#wrap').screenshot({ path: join(OUT_DIR, `gait/${mode}-${view}-${k}.png`), timeout: 180000 });
        }
      }
      console.log(`Captured gait/${mode} side+front strips`);
    }
  }
  if (process.env.BP2_SHOTS === 'avatar' || process.env.BP2_SHOTS === 'gait') {
    const errs = [...errors, ...(await page.evaluate(() => window.__errors || []))];
    if (errs.length) { console.error('Viewer errors:', errs); process.exitCode = 1; }
    await browser.close();
    process.exit(process.exitCode || 0);
  }

  // Shot 2: GTA Third-Person Athletic Run across the front-entry veranda (with rightmost docked option bar!)
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    v.camera.fov = 62; v.camera.updateProjectionMatrix();
    live.setAvatarMode(true);
    v.walker.teleport(v.walker.position.clone().set(2.55, 0.02, 2.05), -0.22, -0.05);
    live.avatar.visualYaw = -0.22;
    live.camPos.set(0, 0, 0);
    v.keys.add('KeyW');
    v.keys.add('ShiftLeft');
    for (let i = 0; i < 34; i++) live.updateWalkFrame(1 / 60);
    v.keys.clear();
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-walk-veranda.png'), timeout: 180000 });
  console.log('Captured live-gta-walk-veranda.png');

  // Shot 3: Sit Anywhere — Relaxing & Swinging on the Veranda Jhoola!
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    live.setAvatarMode(true);
    const jhoola = live.seats.seats.find((s) => s.id === 'g-verandah/jhoola');
    live.sitAt(jhoola);
    live.camPos.set(0, 0, 0);
    for (let i = 0; i < 45; i++) live.updateWalkFrame(1 / 60);
    // Warm 3/4 veranda portrait framing Nathan seated comfortably on the swinging jhoola!
    const sp = live.avatar.group.position;
    v.camera.fov = 50; v.camera.updateProjectionMatrix();
    v.camera.position.set(sp.x - 1.95, sp.y + 1.38, sp.z + 2.15);
    v.camera.lookAt(sp.x, sp.y + 0.88, sp.z);
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-sit-swing.png'), timeout: 180000 });
  console.log('Captured live-gta-sit-swing.png');
  await page.evaluate(() => window.v.bungalowLive.standUp(true));

  // Shot 4: Sit Anywhere — Relaxing cross-legged on the lush Front Lawn with Bungalow Part 2 behind!
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    live.setAvatarMode(true);
    v.walker.teleport(v.walker.position.clone().set(10.8, -0.58, 7.6), -0.35, 0);
    live.sitNearbyOrGround();
    live.camPos.set(0, 0, 0);
    for (let i = 0; i < 45; i++) live.updateWalkFrame(1 / 60);
    const sp = live.avatar.group.position;
    v.camera.fov = 50; v.camera.updateProjectionMatrix();
    v.camera.position.set(sp.x + 2.1, sp.y + 1.35, sp.z + 2.5);
    v.camera.lookAt(sp.x - 0.5, sp.y + 0.95, sp.z - 1.2);
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-sit-lawn.png'), timeout: 180000 });
  console.log('Captured live-gta-sit-lawn.png');
  await page.evaluate(() => window.v.bungalowLive.standUp(true));

  // Shot 5: GTA Third-Person Walking Indoors in the refreshed Drawing Hall
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    v.camera.fov = 62; v.camera.updateProjectionMatrix();
    live.setAvatarMode(true);
    v.walker.teleport(v.walker.position.clone().set(9.6, 0.05, -5.8), 0.20, -0.06);
    live.avatar.visualYaw = 0.20;
    live.camPos.set(0, 0, 0);
    v.keys.add('KeyW');
    for (let i = 0; i < 28; i++) live.updateWalkFrame(1 / 60);
    v.keys.clear();
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-walk-interior.png'), timeout: 180000 });
  console.log('Captured live-gta-walk-interior.png');

  // Shot 6: GTA Driving Mode — Cruising smoothly East down the Aesthetic Private Colony Avenue (villas BOTH sides!)
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    live.car.resetToDriveway();
    live.enterCar({ instant: true });
    live.camPos.set(0, 0, 0);
    // Drive straight out through the auto-opening gate until cleanly past the gate piers (z > 16.2 = y_scene < -16.2)!
    v.keys.add('KeyW');
    for (let i = 0; i < 200 && live.car.position.z < 16.4; i++) {
      v.openings.update(1 / 60);
      live.updateWalkFrame(1 / 60);
    }
    // Smooth wide left turn East onto the center lane of the 240 m Private Colony Avenue!
    v.keys.add('KeyA');
    for (let i = 0; i < 120 && live.car.yaw < Math.PI * 0.47; i++) {
      v.openings.update(1 / 60);
      live.updateWalkFrame(1 / 60);
    }
    v.keys.delete('KeyA');
    // Straighten and cruise East down the center of the tree-lined colony avenue at ~42 km/h!
    for (let i = 0; i < 85; i++) {
      const yawErr = Math.atan2(Math.sin(Math.PI * 0.5 - live.car.yaw), Math.cos(Math.PI * 0.5 - live.car.yaw));
      if (yawErr > 0.025) { v.keys.add('KeyA'); v.keys.delete('KeyD'); }
      else if (yawErr < -0.025) { v.keys.add('KeyD'); v.keys.delete('KeyA'); }
      else { v.keys.delete('KeyA'); v.keys.delete('KeyD'); }
      v.openings.update(1 / 60);
      live.updateWalkFrame(1 / 60);
    }
    v.keys.clear();
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-driving.png'), timeout: 180000 });
  console.log('Captured live-gta-driving.png');

  // Shot 6b: driver close-up through the side glass: crown below the roof, both hands on the wheel rim.
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    const THREE_V3 = v.camera.position.constructor;
    live.car.chassisGroup.updateMatrixWorld(true);
    const seat = live.car.driverSeat.getWorldPosition(new THREE_V3());
    const q = live.car.chassisGroup.getWorldQuaternion(live.avatar.group.quaternion.clone());
    const side = new THREE_V3(1, 0, 0).applyQuaternion(q);
    const fwd = new THREE_V3(0, 0, 1).applyQuaternion(q);
    v.camera.fov = 34; v.camera.updateProjectionMatrix();
    v.camera.position.copy(seat).addScaledVector(side, 1.55).addScaledVector(fwd, 1.05);
    v.camera.position.y = seat.y + 1.22;
    v.camera.lookAt(seat.x + fwd.x * 0.25, seat.y + 0.92, seat.z + fwd.z * 0.25);
    window.__driver = (() => {
      const head = live.avatar.head.getWorldPosition(new THREE_V3());
      const crown = head.y + (live.avatar.constructor.REST_INFO.crownY - live.avatar.constructor.REST_INFO.headY);
      const t = live.car.getSteeringWheelTargets();
      const loc = (p) => live.car.chassisGroup.worldToLocal(p.clone()).toArray().map((x) => +x.toFixed(3));
      const palm = (arm) => arm.socket.getWorldPosition(new THREE_V3());
      return {
        crownAboveCarOrigin: +(crown - live.car.position.y).toFixed(3),
        palmToRimL: +palm(live.avatar.armL).distanceTo(t.left).toFixed(3),
        palmToRimR: +palm(live.avatar.armR).distanceTo(t.right).toFixed(3),
        rimL: loc(t.left), wristL: loc(live.avatar.armL.wrist.getWorldPosition(new THREE_V3())),
        shoulderL: loc(live.avatar.armL.shoulder.getWorldPosition(new THREE_V3())),
        headLocal: loc(head),
      };
    })();
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-driver-closeup.png'), timeout: 180000 });
  console.log('Captured live-gta-driver-closeup.png', await page.evaluate(() => window.__driver));

  // Shot 6c: optional in-car driver view (C / Inside View button): hands on the wheel, road ahead.
  const cockpit = await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    live.setCockpitView(true);
    for (let i = 0; i < 20; i++) { v.openings.update(1 / 60); live.updateWalkFrame(1 / 60); }
    await window.renderNow();
    return { pressed: live.btnCockpit.getAttribute('aria-pressed'), hairHidden: !live.avatar.meshes.hairShells.visible };
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-cockpit-view.png'), timeout: 180000 });
  console.log('Captured live-gta-cockpit-view.png', cockpit);
  const chase = await page.evaluate(() => {
    const live = window.v.bungalowLive;
    live.setCockpitView(false);
    return { pressed: live.btnCockpit.getAttribute('aria-pressed'), hairVisible: live.avatar.meshes.hairShells.visible };
  });
  if (cockpit.pressed !== 'true' || !cockpit.hairHidden || chase.pressed !== 'false' || !chase.hairVisible) {
    throw new Error('Inside-view toggle state is wrong: ' + JSON.stringify({ cockpit, chase }));
  }

  // Shot 7: Parked & Stepped Outside beside the Škoda Kylaq on the Private Colony Avenue!
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    live.car.speed = 0;
    live.car.steer = -0.15;
    live.car.syncTransform();
    live.exitCar({ instant: true });
    live.updateWalkFrame(1 / 60);
    const cp = live.car.position;
    const ap = v.walker.position;
    // Frame both Nathan in casual T-shirt/joggers AND the Škoda Kylaq with colony villas lining the street behind!
    const camPos = ap.clone().add(new v.camera.position.constructor(4.2, 1.55, 2.2));
    const faceYaw = Math.atan2(-(camPos.x - ap.x), -(camPos.z - ap.z));
    v.walker.teleport(ap, faceYaw, 0);
    live.avatar.visualYaw = faceYaw;
    live.avatar.updateLocomotion(0.016, {
      position: ap, yaw: faceYaw, pitch: 0.0, velocity: { x: 0, y: 0, z: 0 }, onGround: true,
    });
    v.camera.fov = 50; v.camera.updateProjectionMatrix();
    v.camera.position.copy(camPos);
    v.camera.lookAt((cp.x + ap.x) * 0.5, ap.y + 1.15, (cp.z + ap.z) * 0.5);
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-gta-parked-outside.png'), timeout: 180000 });
  console.log('Captured live-gta-parked-outside.png');

  // Shot 8: Front-Lawn Cricket Mode — Batting stance facing incoming delivery with Bungalow Part 2 behind!
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    live.car.resetToDriveway();
    live.setCricketMode(true);
    live.camPos.set(0, 0, 0);
    live.cricket.setDeliveryMode('outswing');
    live.cricket.startDelivery();
    for (let i = 0; i < 66; i++) live.updateWalkFrame(1 / 60);
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-cricket-batting.png'), timeout: 180000 });
  console.log('Captured live-cricket-batting.png');

  // Shot 9: Front-Lawn Cricket Mode — Dynamic lofted SIX with soaring crimson ball & flight arc!
  await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive;
    let swung = false;
    for (let i = 0; i < 60; i++) {
      if (!swung && live.cricket.phase === 'flight') {
        const d = live.cricket.ballPos.clone().sub(live.cricket.batterPos).dot(live.cricket.toBowler);
        if (d < 1.35) {
          live.cricket.triggerSwing(0.15, true);
          swung = true;
        }
      }
      live.updateWalkFrame(1 / 60);
      if (live.cricket.ballHit && live.cricket.phaseTimer > 0.24) break;
    }
    await window.renderNow();
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-cricket-six-action.png'), timeout: 180000 });
  console.log('Captured live-cricket-six-action.png');

  // Shot 10: bowling from the umpire's end, just after release towards the far wicket.
  const bowl = await page.evaluate(async () => {
    const v = window.v, live = v.bungalowLive, c = live.cricket;
    for (let i = 0; i < 400 && c.phase !== 'resolved'; i++) live.updateWalkFrame(1 / 60);
    c.setRole('bowling');
    live.camPos.set(0, 0, 0);
    c.setDeliveryMode('fast');
    c.startDelivery();
    for (let i = 0; i < 400 && c.phase === 'runup'; i++) live.updateWalkFrame(1 / 60);
    for (let i = 0; i < 10; i++) live.updateWalkFrame(1 / 60);
    await window.renderNow();
    return { pitchLen: +c.pitchLen.toFixed(2), furnitureHidden: v.pitchFurniture ? !v.pitchFurniture.visible : null, fov: +v.camera.fov.toFixed(1) };
  });
  await page.locator('#wrap').screenshot({ path: join(OUT_DIR, 'live-cricket-bowling.png'), timeout: 180000 });
  console.log('Captured live-cricket-bowling.png', bowl);
  if (bowl.pitchLen < 11.5 || bowl.furnitureHidden !== true) throw new Error('Cricket pitch state is wrong: ' + JSON.stringify(bowl));
  const restored = await page.evaluate(() => { const v = window.v; v.bungalowLive.setCricketMode(false); return v.pitchFurniture.visible; });
  if (!restored) throw new Error('Lawn furniture was not put back after cricket');

  const pageErrors = await page.evaluate(() => window.__errors || []);
  const allErrors = [...errors, ...pageErrors];
  if (allErrors.length) {
    console.error('Viewer errors:', allErrors);
    process.exitCode = 1;
  } else {
    console.log('ALL LIVE MODE RENDERS (9 avatar inspection + 11 gameplay) CAPTURED WITH ZERO ERRORS!');
  }
} finally {
  await browser.close();
}
