// Dream Lake City — Himshikhar Cricket: the batting HUD, settings, camera-tracking consent / calibration and help.
// Built only while the mode is on; everything is removed on dispose. Styles use the Dream UI kit (.dlc-cricket-*).

import { useDreamStyles, addDreamStyles, el, button, dreamRoot, releaseDreamRoot } from './ui-kit.js';

const CSS = `
.dlc-cricket-hud{position:absolute;inset:0;pointer-events:none;font-variant-numeric:tabular-nums}
.dlc-cricket-score{position:absolute;left:14px;top:14px;padding:10px 14px;min-width:208px}
.dlc-cricket-score .big{font:600 30px/1 var(--dlc-serif);color:var(--dlc-gold-2);letter-spacing:.01em}
.dlc-cricket-score .meta{display:flex;gap:10px;align-items:baseline;margin-top:4px}
.dlc-cricket-six{display:flex;gap:4px;margin-top:8px}
.dlc-cricket-six b{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 4px;border-radius:999px;font:600 11px/1 var(--dlc-sans);background:rgba(244,239,228,.1);border:1px solid rgba(244,239,228,.16);color:var(--dlc-ink)}
.dlc-cricket-six b.w{background:#b4453a;border-color:#e08a7f}
.dlc-cricket-six b.b4{background:#2f6a8c;border-color:#7fb6d6}
.dlc-cricket-six b.b6{background:linear-gradient(180deg,#f3d79c,#dfb163);color:#2a2010;border-color:#f6dfae}
.dlc-cricket-top{position:absolute;right:14px;top:14px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;max-width:calc(100% - 250px)}
.dlc-cricket-cams{display:flex;gap:6px;padding:6px;flex-wrap:wrap;justify-content:flex-end}
.dlc-cricket-live{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
.dlc-cricket-rec{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;background:rgba(120,20,20,.78);border:1px solid #e08a7f;color:#fff;font:600 11px/1.2 var(--dlc-sans);pointer-events:auto}
.dlc-cricket-rec i{width:8px;height:8px;border-radius:50%;background:#ff5a4e;box-shadow:0 0 0 3px rgba(255,90,78,.25)}
.dlc-cricket-bottom{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:8px;width:min(560px,calc(100% - 28px))}
.dlc-cricket-ball{padding:8px 14px;display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap;min-height:40px}
.dlc-cricket-ball .shot{font:600 16px/1.2 var(--dlc-serif);color:var(--dlc-gold-2)}
.dlc-cricket-meter{position:relative;width:min(320px,80vw);height:10px;border-radius:6px;background:linear-gradient(90deg,#b4453a 0%,#d9a441 30%,#8fc49a 44%,#8fc49a 56%,#d9a441 70%,#b4453a 100%);opacity:.9}
.dlc-cricket-meter i{position:absolute;top:-4px;width:4px;height:18px;margin-left:-2px;border-radius:2px;background:#fff;box-shadow:0 0 6px rgba(0,0,0,.6);transition:left .18s}
.dlc-cricket-meter-l{display:flex;justify-content:space-between;width:min(320px,80vw);font-size:10.5px;color:var(--dlc-dim);margin-top:2px}
.dlc-cricket-tools{position:absolute;left:14px;bottom:16px;display:flex;gap:6px;flex-wrap:wrap;max-width:44vw}
.dlc-cricket-toast{position:absolute;left:50%;top:22%;transform:translateX(-50%);font:600 34px/1.1 var(--dlc-serif);color:var(--dlc-gold-2);text-shadow:0 4px 18px rgba(0,0,0,.55);pointer-events:none;opacity:0;transition:opacity .25s;text-align:center;white-space:nowrap}
.dlc-cricket-toast.on{opacity:1}
.dlc-cricket-toast small{display:block;font:500 14px/1.4 var(--dlc-sans);color:var(--dlc-ink)}
.dlc-cricket-panel{position:absolute;right:14px;top:120px;width:min(380px,calc(100% - 28px));max-height:calc(100% - 200px);padding:14px 16px}
.dlc-cricket-panel label{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:6px 0}
.dlc-cricket-preview{position:relative;width:100%;aspect-ratio:4/3;border-radius:10px;overflow:hidden;background:#0b1118;border:1px solid var(--dlc-line);margin:8px 0}
.dlc-cricket-preview canvas{position:absolute;inset:0;width:100%;height:100%}
.dlc-cricket-consent{font-size:12px;color:var(--dlc-ink);background:rgba(232,194,122,.08);border:1px solid var(--dlc-line);border-radius:10px;padding:8px 10px;margin:8px 0}
.dlc-cricket-load{position:absolute;inset:0;display:grid;place-items:center;background:rgba(8,12,18,.55);pointer-events:auto}
.dlc-cricket-load .dlc-panel{padding:18px 22px;text-align:center;min-width:240px}
.dlc-cricket-replay{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:6px 12px;display:flex;gap:10px;align-items:center}
.dlc-cricket-replay b{color:#ff8b7f;letter-spacing:.12em;font-size:11px}
.dlc-cricket-help kbd{display:inline-block;min-width:18px;padding:1px 5px;border:1px solid rgba(244,239,228,.4);border-radius:5px;font:600 10.5px/1.4 var(--dlc-sans);text-align:center;margin-right:4px}
.dlc-cricket-help td{padding:3px 6px 3px 0;vertical-align:top}
@media (max-width:640px){
  .dlc-cricket-score{left:8px;top:8px;padding:8px 10px;min-width:0}
  .dlc-cricket-score .big{font-size:24px}
  .dlc-cricket-top{right:8px;top:8px;max-width:calc(100% - 170px)}
  .dlc-cricket-cams{padding:4px;gap:4px}
  .dlc-cricket-cams .dlc-btn{padding:5px 7px;font-size:11px}
  .dlc-cricket-tools{left:8px;right:8px;bottom:8px;max-width:none}
  .dlc-cricket-bottom{bottom:62px}
  .dlc-cricket-panel{left:8px;right:8px;top:auto;bottom:56px;width:auto;max-height:62%}
  .dlc-cricket-toast{font-size:26px;top:26%}
}`;

