// Dream Lake City — streamlined UI: one slim top bar and four drawers replace the legacy Lake City toolbar.
//
//   Play & Explore       player card, walk / ride / sail buttons, vehicle colours, minimap, fast travel, quest book
//   Atmosphere & Modes   time of day, atmosphere presets, weather / festival / story toggles and their fine tuning
//   City & Homes         one-click exterior / ground / upper / terrace jumps, palaces and landmarks, interior themes
//   Cinema Studio        shell for the cinema module's panel (postcards, rails, path editor, clean captures)
//
// Everything the legacy toolbar offered is re-homed here; the toolbar itself is only hidden (restored on dispose), so
// the controller's own state handling keeps working. Clean Cinema Mode hides this UI, the legacy widgets and the host
// page chrome, and lets the canvas fill the window.
import { addDreamStyles, button, dreamRoot, el, fmtHour, releaseDreamRoot, useDreamStyles } from './ui-kit.js';

const DRAWERS = [
  { id: 'play', label: 'Play & Explore', short: 'Play', icon: 'compass', sub: 'Walk, ride, sail and follow the quest book' },
  { id: 'atmosphere', label: 'Atmosphere & Modes', short: 'Atmosphere', icon: 'sun', sub: 'Time of day, weather and festival moods' },
  { id: 'homes', label: 'City & Homes', short: 'Homes', icon: 'home', sub: 'Step into any bungalow, palace or garden' },
  { id: 'cinema', label: 'Cinema Studio', short: 'Cinema', icon: 'film', sub: 'Postcards, camera paths and clean captures' },
];

// Small line glyphs (24 px grid, drawn with the current text colour) — no emoji, no icon font.
const GLYPHS = {
  brand: '<circle cx="12" cy="9" r="3.2"/><path d="M12 2.6v1.6M5.9 5.3L7 6.4M18.1 5.3L17 6.4M3.6 11.2h1.6M18.8 11.2h1.6"/><path d="M3 16.2c1.5-1.3 3-1.3 4.5 0s3 1.3 4.5 0 3-1.3 4.5 0 3 1.3 4.5 0M5 20c1.2-1 2.4-1 3.6 0s2.3 1 3.4 0 2.3-1 3.4 0 2.4 1 3.6 0"/>',
  compass: '<circle cx="12" cy="12" r="8.6"/><path d="M15.6 8.4l-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
  sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"/>',
  home: '<path d="M3.8 11.2L12 4.4l8.2 6.8"/><path d="M5.8 10v9.2h12.4V10"/><path d="M10 19.2v-4.4a2 2 0 014 0v4.4"/>',
  film: '<path d="M4 10h16v8.6a1.2 1.2 0 01-1.2 1.2H5.2A1.2 1.2 0 014 18.6z"/><path d="M4 10l-.7-3.1 15.6-3.2.7 3.1z"/><path d="M8 5.9l1.9 3.3M12.6 4.9l1.9 3.3"/>',
  frame: '<path d="M4 9V5h4M16 5h4v4M20 15v4h-4M8 19H4v-4"/><circle cx="12" cy="12" r="2.4"/>',
  close: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  ultra: '<path d="M6.4 4.6h11.2L21 9.4 12 20 3 9.4z"/><path d="M3 9.4h18M9.4 4.6L8 9.4 12 20l4-10.6-1.4-4.8"/>',
  clock: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.4V12l3.1 2"/>',
  walk: '<circle cx="13" cy="4.6" r="1.9"/><path d="M13 8.4l-2.6 4.8 3.2 2.6.6 5M10.4 13.2l-2 6.6M12.2 9l-3.6 2.2-.4 2.8M13.6 9.6l1.8 2.6 2.8.7"/>',
  scooter: '<circle cx="6" cy="17" r="2.6"/><circle cx="18" cy="17" r="2.6"/><path d="M8.6 17h6.8M15.6 16.4L14 7.6h-2.8M3.6 14.4c.2-2 1.8-3.4 4.2-3.4h3.4"/>',
  bicycle: '<circle cx="6" cy="16" r="3.6"/><circle cx="18" cy="16" r="3.6"/><path d="M6 16l4-7h5.6l2.4 7M10 9l3.4 7 2.2-7M8.6 9h2.6M15.6 9l-.8-2.6h2.2"/>',
  cart: '<path d="M3.6 15.4v-3.6h10.6l3 3.2h3.2M5 11.8V6.2h9.6l1.6 5.6M3.6 6.2h12.6"/><circle cx="7.6" cy="17.2" r="2.1"/><circle cx="17" cy="17.2" r="2.1"/>',
  boat: '<path d="M3 15.4h18l-2.6 4.2H5.6z"/><path d="M12 4v11.4M12 5.2l6 7.6h-6M12 7.4l-4.4 5.4H12"/>',
  tram: '<rect x="6" y="5.6" width="12" height="11.6" rx="2.2"/><path d="M6 11.4h12M9 5.6l3-2.6 3 2.6M8.6 17.2l-1.6 3M15.4 17.2l1.6 3"/>',
  people: '<circle cx="9" cy="8" r="3"/><path d="M3.4 19.2c0-3.4 2.4-5.4 5.6-5.4s5.6 2 5.6 5.4"/><path d="M15.2 5.4a2.6 2.6 0 110 5.2M16.4 13.6c2.6.4 4.2 2.4 4.2 5.2"/>',
  camera: '<rect x="3" y="7" width="13" height="10" rx="2.2"/><path d="M16 11l5-2.8v7.6L16 13z"/>',
  exit: '<path d="M10 4.6H5.6v14.8H10M14.6 8.4l3.8 3.6-3.8 3.6M18.2 12H9.4"/>',
  rain: '<path d="M7 14.6a4 4 0 01.6-8 5 5 0 019.6 1.2 3.4 3.4 0 01-.4 6.8z"/><path d="M8.4 17.4l-.8 2.6M12.2 17.4l-.8 2.6M16 17.4l-.8 2.6"/>',
  snow: '<path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.8 4.6L12 6.6l2.2-2M9.8 19.4l2.2-2 2.2 2"/>',
  ice: '<path d="M3 19l6-11 3.4 5.4L15 9.6 21 19z"/><path d="M7.4 11l1.6.9 1.4-1.3"/>',
  diya: '<path d="M4 13.6h16c0 3.4-3.4 5.8-8 5.8s-8-2.4-8-5.8z"/><path d="M12 4.2c1.8 2 2.6 3.4 2.6 4.8a2.6 2.6 0 01-5.2 0c0-1.4.8-2.8 2.6-4.8z"/>',
  aurora: '<path d="M3 15c3-6 5-6 6.4-1.6S13 18 15 11s4-7 6-2M3 19.4c2.6-2.4 4.6-2.4 6.6-.6s4.6 1.8 6.6-.4 3.4-2.2 4.8-1"/>',
  story: '<path d="M12 3.4l1.9 5.2 5.3 1.9-5.3 1.9L12 17.6l-1.9-5.2-5.3-1.9 5.3-1.9z"/><path d="M18.4 15.6l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>',
  flag: '<path d="M6 21V4M6 5h10.6l-2 3.4 2 3.4H6"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  help: '<circle cx="12" cy="12" r="8.8"/><path d="M9.4 9.6a2.7 2.7 0 114.6 1.9c-.9.8-2 1.3-2 2.8"/><path d="M12 17.2v.2"/>',
};

const GRADE_LABEL = { day: 'Daylight', golden: 'Golden hour', sunset: 'Sunset', dusk: 'Blue hour', night: 'Night', aurora: 'Aurora night', overcast: 'Overcast' };
const TIME_PRESETS = [['Sunrise', 6.8], ['Noon', 12], ['Golden', 17.3], ['Blue hour', 19.8], ['Night', 21.5]];
const MAIN_LAKES = ['lago-sereno', 'lago-thun', 'lago-brienz-bhojtal', 'surya-sarovar'];
const LAKE_ROWS = [
  ['lago-sereno', 'Lago Sereno'], ['lago-thun', 'Lago Thun'], ['lago-brienz-bhojtal', 'Lago Brienz · Bhojtal'],
  ['surya-sarovar', 'Surya Sarovar'], ['aare-rivers', 'Fiume Aare'], ['ponds', 'Ponds & canals'],
];
const DIWALI_OPTS = [
  ['diyas', 'Diyas & jhalar lights'], ['lakeDiyas', 'Floating lake diyas'], ['decor', 'Rangoli, torans & kandils'], ['anars', 'Plaza anar fountains'],
  ['chakris', 'Spinning chakris'], ['fireworks', 'Sky fireworks'], ['lanterns', 'Rising sky lanterns'], ['autoTwilight', 'Auto festival twilight'],
];
const PALACE_SPOTS = [
  ['raj-niwas-courtyard', 'Courtyard'], ['raj-niwas-charbagh', 'Charbagh garden'], ['raj-niwas-verandah', 'Lake verandah'], ['raj-niwas-boat-ghat', 'Boat ghat'],
  ['raj-niwas-lake-sit', 'Jharokha seat'], ['raj-niwas-darbar', 'Darbar hall'], ['raj-niwas-rooftop', 'Rooftop chhatris'], ['bungalow-to-palace', 'Diya walk from home'],
];
const LOOKDEV = [['none', 'Lit (final)'], ['clay', 'Clay'], ['albedo', 'Unlit albedo'], ['albedo_fc', 'Albedo range check'], ['roughness', 'Roughness'], ['normals', 'Normals'], ['cascades', 'Shadow cascades']];
const FLOOR_SHORT = ['Ground', 'Upper', 'Terrace'];

const MODE_INFO = {
  orbit: { title: 'Bird\u2019s-eye orbit', icon: 'compass', hints: [['Drag', 'orbit'], ['Scroll', 'zoom'], ['V', 'step into the city']] },
  walk: { title: 'On foot', icon: 'walk', hints: [['WASD', 'walk'], ['Shift', 'run'], ['E', 'interact'], ['C', 'camera'], ['P', 'switch avatar']] },
  seated: { title: 'Resting a while', icon: 'walk', hints: [['Drag', 'look around'], ['C', 'view'], ['E', 'stand up']] },
  scooter: { title: 'Riding the scooter', icon: 'scooter', hints: [['W S', 'go · brake'], ['A D', 'steer'], ['H', 'headlight'], ['L', 'horn'], ['E', 'park']] },
  bicycle: { title: 'Cycling the lakeside', icon: 'bicycle', hints: [['W S', 'pedal · brake'], ['A D', 'steer'], ['J', 'hop off']] },
  golfCart: { title: 'Driving the garden cart', icon: 'cart', hints: [['W S', 'go · brake'], ['A D', 'steer'], ['U', 'step out']] },
  boat: { title: 'Out on the water', icon: 'boat', hints: [['W S', 'throttle'], ['A D', 'rudder'], ['C', 'view'], ['B', 'back to shore']] },
  tram: { title: 'Aboard the Sakura tram', icon: 'tram', hints: [['Drag', 'look around'], ['T', 'step off']] },
};

const ATMO_LOOK = {
  'swiss-clear': ['Crisp alpine daylight', 'radial-gradient(circle at 78% 30%,#fff 0 7%,transparent 8%),linear-gradient(180deg,#4f9fe0,#b7ddf3 58%,#4b9bb0 59%,#2a6f8a)'],
  'golden-hour': ['Warm low sun over the lakes', 'radial-gradient(circle at 70% 60%,#fff3c4 0 8%,transparent 9%),linear-gradient(180deg,#5d6fa8,#f0a45d 55%,#f6cf8a 61%,#b5703e 62%,#6b4630)'],
  'monsoon-rain': ['Soft rain, wet stone and mist', 'repeating-linear-gradient(105deg,rgba(255,255,255,.26) 0 1px,transparent 1px 7px),linear-gradient(180deg,#5d6b78,#8d9aa3 60%,#4d6a70 61%,#35505a)'],
  'glacier-christmas': ['Frozen lakes, snowfall and fairy lights', 'radial-gradient(circle at 18% 30%,#fff 0 2%,transparent 3%),radial-gradient(circle at 46% 16%,#fff 0 2%,transparent 3%),radial-gradient(circle at 66% 38%,#fff 0 2%,transparent 3%),radial-gradient(circle at 84% 70%,#ffd98a 0 3.4%,transparent 6%),radial-gradient(circle at 30% 76%,#ffd98a 0 3.4%,transparent 6%),linear-gradient(180deg,#34507c,#8fb0d6 58%,#eef6fb 59%,#cfe3f1)'],
  diwali: ['Diyas, lanterns and a festive sky', 'radial-gradient(circle at 20% 80%,#ffd27a 0 4%,transparent 8%),radial-gradient(circle at 50% 84%,#ffc15a 0 4%,transparent 8%),radial-gradient(circle at 80% 80%,#ffd27a 0 4%,transparent 8%),radial-gradient(circle at 66% 28%,#f7a8c4 0 3%,transparent 12%),radial-gradient(circle at 30% 22%,#ffe2a0 0 2%,transparent 9%),linear-gradient(180deg,#141a3a,#3a2148 62%,#5a2c2c)'],
  aurora: ['Northern lights over still water', 'linear-gradient(115deg,transparent 18%,rgba(94,234,178,.8) 36%,rgba(120,160,255,.6) 52%,transparent 72%),linear-gradient(180deg,#0b1430,#152a4a 65%,#10323c)'],
  'vrindavan-story': ['Painterly light, fireflies and petals', 'radial-gradient(circle at 26% 40%,#fff6c9 0 3%,transparent 6%),radial-gradient(circle at 60% 62%,#fff6c9 0 2%,transparent 5%),radial-gradient(circle at 82% 30%,#fff6c9 0 2%,transparent 5%),linear-gradient(180deg,#f3b784,#f6d79c 45%,#9fc48a 60%,#4f8f6c)'],
};
const GRADE_SWATCH = {
  day: 'linear-gradient(180deg,#4f9fe0,#b7ddf3)', golden: 'linear-gradient(180deg,#5d6fa8,#f0a45d)', sunset: 'linear-gradient(180deg,#44508c,#e8785a)',
  dusk: 'linear-gradient(180deg,#1d2c5c,#7d6f9c)', night: 'linear-gradient(180deg,#0b1430,#22335a)', aurora: 'linear-gradient(180deg,#0b1430,#2f8f7c)', overcast: 'linear-gradient(180deg,#5d6b78,#9aa6ae)',
};

