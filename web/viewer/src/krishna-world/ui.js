// Heads-up display of Shri Krishna's World: one top bar (realm, movement, Avatars, tour, sound), one drawer (travel,
// atmosphere, postcards, help), captions for the tour and the words people say. It wears the shared glass-and-gold kit.
import { addDreamStyles, button, dreamRoot, el, releaseDreamRoot, useDreamStyles } from '../dream-city/ui-kit.js';
import { LEGACY_CSS } from '../dream-city/ui.js';

const CSS = `
.dlc-braj-shell{position:absolute;inset:0;pointer-events:none;z-index:3}
.dlc-braj-shell.is-hidden>*:not(.dlc-braj-caption):not(.dlc-braj-hint){display:none!important}
.dlc-braj-bar{position:absolute;top:12px;left:12px;right:12px;display:flex;align-items:center;gap:10px;padding:8px 12px;flex-wrap:wrap}
.dlc-braj-brand{display:flex;align-items:center;gap:10px;min-width:0;flex:0 1 auto}
.dlc-braj-mark{width:30px;height:30px;flex:none}
.dlc-braj-title{font:600 15.5px/1.15 var(--dlc-serif);color:var(--dlc-gold-2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dlc-braj-realm{font-size:11px;color:var(--dlc-dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dlc-braj-group{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.dlc-braj-avatars{display:inline-flex;align-items:center;gap:7px;padding:8px 13px}
.dlc-braj-avatars i{width:8px;height:8px;border-radius:50%;background:rgba(244,239,228,.4)}
.dlc-braj-avatars[aria-pressed="true"] i{background:#1d6a3a;box-shadow:0 0 0 3px rgba(29,106,58,.25)}
.dlc-braj-drawer{position:absolute;top:72px;right:12px;width:min(360px,calc(100% - 24px));max-height:calc(100% - 96px);padding:14px 16px 16px;display:flex;flex-direction:column;gap:4px}
.dlc-braj-tabs{display:flex;gap:6px;margin-bottom:6px}
.dlc-braj-body{overflow:auto;padding-right:4px;scrollbar-width:thin;scrollbar-color:rgba(232,194,122,.45) transparent}
.dlc-braj-stop{display:flex;align-items:center;gap:10px;width:100%;text-align:left;border-radius:10px;padding:8px 10px}
.dlc-braj-stop span:first-child{flex:1 1 auto;white-space:normal;line-height:1.25}
.dlc-braj-mood{display:block;width:100%;text-align:left;border-radius:10px;padding:9px 11px;white-space:normal;line-height:1.35}
.dlc-braj-mood small{display:block;opacity:.7;font-weight:400;font-size:11px;margin-top:2px}
.dlc-braj-help{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:12px}
.dlc-braj-help b{font-weight:600;color:var(--dlc-gold-2);white-space:nowrap}
.dlc-braj-caption{position:absolute;left:50%;bottom:9%;transform:translateX(-50%);max-width:min(720px,86%);text-align:center;opacity:0;transition:opacity .6s;text-shadow:0 2px 14px rgba(0,0,0,.7)}
.dlc-braj-caption.is-on{opacity:1}
.dlc-braj-caption h3{margin:0;font:600 clamp(20px,2.6vw,32px)/1.15 var(--dlc-serif);color:#fbeecb;letter-spacing:.02em}
.dlc-braj-caption p{margin:7px 0 0;font-size:clamp(12.5px,1.25vw,15.5px);color:#f4efe4}
.dlc-braj-caption .dlc-meter{width:150px;margin:12px auto 0;height:3px}
.dlc-braj-say{position:absolute;left:50%;bottom:96px;transform:translateX(-50%);max-width:min(520px,84%);padding:11px 16px;font-size:13.5px;line-height:1.45;text-align:center;opacity:0;transition:opacity .25s}
.dlc-braj-say.is-on{opacity:1}
.dlc-braj-hint{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);padding:7px 14px;border-radius:999px;background:rgba(10,14,20,.6);font-size:12px;transition:opacity .6s}
.dlc-braj-tourbar{position:absolute;right:16px;bottom:16px;display:flex;gap:6px}
@media (max-width:820px){.dlc-braj-bar{gap:7px;padding:7px 9px}.dlc-braj-realm{display:none}.dlc-braj-btn-label{display:none}.dlc-braj-title{font-size:14px;max-width:44vw}.dlc-braj-drawer{top:118px;max-height:calc(100% - 134px)}}
${LEGACY_CSS}`;
const MARK = '<svg viewBox="0 0 32 32" class="dlc-braj-mark" aria-hidden="true"><path d="M16 30c-1-7-1-12 1-17" fill="none" stroke="#e8c27a" stroke-width="1.5" stroke-linecap="round"/><path d="M17 2c6 3 8 8 5 13-1.600 2.600-4 3.700-6 3.500-3.500-2-5-5-4.200-9C12.500 6 14.500 3.500 17 2z" fill="#2f7d5b"/><path d="M17.200 5c3.700 2.200 4.700 5.600 2.700 9-1 1.700-2.400 2.500-3.700 2.400-2.300-1.400-3.200-3.500-2.600-6.300.5-2.300 1.900-4.100 3.600-5.100z" fill="#d9a441"/><ellipse cx="16.900" cy="11.200" rx="2.500" ry="3" fill="#2a7fa8"/><ellipse cx="16.900" cy="11.800" rx="1.300" ry="1.700" fill="#1b2350"/></svg>';
const HELP = [['V', 'Walk, WASD to move, Shift to run'], ['B', 'Row a wooden nauka on the Yamuna'], ['Esc', 'Back to the free orbit camera'], ['C', 'Change the camera view'], ['Z', 'Clean cinema: hide the interface'], ['X', 'Avatars on or off'], ['N', 'Cinematic tour of the four realms'], ['Q', 'Open or close this drawer'], ['1 to 0, -', 'Fast travel'], ['R', 'Rain'], ['E', 'Greet someone, bow, listen']];