export const CAMERAS = [
  { id: 'pov', key: '1', label: 'Batter' },
  { id: 'broadcast', key: '2', label: 'Broadcast' },
  { id: 'side', key: '3', label: 'Side-on' },
  { id: 'stump', key: '4', label: 'Stump cam' },
  { id: 'pavilion', key: '5', label: 'Pavilion' },
  { id: 'aerial', key: '6', label: 'Aerial' },
];

const SETTINGS = [
  ['hand', 'Batting', [['right', 'Right-handed'], ['left', 'Left-handed']]],
  ['bowler', 'Bowler', [['fast', 'Fast'], ['swing', 'Swing & seam'], ['offspin', 'Off-spin'], ['legspin', 'Leg-spin'], ['mix', 'Mixed attack']]],
  ['arm', 'Bowling arm', [['right', 'Right arm'], ['left', 'Left arm']]],
  ['wicket', 'Angle', [['over', 'Over the wicket'], ['round', 'Round the wicket']]],
  ['assist', 'Ball speed', [['match', 'Match speed'], ['club', 'Club'], ['learner', 'Learner']]],
  ['format', 'Format', [['nets', 'Net session'], ['t2', '2-over innings'], ['t5', '5-over innings'], ['chase', 'Target chase']]],
  ['follow', 'After a shot', [['on', 'Follow the ball'], ['off', 'Stay in the crease']]],
  ['replays', 'Replays', [['on', 'After every ball'], ['wickets', 'Wickets and boundaries'], ['off', 'Off']]],
];