// The engine's own prompt pill and vehicle card in the Dream look (shared with Shri Krishna's World).
export const LEGACY_CSS = `.dlc-ui-legacy{--dlc-ui-shift:0px}
.dlc-ui-legacy .vlc-prompt{left:calc(50% + var(--dlc-ui-shift));padding:10px 20px;border-radius:999px;border:1px solid rgba(232,194,122,.7);background:rgba(14,21,30,.84);color:#f4efe4;
  font:600 13px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;letter-spacing:.01em;backdrop-filter:blur(14px) saturate(1.15);-webkit-backdrop-filter:blur(14px) saturate(1.15);box-shadow:0 12px 32px rgba(4,10,18,.42)}
.dlc-ui-legacy .vlc-prompt:hover{background:rgba(232,194,122,.2)}
.dlc-ui-legacy .vlc-card{right:14px;padding:12px 14px 13px;border-radius:14px;background:rgba(14,21,30,.84);border:1px solid rgba(232,194,122,.26);color:#f4efe4;backdrop-filter:blur(14px) saturate(1.15);-webkit-backdrop-filter:blur(14px) saturate(1.15);box-shadow:0 18px 48px rgba(4,10,18,.42)}
.dlc-ui-legacy .vlc-speed strong{font:600 28px/1 'Iowan Old Style','Palatino Linotype',Palatino,Georgia,serif;color:#f6dfae}
.dlc-ui-legacy .vlc-speed span,.dlc-ui-legacy .vlc-meta{color:rgba(244,239,228,.72)}
.dlc-ui-legacy .vlc-card .vlc-btn{min-block-size:30px;padding:5px 11px;border-radius:999px;border:1px solid rgba(232,194,122,.26);background:rgba(28,38,52,.72);color:#f4efe4;font:500 11.5px/1.2 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;transition:background .16s,border-color .16s}
.dlc-ui-legacy .vlc-card .vlc-btn:hover{filter:none;background:rgba(232,194,122,.16);border-color:rgba(232,194,122,.6)}
.dlc-ui-legacy .vlc-card .vlc-btn[aria-pressed="true"]{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae;color:#2a2010;font-weight:600}
.dlc-ui-legacy .vlc-swatch[aria-pressed="true"]{border-color:#f6dfae}
`;

const CSS = `
.dlc-ui-shell{position:absolute;inset:0;pointer-events:none;--dlc-ui-top:0px;--dlc-ui-bottom:0px;--dlc-ui-bar-h:46px}
.dlc-ui-shell svg{display:block;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.dlc-ui-bar{position:absolute;left:12px;right:12px;top:calc(var(--dlc-ui-top) + 10px);display:flex;align-items:flex-start;justify-content:space-between;gap:10px;transition:opacity .2s}
.dlc-ui-cap{display:flex;align-items:center;gap:3px;padding:4px;border-radius:999px;min-height:46px;flex:none;background:rgba(14,21,30,.8)}
.dlc-ui-brand{display:flex;align-items:center;gap:8px;padding:0 10px 0 10px;font:600 16.5px/1 var(--dlc-serif);letter-spacing:.01em;color:var(--dlc-gold-2);white-space:nowrap}
.dlc-ui-brand svg{color:var(--dlc-gold)}
.dlc-ui-div{width:1px;height:22px;margin:0 5px;background:var(--dlc-line);flex:none}
.dlc-ui-b{min-height:32px;display:inline-flex;align-items:center;justify-content:center;gap:6px}
.dlc-ui-b .dlc-kbd{margin-left:1px}
.dlc-ui-tab{height:36px;padding:0 12px;border-color:transparent;background:transparent;gap:7px}
.dlc-ui-tab[aria-expanded="true"]{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae;color:#2a2010;font-weight:600}
.dlc-ui-tl-short{display:none}
.dlc-ui-icon{width:36px;height:36px;padding:0;border-color:transparent;background:transparent}
.dlc-ui-seg{display:inline-flex;align-items:center;padding:2px;gap:2px;border-radius:999px;background:rgba(244,239,228,.07);border:1px solid rgba(244,239,228,.12)}
.dlc-ui-seg .dlc-btn{border-color:transparent;background:transparent;padding:0 11px;min-height:30px}
.dlc-ui-seg .dlc-btn[aria-pressed="true"]{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae}
.dlc-ui-seg.is-block{display:flex}
.dlc-ui-seg.is-block .dlc-btn{flex:1 1 0;min-height:32px}
.dlc-ui-time{height:36px;padding:0 11px;border-color:transparent;background:transparent;font-variant-numeric:tabular-nums}
.dlc-ui-chal{display:none}
.dlc-ui-shell.t1 .dlc-ui-tab .dlc-kbd,.dlc-ui-shell.t1 .dlc-ui-cine .dlc-ui-bl,.dlc-ui-shell.t1 .dlc-ui-seg .dlc-kbd{display:none}
.dlc-ui-shell.t1 .dlc-ui-cine{width:36px;padding:0}
.dlc-ui-avatars{border:1px solid rgba(243,215,156,.45)}
.dlc-ui-avatars[aria-pressed="true"]{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae;color:#2a2010;font-weight:600}
.dlc-ui-shell.t3 .dlc-ui-avatars .dlc-ui-bl{display:none}
.dlc-ui-living{width:100%;margin-top:8px}
.dlc-ui-shell.t2 .dlc-ui-tl-full,.dlc-ui-shell.t2 .dlc-ui-brand span,.dlc-ui-shell.t2 .dlc-ui-time{display:none}
.dlc-ui-shell.t2 .dlc-ui-tl-short{display:inline}
.dlc-ui-shell.t2 .dlc-ui-brand{padding:0 4px 0 9px}
.dlc-ui-shell.t3 .dlc-ui-tl-short,.dlc-ui-shell.t3 .dlc-ui-modeseg,.dlc-ui-shell.t3 .dlc-ui-cine .dlc-kbd{display:none}
.dlc-ui-shell.t3 .dlc-ui-tab{width:38px;padding:0}
.dlc-ui-shell.t3 .dlc-ui-chal{display:inline-flex}
.dlc-ui-shell.t3 .dlc-ui-div{margin:0 2px}
.dlc-ui-drawer{position:absolute;left:12px;top:calc(var(--dlc-ui-top) + var(--dlc-ui-bar-h) + 18px);width:380px;max-width:calc(100% - 24px);
  max-height:calc(100% - var(--dlc-ui-top) - var(--dlc-ui-bar-h) - var(--dlc-ui-bottom) - 30px);display:flex;flex-direction:column;overflow:hidden;background:rgba(14,21,30,.84);
  opacity:0;transform:translateX(-18px);visibility:hidden;transition:opacity .18s ease,transform .18s ease,visibility 0s linear .18s}
.dlc-ui-drawer.is-open{opacity:1;transform:none;visibility:visible;transition:opacity .18s ease,transform .18s ease}
.dlc-ui-shell.is-narrow .dlc-ui-drawer{left:8px;right:8px;width:auto;max-width:none;top:auto;bottom:calc(var(--dlc-ui-bottom) + 8px);transform:translateY(18px);
  max-height:min(64%,calc(100% - var(--dlc-ui-top) - var(--dlc-ui-bar-h) - var(--dlc-ui-bottom) - 30px))}
.dlc-ui-shell.is-narrow .dlc-ui-drawer.is-open{transform:none}
.dlc-ui-dhead{display:flex;align-items:center;gap:11px;padding:13px 10px 12px 16px;border-bottom:1px solid var(--dlc-line);flex:none}
.dlc-ui-dhead>svg{color:var(--dlc-gold)}
.dlc-ui-dbody{padding:2px 16px 18px;overflow-y:auto;overscroll-behavior:contain;flex:1 1 auto;min-height:0}
.dlc-ui-dbody>section[hidden]{display:none}
.dlc-ui-note{padding:12px 14px;border-radius:12px;border:1px dashed rgba(232,194,122,.34);color:var(--dlc-dim);font-size:12.5px;line-height:1.5}
.dlc-ui-note b{display:block;font:600 14px/1.3 var(--dlc-serif);color:var(--dlc-ink);margin-bottom:2px}
.dlc-ui-player{display:flex;align-items:center;gap:12px;margin-top:14px}
.dlc-ui-orb{width:42px;height:42px;border-radius:50%;display:grid;place-items:center;flex:none;color:var(--dlc-gold-2);border:1px solid rgba(232,194,122,.55);background:radial-gradient(circle at 50% 30%,rgba(232,194,122,.24),rgba(232,194,122,.05))}
.dlc-ui-hints{display:flex;flex-wrap:wrap;gap:3px 10px;margin-top:4px;color:var(--dlc-dim);font-size:11.5px}
.dlc-ui-hints .dlc-kbd{margin:0 4px 0 0;opacity:.8}
.dlc-ui-modes{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.dlc-ui-mode{position:relative;flex-direction:column;gap:5px;height:62px;padding:6px 2px 5px;border-radius:12px;font-size:11.5px;white-space:normal;line-height:1.1}
.dlc-ui-mode .dlc-kbd{position:absolute;right:5px;top:5px;margin:0;min-width:15px;padding:0 3px;font-size:9px}
.dlc-ui-mode[aria-disabled="true"]{opacity:.5}
.dlc-ui-paint{display:flex;align-items:center;gap:2px;margin-top:2px}
.dlc-ui-paint>span{flex:0 0 96px;color:var(--dlc-dim);font-size:12px}
.dlc-ui-dot{width:32px;height:32px;padding:0;border:0;background:transparent;border-radius:50%;display:grid;place-items:center;cursor:pointer;pointer-events:auto}
.dlc-ui-dot i{width:18px;height:18px;border-radius:50%;border:1.5px solid rgba(244,239,228,.5);box-shadow:0 1px 3px rgba(0,0,0,.4);transition:transform .14s,box-shadow .14s}
.dlc-ui-dot:hover i{transform:scale(1.12)}
.dlc-ui-dot[aria-pressed="true"] i{box-shadow:0 0 0 2px #0e151e,0 0 0 3.5px var(--dlc-gold)}
.dlc-ui-dot:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:-2px}
.dlc-ui-dot:disabled{opacity:.35;cursor:default}
.dlc-ui-map{position:relative;border-radius:12px;overflow:hidden;border:1px solid rgba(244,239,228,.14);background:#17242a;line-height:0}
.dlc-ui-mapc{display:block;width:100%;pointer-events:auto}
.dlc-ui-legend{display:flex;flex-wrap:wrap;gap:4px 12px;margin:7px 0 0;color:var(--dlc-dim);font-size:11px}
.dlc-ui-legend span{display:inline-flex;align-items:center;gap:5px}
.dlc-ui-legend i{width:8px;height:8px;border-radius:50%;display:inline-block}
.dlc-ui-chips{display:flex;flex-wrap:wrap;gap:6px}
.dlc-ui-chips .dlc-btn{padding:0 11px;font-size:12px}
.dlc-ui-clock{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:14px 0 12px}
.dlc-ui-clock b{font:600 27px/1 var(--dlc-serif);color:var(--dlc-gold-2);font-variant-numeric:tabular-nums;letter-spacing:.01em}
.dlc-ui-range{height:24px;display:flex;align-items:center}
.dlc-ui-ticks{display:flex;justify-content:space-between;margin:2px 1px 9px;color:var(--dlc-dim);font-size:10.5px;letter-spacing:.04em}
.dlc-ui-atmos{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.dlc-ui-atmo{appearance:none;pointer-events:auto;cursor:pointer;text-align:left;color:var(--dlc-ink);font:inherit;padding:6px 6px 9px;border-radius:13px;border:1px solid rgba(244,239,228,.12);background:var(--dlc-bg-2);transition:border-color .16s,background .16s,transform .12s}
.dlc-ui-atmo:hover{border-color:rgba(232,194,122,.6);background:rgba(232,194,122,.1)}
.dlc-ui-atmo:active{transform:translateY(1px)}
.dlc-ui-atmo:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:2px}
.dlc-ui-atmo[aria-pressed="true"]{border-color:var(--dlc-gold);box-shadow:inset 0 0 0 1px rgba(232,194,122,.5);background:rgba(232,194,122,.13)}
.dlc-ui-atmo i{display:block;height:46px;border-radius:9px;margin-bottom:8px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}
.dlc-ui-atmo b{display:block;padding:0 4px;font:600 13.5px/1.22 var(--dlc-serif)}
.dlc-ui-atmo span{display:block;padding:2px 4px 0;color:var(--dlc-dim);font-size:11px;line-height:1.35}
.dlc-ui-wide{grid-column:1/-1}
.dlc-ui-toggles{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.dlc-ui-toggle{justify-content:flex-start;padding:0 10px 0 11px;height:38px;border-radius:11px;gap:8px}
.dlc-ui-toggle .dlc-ui-bl{flex:1 1 auto;text-align:left;overflow:hidden;text-overflow:ellipsis}
.dlc-ui-fold{border-top:1px solid rgba(244,239,228,.1)}
.dlc-ui-fold:last-child{border-bottom:1px solid rgba(244,239,228,.1)}
.dlc-ui-foldh{width:100%;justify-content:flex-start;gap:8px;min-height:40px;padding:0 4px;border:0;border-radius:8px;background:transparent;font-size:12.5px}
.dlc-ui-foldh svg{transition:transform .16s;color:var(--dlc-gold)}
.dlc-ui-foldh[aria-expanded="true"] svg{transform:rotate(90deg)}
.dlc-ui-foldh .dlc-ui-bl{flex:1 1 auto;text-align:left}
.dlc-ui-foldh em{font-style:normal;color:var(--dlc-dim);font-size:11px}
.dlc-ui-foldb{padding:2px 0 14px;display:flex;flex-direction:column;gap:8px}
.dlc-ui-foldb[hidden]{display:none}
.dlc-ui-lbl{color:var(--dlc-dim);font-size:11.5px;margin:4px 0 -2px}
.dlc-ui-sw{appearance:none;pointer-events:auto;cursor:pointer;width:100%;min-height:34px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 4px 0 2px;border:0;border-radius:8px;background:transparent;color:var(--dlc-ink);font:500 12.5px/1.2 var(--dlc-sans);text-align:left}
.dlc-ui-sw:hover{background:rgba(244,239,228,.06)}
.dlc-ui-sw:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:1px}
.dlc-ui-sw i{flex:none;width:34px;height:20px;border-radius:999px;background:rgba(244,239,228,.16);border:1px solid rgba(244,239,228,.24);position:relative;transition:background .16s,border-color .16s}
.dlc-ui-sw i::after{content:"";position:absolute;left:2px;top:2px;width:14px;height:14px;border-radius:50%;background:#f4efe4;transition:transform .16s}
.dlc-ui-sw[aria-checked="true"] i{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae}
.dlc-ui-sw[aria-checked="true"] i::after{transform:translateX(14px);background:#2a2010}
.dlc-ui-swgrid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
.dlc-ui-filter{display:flex;align-items:center;gap:6px;margin:10px 0 10px}
.dlc-ui-filter .dlc-select,.dlc-ui-filter .dlc-input{min-height:32px;min-width:0;flex:1 1 0}
.dlc-ui-filter .dlc-input::placeholder{color:var(--dlc-dim)}
.dlc-ui-filter .dlc-input:focus-visible,.dlc-ui-shell .dlc-select:focus-visible,.dlc-ui-shell .dlc-range:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:2px}
.dlc-ui-home{padding:11px 12px 12px}
.dlc-ui-home.is-active{border-color:var(--dlc-gold);box-shadow:inset 0 0 0 1px rgba(232,194,122,.35)}
.dlc-ui-hhead{display:flex;align-items:flex-start;justify-content:space-between;gap:8px}
.dlc-ui-hhead .dlc-card-title{font-size:15px}
.dlc-ui-badges{display:flex;gap:4px;flex:none}
.dlc-ui-tags{display:flex;flex-wrap:wrap;gap:4px;margin:7px 0 9px}
.dlc-ui-go{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px}
.dlc-ui-go .dlc-btn{padding:0 4px;font-size:12px}
.dlc-ui-go .dlc-btn.is-busy{opacity:.6}
.dlc-ui-theme{width:100%;justify-content:space-between;gap:10px;padding:0 8px 0 13px;min-height:38px;border-radius:11px;font-size:12.5px}
.dlc-ui-theme>span:last-child{display:flex;border-radius:5px;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.28)}
.dlc-ui-theme>span:last-child i{width:17px;height:18px}
.dlc-ui-room{display:flex;align-items:center;gap:0}
.dlc-ui-room>span{flex:1 1 auto;min-width:0;color:var(--dlc-dim);font-size:12px}
.dlc-ui-help{position:absolute;right:12px;top:calc(var(--dlc-ui-top) + var(--dlc-ui-bar-h) + 18px);width:348px;max-width:calc(100% - 24px);padding:14px 16px 15px;
  max-height:calc(100% - var(--dlc-ui-top) - var(--dlc-ui-bar-h) - 30px);overflow-y:auto;background:rgba(14,21,30,.88)}
.dlc-ui-keys{display:grid;grid-template-columns:auto 1fr auto 1fr;gap:5px 9px;align-items:center;font-size:12px;color:var(--dlc-dim)}
.dlc-ui-keys .dlc-kbd{margin:0;opacity:.9;color:var(--dlc-ink);justify-self:start;white-space:nowrap}
.dlc-ui-toasts{position:absolute;left:50%;top:calc(var(--dlc-ui-top) + var(--dlc-ui-bar-h) + 64px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;width:max-content;max-width:min(520px,calc(100% - 24px))}
.dlc-ui-toast{padding:8px 15px;border-radius:999px;font-size:12.5px;pointer-events:none;opacity:0;transform:translateY(-6px);transition:opacity .2s ease,transform .2s ease;background:rgba(14,21,30,.86);text-align:center}
.dlc-ui-toast.is-in{opacity:1;transform:none}
.dlc-ui-hint{position:absolute;left:50%;bottom:34px;transform:translateX(-50%);padding:9px 17px;border-radius:999px;background:rgba(14,21,30,.72);border:1px solid var(--dlc-line);color:var(--dlc-ink);font-size:12.5px;letter-spacing:.02em;white-space:nowrap;pointer-events:none;opacity:1;transition:opacity .7s ease}
.dlc-ui-hint.is-out{opacity:0}
.dlc-ui-shell.is-hidden>:not(.dlc-ui-hint){visibility:hidden!important;opacity:0!important;pointer-events:none!important}
${LEGACY_CSS}`;