export function buildKrishnaUI(ctx) {
  const { lc, viewer, city } = ctx, w = ctx.dream, root = dreamRoot(viewer); if (!root) return { sync() {}, toggleDrawer() {}, closeDrawer: () => false, setHidden() {}, dispose() {} };
  const release = useDreamStyles(); addDreamStyles('braj', CSS); const shell = el('div', 'dlc-braj-shell'), timers = new Set(), offs = [], later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; }; let hidden = false, tab = null, disposed = false, sayT = null;
  const press = (b, on) => { const v = on ? 'true' : 'false'; if (b.getAttribute('aria-pressed') !== v) b.setAttribute('aria-pressed', v); };
  const toggle = (label, kbd, title, onClick, cls = '') => { const b = button(label, { cls, kbd, title, onClick: () => { onClick(); sync(); lc._focusCanvas?.(); } }); press(b, false); return b; };

  // ---- the bar
  const bar = el('div', 'dlc-panel dlc-braj-bar', null, { role: 'toolbar', 'aria-label': 'Krishna’s World controls' }), brand = el('div', 'dlc-braj-brand'); brand.innerHTML = MARK; const names = el('div', null, null, { style: { minWidth: '0' } }), title = el('div', 'dlc-braj-title', 'Shri Krishna’s World'), realm = el('div', 'dlc-braj-realm', 'Gokul · Vrindavan · Kansa Mahal · Dwarka'); names.append(title, realm); brand.append(names);
  const moves = el('div', 'dlc-braj-group'), right = el('div', 'dlc-braj-group'), B = {};
  B.walk = toggle('Walk', 'V', 'Explore on foot (V)', () => lc.toggleAvatar?.()); B.boat = toggle('Boat', 'B', 'Row a wooden nauka (B)', () => lc.toggleBoat?.()); B.orbit = toggle('Orbit', 'Esc', 'Free orbit camera (Esc)', () => { city.modules.tour?.stop?.(); lc.exitToOrbit?.(); });
  B.camera = button('Camera', { kbd: 'C', title: 'Change the camera view (C)', onClick: () => { if (lc.boating) lc.cycleBoatView?.(); else if (lc.avatarMode) lc.cycleAvatarCamera?.(); else viewer.onStatus?.('Step in with V first; then C changes the view'); viewer.dirty = true; } });
  B.avatars = el('button', 'dlc-btn dlc-braj-avatars', null, { type: 'button', title: 'Krishna, Balram, the villagers, cows and peacocks: on or off (X)', 'data-braj': 'avatars' }); B.avatars.append(el('i'), document.createTextNode('Avatars'), el('span', 'dlc-kbd', 'X')); B.avatars.onclick = (e) => { e.preventDefault(); e.stopPropagation(); city.setAvatarsVisible(!city.avatarsVisible); sync(); B.avatars.blur(); };
  B.tour = toggle('Tour', 'N', 'Cinematic tour of the four realms (N)', () => { const t = city.modules.tour; if (t?.playing) t.stop(); else t?.start(); }); B.travel = toggle('Travel', 'Q', 'Fast travel, atmosphere and postcards (Q)', () => api.toggleDrawer('travel')); B.sound = toggle('Sound', null, 'Water, birds and the bansuri', () => { lc.audio?.setEnabled?.(!lc.audio.enabled); lc._syncUI?.(); }); B.clean = button('Clean', { kbd: 'Z', title: 'Clean cinema: hide the interface (Z)', onClick: () => city.setCleanCinema(true) });
  moves.append(B.walk, B.boat, B.orbit, B.camera); right.append(B.avatars, B.tour, B.travel, B.sound, B.clean); bar.append(brand, el('div', 'dlc-grow'), moves, right);

  // ---- the drawer
  const drawer = el('div', 'dlc-panel dlc-braj-drawer', null, { hidden: true, role: 'dialog', 'aria-label': 'Travel and atmosphere' }), tabs = el('div', 'dlc-braj-tabs'), body = el('div', 'dlc-braj-body'), T = {}, P = {}; for (const [id, label] of [['travel', 'Travel'], ['mood', 'Atmosphere'], ['cards', 'Postcards'], ['help', 'Help']]) { T[id] = toggle(label, null, label, () => show(id), 'sm'); tabs.append(T[id]); P[id] = el('div', 'dlc-col', null, { hidden: true }); body.append(P[id]); } drawer.append(tabs, body);
  for (const r of w.realms) { P.travel.append(el('div', 'dlc-h2', r.name)); for (const s of w.fastTravel.filter((q) => q.realm === r.id)) { const b = button('', { cls: 'dlc-braj-stop', title: s.label, onClick: () => { city.travel(s.id); if (root.clientWidth < 820) api.closeDrawer(); lc._focusCanvas?.(); } }); b.append(el('span', null, s.label)); if (s.key) b.append(el('span', 'dlc-kbd', s.key)); b.dataset.stop = s.id; P.travel.append(b); } }
  const moods = new Map(); for (const a of w.atmospheres) { const b = button(a.label, { cls: 'dlc-braj-mood', onClick: () => { city.setAtmosphere(a.id); sync(); } }); b.append(el('small', null, a.line)); b.dataset.mood = a.id; moods.set(a.id, b); P.mood.append(b); }
  const hourRow = el('label', 'dlc-col', null, { style: { gap: '6px', marginTop: '6px' } }), hour = el('input', 'dlc-range', null, { type: 'range', min: '5.5', max: '22', step: '0.1', 'aria-label': 'Time of day' }); hourRow.append(el('span', 'dlc-sub', 'Time of day'), hour); hour.oninput = () => { lc.setTimeOfDay?.(Number(hour.value)); viewer.dirty = true; }; P.mood.append(hourRow); const rain = toggle('Rain', 'R', 'Rain on or off (R)', () => { lc.setRain?.(!(lc.rainTarget > 0.5)); }); P.mood.append(rain);
  for (const p of ctx.spec.presets || []) P.cards.append(button(p.label, { cls: 'dlc-braj-stop', onClick: () => { city.modules.tour?.stop?.(); lc.applyPreset?.(p.id); sync(); } })); const help = el('div', 'dlc-braj-help'); for (const [k, v] of HELP) help.append(el('b', null, k), el('span', null, v)); P.help.append(help, el('div', 'dlc-sub', w.tagline, { style: { marginTop: '10px' } }));
  const show = (id) => { tab = id; drawer.hidden = !id; for (const k in P) { P[k].hidden = k !== id; press(T[k], k === id); } press(B.travel, Boolean(id)); if (id) body.scrollTop = 0; };

  // ---- captions, speech, tour controls
  const cap = el('div', 'dlc-braj-caption', null, { role: 'status', 'aria-live': 'polite' }), h3 = el('h3'), sub = el('p'), meter = el('div', 'dlc-meter'), fill = el('i'); meter.append(fill); cap.append(h3, sub, meter); const say = el('div', 'dlc-panel dlc-braj-say', null, { role: 'status', 'aria-live': 'polite' }), tourbar = el('div', 'dlc-braj-tourbar', null, { hidden: true }); tourbar.append(button('Next', { cls: 'sm', kbd: 'Space', onClick: () => city.modules.tour?.next() }), button('End tour', { cls: 'sm', kbd: 'Esc', onClick: () => city.modules.tour?.stop() }));
  shell.append(bar, drawer, cap, say, tourbar); root.append(shell);
  const speak = (text, name) => { say.textContent = ''; if (name) { const b = el('b', null, `${name}  `); b.style.color = 'var(--dlc-gold-2)'; say.append(b); } say.append(document.createTextNode(text)); say.classList.add('is-on'); clearTimeout(sayT); timers.delete(sayT); sayT = later(() => say.classList.remove('is-on'), 2600 + text.length * 45); };
  offs.push(city.on('speak', (e) => speak(e.text, e.name))); offs.push(city.on('realm', (r) => { realm.textContent = `${r.name} · ${r.subtitle}`; if (!city.modules.tour?.playing && !hidden) { h3.textContent = r.name; sub.textContent = r.subtitle; meter.hidden = true; cap.classList.add('is-on'); later(() => { if (!city.modules.tour?.playing) cap.classList.remove('is-on'); }, 3400); } }));
  offs.push(city.on('tour', (e) => { tourbar.hidden = !e.playing; meter.hidden = false; if (e.playing) { cap.classList.remove('is-on'); later(() => { if (!city.modules.tour?.playing) return; h3.textContent = e.caption || ''; sub.textContent = e.sub || ''; fill.style.width = `${((e.index + 1) / e.count) * 100}%`; cap.classList.add('is-on'); }, 500); } else cap.classList.remove('is-on'); bar.style.opacity = e.playing ? '0' : ''; bar.style.pointerEvents = e.playing ? 'none' : ''; bar.inert = Boolean(e.playing); veil(Boolean(e.playing) && !hidden); sync(); }));

  // ---- the engine's own toolbar rests while this one is up; clean cinema clears the page round the canvas as well
  const old = lc.toolbar ? [lc.toolbar.style.getPropertyValue('display'), lc.toolbar.style.getPropertyPriority('display')] : null; lc.toolbar?.style.setProperty('display', 'none', 'important'); lc.uiRoot?.classList.add('dlc-ui-legacy'); const stage = viewer.canvas.parentElement, saved = [];
  const put = (n, p, v) => { saved.push([n, p, n.style.getPropertyValue(p), n.style.getPropertyPriority(p)]); n.style.setProperty(p, v, 'important'); };
  const cover = () => { for (const c of stage.children) if (c !== viewer.canvas && c !== root && !/^(SCRIPT|STYLE)$/.test(c.tagName)) put(c, 'visibility', 'hidden'); for (let n = stage; n.parentElement && n !== document.body; n = n.parentElement) for (const s of n.parentElement.children) if (s !== n && !/^(SCRIPT|STYLE|LINK|META|TEMPLATE)$/.test(s.tagName)) put(s, 'visibility', 'hidden'); for (const [p, v] of Object.entries({ position: 'fixed', top: '0', left: '0', right: '0', bottom: '0', width: '100vw', height: '100vh', 'max-width': 'none', 'max-height': 'none', margin: '0', 'border-radius': '0', 'z-index': '2147483000' })) put(stage, p, v); };
  const uncover = () => { for (const [n, p, v, q] of saved.splice(0).reverse()) if (v) n.style.setProperty(p, v, q); else n.style.removeProperty(p); };
  // during the tour the page's own buttons over the canvas rest too
  const veiled = [], veil = (on) => { for (const [n, v] of veiled.splice(0)) n.style.visibility = v; if (on) for (const c of stage.children) if (c !== viewer.canvas && c !== root && !/^(SCRIPT|STYLE)$/.test(c.tagName)) { veiled.push([c, c.style.visibility]); c.style.visibility = 'hidden'; } };
  let sig = ''; const sync = () => { if (disposed) return; const mode = lc.boating ? 'boat' : lc.avatarMode ? 'walk' : 'orbit', atmo = city.atmosphereId, snd = Boolean(lc.audio?.enabled), av = city.avatarsVisible, tp = Boolean(city.modules.tour?.playing), rn = lc.rainTarget > 0.5, h = Number.isFinite(lc.timeOfDay) ? lc.timeOfDay : 12, s = `${mode}|${atmo}|${snd}|${av}|${tp}|${rn}|${h.toFixed(1)}`; if (s === sig) return; sig = s; for (const k of ['walk', 'boat', 'orbit']) press(B[k], k === mode); press(B.avatars, av); press(B.sound, snd); press(B.tour, tp); press(rain, rn); for (const [id, b] of moods) press(b, id === atmo); if (document.activeElement !== hour) hour.value = String(h); };
  let tick = 0; const api = {
    root: shell, buttons: B, sync, say: speak, get open() { return tab; }, get hidden() { return hidden; },
    toggleDrawer(id = 'travel') { show(tab ? null : id); return tab; }, showTab: show, closeDrawer() { if (!tab) return false; show(null); return true; },
    setHidden(on) { on = Boolean(on); if (on === hidden || disposed) return; hidden = on; shell.classList.toggle('is-hidden', on); veil(false); if (on) { cover(); const h = el('div', 'dlc-braj-hint', 'Clean cinema · press Z or Esc to return', { role: 'status' }); shell.append(h); later(() => { h.style.opacity = '0'; }, 2200); later(() => h.remove(), 3000); } else { uncover(); veil(Boolean(city.modules.tour?.playing)); shell.querySelector('.dlc-braj-hint')?.remove(); } viewer.resized = true; viewer.dirty = true; lc.water?.invalidateReflection?.(); },
    update(dt) { if ((tick += dt) > 0.25) { tick = 0; sync(); } }, telemetry: () => ({ drawer: tab, hidden }),
    dispose() { if (disposed) return; veil(false); if (hidden) uncover(); disposed = true; for (const id of timers) clearTimeout(id); for (const f of offs) f?.(); if (lc.toolbar && old) { if (old[0]) lc.toolbar.style.setProperty('display', old[0], old[1]); else lc.toolbar.style.removeProperty('display'); } lc.uiRoot?.classList.remove('dlc-ui-legacy'); shell.remove(); release(); releaseDreamRoot(viewer); },
  };
  show(null); sync(); return api;
}