export function createCricketUI(viewer, h) {
  const root = dreamRoot(viewer);
  if (!root) return null;
  const releaseStyles = useDreamStyles();
  addDreamStyles('cricket', CSS);
  const hud = el('div', 'dlc-cricket-hud');
  root.appendChild(hud);
  const stop = (n) => { for (const evt of ['pointerdown', 'wheel', 'dblclick', 'contextmenu']) n.addEventListener(evt, (e) => e.stopPropagation()); return n; };

  // ---- score ----------------------------------------------------------------------------------------------------
  const score = stop(el('div', 'dlc-panel dlc-cricket-score', null, { role: 'status', 'aria-live': 'polite' }));
  const scTitle = el('div', 'dlc-faint', 'HIMSHIKHAR · NET SESSION');
  const scBig = el('div', 'big', '0/0');
  const scOvers = el('span', 'dlc-sub', '0.0 ov');
  const scExtra = el('span', 'dlc-faint', '');
  const scSix = el('div', 'dlc-cricket-six', null, { 'aria-label': 'Last six balls' });
  score.append(scTitle, scBig, el('div', 'meta', null), scSix);
  score.children[2].append(scOvers, scExtra);
  hud.appendChild(score);

  // ---- cameras, exit, tracking status ---------------------------------------------------------------------------
  const top = el('div', 'dlc-cricket-top');
  const cams = stop(el('div', 'dlc-panel dlc-cricket-cams', null, { role: 'toolbar', 'aria-label': 'Camera' }));
  const camBtns = new Map();
  for (const c of CAMERAS) {
    const b = button(c.label, { cls: 'sm', kbd: c.key, title: `${c.label} view (${c.key})`, onClick: () => h.onCamera?.(c.id) });
    camBtns.set(c.id, b); cams.appendChild(b);
  }
  const orbitBtn = button('Orbit', { cls: 'sm', kbd: 'O', title: 'Orbit the ground (O)', onClick: () => h.onCamera?.('orbit') });
  camBtns.set('orbit', orbitBtn); cams.appendChild(orbitBtn);
  const exitBtn = button('Leave the ground', { cls: 'sm', kbd: 'Esc', title: 'Back to free roam (Esc)', onClick: () => h.onExit?.() });
  cams.appendChild(exitBtn);
  const live = el('div', 'dlc-cricket-live');
  const rec = stop(el('div', 'dlc-cricket-rec', null, { role: 'status', hidden: true, title: 'Your camera is on. Frames are processed in this browser tab only and are never stored or sent.' }));
  rec.append(el('i'), el('span', null, 'Camera on · stays on this device'));
  const trackPill = el('span', 'dlc-chip', 'Keys & mouse');
  live.append(rec, trackPill);
  top.append(cams, live);
  hud.appendChild(top);

  // ---- ball readout and timing meter -----------------------------------------------------------------------------
  const bottom = el('div', 'dlc-cricket-bottom');
  const ballBox = stop(el('div', 'dlc-panel dlc-cricket-ball', null, { role: 'status', 'aria-live': 'polite' }));
  const ballSpeed = el('span', 'dlc-chip', '— km/h');
  const ballShot = el('span', 'shot', 'Take guard');
  const ballBowler = el('span', 'dlc-faint', '');
  ballBox.append(ballSpeed, ballShot, ballBowler);
  const meterWrap = el('div', null, null, { 'aria-hidden': 'true' });
  const meter = el('div', 'dlc-cricket-meter');
  const mark = el('i');
  meter.appendChild(mark);
  const meterL = el('div', 'dlc-cricket-meter-l');
  meterL.append(el('span', null, 'Early'), el('span', null, 'Perfect'), el('span', null, 'Late'));
  meterWrap.append(meter, meterL);
  meterWrap.style.visibility = 'hidden';
  bottom.append(meterWrap, ballBox);
  hud.appendChild(bottom);

  // ---- tools ----------------------------------------------------------------------------------------------------
  const tools = stop(el('div', 'dlc-cricket-tools'));
  const bSettings = button('Settings', { cls: 'sm', title: 'Match settings', onClick: () => toggle('settings') });
  const bTrack = button('Play with your body', { cls: 'sm', kbd: 'C', title: 'Camera tracking (C)', onClick: () => toggle('track') });
  const bReplay = button('Replay', { cls: 'sm', kbd: 'R', title: 'Replay the last ball (R)', onClick: () => h.onReplay?.() });
  const bHelp = button('How to bat', { cls: 'sm', kbd: 'H', title: 'Controls (H)', onClick: () => toggle('help') });
  const bNew = button('New innings', { cls: 'sm', title: 'Start again', onClick: () => h.onNewMatch?.() });
  tools.append(bSettings, bTrack, bReplay, bHelp, bNew);
  hud.appendChild(tools);

  // ---- toast ----------------------------------------------------------------------------------------------------
  const toastEl = el('div', 'dlc-cricket-toast', null, { 'aria-live': 'assertive' });
  hud.appendChild(toastEl);
  let toastTimer = 0;

  // ---- replay banner --------------------------------------------------------------------------------------------
  const replayEl = stop(el('div', 'dlc-panel dlc-cricket-replay', null, { hidden: true }));
  const replayInfo = el('span', 'dlc-sub', '');
  replayEl.append(el('b', null, '● REPLAY'), replayInfo, button('Skip', { cls: 'sm', kbd: 'Space', onClick: () => h.onReplaySkip?.() }));
  hud.appendChild(replayEl);

  // ---- panels ---------------------------------------------------------------------------------------------------
  const panels = {};
  // settings
  {
    const p = stop(el('div', 'dlc-panel dlc-cricket-panel dlc-scroll', null, { hidden: true, role: 'dialog', 'aria-label': 'Match settings' }));
    p.append(el('h3', 'dlc-h', 'Match settings'));
    const selects = {};
    for (const [key, label, opts] of SETTINGS) {
      const s = el('select', 'dlc-select', null, { 'aria-label': label });
      for (const [v, t] of opts) s.appendChild(el('option', null, t, { value: v }));
      s.onchange = () => { h.onSetting?.(key, s.value); s.blur(); };
      selects[key] = s;
      const l = el('label', null, null);
      l.append(el('span', 'dlc-sub', label), s);
      p.appendChild(l);
    }
    p.append(el('div', 'dlc-faint', 'Ball speed slows the ball near the bat to help you learn; the readout always shows the real speed.'));
    p.append(el('div', 'dlc-row', null, { style: { marginTop: '10px' } }));
    p.lastChild.append(button('Done', { cls: 'sm primary', onClick: () => toggle(null) }));
    panels.settings = { node: p, selects };
  }
  // tracking: consent, mode, preview, calibration
  {
    const p = stop(el('div', 'dlc-panel dlc-cricket-panel dlc-scroll', null, { hidden: true, role: 'dialog', 'aria-label': 'Play with your body' }));
    p.append(el('h3', 'dlc-h', 'Play with your body'));
    p.append(el('div', 'dlc-sub', 'Stand 2–3 m from your screen, side-on like a batter, upper body in view. Swing as the ball arrives; your head moves the view.'));
    const consent = el('div', 'dlc-cricket-consent', 'Your camera stays off until you press “Turn the camera on”. Video frames are processed in this browser tab only — they are never stored, recorded or sent anywhere. The camera turns off when you press Stop, leave the ground or switch tabs.');
    const mode = el('select', 'dlc-select', null, { 'aria-label': 'Tracking' });
    for (const [v, t] of [['pose', 'Body tracking (pose model)'], ['motion', 'Motion only (no download)']]) mode.appendChild(el('option', null, t, { value: v }));
    const lm = el('label', null, null); lm.append(el('span', 'dlc-sub', 'Tracking'), mode);
    const preview = el('div', 'dlc-cricket-preview');
    const canvas = el('canvas', null, null, { width: 320, height: 240, 'aria-label': 'Mirrored camera preview with tracking overlay' });
    preview.appendChild(canvas);
    preview.hidden = true;
    const status = el('div', 'dlc-sub', 'Camera off.');
    const meterC = el('div', 'dlc-meter'); const meterCi = el('i'); meterCi.style.width = '0%'; meterC.appendChild(meterCi); meterC.hidden = true;
    const row = el('div', 'dlc-row', null, { style: { marginTop: '8px' } });
    const bOn = button('Turn the camera on', { cls: 'sm primary', onClick: () => h.onCameraOn?.(mode.value) });
    const bCal = button('Calibrate', { cls: 'sm', onClick: () => h.onCalibrate?.() });
    const bOff = button('Stop camera', { cls: 'sm', onClick: () => h.onCameraOff?.() });
    bCal.disabled = true; bOff.disabled = true;
    row.append(bOn, bCal, bOff, button('Close', { cls: 'sm ghost', onClick: () => toggle(null) }));
    p.append(consent, lm, preview, status, meterC, row);
    p.append(el('div', 'dlc-faint', 'No camera? Swipe across the screen or use the keys in “How to bat”.'));
    panels.track = { node: p, mode, canvas, preview, status, meterCi, meterC, bOn, bCal, bOff };
  }
  // help
  {
    const p = stop(el('div', 'dlc-panel dlc-cricket-panel dlc-cricket-help dlc-scroll', null, { hidden: true, role: 'dialog', 'aria-label': 'How to bat' }));
    p.append(el('h3', 'dlc-h', 'How to bat'));
    const rows = [
      ['Space / S', 'Straight drive'], ['D', 'Drive through the off side'], ['A', 'Drive or flick to leg'], ['Q', 'Cut'], ['E', 'Pull / hook'],
      ['Z', 'Sweep'], ['F', 'Forward defence'], ['X', 'Leave'], ['Shift + key', 'Hit it in the air'],
      ['Swipe', 'Fast swipe across the screen plays a shot in that direction'], ['Drag · arrows · wheel', 'Look around, behind and at the field'],
      ['1–6', 'Cameras · O orbit'], ['R', 'Replay the last ball'], ['C', 'Camera tracking'], ['P', 'Pause'], ['Esc', 'Leave the ground'],
    ];
    const t = el('table');
    for (const [k, v] of rows) { const tr = el('tr'); const a = el('td'); a.appendChild(el('kbd', null, k)); tr.append(a, el('td', 'dlc-sub', v)); t.appendChild(tr); }
    p.append(el('div', 'dlc-sub', 'Play the shot as the ball arrives — about a fifth of a second before it reaches you. The meter shows if you were early or late.'), t);
    p.append(el('div', 'dlc-row', null, { style: { marginTop: '10px' } }));
    p.lastChild.append(button('Got it', { cls: 'sm primary', onClick: () => toggle(null) }));
    panels.help = { node: p };
  }
  for (const k of Object.keys(panels)) hud.appendChild(panels[k].node);
  let open = null;
  function toggle(name) {
    open = open === name ? null : name;
    for (const [k, p] of Object.entries(panels)) p.node.hidden = k !== open;
    h.onPanel?.(open);
  }

  // ---- loading --------------------------------------------------------------------------------------------------
  const load = el('div', 'dlc-cricket-load', null, { hidden: true });
  const loadText = el('div', 'dlc-sub', 'Walking out to the middle…');
  const lp = el('div', 'dlc-panel'); lp.append(el('div', 'dlc-h', 'Himshikhar Cricket'), loadText);
  load.appendChild(lp);
  hud.appendChild(load);

  const symCls = (s) => (s === 'W' ? 'w' : s === '4' ? 'b4' : s === '6' ? 'b6' : '');

  return {
    canvas: panels.track.canvas,
    get panel() { return open; },
    toggle,
    setLoading(on, text) { load.hidden = !on; if (text) loadText.textContent = text; },
    setMode(mode) {
      const tour = mode === 'tour';
      orbitBtn.hidden = !tour;
      bTrack.hidden = tour; bNew.hidden = tour;
      meterWrap.hidden = tour;
      scTitle.textContent = tour ? 'HIMSHIKHAR · STADIUM TOUR' : scTitle.textContent;
    },
    setScore(m, title, extra) {
      scTitle.textContent = title;
      scBig.textContent = `${m.runs}/${m.wickets}`;
      scOvers.textContent = `${Math.floor(m.balls / 6)}.${m.balls % 6} ov`;
      scExtra.textContent = extra || '';
      scSix.replaceChildren(...m.lastSix.map((s) => el('b', symCls(s), s)));
    },
    setBall({ speed, shot, bowler }) {
      if (speed != null) ballSpeed.textContent = `${Math.round(speed)} km/h`;
      if (shot != null) ballShot.textContent = shot;
      if (bowler != null) ballBowler.textContent = bowler;
    },
    setTiming(v) {
      if (v == null) { meterWrap.style.visibility = 'hidden'; return; }
      meterWrap.style.visibility = 'visible';
      mark.style.left = `${Math.round(50 + Math.max(-1, Math.min(1, v)) * 50)}%`;
    },
    toast(text, sub = '', ms = 1800) {
      toastEl.replaceChildren(document.createTextNode(text));
      if (sub) toastEl.appendChild(el('small', null, sub));
      toastEl.classList.add('on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('on'), ms);
    },
    setCamera(id) { for (const [k, b] of camBtns) b.setAttribute('aria-pressed', String(k === id)); },
    setTracking({ cameraOn, label, status, progress, canCalibrate }) {
      rec.hidden = !cameraOn;
      if (label) trackPill.textContent = label;
      const P = panels.track;
      if (status != null) P.status.textContent = status;
      P.preview.hidden = !cameraOn;
      P.bOn.disabled = Boolean(cameraOn); P.bOff.disabled = !cameraOn; P.bCal.disabled = !(cameraOn && canCalibrate !== false);
      P.mode.disabled = Boolean(cameraOn);
      P.meterC.hidden = progress == null;
      if (progress != null) P.meterCi.style.width = `${Math.round(progress * 100)}%`;
    },
    setSettings(s) { for (const [k, sel] of Object.entries(panels.settings.selects)) if (s[k] != null) sel.value = s[k]; },
    setReplay(on, info = '') { replayEl.hidden = !on; replayInfo.textContent = info; },
    dispose() {
      clearTimeout(toastTimer);
      hud.remove();
      releaseStyles();
      releaseDreamRoot(viewer);
    },
  };
}