const SVG_NS = 'http://www.w3.org/2000/svg';
function glyph(name, size = 18) {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = GLYPHS[name] || '';
  return s;
}

function setAttr(node, name, value) {
  const v = String(value);
  if (node && node.getAttribute(name) !== v) node.setAttribute(name, v);
}

function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

const titleCase = (s) => String(s || '').replace(/[-_]+/g, ' ').replace(/(\d)x(\d)/g, '$1\u00d7$2').replace(/\b[a-z]/g, (c) => c.toUpperCase());
const cleanName = (s) => String(s || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();
const noop = () => {};

// ---- minimap: a stylised atlas drawn once from the spec, with a light live overlay -------------------------------------
function createMinimap({ spec, city, viewer }, onPin) {
  const dream = spec.dream || {};
  const wb = spec.walkBounds || spec.bounds || [-200, -200, 200, 200];
  const B = [wb[0] - 50, wb[1] - 48, wb[2] + 40, wb[3] + 18];
  const aspect = (B[3] - B[1]) / (B[2] - B[0]);
  const pins = dream.fastTravel || [];
  const wrap = el('div', 'dlc-ui-map');
  const cv = el('canvas', 'dlc-ui-mapc', null, { role: 'img', 'aria-label': 'Map of Dream Lake City showing your position, the quest waypoint and fast-travel pins' });
  wrap.appendChild(cv);
  const g = cv.getContext('2d');
  let base = null;
  let W = 0, H = 0, dpr = 1, k = 1, hover = -1;
  const X = (x) => (x - B[0]) * k;
  const Y = (y) => (B[3] - y) * k;

  const trace = (c, pts, close) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i) c.lineTo(X(pts[i][0]), Y(pts[i][1])); else c.moveTo(X(pts[i][0]), Y(pts[i][1]));
    }
    if (close) c.closePath();
  };
  const obb = (c, cx, cy, w, d, yaw) => {
    c.save();
    c.translate(X(cx), Y(cy));
    c.rotate(-(yaw || 0));
    c.beginPath();
    c.rect(-w * k / 2, -d * k / 2, w * k, d * k);
    c.restore();
  };
  const label = (c, text, x, y, font, fill, align = 'center') => {
    c.font = font;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.lineWidth = 2.6;
    c.strokeStyle = 'rgba(12,20,26,.72)';
    c.lineJoin = 'round';
    const px = Math.min(W - 6, Math.max(6, x)), py = Math.min(H - 7, Math.max(7, y));
    c.strokeText(text, px, py);
    c.fillStyle = fill;
    c.fillText(text, px, py);
  };
  const centroid = (pts) => {
    let x = 0, y = 0;
    for (const p of pts) { x += p[0]; y += p[1]; }
    return [x / pts.length, y / pts.length];
  };

  function drawBase(c) {
    const serif = '\'Iowan Old Style\',\'Palatino Linotype\',Palatino,Georgia,serif';
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const land = c.createRadialGradient(W * 0.5, H * 0.52, 10, W * 0.5, H * 0.52, W * 0.72);
    land.addColorStop(0, '#324a3f');
    land.addColorStop(1, '#1b2a2a');
    c.fillStyle = land;
    c.fillRect(0, 0, W, H);
    c.lineJoin = 'round';
    c.lineCap = 'round';

    // terraced flower hill: a few soft ribbons
    const hk = spec.districts?.hokkaidoHill;
    if (hk) {
      const cols = ['#d98aa8', '#b99ad0', '#eadfce', '#e3b266', '#d47a9c'];
      for (let i = 0; i < cols.length; i++) {
        const y0 = hk.y0 + (i * (hk.y1 - hk.y0)) / cols.length, y1 = hk.y0 + ((i + 1) * (hk.y1 - hk.y0)) / cols.length;
        c.fillStyle = cols[i];
        c.globalAlpha = 0.34;
        c.fillRect(X(hk.x0), Y(y1) + 0.6, (hk.x1 - hk.x0) * k, (y1 - y0) * k - 1.2);
      }
      c.globalAlpha = 1;
    }

    // water: lakes, rivers, canals and ponds share one teal with a pale shoreline
    const water = c.createLinearGradient(0, 0, 0, H);
    water.addColorStop(0, '#3f8ea3');
    water.addColorStop(1, '#2a6880');
    const shore = 'rgba(196,232,238,.5)';
    const waterPoly = (pts, lw = 1) => { trace(c, pts, true); c.fillStyle = water; c.fill(); c.strokeStyle = shore; c.lineWidth = lw; c.stroke(); };
    for (const r of spec.aareRivers || []) { trace(c, r.points); c.strokeStyle = '#377f96'; c.lineWidth = Math.max(2, r.width * k); c.stroke(); }
    for (const l of spec.extendedLakes || []) waterPoly(l.polygon);
    if (spec.lake?.polygon) waterPoly(spec.lake.polygon, 1.2);
    if (spec.lake?.pebbleCove) { trace(c, spec.lake.pebbleCove, true); c.fillStyle = 'rgba(190,232,226,.3)'; c.fill(); }
    const isle = (pts) => { trace(c, pts, true); c.fillStyle = '#2f463b'; c.fill(); c.strokeStyle = shore; c.lineWidth = 0.8; c.stroke(); };
    if (spec.lake?.peninsula) isle(spec.lake.peninsula);
    for (const i of spec.lake?.islands || []) isle(i.polygon);
    for (const cn of spec.canals || []) { trace(c, cn.points); c.strokeStyle = '#377f96'; c.lineWidth = Math.max(1.6, cn.width * k); c.stroke(); }
    for (const r of spec.rills || []) { trace(c, r.points); c.strokeStyle = '#4a9aa8'; c.lineWidth = 1; c.stroke(); }
    for (const p of [...(spec.majorPonds || []), ...(spec.pocketPonds || [])]) waterPoly(p.polygon, 0.7);

    // Vrindavan precinct
    const vr = dream.vrindavan;
    if (vr?.bounds) {
      const b = vr.bounds;
      c.beginPath();
      c.rect(X(b[0]), Y(b[3]), (b[2] - b[0]) * k, (b[3] - b[1]) * k);
      c.fillStyle = 'rgba(232,194,122,.2)';
      c.fill();
      c.setLineDash([3, 2.4]);
      c.strokeStyle = 'rgba(246,223,174,.85)';
      c.lineWidth = 1;
      c.stroke();
      c.setLineDash([]);
      for (const gr of vr.groves || []) {
        const r = gr.rect;
        c.fillStyle = 'rgba(126,170,108,.55)';
        c.fillRect(X(r[0]), Y(r[3]), (r[2] - r[0]) * k, (r[3] - r[1]) * k);
      }
      if (vr.kund) {
        const kc = vr.kund.center;
        for (const [half, fill] of [[vr.kund.half, '#cdb583'], [vr.kund.waterHalf, '#3f8ea3']]) {
          c.fillStyle = fill;
          c.fillRect(X(kc[0] - half), Y(kc[1] + half), half * 2 * k, half * 2 * k);
        }
      }
      if (vr.mandir) {
        const m = vr.mandir, j = m.jagati || [24, 17];
        c.fillStyle = '#f7f1e3';
        c.fillRect(X(m.center[0] - j[0] / 2), Y(m.center[1] + j[1] / 2), j[0] * k, j[1] * k);
        const sc = m.shikhara?.center || m.center;
        c.beginPath();
        c.arc(X(sc[0]), Y(sc[1]), 2.6, 0, Math.PI * 2);
        c.fillStyle = '#e8c27a';
        c.fill();
        c.strokeStyle = '#8a6a2e';
        c.lineWidth = 0.8;
        c.stroke();
      }
    }

    // tram loop, paths by tier, bridges and piazzas
    const tram = spec.districts?.sakuraTram;
    if (tram?.trackPoints) {
      trace(c, tram.trackPoints);
      c.setLineDash([4, 3]);
      c.strokeStyle = 'rgba(233,166,160,.9)';
      c.lineWidth = 1.3;
      c.stroke();
      c.setLineDash([]);
      if (tram.stationPos) { c.fillStyle = '#e9a6a0'; c.fillRect(X(tram.stationPos[0]) - 3, Y(tram.stationPos[1]) - 2, 6, 4); }
    }
    const tiers = { 1: ['rgba(246,223,174,.9)', 1.9], 2: ['rgba(244,239,228,.66)', 1.25], 3: ['rgba(244,239,228,.46)', 0.9], 4: ['rgba(244,239,228,.5)', 0.8] };
    for (const tier of [4, 3, 2, 1]) {
      for (const p of spec.paths || []) {
        if ((p.tier || 3) !== tier) continue;
        trace(c, p.points);
        c.strokeStyle = tiers[tier][0];
        c.lineWidth = tiers[tier][1];
        c.setLineDash(tier === 4 ? [1.5, 2] : []);
        c.stroke();
      }
    }
    c.setLineDash([]);
    for (const br of spec.bridges || []) {
      c.beginPath();
      c.moveTo(X(br.start[0]), Y(br.start[1]));
      c.lineTo(X(br.end[0]), Y(br.end[1]));
      c.strokeStyle = 'rgba(255,252,244,.82)';
      c.lineWidth = 1.5;
      c.stroke();
    }
    for (const pz of spec.piazzas || []) {
      c.beginPath();
      c.arc(X(pz.center[0]), Y(pz.center[1]), Math.max(2, pz.radius * k), 0, Math.PI * 2);
      c.fillStyle = 'rgba(246,223,174,.62)';
      c.fill();
    }

    // homes (new designs in rose), the hero bungalow in gold, palaces with a gold outline
    c.shadowColor = 'rgba(0,0,0,.45)';
    c.shadowBlur = 3;
    for (const v of spec.villas || []) {
      obb(c, v.center[0], v.center[1], v.size?.[0] || 14, v.size?.[1] || 16, v.yaw);
      c.fillStyle = v.dream ? '#eeb0a2' : '#efe6d2';
      c.fill();
    }
    const hh = spec.heroHouse;
    if (hh) {
      c.fillStyle = '#e8c27a';
      c.fillRect(X(hh[0]), Y(hh[3]), (hh[2] - hh[0]) * k, (hh[3] - hh[1]) * k);
    }
    c.shadowBlur = 0;
    const palace = (cx, cy, w, d, yaw) => {
      obb(c, cx, cy, w, d, yaw);
      c.fillStyle = 'rgba(250,240,214,.92)';
      c.fill();
      c.strokeStyle = '#e8c27a';
      c.lineWidth = 1.3;
      c.stroke();
    };
    const taj = spec.heritage?.tajLakePalace || dream.mahals?.rajNiwas;
    if (taj?.center) palace(taj.center[0], taj.center[1], taj.size?.[0] || 52, taj.size?.[1] || 32, taj.yaw);
    const leela = spec.heritage?.leelaPalace || dream.mahals?.suryaMahal;
    if (leela?.center) palace(leela.center[0] + 5, leela.center[1], 26, 28, leela.yaw);
    for (const lm of spec.landmarks || []) {
      c.save();
      c.translate(X(lm.pos[0]), Y(lm.pos[1]));
      c.rotate(Math.PI / 4);
      c.fillStyle = '#9fc9e6';
      c.fillRect(-2, -2, 4, 4);
      c.restore();
    }

    // a few quiet labels
    const waterInk = 'rgba(214,236,244,.92)';
    const lakeFont = `italic 500 10px ${serif}`;
    for (const l of spec.extendedLakes || []) {
      const ct = centroid(l.polygon);
      label(c, cleanName(l.name).split(' \u00b7 ')[0], Math.min(W - 34, Math.max(34, X(ct[0]))), Math.min(H - 12, Math.max(12, Y(ct[1]))), lakeFont, waterInk);
    }
    if (spec.lake?.polygon) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of spec.lake.polygon) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      label(c, cleanName(spec.lake.name || 'Lake'), X(x0 + (x1 - x0) * 0.74), Y(y0 + (y1 - y0) * 0.52), lakeFont, waterInk);
    }
    const placeFont = `600 9.5px ${serif}`;
    const gold = '#f6dfae';
    if (vr?.bounds) label(c, 'Vrindavan', X((vr.bounds[0] + vr.bounds[2]) / 2), Y(vr.bounds[3]) - 7, placeFont, gold);
    if (taj?.center) label(c, 'Raj Niwas', X(taj.center[0]), Y(taj.center[1] - (taj.size?.[1] || 32) / 2) + 8, placeFont, gold);
    if (leela?.center) label(c, 'Surya Mahal', X(leela.center[0] + 5), Y(leela.center[1] - 14) + 8, placeFont, gold);
    if (tram?.stationPos) label(c, 'Sakura Tram', X(tram.stationPos[0]), Y(tram.stationPos[1]) - 8, `500 8.5px ${serif}`, 'rgba(244,214,208,.95)');

    // north mark and a soft vignette
    c.save();
    c.translate(W - 17, 19);
    c.beginPath();
    c.moveTo(0, -9); c.lineTo(4.2, 4); c.lineTo(0, 1.6); c.lineTo(-4.2, 4);
    c.closePath();
    c.fillStyle = 'rgba(246,223,174,.95)';
    c.fill();
    c.restore();
    label(c, 'N', W - 17, 31, '600 8.5px system-ui,sans-serif', 'rgba(246,223,174,.95)');
    const vg = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, W * 0.74);
    vg.addColorStop(0, 'rgba(8,14,20,0)');
    vg.addColorStop(1, 'rgba(8,14,20,.5)');
    c.fillStyle = vg;
    c.fillRect(0, 0, W, H);
  }

  function resize() {
    const cssW = Math.round(wrap.clientWidth);
    if (!cssW) return false;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (cssW === W && d === dpr && base) return true;
    W = cssW;
    H = Math.round(cssW * aspect);
    dpr = d;
    k = W / (B[2] - B[0]);
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    cv.style.height = `${H}px`;
    if (!base) base = document.createElement('canvas');
    base.width = cv.width;
    base.height = cv.height;
    drawBase(base.getContext('2d'));
    return true;
  }

  const clampX = (x) => Math.min(W - 7, Math.max(7, x));
  const clampY = (y) => Math.min(H - 7, Math.max(7, y));
  const PARKED_COL = { scooter: '#9fc9e6', bicycle: '#a9c6a4', golfCart: '#f4efe4', boat: '#f6dfae', tram: '#e9a6a0' };

  function draw() {
    if (!resize()) return;
    const mods = city.modules || {};
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(base, 0, 0);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);

    const residents = mods.cast?.residents?.();
    if (residents) {
      g.fillStyle = 'rgba(255,255,255,.9)';
      for (let i = 0; i < residents.length; i++) {
        const p = residents[i]?.pos;
        if (!p) continue;
        g.beginPath();
        g.arc(X(p[0]), Y(p[1]), 1.7, 0, Math.PI * 2);
        g.fill();
      }
    }
    const parked = mods.vehicles?.parked?.();
    if (parked) {
      for (let i = 0; i < parked.length; i++) {
        const v = parked[i];
        if (!v?.pos) continue;
        g.fillStyle = PARKED_COL[v.kind] || '#f4efe4';
        g.strokeStyle = 'rgba(10,16,22,.8)';
        g.lineWidth = 1;
        g.beginPath();
        g.rect(X(v.pos[0]) - 2.6, Y(v.pos[1]) - 2.6, 5.2, 5.2);
        g.fill();
        g.stroke();
      }
    }
    for (let i = 0; i < pins.length; i++) {
      const x = X(pins[i].pos[0]), y = Y(pins[i].pos[1]);
      g.beginPath();
      g.arc(x, y, i === hover ? 6 : 4.4, 0, Math.PI * 2);
      g.fillStyle = 'rgba(14,21,30,.88)';
      g.fill();
      g.strokeStyle = '#f6dfae';
      g.lineWidth = i === hover ? 2.2 : 1.6;
      g.stroke();
      g.beginPath();
      g.arc(x, y, 1.5, 0, Math.PI * 2);
      g.fillStyle = '#f6dfae';
      g.fill();
    }

    // player (arrow on foot / riding; a view cone while orbiting)
    const st = city.state || {};
    let px = null, py = null, heading = 0, orbit = false;
    if (st.playerPos) {
      px = st.playerPos.x; py = -st.playerPos.z; heading = -(st.playerYaw || 0);
    } else {
      const pp = st.mode && st.mode !== 'orbit' ? city.playerPlanPos?.() : null;
      const e = viewer.camera?.matrixWorld?.elements;
      if (e) heading = Math.atan2(-e[8], e[10]);
      if (pp) { px = pp[0]; py = pp[1]; } else if (viewer.camera?.position) { px = viewer.camera.position.x; py = -viewer.camera.position.z; orbit = true; }
    }
    const wp = mods.gameplay?.waypoint?.();
    if (wp?.pos) {
      const wx = clampX(X(wp.pos[0])), wy = clampY(Y(wp.pos[1]));
      if (px != null && !orbit) {
        g.beginPath();
        g.moveTo(clampX(X(px)), clampY(Y(py)));
        g.lineTo(wx, wy);
        g.setLineDash([3, 3]);
        g.strokeStyle = 'rgba(233,166,160,.85)';
        g.lineWidth = 1.2;
        g.stroke();
        g.setLineDash([]);
      }
      g.save();
      g.translate(wx, wy);
      g.rotate(Math.PI / 4);
      g.fillStyle = '#e9a6a0';
      g.strokeStyle = '#fff6f2';
      g.lineWidth = 1.3;
      g.beginPath();
      g.rect(-3.6, -3.6, 7.2, 7.2);
      g.fill();
      g.stroke();
      g.restore();
    }
    if (px != null) {
      const x = clampX(X(px)), y = clampY(Y(py));
      g.save();
      g.translate(x, y);
      g.rotate(heading);
      if (orbit) {
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, 17, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
        g.closePath();
        g.fillStyle = 'rgba(246,223,174,.3)';
        g.fill();
        g.beginPath();
        g.arc(0, 0, 3.4, 0, Math.PI * 2);
        g.fillStyle = '#f6dfae';
        g.strokeStyle = 'rgba(10,16,22,.85)';
        g.lineWidth = 1.2;
        g.fill();
        g.stroke();
      } else {
        g.beginPath();
        g.arc(0, 0, 9.5, 0, Math.PI * 2);
        g.fillStyle = 'rgba(246,223,174,.2)';
        g.fill();
        g.beginPath();
        g.moveTo(0, -7.4); g.lineTo(5.2, 5.4); g.lineTo(0, 2.6); g.lineTo(-5.2, 5.4);
        g.closePath();
        g.fillStyle = '#f6dfae';
        g.strokeStyle = 'rgba(10,16,22,.9)';
        g.lineWidth = 1.3;
        g.fill();
        g.stroke();
      }
      g.restore();
    }
    if (hover >= 0 && pins[hover]) {
      const text = pins[hover].label;
      g.font = '600 11px system-ui,-apple-system,Segoe UI,sans-serif';
      const tw = g.measureText(text).width + 14;
      const x = Math.min(W - tw - 4, Math.max(4, X(pins[hover].pos[0]) - tw / 2));
      let y = Y(pins[hover].pos[1]) - 28;
      if (y < 4) y += 40;
      g.fillStyle = 'rgba(14,21,30,.94)';
      g.strokeStyle = 'rgba(232,194,122,.7)';
      g.lineWidth = 1;
      g.beginPath();
      g.rect(x, y, tw, 19);
      g.fill();
      g.stroke();
      g.fillStyle = '#f4efe4';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(text, x + 7, y + 10);
    }
  }

  const pinAt = (e) => {
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    let best = -1, bd = 13 * 13;
    for (let i = 0; i < pins.length; i++) {
      const dx = X(pins[i].pos[0]) - mx, dy = Y(pins[i].pos[1]) - my;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  };
  cv.onpointermove = (e) => {
    const h = pinAt(e);
    if (h === hover) return;
    hover = h;
    cv.style.cursor = h >= 0 ? 'pointer' : '';
    draw();
  };
  cv.onpointerleave = () => { if (hover >= 0) { hover = -1; cv.style.cursor = ''; draw(); } };
  cv.onclick = (e) => {
    e.stopPropagation();
    const h = pinAt(e);
    if (h >= 0) onPin(h);
  };

  return {
    el: wrap,
    draw,
    dispose() {
      cv.onpointermove = cv.onpointerleave = cv.onclick = null;
      cv.width = cv.height = 0;
      if (base) base.width = base.height = 0;
      base = null;
    },
  };
}

// ---- the UI module ------------------------------------------------------------------------------------------------------
export function buildDreamUI(ctx) {
  const { lc, viewer, spec, city } = ctx;
  const dream = ctx.dream || spec?.dream || {};
  const canvas = viewer?.canvas;
  const stage = canvas?.parentElement;
  if (typeof document === 'undefined' || !stage) {
    // Headless construction (tests, exports): the city still expects the interface.
    return { sync: noop, setHidden: noop, toggleDrawer: noop, openDrawer: () => null, toast: noop, insets: () => ({ top: 0, bottom: 0, left: 0 }), telemetry: () => ({ drawer: null, hidden: false }), dispose: noop };
  }

  const releaseStyles = useDreamStyles();
  addDreamStyles('ui', CSS);
  const root = dreamRoot(viewer);
  const shell = el('div', 'dlc-ui-shell');
  root.appendChild(shell);

  const mods = () => city.modules || {};
  const cleanups = [];
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
    return id;
  };
  const listen = (target, type, fn, opts) => {
    target.addEventListener(type, fn, opts);
    cleanups.push(() => target.removeEventListener(type, fn, opts));
  };
  const focusCanvas = () => { if (lc._focusCanvas) lc._focusCanvas(); else canvas.focus?.({ preventScroll: true }); };
  // Pointer and wheel input inside a panel never reaches the canvas, the orbit controls or the host page. (pointerup
  // and pointermove stay untouched: the controller ends its look-drag on window pointerup.)
  const stopEvt = (e) => e.stopPropagation();
  const shield = (node) => {
    for (const type of ['pointerdown', 'mousedown', 'dblclick', 'click', 'wheel']) node.addEventListener(type, stopEvt, { passive: true });
    return node;
  };

  let openId = null;
  let lastId = 'play';
  let hidden = false;
  let disposed = false;
  let narrow = false;
  let lastSig = '';
  let pollAcc = 0;
  let mapAcc = 0;
  const syncers = [];

  // ---- small builders ----------------------------------------------------------------------------------------------------
  const mkBtn = (label, { cls = '', kbd = null, title = null, icon = null, iconSize = 18, onClick = null, aria = null } = {}) => {
    const b = button('', { cls: `dlc-ui-b ${cls}`.trim(), title, onClick: (e) => { onClick?.(e); focusCanvas(); } });
    if (icon) b.appendChild(glyph(icon, iconSize));
    if (label != null) b.appendChild(el('span', 'dlc-ui-bl', label));
    if (kbd) b.appendChild(el('span', 'dlc-kbd', kbd));
    if (aria) b.setAttribute('aria-label', aria);
    return b;
  };
  const mkToggle = (label, opts) => {
    const b = mkBtn(label, opts);
    b.setAttribute('aria-pressed', 'false');
    return b;
  };
  const mkSwitch = (label, onToggle) => {
    const b = el('button', 'dlc-ui-sw', null, { type: 'button', role: 'switch', 'aria-checked': 'false' });
    b.append(el('span', null, label), el('i'));
    b.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      onToggle(b.getAttribute('aria-checked') !== 'true');
      b.blur();
      focusCanvas();
      sync();
    };
    return b;
  };
  const mkSeg = (items, onPick, cls = '') => {
    const wrap = el('div', `dlc-ui-seg ${cls}`.trim(), null, { role: 'group' });
    const map = new Map();
    for (const [id, label, kbd] of items) {
      const b = mkToggle(label, { kbd, onClick: () => { onPick(id); sync(); } });
      wrap.appendChild(b);
      map.set(id, b);
    }
    return { el: wrap, set: (id) => { for (const [k, b] of map) setAttr(b, 'aria-pressed', k === id); }, map };
  };
  const mkFold = (parent, title, hint) => {
    const wrap = el('div', 'dlc-ui-fold');
    const body = el('div', 'dlc-ui-foldb');
    body.hidden = true;
    const head = mkBtn(title, {
      cls: 'ghost dlc-ui-foldh', icon: 'chevron', iconSize: 14,
      onClick: () => { body.hidden = !body.hidden; head.setAttribute('aria-expanded', String(!body.hidden)); if (!body.hidden) sync(); },
    });
    head.setAttribute('aria-expanded', 'false');
    const em = el('em', null, hint || '');
    head.appendChild(em);
    wrap.append(head, body);
    parent.appendChild(wrap);
    return { body, hint: em };
  };
  const mkNote = (title, text) => {
    const n = el('div', 'dlc-ui-note');
    n.append(el('b', null, title), document.createTextNode(text));
    return n;
  };
  const h2 = (parent, text) => parent.appendChild(el('div', 'dlc-h2', text));
  const call = (fn, fallback) => {
    try { return fn(); } catch (err) { console.error('[dream-ui]', err); return fallback; }
  };

  // ---- toasts ------------------------------------------------------------------------------------------------------------
  const toasts = el('div', 'dlc-ui-toasts', null, { role: 'status', 'aria-live': 'polite' });
  function toast(text, ms = 2600) {
    if (disposed || !text) return;
    while (toasts.childElementCount >= 3) toasts.firstElementChild.remove();
    const t = el('div', 'dlc-panel dlc-ui-toast', String(text));
    toasts.appendChild(t);
    requestAnimationFrame(() => t.classList.add('is-in'));
    later(() => { t.classList.remove('is-in'); later(() => t.remove(), 240); }, Math.max(800, ms));
  }

  // ---- engine actions ----------------------------------------------------------------------------------------------------
  const travelDone = () => { if (narrow) setDrawer(null); sync(); };
  const fastTravel = (ft) => {
    if (!ft?.pos) return;
    const ok = city.teleportAvatar(ft.pos[0], ft.pos[1], { yaw: ft.yaw || 0 });
    if (ok) viewer.onStatus?.(`Arrived · ${ft.label}`); else toast('The avatar is still getting ready');
    travelDone();
  };
  const ride = (kind, name) => {
    const v = mods().vehicles;
    if (!v?.toggleRide) { toast(`The ${name} is being polished — back soon`); return; }
    v.toggleRide(kind);
  };
  const cycleCamera = () => {
    if (lc.boating) lc.cycleBoatView?.();
    else if (lc.ridingActiva) { lc.fpActiva = !lc.fpActiva; lc._syncUI?.(); }
    else if (lc.seated) lc.toggleSeatedView?.();
    else if (lc.avatarMode && !lc.ridingTram) lc.cycleAvatarCamera?.();
    else toast('Camera views open up on foot or on a ride — press V to step in');
    viewer.dirty = true;
  };
  const switchAvatar = () => {
    if (!lc.isInteractiveActive?.()) lc.toggleAvatar?.();
    if (lc.avatarMode && !lc.ridingActiva && !lc.boating && !lc.ridingTram) { if (lc.switchAvatar?.() === false && (lc.avatars?.length || 0) < 2) toast('Only one avatar lives here for now'); }
    else toast('Switch avatars while on foot');
  };
  const viewLandmark = (pos, title, reach = 26) => {
    const z = (lc.sampler?.landHeight?.(pos[0], pos[1]) ?? 0);
    lc.exitAllInteractive?.();
    city.setCamera([pos[0] - reach * 0.62, pos[1] - reach * 0.78, z + reach * 0.5], [pos[0], pos[1], z + 3], 44);
    viewer.onStatus?.(title);
    travelDone();
  };
  const showPreset = (id) => {
    if (!(spec.presets || []).some((p) => p.id === id)) return false;
    const pc = mods().cinema;
    if (pc?.gotoPostcard) pc.gotoPostcard(id); else lc.applyPreset?.(id, { applyMood: false });
    travelDone();
    return true;
  };

  // ---- top bar -----------------------------------------------------------------------------------------------------------
  const bar = el('div', 'dlc-ui-bar');
  const capL = shield(el('nav', 'dlc-panel dlc-ui-cap', null, { 'aria-label': 'Dream Lake City' }));
  const capR = shield(el('div', 'dlc-panel dlc-ui-cap', null, { role: 'toolbar', 'aria-label': 'Game mode, time and studio shortcuts' }));
  const brand = el('div', 'dlc-ui-brand');
  brand.append(glyph('brand', 22), el('span', null, 'Dream Lake City'));
  capL.append(brand, el('i', 'dlc-ui-div'));
  const tabs = new Map();
  DRAWERS.forEach((d, i) => {
    const b = mkBtn(null, { cls: 'dlc-ui-tab', icon: d.icon, title: `${d.label} (${i + 1})`, aria: d.label, onClick: () => toggleDrawer(d.id) });
    b.append(el('span', 'dlc-ui-tl-full', d.label), el('span', 'dlc-ui-tl-short', d.short), el('span', 'dlc-kbd', String(i + 1)));
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-controls', `dlc-ui-drawer-${d.id}`);
    capL.appendChild(b);
    tabs.set(d.id, b);
  });
  const modeSeg = mkSeg([['free', 'Free Roam'], ['challenge', 'Challenge', 'M']], (id) => city.setChallengeMode(id === 'challenge'), 'dlc-ui-modeseg');
  modeSeg.el.setAttribute('aria-label', 'Game mode');
  modeSeg.map.get('free').title = 'Wander at your own pace';
  modeSeg.map.get('challenge').title = 'Quests, timers and passport stamps (M)';
  const chalBtn = mkToggle(null, { cls: 'dlc-ui-icon dlc-ui-chal', icon: 'flag', title: 'Challenge Mode (M)', aria: 'Challenge Mode', onClick: () => city.setChallengeMode(!city.challengeMode) });
  const timeBtn = mkBtn('', { cls: 'dlc-ui-time', icon: 'clock', iconSize: 16, title: 'Time of day — open Atmosphere & Modes', onClick: () => setDrawer('atmosphere') });
  const timeText = timeBtn.querySelector('.dlc-ui-bl');
  const cineBtn = mkBtn('Clean Cinema', { cls: 'dlc-ui-tab dlc-ui-cine', icon: 'frame', kbd: 'Z', title: 'Clean Cinema Mode — hide every control (Z)', aria: 'Clean Cinema Mode', onClick: () => city.setCleanCinema(true) });
  const helpBtn = mkBtn(null, { cls: 'dlc-ui-icon', icon: 'help', iconSize: 19, title: 'Keys & help (?)', aria: 'Keys and help', onClick: () => setHelp(help.hidden) });
  helpBtn.setAttribute('aria-expanded', 'false');
  const avatarsBtn = mkToggle('Avatars', { cls: 'dlc-ui-tab dlc-ui-avatars', icon: 'people', kbd: 'X', title: 'Krishna, Balram, the villagers, cows and peacocks of Vrindavan and Gokul: on or off (X)', aria: 'Avatars of Vrindavan and Gokul', onClick: () => city.setAvatarsVisible?.(!city.avatarsVisible) });
  avatarsBtn.setAttribute('aria-pressed', String(Boolean(city.avatarsVisible)));
  capR.append(avatarsBtn, modeSeg.el, chalBtn, el('i', 'dlc-ui-div'), timeBtn, cineBtn, helpBtn);
  bar.append(capL, capR);

  // ---- help popover ------------------------------------------------------------------------------------------------------
  const help = shield(el('div', 'dlc-panel dlc-ui-help', null, { role: 'dialog', 'aria-label': 'Keys and help' }));
  help.hidden = true;
  {
    help.appendChild(el('div', 'dlc-h', 'Keys & shortcuts'));
    const groups = [
      ['Explore', [['V', 'Walk'], ['G', 'Scooter'], ['J', 'Bicycle'], ['U', 'Garden cart'], ['B', 'Boat'], ['T', 'Tram'], ['WASD', 'Move'], ['Shift', 'Run'], ['E', 'Interact'], ['C', 'Camera'], ['P', 'Switch avatar'], ['Esc', 'Back to orbit']]],
      ['Atmosphere', [['R', 'Rain'], ['I', 'Glacier ice'], ['K', 'Diwali'], ['N', 'Aurora'], ['O', 'Story mode'], ['X', 'Avatars'], ['M', 'Challenge']]],
      ['Studio & drawers', [['Z', 'Clean Cinema'], ['F', 'Photo (quests)'], ['1\u20134', 'Open a drawer'], ['Q', 'Play drawer'], ['Tab', 'Last drawer'], ['?', 'This help']]],
    ];
    for (const [title, keys] of groups) {
      h2(help, title);
      const grid = el('div', 'dlc-ui-keys');
      for (const [key, what] of keys) grid.append(el('span', 'dlc-kbd', key), el('span', null, what));
      help.appendChild(grid);
    }
    help.appendChild(el('div', 'dlc-sub', 'Riding: H headlight · L horn. Every key works while a drawer is open.', { style: { marginTop: '12px' } }));
  }
  function setHelp(on) {
    help.hidden = !on;
    helpBtn.setAttribute('aria-expanded', String(Boolean(on)));
  }

  // ---- drawer shell ------------------------------------------------------------------------------------------------------
  const drawer = shield(el('aside', 'dlc-panel dlc-ui-drawer', null, { role: 'dialog', 'aria-label': 'Drawer' }));
  drawer.setAttribute('aria-hidden', 'true');
  const dHead = el('div', 'dlc-ui-dhead');
  const dIcon = el('span', null, null, { style: { display: 'contents' } });
  const dTitleWrap = el('div', 'dlc-grow');
  const dTitle = el('h2', 'dlc-h', '');
  const dSub = el('div', 'dlc-sub', '');
  dTitleWrap.append(dTitle, dSub);
  const closeBtn = mkBtn(null, { cls: 'dlc-ui-icon', icon: 'close', title: 'Close (Esc)', aria: 'Close drawer', onClick: () => setDrawer(null) });
  dHead.append(dIcon, dTitleWrap, closeBtn);
  const dBody = el('div', 'dlc-ui-dbody dlc-scroll');
  drawer.append(dHead, dBody);
  const sections = new Map();
  for (const d of DRAWERS) {
    const sec = el('section', null, null, { id: `dlc-ui-drawer-${d.id}` });
    sec.hidden = true;
    dBody.appendChild(sec);
    sections.set(d.id, sec);
  }

  // ======================================================================================================================
  // Play & Explore
  // ======================================================================================================================
  let minimap = null;
  {
    const sec = sections.get('play');
    const player = el('div', 'dlc-ui-player');
    const orb = el('div', 'dlc-ui-orb');
    const info = el('div', 'dlc-grow');
    const nameRow = el('div', 'dlc-row', null, { style: { gap: '7px' } });
    const modeTitle = el('div', 'dlc-card-title', '', { style: { fontSize: '15.5px' } });
    const who = el('span', 'dlc-chip', '');
    nameRow.append(modeTitle, who);
    const hints = el('div', 'dlc-ui-hints');
    info.append(nameRow, hints);
    const exitBtn = mkBtn('Orbit', { cls: 'sm ghost', kbd: 'Esc', title: 'Leave the avatar and return to the free orbit camera', onClick: () => lc.exitToOrbit?.() });
    player.append(orb, info, exitBtn);
    sec.appendChild(player);

    h2(sec, 'Step in');
    const grid = el('div', 'dlc-ui-modes');
    const modeBtns = {};
    const addMode = (id, label, icon, kbd, title, onClick) => {
      const b = mkToggle(label, { cls: 'dlc-ui-mode', icon, iconSize: 21, kbd, title, onClick });
      grid.appendChild(b);
      modeBtns[id] = b;
      return b;
    };
    addMode('walk', 'Walk', 'walk', 'V', 'Explore on foot (V)', () => lc.toggleAvatar?.());
    addMode('scooter', 'Scooter', 'scooter', 'G', 'Ride the electric scooter (G)', () => lc.toggleActiva?.());
    addMode('bicycle', 'Bicycle', 'bicycle', 'J', 'Ride the lakeside bicycle (J)', () => ride('bicycle', 'bicycle'));
    addMode('golfCart', 'Garden Cart', 'cart', 'U', 'Drive the electric garden cart (U)', () => ride('golfCart', 'garden cart'));
    addMode('boat', 'Boat', 'boat', 'B', 'Take a boat out on the lake (B)', () => lc.toggleBoat?.());
    addMode('tram', 'Tram', 'tram', 'T', 'Ride the Sakura tram loop (T)', () => lc.toggleTram?.());
    const avatarBtn = mkBtn('Avatar', { cls: 'dlc-ui-mode', icon: 'people', iconSize: 21, kbd: 'P', title: 'Switch to the next avatar (P)', onClick: switchAvatar });
    const camBtn = mkBtn('Camera', { cls: 'dlc-ui-mode', icon: 'camera', iconSize: 21, kbd: 'C', title: 'Change the camera view (C)', onClick: cycleCamera });
    grid.append(avatarBtn, camBtn);
    sec.appendChild(grid);
    const livingBtn = mkToggle('Avatars of Vrindavan & Gokul', { cls: 'dlc-ui-toggle dlc-ui-living', icon: 'people', kbd: 'X', title: 'Krishna, Balram, the villagers, cows and peacocks: on or off (X)', onClick: () => city.setAvatarsVisible?.(!city.avatarsVisible) });
    sec.appendChild(livingBtn);
    syncers.push(() => setAttr(livingBtn, 'aria-pressed', S.living));

    // vehicle colours (vehicles module; the scooter falls back to the controller's own paint list)
    const paintHead = h2(sec, 'Vehicle colours');
    const paintBox = el('div', 'dlc-col', null, { style: { gap: '0' } });
    sec.appendChild(paintBox);
    const picked = {};
    const VEH = [['scooter', 'Scooter'], ['bicycle', 'Bicycle'], ['golfCart', 'Garden cart']];
    const paintOptions = (kind) => {
      const list = call(() => mods().vehicles?.colours?.(kind), null);
      if (Array.isArray(list) && list.length) return { list, viaModule: true };
      if (kind === 'scooter' && lc.activa?.getColorOptions) {
        return { list: lc.activa.getColorOptions().map((o) => ({ id: o.id, label: o.label, hex: o.color, unlocked: true, active: lc.activa.colorKey === o.id })), viaModule: false };
      }
      return { list: [], viaModule: false };
    };
    const renderPaint = () => {
      paintBox.replaceChildren();
      for (const [kind, label] of VEH) {
        const { list, viaModule } = paintOptions(kind);
        if (!list.length) continue;
        const row = el('div', 'dlc-ui-paint');
        row.appendChild(el('span', null, label));
        for (const c of list) {
          const locked = c.unlocked === false;
          const dot = el('button', 'dlc-ui-dot', null, { type: 'button', title: locked ? `${c.label} — earn it in the Passport` : c.label, 'aria-label': `${label} colour ${c.label}` });
          dot.appendChild(el('i', null, null, { style: { background: c.hex } }));
          dot.disabled = locked;
          dot.setAttribute('aria-pressed', String(Boolean(c.active ?? (picked[kind] === c.id))));
          dot.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (viaModule) mods().vehicles?.setColour?.(kind, c.id); else { lc.activa.setColor(c.id); lc._syncUI?.(); }
            picked[kind] = c.id;
            viewer.dirty = true;
            dot.blur();
            focusCanvas();
            renderPaint();
          };
          row.appendChild(dot);
        }
        paintBox.appendChild(row);
      }
      paintHead.hidden = !paintBox.childElementCount;
    };

    // >>> dream-cricket: walk out to bat at Himshikhar, or watch a spell (the module builds only when asked)
    if (mods().cricket) {
      h2(sec, 'Cricket at Himshikhar');
      const card = el('div', 'dlc-card');
      card.append(el('div', 'dlc-card-title', 'Batting simulator'), el('div', 'dlc-sub', 'Face a real run-up from the batter\u2019s eyes. Bat with keys, a swipe, or your body in front of the camera.'));
      const row = el('div', 'dlc-ui-chips');
      row.append(
        mkBtn('Bat at Himshikhar', { cls: 'sm primary', title: 'Walk out to bat', onClick: () => { setDrawer(null); mods().cricket?.enter('bat'); } }),
        mkBtn('Stadium tour', { cls: 'sm', title: 'Watch a spell from every angle', onClick: () => { setDrawer(null); mods().cricket?.enter('tour'); } }),
      );
      card.appendChild(row);
      sec.appendChild(card);
    }
    // <<< dream-cricket

    h2(sec, 'Map');
    minimap = createMinimap(ctx, (i) => fastTravel(dream.fastTravel[i]));
    sec.appendChild(minimap.el);
    const legend = el('div', 'dlc-ui-legend');
    for (const [col, text] of [['#f6dfae', 'You'], ['#e9a6a0', 'Quest'], ['#ffffff', 'Residents'], ['#9fc9e6', 'Rides'], ['#eeb0a2', 'New homes']]) {
      const item = el('span');
      item.append(el('i', null, null, { style: { background: col } }), document.createTextNode(text));
      legend.appendChild(item);
    }
    sec.appendChild(legend);

    if (dream.fastTravel?.length) {
      h2(sec, 'Fast travel');
      const chips = el('div', 'dlc-ui-chips');
      for (const ft of dream.fastTravel) chips.appendChild(mkBtn(ft.label.split(' \u00b7 ')[0], { cls: 'sm', title: `Travel to ${ft.label}`, onClick: () => fastTravel(ft) }));
      sec.appendChild(chips);
    }

    h2(sec, 'Quest book & passport');
    const questBox = el('div', 'dlc-ui-quests');
    sec.appendChild(questBox);
    const gp = mods().gameplay;
    let mounted = false;
    if (gp?.mountPanel) mounted = call(() => { gp.mountPanel(questBox); return true; }, false);
    if (!mounted || !questBox.childElementCount) {
      questBox.replaceChildren(mkNote('Quests are resting', 'The quest book and passport will open here. Until then the whole city is yours to wander in Free Roam.'));
    }

    let lastHints = '';
    syncers.push((s) => {
      const info2 = MODE_INFO[s.mode] || MODE_INFO.orbit;
      setText(modeTitle, info2.title);
      if (orb.dataset.icon !== info2.icon) { orb.dataset.icon = info2.icon; orb.replaceChildren(glyph(info2.icon, 22)); }
      setText(who, s.avatar);
      who.hidden = !s.avatar || s.mode === 'orbit';
      if (lastHints !== s.mode) {
        lastHints = s.mode;
        hints.replaceChildren();
        for (const [key, what] of info2.hints) {
          const item = el('span');
          item.append(el('span', 'dlc-kbd', key), document.createTextNode(what));
          hints.appendChild(item);
        }
      }
      exitBtn.hidden = s.mode === 'orbit';
      for (const id of Object.keys(modeBtns)) setAttr(modeBtns[id], 'aria-pressed', s.mode === id || (id === 'walk' && s.mode === 'seated'));
      const hasRides = Boolean(mods().vehicles?.toggleRide);
      setAttr(modeBtns.bicycle, 'aria-disabled', !hasRides);
      setAttr(modeBtns.golfCart, 'aria-disabled', !hasRides);
    });
    syncers.push((s, opened) => { if (opened === 'play') { renderPaint(); mods().gameplay?.syncPanel?.(); minimap.draw(); } });
  }

  // ======================================================================================================================
  // Atmosphere & Modes
  // ======================================================================================================================
  {
    const sec = sections.get('atmosphere');
    const clock = el('div', 'dlc-ui-clock');
    const clockTime = el('b', null, '');
    const clockGrade = el('span', 'dlc-sub', '');
    clock.append(clockTime, clockGrade);
    const rangeWrap = el('div', 'dlc-ui-range');
    const range = el('input', 'dlc-range', null, { type: 'range', min: '5', max: '22.5', step: '0.1', 'aria-label': 'Time of day' });
    range.oninput = () => { lc.setTimeOfDay?.(Number(range.value)); paintClock(Number(range.value)); };
    range.onchange = () => { range.blur(); focusCanvas(); sync(); };
    rangeWrap.appendChild(range);
    const ticks = el('div', 'dlc-ui-ticks');
    for (const t of ['5 am', '9', 'noon', '3', '6 pm', '10:30']) ticks.appendChild(el('span', null, t));
    const presets = el('div', 'dlc-ui-chips');
    for (const [label, hour] of TIME_PRESETS) presets.appendChild(mkBtn(label, { cls: 'sm', title: `${label} · ${fmtHour(hour)}`, onClick: () => { lc.setTimeOfDay?.(hour); sync(); } }));
    sec.append(clock, rangeWrap, ticks, presets);
    const paintClock = (h) => {
      setText(clockTime, fmtHour(h));
      setText(clockGrade, GRADE_LABEL[viewer.gradeName] || '');
      setText(timeText, fmtHour(h));
    };

    h2(sec, 'Atmospheres');
    const cards = el('div', 'dlc-ui-atmos');
    const atmoBtns = [];
    const list = dream.atmospheres || [];
    list.forEach((a, i) => {
      const look = ATMO_LOOK[a.id] || [GRADE_LABEL[a.grade] || 'A change of light', GRADE_SWATCH[a.grade] || GRADE_SWATCH.day];
      const b = el('button', `dlc-ui-atmo${list.length % 2 && i === list.length - 1 ? ' dlc-ui-wide' : ''}`, null, { type: 'button', 'aria-pressed': 'false', title: `${a.label} · ${look[0]}` });
      b.dataset.atmo = a.id;
      b.append(el('i', null, null, { style: { background: look[1] } }), el('b', null, a.label), el('span', null, look[0]));
      b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        // The winter city also has to step back when another atmosphere takes over.
        if (!a.modes?.glacier && lc.citySnowMode) lc.setWinterSnowCityMode?.(false);
        city.setAtmosphere(a.id);
        b.blur();
        focusCanvas();
        sync();
      };
      cards.appendChild(b);
      atmoBtns.push([a, b]);
    });
    sec.appendChild(cards);
    if (!list.length) sec.appendChild(mkNote('Atmospheres are resting', 'Use the time slider and the toggles below to set the mood.'));

    h2(sec, 'Weather, festivals & story');
    const tg = el('div', 'dlc-ui-toggles');
    const T = {
      rain: mkToggle('Rain', { cls: 'dlc-ui-toggle', icon: 'rain', kbd: 'R', title: 'Monsoon rain (R)', onClick: () => lc.setRain?.(!(lc.rainTarget > 0.5)) }),
      snow: mkToggle('Snow & Christmas', { cls: 'dlc-ui-toggle', icon: 'snow', title: 'Snowy winter city with Christmas lights', onClick: () => lc.setWinterSnowCityMode?.(!lc.citySnowMode) }),
      ice: mkToggle('Glacier Ice', { cls: 'dlc-ui-toggle', icon: 'ice', kbd: 'I', title: 'Freeze or thaw every lake (I)', onClick: () => lc.toggleGlacierAll?.() }),
      diwali: mkToggle('Diwali', { cls: 'dlc-ui-toggle', icon: 'diya', kbd: 'K', title: 'Diwali festival of lights (K)', onClick: () => lc.setDiwaliMode?.(!lc.diwali?.isEnabled?.()) }),
      aurora: mkToggle('Aurora', { cls: 'dlc-ui-toggle', icon: 'aurora', kbd: 'N', title: 'Aurora night (N)', onClick: () => lc.toggleAurora?.() }),
      story: mkToggle('Story Mode', { cls: 'dlc-ui-toggle', icon: 'story', kbd: 'O', title: 'Vrindavan painterly story mode (O)', onClick: () => city.setStoryMode(!city.storyMode) }),
    };
    T.cool = mkToggle('Cool & Quiet', { cls: 'dlc-ui-toggle', icon: 'ice', title: 'Cap at 30 fps and lower pixel density so the machine stays cool and quiet', onClick: () => city.setPowerSaver(!city.powerSaver) });
    T.ultra = mkToggle('Ultra detail', { cls: 'dlc-ui-toggle', icon: 'ultra', title: 'Sharper shadows and reflections, supersampled resolution and more distant detail', onClick: () => city.setGraphicsTier?.(city.graphicsTier === 'ultra' ? 'standard' : 'ultra') });
    tg.append(T.rain, T.snow, T.ice, T.diwali, T.aurora, T.story, T.cool, T.ultra);
    sec.appendChild(tg);
    // >>> dream-story: Story & Character Studio (episodes, captions, character sliders) next to the Story Mode toggle
    if (city.modules?.story?.mountPanel) {
      const fStory = mkFold(sec, 'Story & Character Studio', 'Krishna & Balram');
      call(() => city.modules.story.mountPanel(fStory.body));
    }
    // <<< dream-story
    sec.appendChild(el('div', 'dlc-ui-hints', 'Ultra detail needs a strong graphics card; Cool & Quiet suits laptops on battery.'));

    h2(sec, 'Fine tuning');
    // light mood (the legacy mood grid)
    const fMood = mkFold(sec, 'Light mood');
    const moodSeg = el('div', 'dlc-ui-chips');
    const moodBtns = new Map();
    for (const id of ['day', 'golden', 'sunset', 'dusk', 'night', 'aurora', 'overcast']) {
      const b = mkToggle(GRADE_LABEL[id].replace(' night', ''), {
        cls: 'sm',
        onClick: () => {
          if (lc.diwali?.isEnabled?.()) lc._diwaliUserOverrodeGrade = true;
          viewer.setGrade?.(id);
          lc.updateLighting?.(id);
          lc._syncUI?.();
          viewer.dirty = true;
          sync();
        },
      });
      moodSeg.appendChild(b);
      moodBtns.set(id, b);
    }
    fMood.body.appendChild(moodSeg);

    // winter (the legacy glacier popover)
    const fWinter = mkFold(sec, 'Winter & glacier');
    const swDecor = mkSwitch('Christmas lights & trees', (on) => lc.setChristmasDecor?.(on));
    const swSnowfall = mkSwitch('Snowfall', (on) => lc.setWinterSnowfall?.(on));
    fWinter.body.append(swDecor, swSnowfall, el('div', 'dlc-ui-lbl', 'Freeze each water body'));
    const lakeGrid = el('div', 'dlc-ui-swgrid');
    const lakeSw = new Map();
    for (const [id, label] of LAKE_ROWS) {
      const sw = mkSwitch(label, (on) => lc.setLakeFrozen?.(id, on));
      lakeGrid.appendChild(sw);
      lakeSw.set(id, sw);
    }
    const lakeAll = el('div', 'dlc-ui-chips');
    lakeAll.append(
      mkBtn('Freeze all', { cls: 'sm', onClick: () => { lc.setLakeFrozen?.('all', true); sync(); } }),
      mkBtn('Thaw all', { cls: 'sm', onClick: () => { lc.setLakeFrozen?.('all', false); sync(); } }),
    );
    fWinter.body.append(lakeGrid, lakeAll);

    // Diwali (the legacy festival popover)
    const fDiwali = mkFold(sec, 'Diwali details');
    const scopeSeg = mkSeg([['grand', 'City-wide'], ['palace', 'Palaces only']], (id) => lc.setDiwaliScope?.(id), 'is-block');
    const crowdSeg = mkSeg([['solo', 'Solo'], ['intimate', '6'], ['festive', '12'], ['grand', '16']], (id) => lc.setDiwaliOption?.('crowdDensity', id), 'is-block');
    const crackSeg = mkSeg([['calm', 'Calm'], ['vibrant', 'Vibrant'], ['grand', 'Grand']], (id) => lc.setDiwaliOption?.('crackerIntensity', id), 'is-block');
    const optGrid = el('div', 'dlc-ui-swgrid');
    const optSw = new Map();
    for (const [key, label] of DIWALI_OPTS) {
      const sw = mkSwitch(label, (on) => lc.setDiwaliOption?.(key, on));
      optGrid.appendChild(sw);
      optSw.set(key, sw);
    }
    fDiwali.body.append(scopeSeg.el, el('div', 'dlc-ui-lbl', 'Festive guests'), crowdSeg.el, el('div', 'dlc-ui-lbl', 'Sparkle'), crackSeg.el, optGrid);

    // city life & sound, studio look-dev
    const fLife = mkFold(sec, 'City life & sound');
    const swSound = mkSwitch('Ambient sound', (on) => { lc.audio?.setEnabled?.(on); lc._syncUI?.(); });
    const swResidents = mkSwitch('Residents out and about', (on) => lc.setResidentsVisible?.(on));
    const paverSeg = mkSeg([['grey', 'Grey stone'], ['red', 'Terracotta']], (id) => lc.setSantoriniPaverMode?.(id), 'is-block');
    fLife.body.append(swSound, swResidents, el('div', 'dlc-ui-lbl', 'Blue-and-white alley paving'), paverSeg.el);

    const fLook = mkFold(sec, 'Look development');
    const lookSel = el('select', 'dlc-select', null, { 'aria-label': 'Diagnostic look-development view' });
    for (const [value, label] of LOOKDEV) lookSel.add(new Option(label, value));
    lookSel.onchange = () => { viewer.setDebugView?.(lookSel.value); lookSel.blur(); focusCanvas(); };
    fLook.body.append(el('div', 'dlc-sub', 'Diagnostic material views for lighting and surface checks.'), lookSel);

    syncers.push((s) => {
      paintClock(s.hour);
      if (document.activeElement !== range) range.value = String(Math.min(22.5, Math.max(5, s.hour)));
      for (const [a, b] of atmoBtns) {
        const m = a.modes || {};
        const on = s.atmo === a.id && s.rain === Boolean(m.rain) && s.snow === Boolean(m.glacier) && s.diwali === Boolean(m.diwali) && s.aurora === Boolean(m.aurora) && s.story === Boolean(m.story);
        setAttr(b, 'aria-pressed', on);
      }
      setAttr(T.rain, 'aria-pressed', s.rain);
      setAttr(T.snow, 'aria-pressed', s.snow);
      setAttr(T.ice, 'aria-pressed', s.ice);
      setAttr(T.diwali, 'aria-pressed', s.diwali);
      setAttr(T.aurora, 'aria-pressed', s.aurora);
      setAttr(T.story, 'aria-pressed', s.story);
      setAttr(T.cool, 'aria-pressed', Boolean(city.powerSaver));
      setAttr(T.ultra, 'aria-pressed', city.graphicsTier === 'ultra');
      for (const [id, b] of moodBtns) setAttr(b, 'aria-pressed', s.grade === id);
      setText(fMood.hint, GRADE_LABEL[s.grade] || '');
      setAttr(swSound, 'aria-checked', s.audio);
      setAttr(swResidents, 'aria-checked', s.residents);
      paverSeg.set(s.paver);
      setText(fLife.hint, s.audio ? 'Sound on' : 'Muted');
      if (openId !== 'atmosphere') return;
      const w = call(() => lc.getWinterSnowState?.(), null) || {};
      setAttr(swDecor, 'aria-checked', Boolean(w.christmasDecor));
      setAttr(swSnowfall, 'aria-checked', Boolean(w.snowfall));
      let frozen = 0;
      for (const [id, sw] of lakeSw) { const f = Boolean(s.lakes?.[id]); frozen += f ? 1 : 0; setAttr(sw, 'aria-checked', f); }
      setText(fWinter.hint, s.snow ? 'Snowy city' : frozen ? `${frozen} frozen` : '');
      const d = call(() => lc.getDiwaliState?.(), null) || {};
      scopeSeg.set(d.scope === 'palace' ? 'palace' : 'grand');
      crowdSeg.set(d.crowdDensity || 'festive');
      crackSeg.set(d.crackerIntensity || 'grand');
      for (const [key, sw] of optSw) setAttr(sw, 'aria-checked', Boolean(d[key]));
      setText(fDiwali.hint, s.diwali ? 'Festival on' : '');
      const dbg = lc.debugSel?.value;
      if (dbg && document.activeElement !== lookSel && lookSel.value !== dbg) lookSel.value = dbg;
    });
  }

  // ======================================================================================================================
  // City & Homes
  // ======================================================================================================================
  {
    const sec = sections.get('homes');
    const sub = mkSeg([['homes', 'Homes'], ['places', 'Palaces & places'], ['interiors', 'Interiors']], (id) => { subId = id; showSub(); }, 'is-block');
    sub.el.style.marginTop = '14px';
    sec.appendChild(sub.el);
    let subId = 'homes';
    const panes = { homes: el('div'), places: el('div'), interiors: el('div') };
    const showSub = () => { for (const [id, p] of Object.entries(panes)) p.hidden = id !== subId; sub.set(subId); dBody.scrollTop = 0; };
    sec.append(panes.homes, panes.places, panes.interiors);

    // -- homes directory
    const homes = dream.homes || [];
    let filter = 'all';
    let district = '';
    let query = '';
    let activeHome = null;
    const chipRow = el('div', 'dlc-ui-filter');
    const fSeg = mkSeg([
      ['all', `All ${homes.length}`],
      ['flagship', `Flagship ${homes.filter((h) => h.flagship).length}`],
      ['new', `New designs ${homes.filter((h) => h.isNew).length}`],
    ], (id) => { filter = id; renderHomes(); }, 'is-block');
    fSeg.el.style.flex = '1 1 auto';
    chipRow.appendChild(fSeg.el);
    const row2 = el('div', 'dlc-ui-filter', null, { style: { marginTop: '0' } });
    const distSel = el('select', 'dlc-select', null, { 'aria-label': 'Filter homes by district' });
    distSel.add(new Option('All districts', ''));
    for (const d of [...new Set(homes.map((h) => h.district).filter(Boolean))]) distSel.add(new Option(d, d));
    distSel.onchange = () => { district = distSel.value; renderHomes(); distSel.blur(); focusCanvas(); };
    const search = el('input', 'dlc-input', null, { type: 'search', placeholder: 'Search homes', 'aria-label': 'Search homes', autocomplete: 'off', spellcheck: false });
    search.oninput = () => { query = search.value.trim().toLowerCase(); renderHomes(); };
    search.onkeydown = (e) => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); search.blur(); focusCanvas(); } };
    row2.append(distSel, search);
    const homeList = el('div', 'dlc-list');
    panes.homes.append(chipRow, row2, homeList);

    const homeTitle = (h) => {
      if (!h.title || h.title === h.id) return `${h.district || titleCase(h.design)} Bungalow`;
      const parts = h.title.split(' \u00b7 ');
      return parts.length > 1 && parts[parts.length - 1].toLowerCase() === String(h.district || '').toLowerCase() ? parts.slice(0, -1).join(' \u00b7 ') : h.title;
    };
    const homeFloors = (h) => {
      if (h.hero) {
        // the front garden plus the scene's own indoor walk spots (visitHome treats any non-numeric view as the garden)
        const spots = (viewer.data?.walk?.floors || []).filter((f) => f.position && f.floor >= 0 && f.floor < 2);
        return [{ floor: 'garden', label: 'Walk in at the front garden', short: 'Garden' }, ...spots.map((f) => ({ floor: f.floor, label: ['Ground Floor', 'Upper Floor'][f.floor] })),
          ...(h.terrace?.pos ? [{ floor: 2, label: h.terrace.label || 'Roof Terrace', short: 'Terrace' }] : [])];
      }
      const placed = (lc.villas?.showcasePlacements || []).find((p) => p.id === h.id);
      const walkable = placed ? (placed.walkFloors || []).map((f) => f.floor) : null;
      // a home without a streamed showcase interior (Pebble Cove) still has an open ground floor to step into
      if (!placed && !(h.floors || []).length) return [{ floor: 0, label: 'Ground Floor', short: 'Walk in' }];
      return (h.floors || []).filter((f) => !walkable || walkable.includes(f.floor));
    };
    const visit = async (h, view, b) => {
      b.classList.add('is-busy');
      let ok = false;
      try { ok = await city.visitHome(h.id, view); } catch (err) { console.error('[dream-ui] visitHome', err); }
      if (disposed) return;
      b.classList.remove('is-busy');
      if (!ok) { toast('That part of the home is not open yet'); return; }
      activeHome = h.id;
      for (const card of homeList.children) card.classList.toggle('is-active', card.dataset.home === activeHome);
      travelDone();
    };
    const homeCards = homes.map((h) => {
      const card = el('div', 'dlc-card dlc-ui-home');
      card.dataset.home = h.id;
      const head = el('div', 'dlc-ui-hhead');
      head.appendChild(el('div', 'dlc-card-title', homeTitle(h)));
      const badges = el('div', 'dlc-ui-badges');
      if (h.isNew) badges.appendChild(el('span', 'dlc-chip sage', 'New'));
      if (h.flagship) badges.appendChild(el('span', 'dlc-chip gold', 'Flagship'));
      head.appendChild(badges);
      card.appendChild(head);
      if (h.subtitle) card.appendChild(el('div', 'dlc-sub', h.subtitle, { style: { marginTop: '2px' } }));
      const tags = el('div', 'dlc-ui-tags');
      if (h.district) tags.appendChild(el('span', 'dlc-chip', h.district));
      if (h.design) tags.appendChild(el('span', 'dlc-chip', titleCase(h.design)));
      tags.appendChild(el('span', 'dlc-chip', h.hero ? 'Your home' : h.boundary === 'compound' ? 'Walled compound' : 'Open garden'));
      card.appendChild(tags);
      const go = el('div', 'dlc-ui-go');
      const ext = mkBtn('Exterior', { cls: 'sm', title: `See ${homeTitle(h)} from the garden`, onClick: () => visit(h, 'exterior', ext) });
      ext.dataset.view = 'exterior';
      go.appendChild(ext);
      for (const f of homeFloors(h)) {
        const b = mkBtn(f.short || FLOOR_SHORT[f.floor] || f.label, { cls: 'sm', title: `Walk in · ${f.label}`, onClick: () => visit(h, f.floor, b) });
        b.dataset.view = String(f.floor);
        go.appendChild(b);
      }
      card.appendChild(go);
      return [h, card, `${h.title} ${h.subtitle || ''} ${h.district} ${h.design}`.toLowerCase()];
    });
    const emptyNote = mkNote('No homes match', 'Try another filter, district or search word.');
    function renderHomes() {
      fSeg.set(filter);
      const show = homeCards.filter(([h, , text]) => (filter === 'all' || (filter === 'flagship' && h.flagship) || (filter === 'new' && h.isNew))
        && (!district || h.district === district) && (!query || text.includes(query)));
      homeList.replaceChildren(...show.map(([, card]) => card));
      if (!show.length) homeList.appendChild(homes.length ? emptyNote : mkNote('Homes are resting', 'The home directory will appear here.'));
    }
    renderHomes();

    // -- palaces, Vrindavan and landmarks
    const places = panes.places;
    const placeCard = (title, subtitle) => {
      const card = el('div', 'dlc-card dlc-ui-home');
      card.appendChild(el('div', 'dlc-card-title', title, { style: { fontSize: '15px' } }));
      if (subtitle) card.appendChild(el('div', 'dlc-sub', subtitle, { style: { margin: '2px 0 9px' } }));
      const chips = el('div', 'dlc-ui-chips');
      card.appendChild(chips);
      return { card, chips };
    };
    const ftById = (id) => (dream.fastTravel || []).find((f) => f.id === id);
    const ftChip = (ft, label) => mkBtn(label || ft.label.split(' \u00b7 ')[0], { cls: 'sm', title: `Travel to ${ft.label}`, onClick: () => fastTravel(ft) });
    const used = new Set();
    h2(places, 'Living palaces');
    const palaceList = el('div', 'dlc-list');
    const raj = dream.mahals?.rajNiwas || spec.heritage?.tajLakePalace;
    if (raj?.center) {
      const { card, chips } = placeCard('Raj Niwas', 'Lake palace with a charbagh garden, courtyards and a darbar hall');
      chips.appendChild(mkBtn('Exterior', { cls: 'sm primary', onClick: () => { if (!showPreset('dream_raj_niwas_lanterns')) viewLandmark(raj.center, 'Raj Niwas', 62); } }));
      const ft = ftById('ft-raj');
      if (ft) { used.add(ft.id); chips.appendChild(ftChip(ft, 'Causeway')); }
      if (lc.goToPalaceSpot) for (const [id, label] of PALACE_SPOTS) chips.appendChild(mkBtn(label, { cls: 'sm', onClick: () => { lc.goToPalaceSpot(id); travelDone(); } }));
      palaceList.appendChild(card);
    }
    const surya = dream.mahals?.suryaMahal || spec.heritage?.leelaPalace;
    if (surya?.center) {
      const { card, chips } = placeCard('Surya Mahal', 'Royal water palace with fountains and a rangoli court');
      chips.appendChild(mkBtn('Exterior', { cls: 'sm primary', onClick: () => { if (!showPreset('dream_surya_mahal_court')) viewLandmark(surya.center, 'Surya Mahal', 54); } }));
      const ft = ftById('ft-surya');
      if (ft) { used.add(ft.id); chips.appendChild(ftChip(ft, 'Forecourt')); }
      if (lc.goToPalaceSpot) chips.appendChild(mkBtn('Leela court', { cls: 'sm', onClick: () => { lc.goToPalaceSpot('surya-mahal'); travelDone(); } }));
      palaceList.appendChild(card);
    }
    places.appendChild(palaceList);
    const vr = dream.vrindavan;
    if (vr) {
      h2(places, 'Vrindavan');
      const { card, chips } = placeCard(cleanName(vr.mandir?.name) || 'Krishna Mandir', 'Temple garden with the lotus kund, flower groves and the Yamuna ghat');
      const views = [['dream_vrindavan_axis', 'Garden axis'], ['dream_mandir_kund_mirror', 'Kund mirror'], ['dream_mandir_aerial', 'From above']];
      let first = true;
      for (const [id, label] of views) {
        if (!(spec.presets || []).some((p) => p.id === id)) continue;
        chips.appendChild(mkBtn(label, { cls: first ? 'sm primary' : 'sm', title: `View · ${label}`, onClick: () => showPreset(id) }));
        first = false;
      }
      for (const [id, label] of [['ft-vrindavan', 'Torana gate'], ['ft-ghat', 'Yamuna ghat']]) {
        const ft = ftById(id);
        if (ft) { used.add(ft.id); chips.appendChild(ftChip(ft, label)); }
      }
      if (vr.mandir?.aartiSpot) chips.appendChild(mkBtn('Mandapa steps', { cls: 'sm', title: 'Walk to the temple steps', onClick: () => fastTravel({ pos: [vr.mandir.aartiSpot[0] - 6, vr.mandir.aartiSpot[1]], yaw: -Math.PI / 2, label: 'Mandapa steps' }) }));
      places.appendChild(card);
    }
    const neel = dream.restaurant;
    if (neel) {
      h2(places, 'Lakeside dining');
      const { card, chips } = placeCard(neel.name || 'Café Neel Sarovar', neel.subtitle || 'Lakeside verandah café');
      let first = true;
      for (const [id, label] of [['dream_neel_verandah', 'Verandah'], ['dream_neel_interior', 'Peacock hall'], ['dream_neel_dusk', 'Dusk from the water']]) {
        if (!(spec.presets || []).some((p) => p.id === id)) continue;
        chips.appendChild(mkBtn(label, { cls: first ? 'sm primary' : 'sm', title: `View · ${label}`, onClick: () => showPreset(id) }));
        first = false;
      }
      const ft = ftById('ft-neel');
      if (ft) { used.add(ft.id); chips.appendChild(ftChip(ft, 'Walk in')); }
      places.appendChild(card);
    }
    const rest = (dream.fastTravel || []).filter((f) => !used.has(f.id));
    if (rest.length) {
      h2(places, 'Around the city');
      const chips = el('div', 'dlc-ui-chips');
      for (const ft of rest) chips.appendChild(ftChip(ft));
      places.appendChild(chips);
    }
    if (spec.landmarks?.length) {
      h2(places, 'Landmark views');
      const chips = el('div', 'dlc-ui-chips');
      for (const lm of spec.landmarks) chips.appendChild(mkBtn(cleanName(lm.name), { cls: 'sm', title: `View ${lm.name}`, onClick: () => viewLandmark(lm.pos, lm.name) }));
      places.appendChild(chips);
    }

    // -- interior themes (the viewer's finish presets: one click re-dresses the hero bungalow and the showcase homes)
    const interiors = panes.interiors;
    const groups = viewer.data?.finishOptions || [];
    const themes = viewer.data?.finishPresets || [];
    const themeBtns = [];
    const roomDots = [];
    const remember = () => {
      try { localStorage.setItem(`floorforge:themes:${viewer.data?.planHash}`, JSON.stringify(viewer.finishChoices)); } catch { /* storage disabled */ }
    };
    const applyFinish = (changes) => {
      call(() => viewer.setFinishes?.(changes));
      remember();
      viewer.dirty = true;
      sync();
    };
    if (groups.length && viewer.setFinishes) {
      if (themes.length) {
        h2(interiors, 'Interior themes');
        interiors.appendChild(el('div', 'dlc-sub', 'One click re-dresses every furnished home — walls, joinery, fabrics and accents.', { style: { marginBottom: '9px' } }));
        const list = el('div', 'dlc-list');
        for (const t of themes) {
          const b = mkToggle(t.label, { cls: 'dlc-ui-theme', title: `Apply ${t.label}`, onClick: () => applyFinish(Object.fromEntries(groups.map((g) => [g.id, t.id]))) });
          const strip = el('span');
          for (const c of t.colors || []) strip.appendChild(el('i', null, null, { style: { background: c } }));
          b.appendChild(strip);
          b.dataset.theme = t.id;
          list.appendChild(b);
          themeBtns.push([t.id, b]);
        }
        interiors.appendChild(list);
      }
      h2(interiors, themes.length ? 'Room by room' : 'Finishes');
      for (const gr of groups) {
        const row = el('div', 'dlc-ui-room');
        row.appendChild(el('span', null, gr.label));
        for (const o of gr.options || []) {
          const dot = el('button', 'dlc-ui-dot', null, { type: 'button', title: `${gr.label} · ${o.label}`, 'aria-label': `${gr.label}: ${o.label}`, 'aria-pressed': 'false' });
          dot.appendChild(el('i', null, null, { style: { background: o.color } }));
          dot.onclick = (e) => { e.preventDefault(); e.stopPropagation(); applyFinish({ [gr.id]: o.id }); dot.blur(); focusCanvas(); };
          row.appendChild(dot);
          roomDots.push([gr.id, o.id, dot]);
        }
        interiors.appendChild(row);
      }
    } else {
      interiors.appendChild(el('div', null, null, { style: { height: '14px' } }));
      interiors.appendChild(mkNote('Curated interiors', 'This city is dressed in its curated palette; alternative themes are not part of this scene.'));
    }

    showSub();
    syncers.push((s, opened) => {
      if (openId !== 'homes') return;
      if (opened === 'homes') renderHomes();
      const fc = viewer.finishChoices || {};
      for (const [id, b] of themeBtns) setAttr(b, 'aria-pressed', groups.every((g) => fc[g.id] === id));
      for (const [gid, oid, dot] of roomDots) setAttr(dot, 'aria-pressed', fc[gid] === oid);
    });
  }

  // ======================================================================================================================
  // Cinema Studio
  // ======================================================================================================================
  {
    const sec = sections.get('cinema');
    const box = el('div', 'dlc-ui-cinema', null, { style: { paddingTop: '14px' } });
    sec.appendChild(box);
    const cin = mods().cinema;
    let mounted = false;
    if (cin?.mountPanel) mounted = call(() => { cin.mountPanel(box); return true; }, false);
    if (!mounted || !box.childElementCount) {
      // Stand-in while the studio module is away: clean captures and the postcard views still work.
      box.replaceChildren(mkNote('The studio is being set up', 'Camera rails, the path editor and the keyframe timeline will open here. Postcard views and Clean Cinema Mode are ready now.'));
      const row = el('div', 'dlc-ui-chips', null, { style: { marginTop: '12px' } });
      row.appendChild(mkBtn('Clean Cinema Mode', { cls: 'primary', icon: 'frame', kbd: 'Z', onClick: () => city.setCleanCinema(true) }));
      box.appendChild(row);
      const ids = new Set(dream.cinema?.postcardIds || []);
      const all = spec.presets || [];
      for (const [title, list] of [['Dream postcards', all.filter((p) => ids.has(p.id))], ['City postcards', all.filter((p) => !ids.has(p.id))]]) {
        if (!list.length) continue;
        h2(box, title);
        const chips = el('div', 'dlc-ui-chips');
        for (const p of list) chips.appendChild(mkBtn(p.label, { cls: 'sm', onClick: () => { lc.applyPreset?.(p.id); if (narrow) setDrawer(null); sync(); } }));
        box.appendChild(chips);
      }
    }
    syncers.push((s, opened) => { if (opened === 'cinema') mods().cinema?.syncPanel?.(); });
  }

  shell.append(bar, drawer, help, toasts);

  // ---- legacy Lake City chrome: the toolbar is replaced, the context prompt and the HUD card are re-skinned -----------------
  const toolbarDisplay = lc.toolbar ? [lc.toolbar.style.getPropertyValue('display'), lc.toolbar.style.getPropertyPriority('display')] : null;
  if (lc.toolbar) lc.toolbar.style.setProperty('display', 'none', 'important');
  lc.uiRoot?.classList.add('dlc-ui-legacy');

  // ---- state -------------------------------------------------------------------------------------------------------------
  const S = { mode: 'orbit', avatar: '', hour: 12, grade: 'day', rain: false, snow: false, ice: false, diwali: false, aurora: false, story: false, challenge: false, atmo: null, audio: true, residents: true, paver: 'grey', lakes: null };
  function readState() {
    S.mode = call(() => city.playerMode(), 'orbit') || 'orbit';
    const preset = lc.avatar?.preset;
    S.avatar = preset ? (preset === 'nathan' ? (spec.avatar?.name || 'Nathan') : titleCase(preset)) : '';
    S.hour = Number.isFinite(lc.timeOfDay) ? lc.timeOfDay : 12;
    S.grade = viewer.gradeName || 'day';
    S.rain = lc.rainTarget > 0.5;
    S.snow = Boolean(lc.citySnowMode);
    S.lakes = call(() => lc.getLakeFrozenState?.(), null) || null;
    S.ice = Boolean(S.lakes) && MAIN_LAKES.every((id) => Boolean(S.lakes[id]));
    S.diwali = Boolean(lc.diwali?.isEnabled?.());
    S.aurora = S.grade === 'aurora';
    S.story = Boolean(city.storyMode);
    S.challenge = Boolean(city.challengeMode);
    S.living = Boolean(city.avatarsVisible);
    S.atmo = city.atmosphereId || null;
    S.audio = Boolean(lc.audio?.enabled);
    S.residents = lc.residentsVisible !== false;
    S.paver = lc.santoriniPaverMode === 'red' ? 'red' : 'grey';
    let sig = `${S.mode}|${S.avatar}|${S.hour.toFixed(2)}|${S.grade}|${+S.rain}${+S.snow}${+S.ice}${+S.diwali}${+S.story}${+S.living}${+S.challenge}${+S.audio}${+S.residents}|${S.atmo}|${S.paver}|${mods().vehicles?.toggleRide ? 1 : 0}`;
    // Fine-tuning rows only matter while their drawer is open.
    if (openId === 'atmosphere') {
      if (S.lakes) for (const [id] of LAKE_ROWS) sig += S.lakes[id] ? 1 : 0;
      const d = call(() => lc.getDiwaliState?.(), null);
      if (d) sig += `|${d.scope}|${d.crowdDensity}|${d.crackerIntensity}|${DIWALI_OPTS.map(([key]) => (d[key] ? 1 : 0)).join('')}`;
      const w = call(() => lc.getWinterSnowState?.(), null);
      if (w) sig += `|${+Boolean(w.christmasDecor)}${+Boolean(w.snowfall)}|${lc.debugSel?.value || ''}`;
    } else if (openId === 'homes') {
      const fc = viewer.finishChoices;
      if (fc) for (const key in fc) sig += `|${fc[key]}`;
    }
    return sig;
  }
  function render(opened = null) {
    modeSeg.set(S.challenge ? 'challenge' : 'free');
    setAttr(chalBtn, 'aria-pressed', S.challenge);
    setAttr(avatarsBtn, 'aria-pressed', S.living);
    for (const fn of syncers) call(() => fn(S, opened));
  }
  function sync() {
    if (disposed) return;
    lastSig = readState();
    render();
  }

  // ---- drawers -----------------------------------------------------------------------------------------------------------
  function setDrawer(id) {
    if (disposed) return;
    id = id && sections.has(id) ? id : null;
    if (id === openId) return;
    openId = id;
    if (id) {
      lastId = id;
      const d = DRAWERS.find((x) => x.id === id);
      dTitle.textContent = d.label;
      dSub.textContent = d.sub;
      dIcon.replaceChildren(glyph(d.icon, 24));
      drawer.setAttribute('aria-label', d.label);
      for (const [sid, sec] of sections) sec.hidden = sid !== id;
      dBody.scrollTop = 0;
    }
    drawer.classList.toggle('is-open', Boolean(id));
    drawer.setAttribute('aria-hidden', String(!id));
    for (const [tid, b] of tabs) b.setAttribute('aria-expanded', String(tid === id));
    if (id) setHelp(false);
    lastSig = readState();
    render(id);
    layout();
    mapAcc = 1;
  }
  function toggleDrawer(id) {
    if (hidden || disposed) return;
    if (id == null) setDrawer(openId ? null : lastId);
    else setDrawer(openId === id ? null : id);
  }

  // ---- layout: host toolbar offsets, bar density tiers, bottom-sheet mode ---------------------------------------------------
  const hostBars = new Set();
  let ro = null;
  function layout() {
    if (disposed || hidden) return;
    const sr = stage.getBoundingClientRect();
    if (sr.width < 2 || sr.height < 2) return;
    let top = 0, bottom = 0;
    for (const child of stage.children) {
      if (child === canvas || child === root || child === lc.uiRoot || child.hidden) continue;
      const cs = getComputedStyle(child);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'static' || cs.position === 'relative') continue;
      const r = child.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.height > sr.height * 0.42) continue;
      // Host chrome pinned along the top edge pushes the bar down; chrome along the bottom-left keeps the drawer clear.
      if (r.top - sr.top < 48 && r.width > sr.width * 0.4) {
        top = Math.max(top, r.bottom - sr.top);
        if (ro && !hostBars.has(child)) { hostBars.add(child); ro.observe(child); }
      } else if (sr.bottom - r.bottom < 48 && r.left - sr.left < 420 && r.width > 120) {
        bottom = Math.max(bottom, sr.bottom - r.top);
        if (ro && !hostBars.has(child)) { hostBars.add(child); ro.observe(child); }
      }
    }
    narrow = sr.width < 760;
    shell.classList.toggle('is-narrow', narrow);
    shell.classList.remove('t1', 't2', 't3');
    const tiers = ['t1', 't2', 't3'];
    let tier = 0;
    const fits = () => capL.offsetWidth + capR.offsetWidth + 10 <= sr.width - 24;
    if (narrow) { shell.classList.add('t1', 't2', 't3'); tier = 3; }
    while (tier < 3 && !fits()) shell.classList.add(tiers[tier++]);
    const barH = Math.max(capL.offsetHeight, capR.offsetHeight) || 46;
    for (const node of [shell, root]) {
      node.style.setProperty('--dlc-ui-top', `${Math.round(top)}px`);
      node.style.setProperty('--dlc-ui-bottom', `${Math.round(bottom)}px`);
      node.style.setProperty('--dlc-ui-bar-h', `${barH}px`);
    }
    insetState.top = Math.round(top) + barH + 18;
    insetState.bottom = Math.round(bottom);
    insetState.left = openId && !narrow ? 392 : 0;
    // The gameplay HUD reads these to sit below the bar and beside an open drawer.
    root.style.setProperty('--dlc-hud-top', `${insetState.top + 2}px`);
    root.style.setProperty('--dlc-hud-left', `${insetState.left + 14}px`);
    root.style.setProperty('--dlc-toast-top', `${insetState.top + 4}px`);
    // Keep the centred context prompt clear of a side drawer on mid-width canvases.
    const shift = openId && !narrow && sr.width < 1240 ? Math.min(196, Math.max(0, (sr.width - 404) / 2 - 150)) : 0;
    lc.uiRoot?.style.setProperty('--dlc-ui-shift', `${Math.round(shift)}px`);
  }
  const insetState = { top: 74, bottom: 0, left: 0 };
  if (typeof ResizeObserver !== 'undefined') {
    ro = new ResizeObserver(() => layout());
    ro.observe(stage);
  }
  listen(window, 'resize', layout);

  // ---- Clean Cinema Mode -------------------------------------------------------------------------------------------------
  const savedStyles = [];
  const styleAttrs = new Map();
  let savedScroll = null;
  let hint = null;
  const setStyle = (node, prop, value) => {
    if (!node?.style) return;
    if (!styleAttrs.has(node)) styleAttrs.set(node, node.hasAttribute('style'));
    savedStyles.push([node, prop, node.style.getPropertyValue(prop), node.style.getPropertyPriority(prop)]);
    node.style.setProperty(prop, value, 'important');
  };
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'TEMPLATE', 'NOSCRIPT']);
  function hideHost() {
    savedScroll = [];
    for (let n = stage; n; n = n.parentElement) savedScroll.push([n, n.scrollLeft, n.scrollTop]);
    savedScroll.push([null, window.scrollX, window.scrollY]);
    // Everything layered over the canvas: the legacy Lake City widgets, the viewer HUD and the host's stage chrome.
    for (const child of stage.children) if (child !== canvas && child !== root && !SKIP_TAGS.has(child.tagName)) setStyle(child, 'visibility', 'hidden');
    if (lc.toolbar && !stage.contains(lc.toolbar)) setStyle(lc.toolbar, 'visibility', 'hidden');
    // The page around the stage: headers, sidebars, panels and footers.
    for (let n = stage; n.parentElement && n !== document.body; n = n.parentElement) {
      for (const sib of n.parentElement.children) if (sib !== n && !SKIP_TAGS.has(sib.tagName)) setStyle(sib, 'visibility', 'hidden');
    }
    // The stage itself fills the window (longhands only, so the exact inline values can be put back).
    const fill = {
      position: 'fixed', top: '0', right: '0', bottom: '0', left: '0', width: '100vw', height: '100vh', 'min-width': '0', 'min-height': '0', 'max-width': 'none', 'max-height': 'none',
      'margin-top': '0', 'margin-right': '0', 'margin-bottom': '0', 'margin-left': '0', 'border-top-width': '0', 'border-right-width': '0', 'border-bottom-width': '0', 'border-left-width': '0',
      'border-top-left-radius': '0', 'border-top-right-radius': '0', 'border-bottom-right-radius': '0', 'border-bottom-left-radius': '0', 'z-index': '2147483000',
    };
    for (const prop in fill) setStyle(stage, prop, fill[prop]);
    for (const node of [document.documentElement, document.body]) { setStyle(node, 'overflow-x', 'hidden'); setStyle(node, 'overflow-y', 'hidden'); }
  }
  function restoreHost() {
    for (let i = savedStyles.length - 1; i >= 0; i--) {
      const [node, prop, value, priority] = savedStyles[i];
      if (value) node.style.setProperty(prop, value, priority); else node.style.removeProperty(prop);
    }
    savedStyles.length = 0;
    for (const [node, hadAttr] of styleAttrs) if (!hadAttr && !node.getAttribute('style')) node.removeAttribute('style');
    styleAttrs.clear();
    if (savedScroll) {
      for (const [node, x, y] of savedScroll) {
        if (node) { if (node.scrollLeft !== x) node.scrollLeft = x; if (node.scrollTop !== y) node.scrollTop = y; } else if (window.scrollX !== x || window.scrollY !== y) window.scrollTo(x, y);
      }
      savedScroll = null;
    }
  }
  function nudgeViewer() {
    viewer.resized = true;
    viewer.dirty = true;
    lc.water?.invalidateReflection?.();
  }
  function setHidden(on) {
    on = Boolean(on);
    if (disposed || on === hidden) return;
    if (on) {
      setHelp(false);
      hidden = true;
      shell.classList.add('is-hidden');
      hideHost();
      hint?.remove();
      const h = el('div', 'dlc-ui-hint', 'Clean Cinema Mode \u00b7 press Z or Esc to return', { role: 'status' });
      hint = h;
      shell.appendChild(h);
      later(() => h.classList.add('is-out'), 2300);
      later(() => { h.remove(); if (hint === h) hint = null; }, 3000);
    } else {
      hidden = false;
      hint?.remove();
      hint = null;
      restoreHost();
      shell.classList.remove('is-hidden');
      layout();
      sync();
    }
    nudgeViewer();
    focusCanvas();
  }

  // ---- keys the city does not route: Esc closes the top-most layer, ? opens the key map ---------------------------------
  listen(window, 'keydown', (e) => {
    if (disposed || hidden || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    if (e.key === 'Escape' && (!help.hidden || openId)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!help.hidden) setHelp(false); else setDrawer(null);
      focusCanvas();
    } else if (e.key === '?' && !e.repeat) {
      e.preventDefault();
      e.stopImmediatePropagation();
      setHelp(help.hidden);
    }
  }, true);
  listen(document, 'pointerdown', (e) => {
    if (!help.hidden && !help.contains(e.target) && !helpBtn.contains(e.target)) setHelp(false);
  }, true);

  // ---- city events -------------------------------------------------------------------------------------------------------
  for (const evt of ['story', 'challenge', 'vehicle', 'teleport']) cleanups.push(city.on(evt, () => sync()));
  for (const evt of ['quest', 'progress']) cleanups.push(city.on(evt, () => { if (openId === 'play') { mods().gameplay?.syncPanel?.(); render('play'); } }));
  cleanups.push(city.on('rail', () => { if (openId === 'cinema') mods().cinema?.syncPanel?.(); }));

  layout();
  sync();

  return {
    sync,
    setHidden,
    toggleDrawer,
    openDrawer: () => openId,
    toast,
    /** Pixels of the canvas this UI occupies (top bar, bottom host chrome, open side drawer) for sibling HUD layout. */
    insets: () => insetState,
    update(dt) {
      if (disposed || hidden) return;
      pollAcc += dt;
      if (pollAcc >= 0.25) {
        pollAcc = 0;
        const sig = readState();
        if (sig !== lastSig) { lastSig = sig; render(); }
      }
      if (openId === 'play') {
        mapAcc += dt;
        if (mapAcc >= 0.1) { mapAcc = 0; minimap.draw(); }
      }
    },
    telemetry: () => ({ drawer: openId, hidden }),
    dispose() {
      if (disposed) return;
      if (hidden) { restoreHost(); hidden = false; nudgeViewer(); }
      disposed = true;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const fn of cleanups) call(() => fn?.());
      cleanups.length = 0;
      ro?.disconnect();
      hostBars.clear();
      minimap?.dispose();
      if (lc.toolbar && toolbarDisplay) {
        if (toolbarDisplay[0]) lc.toolbar.style.setProperty('display', toolbarDisplay[0], toolbarDisplay[1]); else lc.toolbar.style.removeProperty('display');
        if (!lc.toolbar.getAttribute('style')) lc.toolbar.removeAttribute('style');
      }
      lc.uiRoot?.classList.remove('dlc-ui-legacy');
      lc.uiRoot?.style.removeProperty('--dlc-ui-shift');
      for (const prop of ['--dlc-ui-top', '--dlc-ui-bottom', '--dlc-ui-bar-h', '--dlc-hud-top', '--dlc-hud-left', '--dlc-toast-top']) root.style.removeProperty(prop);
      if (!root.getAttribute('style')) root.removeAttribute('style');
      shell.remove();
      syncers.length = 0;
      releaseStyles();
      releaseDreamRoot(viewer);
    },
  };
}
