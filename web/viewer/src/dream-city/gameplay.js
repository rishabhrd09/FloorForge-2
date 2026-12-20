// Dream Lake City — gameplay: peaceful quests, the Lake City Passport, photo mode, the quest HUD and the quest book.
//
// A small data-driven state machine over spec.dream.quests. Every quest is normalised into an ordered list of steps
// (goto / gate / ride / photo / event / greet / sit / tour); a step is completed by the player's position, by a city
// event (`ritual`, `greet`) or by the shutter. There are no fail states: par times only decide the colour of the medal.
// Free Roam keeps everything out of the way (discoveries still count quietly); Challenge Mode shows the tracker, the
// waypoint beacon and lets quests start. World markers are three instanced, unlit draws; the HUD lives in dreamRoot().
import * as THREE from 'three';
import { s2t } from '../lake-city/geo.js';
import { useDreamStyles, addDreamStyles, dreamRoot, releaseDreamRoot, el, button, fmtClock, fmtHour } from './ui-kit.js';

const SAVE_KEY = 'floorforge.dreamLakeCity.save.v1';
const ALBUM_MAX = 12;
const THUMB_W = 320;
const RING_CAP = 12;
const GATE_CAP = 12;
const KIND_LABEL = { delivery: 'Delivery', photo: 'Postcard', ritual: 'Ritual', trial: 'Tour' };
const RIDE = {
  scooter: { label: 'scooter', key: 'G', verb: 'Cruise' }, bicycle: { label: 'bicycle', key: 'J', verb: 'Pedal' },
  golfCart: { label: 'garden cart', key: 'U', verb: 'Drive' }, boat: { label: 'rowing boat', key: 'B', verb: 'Glide' },
  tram: { label: 'sakura tram', key: 'T', verb: 'Ride' }, walk: { label: 'on foot', key: null, verb: 'Walk' },
};
const ITEM = { chai: 'Masala chai', flowers: 'Marigold garlands', books: 'Wrapped books' };
const MEDAL_LABEL = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };
const MEDAL_ORDER = { bronze: 1, silver: 2, gold: 3 };
const GRADE_GAIN = { day: 1.0, overcast: 0.95, golden: 0.95, sunset: 0.88, dusk: 0.8, night: 0.74, aurora: 0.74 };

const svg = (d, size = 14) => `<svg viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const GLYPH = {
  delivery: '<path d="M2.4 7.2h11.2l-1.2 6H3.6z"/><path d="M5 7.2C5 4.6 6.2 3 8 3s3 1.6 3 4.2"/>',
  photo: '<rect x="1.8" y="4.6" width="12.4" height="8.4" rx="1.6"/><circle cx="8" cy="8.8" r="2.3"/><path d="M5.7 4.6l.9-1.6h2.8l.9 1.6"/>',
  ritual: '<path d="M2.6 9.6h10.8c-.5 2.3-2.6 3.6-5.4 3.6s-4.9-1.3-5.4-3.6z"/><path d="M8 7.6c-1.2-1-1.1-2.5 0-4.4 1.1 1.9 1.2 3.4 0 4.4z"/>',
  trial: '<path d="M3.2 13.4V7.4a4.8 4.8 0 0 1 9.6 0v6"/><path d="M1.8 13.4h2.8M11.4 13.4h2.8"/><circle cx="8" cy="2.7" r=".5"/>',
  pin: '<path d="M8 14.2s4.2-4 4.2-7.4a4.2 4.2 0 0 0-8.4 0c0 3.4 4.2 7.4 4.2 7.4z"/><circle cx="8" cy="6.7" r="1.5"/>',
  check: '<path d="M3.2 8.4l3.1 3.1 6.5-6.9"/>',
  lock: '<rect x="3.4" y="7.2" width="9.2" height="6.4" rx="1.4"/><path d="M5.4 7.2V5.4a2.6 2.6 0 0 1 5.2 0v1.8"/>',
  stamp: '<circle cx="8" cy="8" r="5.9"/><circle cx="8" cy="8" r="3.5" stroke-dasharray="1.2 1.6"/>',
  clock: '<circle cx="8" cy="8" r="5.8"/><path d="M8 4.8V8l2.2 1.5"/>',
  arrow: '<path d="M8 2l4.2 11L8 10.5 3.8 13z" fill="currentColor" stroke="none"/>',
  chev: '<path d="M5.6 3.6L10 8l-4.4 4.4"/>',
  carry: '<path d="M3 6.4h10v6.4a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 6.4l1.6-3h6.8l1.6 3M8 3.4v3"/>',
  leaf: '<path d="M3 13c0-5.6 3.4-9.4 10-10 0 6.4-3.6 10-10 10z"/><path d="M3 13l5.4-5.4"/>',
};
const SEAL = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
<circle cx="50" cy="50" r="46" stroke-width="2.4"/><circle cx="50" cy="50" r="40" stroke-width="1" stroke-dasharray="2 3.4"/><circle cx="50" cy="50" r="27" stroke-width="1.2"/>
<g stroke-width="1.6"><path d="M50 30c-6 7-6 15 0 22 6-7 6-15 0-22z"/><path d="M50 52c-9-3-15-9-16-17 8 1 14 6 16 17z"/><path d="M50 52c9-3 15-9 16-17-8 1-14 6-16 17z"/>
<path d="M50 54c-10 2-18-1-23-8 8-2 16 0 23 8z"/><path d="M50 54c10 2 18-1 23-8-8-2-16 0-23 8z"/><path d="M34 60c10 5 22 5 32 0"/></g>
<g fill="currentColor" stroke="none"><circle cx="50" cy="13" r="1.6"/><circle cx="50" cy="87" r="1.6"/><circle cx="13" cy="50" r="1.6"/><circle cx="87" cy="50" r="1.6"/></g></svg>`;

const CSS = `
.dlc-gameplay-hud{position:absolute;inset:0;pointer-events:none;overflow:hidden;container-type:inline-size}
.dlc-gameplay-ico{display:inline-flex;flex:none;align-items:center;justify-content:center}
.dlc-gameplay-ico svg{display:block}
.dlc-gameplay-tracker{position:absolute;left:var(--dlc-hud-left,14px);top:var(--dlc-hud-top,76px);width:min(300px,calc(100% - 28px));padding:11px 14px 12px;pointer-events:none;animation:dlc-gameplay-rise .2s ease-out}
.dlc-gameplay-tk-head{display:flex;align-items:center;gap:7px;color:var(--dlc-gold)}
.dlc-gameplay-tk-kind{font:600 10px/1 var(--dlc-sans);letter-spacing:.14em;text-transform:uppercase}
.dlc-gameplay-tk-time{margin-left:auto;font:600 12.5px/1 var(--dlc-sans);font-variant-numeric:tabular-nums;color:var(--dlc-ink);white-space:nowrap}
.dlc-gameplay-tk-time small{font-weight:500;font-size:10.5px;color:var(--dlc-dim);margin-left:6px}
.dlc-gameplay-tk-title{font:600 16.5px/1.2 var(--dlc-serif);color:var(--dlc-gold-2);margin:7px 0 6px}
.dlc-gameplay-tk-obj{display:flex;gap:10px;align-items:center}
.dlc-gameplay-tk-objtext{flex:1;min-width:0;font-size:13px;line-height:1.38;color:var(--dlc-ink)}
.dlc-gameplay-compass{flex:none;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:42px}
.dlc-gameplay-dial{width:30px;height:30px;border-radius:50%;border:1px solid var(--dlc-line);display:flex;align-items:center;justify-content:center;color:var(--dlc-gold-2);background:rgba(244,239,228,.06)}
.dlc-gameplay-needle{display:flex;transition:transform .12s linear}
.dlc-gameplay-dist{font:600 11px/1 var(--dlc-sans);font-variant-numeric:tabular-nums;color:var(--dlc-dim);white-space:nowrap}
.dlc-gameplay-dots{display:flex;gap:5px;align-items:center;margin-top:10px}
.dlc-gameplay-dot{width:7px;height:7px;border-radius:50%;border:1px solid rgba(232,194,122,.6)}
.dlc-gameplay-dot.is-done{background:var(--dlc-gold);border-color:var(--dlc-gold)}
.dlc-gameplay-dot.is-now{box-shadow:0 0 0 2.5px rgba(232,194,122,.24)}
.dlc-gameplay-dotcount{margin-left:auto;font-size:10.5px;color:var(--dlc-faint);font-variant-numeric:tabular-nums}
.dlc-gameplay-carry{display:inline-flex;align-items:center;gap:6px;margin-top:9px;padding:4px 10px 4px 8px;border-radius:999px;background:rgba(232,194,122,.14);border:1px solid var(--dlc-line);font-size:11.5px;color:var(--dlc-gold-2)}
.dlc-gameplay-hold{margin-top:9px}
.dlc-gameplay-tk-hint{margin-top:8px;font-size:11.5px;line-height:1.4;color:var(--dlc-dim)}
.dlc-gameplay-tk-actions{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}
.dlc-gameplay-toasts{position:absolute;left:50%;top:var(--dlc-toast-top,72px);transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:6px;width:max-content;max-width:calc(100% - 28px)}
.dlc-gameplay-toast{display:flex;align-items:center;gap:8px;max-width:100%;padding:7px 15px 7px 11px;border-radius:999px;background:var(--dlc-bg);border:1px solid var(--dlc-line);box-shadow:0 8px 24px rgba(4,10,18,.34);
  backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);font-size:12.5px;color:var(--dlc-ink);transition:opacity .2s,transform .2s;animation:dlc-gameplay-drop .2s ease-out}
.dlc-gameplay-toast.is-out{opacity:0;transform:translateY(-6px)}
.dlc-gameplay-toast .dlc-gameplay-ico{color:var(--dlc-gold)}
.dlc-gameplay-toast b{font:600 10px/1 var(--dlc-sans);letter-spacing:.13em;text-transform:uppercase;color:var(--dlc-gold);white-space:nowrap}
.dlc-gameplay-toast span.t{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dlc-gameplay-cele{position:absolute;left:50%;top:32%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:16px;padding:16px 22px 16px 18px;max-width:calc(100% - 28px);cursor:pointer;
  transition:opacity .2s;animation:dlc-gameplay-rise .2s ease-out}
.dlc-gameplay-cele.is-out{opacity:0}
.dlc-gameplay-cele-seal{flex:none;width:86px;height:86px;color:var(--dlc-gold);transform:rotate(-7deg);animation:dlc-gameplay-press .28s cubic-bezier(.2,1.25,.4,1)}
.dlc-gameplay-cele-kicker{font:600 10px/1 var(--dlc-sans);letter-spacing:.16em;text-transform:uppercase;color:var(--dlc-gold)}
.dlc-gameplay-cele-title{font:600 21px/1.2 var(--dlc-serif);color:var(--dlc-gold-2);margin:6px 0 5px}
.dlc-gameplay-cele-line{font-size:12.5px;color:var(--dlc-dim);line-height:1.5}
.dlc-gameplay-cele-line.is-key{color:var(--dlc-ink)}
.dlc-gameplay-view{position:absolute;inset:0}
.dlc-gameplay-corner{position:absolute;width:26px;height:26px;border:1.5px solid rgba(255,248,230,.86);filter:drop-shadow(0 0 2px rgba(0,0,0,.45))}
.dlc-gameplay-corner.tl{left:7%;top:11%;border-right:0;border-bottom:0}.dlc-gameplay-corner.tr{right:7%;top:11%;border-left:0;border-bottom:0}
.dlc-gameplay-corner.bl{left:7%;bottom:15%;border-right:0;border-top:0}.dlc-gameplay-corner.br{right:7%;bottom:15%;border-left:0;border-top:0}
.dlc-gameplay-reticle{position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;border:1px solid rgba(255,248,230,.5);transition:border-color .16s}
.dlc-gameplay-reticle::after{content:'';position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,248,230,.85)}
.dlc-gameplay-subject{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;border:1.5px solid rgba(255,248,230,.8);border-radius:5px;transform:rotate(45deg);filter:drop-shadow(0 0 2px rgba(0,0,0,.5));transition:border-color .16s,box-shadow .16s}
.dlc-gameplay-view.is-framed .dlc-gameplay-subject{border-color:var(--dlc-gold);box-shadow:0 0 0 3px rgba(232,194,122,.28)}
.dlc-gameplay-view.is-framed .dlc-gameplay-reticle{border-color:var(--dlc-gold)}
.dlc-gameplay-shutter{position:absolute;left:50%;bottom:118px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;padding:6px 7px 6px 14px;border-radius:999px;max-width:calc(100% - 28px);pointer-events:none}
.dlc-gameplay-shutter-led{flex:none;width:8px;height:8px;border-radius:50%;background:rgba(244,239,228,.35);transition:background .16s,box-shadow .16s}
.dlc-gameplay-view.is-framed .dlc-gameplay-shutter-led{background:var(--dlc-sage);box-shadow:0 0 0 3px rgba(169,198,164,.25)}
.dlc-gameplay-shutter-text{font-size:12.5px;color:var(--dlc-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dlc-gameplay-flash{position:absolute;inset:0;background:#fff;opacity:0}
.dlc-gameplay-flash.is-on{animation:dlc-gameplay-flash .12s ease-out}
.dlc-gameplay-flashframe{position:absolute;inset:0;box-shadow:inset 0 0 0 9px rgba(255,255,255,.92);opacity:0}
.dlc-gameplay-flashframe.is-on{animation:dlc-gameplay-frame .42s ease-out}
.dlc-gameplay-polaroid{position:absolute;right:16px;bottom:min(240px,31%);width:238px;padding:9px 9px 10px;background:#f8f2e4;color:#2b261c;border-radius:5px;box-shadow:0 16px 40px rgba(4,10,18,.5);
  transform:rotate(2deg);pointer-events:auto;transition:opacity .2s,transform .2s;animation:dlc-gameplay-slide .26s cubic-bezier(.2,.8,.3,1)}
.dlc-gameplay-polaroid.is-out{opacity:0;transform:translateX(28px) rotate(4deg)}
.dlc-gameplay-polaroid img,.dlc-gameplay-noimg{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:2px;background:#1c2634}
.dlc-gameplay-noimg{display:flex;align-items:center;justify-content:center;color:rgba(246,223,174,.7);background:linear-gradient(160deg,#33507a,#c58f5c 70%,#f0c98c)}
.dlc-gameplay-polaroid-cap{font:600 14px/1.25 var(--dlc-serif);margin:8px 2px 1px}
.dlc-gameplay-polaroid-sub{font-size:11px;color:rgba(43,38,28,.64);margin:0 2px 9px}
.dlc-gameplay-polaroid .dlc-btn.ghost{color:#2b261c;border-color:rgba(43,38,28,.28)}
.dlc-gameplay-polaroid .dlc-btn.ghost:hover{background:rgba(43,38,28,.08)}
.dlc-gameplay-book{display:flex;flex-direction:column;gap:10px}
.dlc-gameplay-pass{padding:14px 14px 12px;border-radius:12px;border:1px solid var(--dlc-line);background:linear-gradient(155deg,rgba(232,194,122,.17),rgba(28,38,52,.7) 60%)}
.dlc-gameplay-pass-top{display:flex;gap:13px;align-items:center}
.dlc-gameplay-pass-seal{flex:none;width:54px;height:54px;color:var(--dlc-gold)}
.dlc-gameplay-kicker{font:600 10px/1 var(--dlc-sans);letter-spacing:.16em;text-transform:uppercase;color:var(--dlc-gold)}
.dlc-gameplay-rank{font:600 20px/1.2 var(--dlc-serif);color:var(--dlc-gold-2);margin-top:5px}
.dlc-gameplay-pass-next{display:flex;justify-content:space-between;gap:8px;margin:12px 0 6px;font-size:11.5px;color:var(--dlc-dim)}
.dlc-gameplay-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:12px}
.dlc-gameplay-stat{padding:7px 4px 6px;border-radius:9px;background:rgba(244,239,228,.06);text-align:center}
.dlc-gameplay-stat b{display:block;font:600 14px/1.1 var(--dlc-serif);color:var(--dlc-ink);font-variant-numeric:tabular-nums}
.dlc-gameplay-stat span{display:block;margin-top:3px;font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--dlc-faint)}
.dlc-gameplay-unlocks{display:flex;flex-wrap:wrap;gap:5px;margin-top:11px}
.dlc-gameplay-unlocks .dlc-chip.is-locked{opacity:.6}
.dlc-gameplay-mode{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.dlc-gameplay-mode .dlc-btn{padding:9px 8px;white-space:normal}
.dlc-gameplay-chapter{display:flex;align-items:center;gap:8px;width:100%;padding:9px 2px 7px;border:0;border-bottom:1px solid var(--dlc-line);border-radius:0;background:none;color:var(--dlc-gold);cursor:pointer;pointer-events:auto;text-align:left}
.dlc-gameplay-chapter:hover{color:var(--dlc-gold-2)}
.dlc-gameplay-chapter:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:2px}
.dlc-gameplay-chapter .dlc-gameplay-ico{transition:transform .16s}
.dlc-gameplay-chapter[aria-expanded="true"] .dlc-gameplay-ico{transform:rotate(90deg)}
.dlc-gameplay-chapter-title{font:600 11px/1.2 var(--dlc-sans);letter-spacing:.14em;text-transform:uppercase}
.dlc-gameplay-chapter-note{margin-left:auto;font-size:11px;color:var(--dlc-faint);font-variant-numeric:tabular-nums}
.dlc-gameplay-quests{display:flex;flex-direction:column;gap:7px;padding:9px 0 4px}
.dlc-gameplay-q-head{display:flex;align-items:flex-start;gap:8px}
.dlc-gameplay-q-head .dlc-gameplay-ico{margin-top:2px;color:var(--dlc-gold)}
.dlc-gameplay-q-brief{margin:5px 0 8px;font-size:12px;line-height:1.45;color:var(--dlc-dim)}
.dlc-gameplay-q-meta{display:flex;flex-wrap:wrap;gap:5px}
.dlc-gameplay-q-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.dlc-gameplay-q.is-locked{opacity:.62}
.dlc-gameplay-medal{display:inline-block;width:9px;height:9px;border-radius:50%;box-shadow:inset 0 -1px 1px rgba(0,0,0,.3)}
.dlc-gameplay-medal.gold{background:#ecc46f}.dlc-gameplay-medal.silver{background:#cdd3da}.dlc-gameplay-medal.bronze{background:#c98f62}
.dlc-gameplay-album{display:flex;gap:7px;padding-bottom:6px;overflow-x:auto}
.dlc-gameplay-thumb{flex:none;width:96px;height:60px;padding:0;border-radius:7px;border:1px solid rgba(244,239,228,.16);background:#1c2634 center/cover no-repeat;cursor:pointer;pointer-events:auto;transition:border-color .16s}
.dlc-gameplay-thumb:hover,.dlc-gameplay-thumb.is-on{border-color:var(--dlc-gold)}
.dlc-gameplay-thumb:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:2px}
.dlc-gameplay-preview img,.dlc-gameplay-preview .dlc-gameplay-noimg{width:100%;border-radius:8px;margin-bottom:8px}
@keyframes dlc-gameplay-rise{from{opacity:0;margin-top:6px}}
@keyframes dlc-gameplay-drop{from{opacity:0;transform:translateY(-8px)}}
@keyframes dlc-gameplay-press{from{opacity:0;transform:rotate(-16deg) scale(1.7)}}
@keyframes dlc-gameplay-slide{from{opacity:0;transform:translateX(40px) rotate(6deg)}}
@keyframes dlc-gameplay-flash{from{opacity:.86}to{opacity:0}}
@keyframes dlc-gameplay-frame{from{opacity:1}to{opacity:0}}
@container (max-width:720px){
  .dlc-gameplay-toasts{top:auto;bottom:122px}
  .dlc-gameplay-tracker{width:min(252px,calc(100% - 20px));left:10px;padding:9px 11px 10px}
  .dlc-gameplay-tk-title{font-size:14.5px}.dlc-gameplay-tk-objtext{font-size:12px}
  .dlc-gameplay-cele{gap:11px;padding:12px 15px 12px 12px}.dlc-gameplay-cele-seal{width:58px;height:58px}.dlc-gameplay-cele-title{font-size:17px}
  .dlc-gameplay-polaroid{width:176px;right:10px}
  .dlc-gameplay-shutter{bottom:168px}
}
`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const titleCase = (s) => String(s || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : '');

function inWindow(hour, w) {
  if (!w) return true;
  return w[0] <= w[1] ? hour >= w[0] && hour <= w[1] : hour >= w[0] || hour <= w[1];
}

function windowHour(w) {
  const span = w[0] <= w[1] ? w[1] - w[0] : w[1] + 24 - w[0];
  return (w[0] + Math.min(span * 0.5, 1.5)) % 24;
}

function windowName(def) {
  if (def.action === 'bell') return 'evening aarti';
  const h = windowHour(def.window);
  if (h < 7.8) return 'sunrise';
  if (h < 16.6) return 'daylight';
  if (h < 18.0) return 'golden hour';
  if (h < 19.2) return 'sunset';
  if (h < 20.4) return 'dusk';
  return 'nightfall';
}

function fmtDist(d) {
  if (d >= 995) return `${(d / 1000).toFixed(1)} km`;
  if (d >= 100) return `${Math.round(d / 5) * 5} m`;
  return `${Math.round(d)} m`;
}

function glyph(name, size) {
  const s = el('span', 'dlc-gameplay-ico');
  s.innerHTML = svg(GLYPH[name] || GLYPH.pin, size);
  return s;
}

// ---- quest normalisation ------------------------------------------------------------------------------------------
function point(p) {
  return Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [p[0], p[1]] : null;
}

// Optional explicit `steps` in the spec (forward compatible); the four built-in kinds derive theirs from their fields.
function genericStep(s, q, homes) {
  const where = s.where && !Array.isArray(s.where) ? s.where : null;
  const type = s.type || s.action;
  const base = {
    pos: point(s.pos) || point(where?.pos) || point(s.where), radius: s.radius ?? where?.radius ?? 3.6,
    place: s.label || where?.label || null, free: Boolean(s.anyOrder),
  };
  switch (type) {
    case 'goto': case 'pickup': case 'deliver':
      return { ...base, type: 'goto', beat: type === 'goto' ? 'arrive' : type === 'pickup' ? 'pickup' : 'handover', label: s.label || 'Make your way there' };
    case 'ritual': case 'bell': case 'diya': case 'jhula': case 'flute': {
      const event = type === 'ritual' ? (s.ritual || 'bell') : type;
      return { ...base, type: 'event', event, label: s.label || { bell: 'Ring the temple bell', diya: 'Float a diya', jhula: 'Swing on the jhula', flute: 'Listen to the flute' }[event] || 'Join the ritual' };
    }
    case 'greet':
      return { ...base, type: 'greet', who: s.id || null, label: s.label || (s.name ? `Say namaste to ${s.name}` : 'Greet a neighbour') };
    case 'sit':
      return { ...base, radius: s.radius ?? where?.radius ?? 4, type: 'sit', hold: s.seconds ?? s.holdSeconds ?? q.holdSeconds ?? 10, label: s.label ? `Sit a while · ${s.label}` : 'Sit a while' };
    case 'tour': {
      const home = homes.get(s.villa);
      return { ...base, type: 'tour', villa: s.villa || null, floor: s.floor ?? null, pos: base.pos || point(home?.center), radius: 12, label: s.label ? `Visit the ${s.label}` : 'Tour another home' };
    }
    case 'photo':
      return { ...base, type: 'photo', lookAt: s.lookAt || s.subject?.pos || null, tol: s.toleranceDeg ?? 16, subject: s.subject?.label || null, label: s.label || 'Find the view' };
    case 'gate': case 'checkpoint':
      return { ...base, type: 'gate', mode: s.mode || q.mode || null, label: s.label || 'Pass the ribbon gate' };
    case 'ride':
      return { ...base, type: 'ride', mode: s.mode || q.mode || null, label: s.label || 'Climb aboard' };
    default:
      return null;
  }
}

function questSteps(q, homes) {
  if (Array.isArray(q.steps) && q.steps.length) return q.steps.map((s) => genericStep(s, q, homes)).filter(Boolean);
  const steps = [];
  if (q.kind === 'delivery') {
    const item = (ITEM[q.item] || 'parcel').toLowerCase();
    if (q.from) steps.push({ type: 'goto', beat: 'pickup', pos: point(q.from.pos), radius: q.from.radius ?? 3.2, place: q.from.label, label: `Collect the ${item} at ${q.from.label}` });
    (q.stops || []).forEach((s, i, all) => steps.push({ type: 'goto', beat: 'handover', pos: point(s.pos), radius: s.radius ?? 3.6, place: s.label, label: `Stop ${i + 1} of ${all.length} · ${s.label}` }));
  } else if (q.kind === 'photo') {
    const spot = q.spot || {};
    steps.push({
      type: 'photo', pos: point(spot.pos), radius: spot.radius ?? 5, place: spot.label || 'the viewpoint', onPier: Boolean(spot.onPier), lookAt: q.subject?.pos || q.lookAt || null,
      tol: q.toleranceDeg ?? 16, subject: q.subject?.label || q.subjectLabel || null, minDist: q.subject?.minDist ?? q.minDist ?? 3, maxDist: q.subject?.maxDist ?? q.maxDist ?? Infinity,
      label: `Find the view at ${spot.label || 'the viewpoint'}`,
    });
  } else if (q.kind === 'ritual') {
    for (const t of q.targets || []) {
      const base = { pos: point(t.pos), radius: t.radius ?? 3, place: t.label, free: true };
      if (q.action === 'sit') steps.push({ ...base, type: 'sit', hold: t.holdSeconds ?? q.holdSeconds ?? 10, label: `Sit a while · ${t.label}` });
      else if (q.action === 'tour') steps.push({ ...base, type: 'tour', villa: t.villa || null, floor: t.floor ?? null, pos: base.pos || point(homes.get(t.villa)?.center), radius: 12, label: `Visit the ${t.label}` });
      else if (q.action === 'greet') steps.push({ ...base, type: 'greet', who: t.id || null, label: t.label ? `Say namaste to ${t.label}` : 'Greet a neighbour' });
      else if (q.action === 'diya') steps.push({ ...base, type: 'event', event: 'diya', label: `Float a diya · ${t.label}` });
      else steps.push({ ...base, type: 'event', event: q.action || 'bell', label: `Ring the ${lowerFirst(t.label || 'bell')}` });
    }
  } else if (q.kind === 'trial') {
    const pts = (q.checkpoints || []).map(point).filter(Boolean);
    const ride = RIDE[q.mode] || RIDE.walk;
    const radius = q.radius ?? 5.5;
    if (q.mode === 'tram') {
      // The tram runs out and back along its line, so the far bends count in either order; the loop closes at the station.
      steps.push({ type: 'ride', mode: 'tram', pos: pts[0] || null, radius, place: 'Sakura station', label: 'Board the sakura tram' });
      pts.slice(1, -1).forEach((p, i, all) => steps.push({ type: 'gate', mode: 'tram', pos: p, radius, free: true, quiet: true, label: `Ride the loop · far bend ${i + 1} of ${all.length}` }));
      if (pts.length > 1) steps.push({ type: 'gate', mode: 'tram', pos: pts[pts.length - 1], radius, quiet: true, label: 'Glide back into Sakura station' });
    } else {
      pts.forEach((p, i) => steps.push({
        type: 'gate', mode: q.mode || null, pos: p, radius,
        label: i === 0 ? `Begin at the first ribbon gate · ${ride.label}` : i === pts.length - 1 ? `${ride.verb} through the last gate` : `${ride.verb} through gate ${i + 1} of ${pts.length}`,
      }));
    }
  }
  return steps;
}

function normaliseQuest(q, homes) {
  if (!q?.id) return null;
  const steps = questSteps(q, homes).filter((s) => s.type === 'ride' || s.type === 'greet' || s.pos);
  if (!steps.length) return null;
  for (const s of steps) {
    s.free = Boolean(s.free);
    s.target = s.type === 'photo' && s.lookAt ? s2t(s.lookAt[0], s.lookAt[1], s.lookAt[2] ?? 0) : null;
  }
  const par = Number.isFinite(q.parSeconds) && (q.kind === 'delivery' || q.kind === 'trial') ? q.parSeconds : null;
  return {
    id: q.id, title: q.title || titleCase(q.id), chapter: q.chapter || 'Quests', kind: q.kind, brief: q.brief || '', action: q.action || null,
    vehicle: q.vehicle || (q.kind === 'trial' ? q.mode : null) || null, mode: q.kind === 'trial' ? (q.mode || null) : null, item: q.item || null,
    parSeconds: par, window: Array.isArray(q.window) ? q.window : null, strictWindow: q.kind === 'photo' || q.kind === 'ritual',
    reward: q.reward || { stamps: 1 }, requires: q.requires ?? null, steps,
  };
}

// ---- persistence (guarded: file:// and private windows may have no storage) --------------------------------------
function createStore() {
  let memory = null;
  const storage = () => (typeof window !== 'undefined' ? window.localStorage : null);
  return {
    read() {
      try {
        const raw = storage()?.getItem(SAVE_KEY);
        return raw ? JSON.parse(raw) : memory;
      } catch { return memory; }
    },
    write(data) {
      memory = data;
      try { storage()?.setItem(SAVE_KEY, JSON.stringify(data)); return true; } catch { return false; }
    },
    clear() {
      memory = null;
      try { storage()?.removeItem(SAVE_KEY); } catch { /* in-memory only */ }
    },
  };
}

function cleanSave(raw) {
  const out = { v: 1, quests: {}, discoveries: {}, postcards: {}, photos: 0 };
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, q] of Object.entries(raw.quests || {})) {
    if (!q || typeof q !== 'object') continue;
    out.quests[id] = { done: Boolean(q.done), best: Number.isFinite(q.best) ? q.best : null, medal: MEDAL_ORDER[q.medal] ? q.medal : null };
  }
  for (const id of Object.keys(raw.discoveries || {})) out.discoveries[id] = 1;
  for (const id of Object.keys(raw.postcards || {})) out.postcards[id] = 1;
  out.photos = Number.isFinite(raw.photos) ? Math.max(0, Math.floor(raw.photos)) : 0;
  return out;
}

// ---- world markers: one light column, a few ground rings, ribbon gates (3 instanced unlit draws) --------------------
function markerGeometry(parts) {
  let count = 0;
  for (const p of parts) count += p.geo.index.count;
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2), mode = new Float32Array(count);
  let o = 0;
  for (const { geo, kind } of parts) {
    const gp = geo.attributes.position, gn = geo.attributes.normal, gu = geo.attributes.uv;
    for (let i = 0; i < geo.index.count; i++, o++) {
      const vi = geo.index.getX(i);
      pos[o * 3] = gp.getX(vi); pos[o * 3 + 1] = gp.getY(vi); pos[o * 3 + 2] = gp.getZ(vi);
      nor[o * 3] = gn.getX(vi); nor[o * 3 + 1] = gn.getY(vi); nor[o * 3 + 2] = gn.getZ(vi);
      uv[o * 2] = gu.getX(vi); uv[o * 2 + 1] = gu.getY(vi);
      mode[o] = kind;
    }
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('aMode', new THREE.BufferAttribute(mode, 1));
  return out;
}

function flatBand(inner, outer, y, seg = 56) {
  const pos = [], nor = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    pos.push(c * inner, y, s * inner, c * outer, y, s * outer);
    nor.push(0, 1, 0, 0, 1, 0);
    uv.push(0, 0, 1, 0);
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 3, k, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function gateGeometry() {
  const pos = [], col = [], idx = [];
  const c = new THREE.Color();
  const add = (geo, hex, m) => {
    const base = pos.length / 3;
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    c.set(hex);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      if (m) v.applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      col.push(c.r, c.g, c.b);
    }
    const n = geo.index ? geo.index.count : p.count;      // polyhedra are non-indexed
    for (let i = 0; i < n; i++) idx.push(base + (geo.index ? geo.index.getX(i) : i));
    geo.dispose();
  };
  const m = new THREE.Matrix4();
  const brass = '#d8b25c', POST_H = 0.86, RISE = 0.5;
  for (const sx of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.02, 0.026, POST_H, 8, 1, true), brass, m.makeTranslation(sx, POST_H / 2, 0));
    add(new THREE.CylinderGeometry(0.06, 0.075, 0.05, 10, 1, false), '#b8934a', m.makeTranslation(sx, 0.025, 0));
    add(new THREE.SphereGeometry(0.042, 8, 6), '#f2d488', m.makeTranslation(sx, POST_H + 0.03, 0));
  }
  // The arch: a flattened half ellipse of thin brass with a marigold-and-jasmine garland strung beneath it.
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => {
    const a = Math.PI * (i / 16);
    return new THREE.Vector3(-Math.cos(a), POST_H + Math.sin(a) * RISE, 0);
  }));
  add(new THREE.TubeGeometry(curve, 40, 0.017, 6, false), brass, null);
  const blooms = ['#f2a01e', '#fff3d8', '#f2a01e', '#e98a86'];
  for (let i = 1; i < 24; i++) {
    const a = Math.PI * (i / 24);
    const sag = 0.035 + 0.02 * Math.sin(i * 2.6);
    add(new THREE.IcosahedronGeometry(i % 4 === 0 ? 0.04 : 0.031, 0), blooms[i % 4], m.makeTranslation(-Math.cos(a) * 0.985, POST_H + Math.sin(a) * RISE - sag, 0));
  }
  add(new THREE.SphereGeometry(0.05, 8, 6), '#f6dfae', m.makeTranslation(0, POST_H + RISE + 0.055, 0));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const GLOW_VERT = `
attribute vec4 aTint;
attribute float aMode;
varying vec4 vTint;
varying vec2 vUv;
varying float vMode;
varying float vFacing;
void main() {
  vTint = aTint; vUv = uv; vMode = aMode;
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vFacing = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;
const GLOW_FRAG = `
uniform float uTime;
uniform float uGain;
uniform vec3 uCore;
varying vec4 vTint;
varying vec2 vUv;
varying float vMode;
varying float vFacing;
void main() {
  vec3 col = vTint.rgb;
  float a;
  if (vMode > 1.5) {
    a = pow(1.0 - vUv.y, 1.7) * 0.5;
  } else if (vMode > 0.5) {
    float core = pow(vFacing, 1.5);
    a = core * pow(1.0 - vUv.y, 1.3) * (0.9 + 0.1 * sin(uTime * 1.3 - vUv.y * 14.0));
    col = mix(col, uCore, core * 0.5);
  } else {
    float b = sin(3.14159265 * vUv.x);
    a = b * b;
  }
  gl_FragColor = vec4(col * uGain, a * vTint.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function buildGameplay(ctx) {
  const { lc, viewer, spec, dream, sampler, city } = ctx;
  const group = new THREE.Group();
  group.name = 'dream-gameplay';
  group.visible = false;

  const prog = dream?.progression || {};
  const ranks = (prog.ranks?.length ? [...prog.ranks] : [{ stamps: 0, title: 'New Neighbour' }]).sort((a, b) => a.stamps - b.stamps);
  const unlockLabels = prog.unlocks || {};
  const stampsName = prog.stampsName || 'Lake City Passport';
  const discoveryEvery = Math.max(1, prog.discoveryStampEvery ?? 4);
  const waterZ = spec.lake?.waterZ ?? -1.35;
  const reduceMotion = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const homes = new Map((dream?.homes || []).map((h) => [h.id, h]));
  const defs = (dream?.quests || []).map((q) => normaliseQuest(q, homes)).filter(Boolean);
  const byId = new Map(defs.map((d) => [d.id, d]));
  const chapters = [...new Set(defs.map((d) => d.chapter))];
  // Light progression: later chapters open with a few stamps unless the spec says otherwise.
  const chapterGate = (chapter) => prog.chapterStamps?.[chapter] ?? [0, 0, 2, 4][Math.min(3, chapters.indexOf(chapter))] ?? 0;

  const homeTitle = (h) => {
    const t = String(h.title || h.id).replace(/\s*\(Hero\)\s*$/i, '');
    return /^v-/.test(t) ? `${titleCase(h.district || t.slice(2))} villa` : t;
  };
  const discoverables = [
    ...(dream?.fastTravel || []).filter((f) => point(f.pos)).map((f) => ({ id: f.id, label: f.label, x: f.pos[0], y: f.pos[1], r: 10, landmark: true })),
    ...(dream?.homes || []).filter((h) => point(h.center)).map((h) => ({ id: `home:${h.id}`, label: homeTitle(h), x: h.center[0], y: h.center[1], r: 16 })),
  ];
  const FIRSTS = { bell: 'The temple bells', diya: 'A floating diya', jhula: 'The flower swing', greet: 'A neighbourly namaste' };
  const discoveryTotal = discoverables.length + Object.keys(FIRSTS).length;

  // ---- state -------------------------------------------------------------------------------------------------------
  const store = createStore();
  let save = cleanSave(store.read());
  let challenge = Boolean(city.challengeMode);
  let hudHidden = Boolean(city.cleanCinema);
  let prewarm = false;
  let disposed = false;
  let run = null;                 // { def, done[], count, elapsed, timing, obj, hold, swing, usedVillas, carried }
  let hour = lc.timeOfDay ?? 12;
  let ease = null;                // { from, to, t }
  let slowClock = 0;
  let hudClock = 0;
  let markersDirty = true;
  let debugPlayer = null;
  let skipSpeed = true;
  const player = { has: false, x: 0, y: 0, z: 0, mode: 'orbit', speed: 0, lx: 0, ly: 0 };
  const album = [];
  let albumSeq = 0;
  let lastUrl = null;
  const unsub = [];

  const persist = () => store.write(save);
  const questSave = (id) => save.quests[id] || null;
  const discoveryCount = () => Object.keys(save.discoveries).length;

  function stampsNow() {
    let n = Math.floor(discoveryCount() / discoveryEvery);
    for (const d of defs) if (questSave(d.id)?.done) n += d.reward?.stamps || 0;
    return n;
  }

  function rankFor(stamps) {
    let i = 0;
    while (i + 1 < ranks.length && ranks[i + 1].stamps <= stamps) i++;
    return i;
  }

  const unlocked = new Set();
  let progressOut = null;
  function refreshProgress() {
    unlocked.clear();
    const completed = [];
    const medals = { gold: 0, silver: 0, bronze: 0 };
    for (const d of defs) {
      const s = questSave(d.id);
      if (!s?.done) continue;
      completed.push(d.id);
      if (d.reward?.unlock) unlocked.add(d.reward.unlock);
      if (s.medal) medals[s.medal]++;
    }
    const stamps = stampsNow();
    const ri = rankFor(stamps);
    progressOut = {
      stamps, stampsName, rank: { ...ranks[ri] }, nextRank: ranks[ri + 1] ? { ...ranks[ri + 1] } : null,
      unlocks: Object.keys(unlockLabels).filter((id) => unlocked.has(id)).map((id) => ({ id, label: unlockLabels[id] })),
      completed, photos: save.photos, discoveries: discoveryCount(), discoveriesTotal: discoveryTotal, postcards: Object.keys(save.postcards).length,
      questsTotal: defs.length, medals,
    };
    return progressOut;
  }
  refreshProgress();

  const isLocked = (def) => {
    if (questSave(def.id)?.done) return false;
    const req = def.requires;
    if (typeof req === 'string') return !questSave(req)?.done;
    if (Array.isArray(req)) return req.some((id) => !questSave(id)?.done);
    return progressOut.stamps < (req?.stamps ?? chapterGate(def.chapter));
  };
  const statusOf = (def) => (run?.def === def ? 'active' : questSave(def.id)?.done ? 'done' : isLocked(def) ? 'locked' : 'available');

  const rows = defs.map((d) => ({
    id: d.id, title: d.title, chapter: d.chapter, kind: d.kind, brief: d.brief, vehicle: d.vehicle, status: 'available', bestSeconds: null,
    parSeconds: d.parSeconds, medal: null, reward: d.reward, window: d.window,
  }));
  const rowById = new Map(rows.map((r) => [r.id, r]));
  function refreshRows() {
    for (let i = 0; i < defs.length; i++) {
      const s = questSave(defs[i].id);
      rows[i].status = statusOf(defs[i]);
      rows[i].bestSeconds = s?.best ?? null;
      rows[i].medal = s?.medal ?? null;
    }
    return rows;
  }
  refreshRows();

  // ---- player tracking (no allocation: reads the engine's own vectors) ------------------------------------------------
  function trackPlayer(dt) {
    let has = false, x = 0, y = 0, z = 0, mode = 'orbit';
    if (debugPlayer) {
      has = true; x = debugPlayer.x; y = debugPlayer.y; z = debugPlayer.z; mode = debugPlayer.mode;
    } else {
      mode = city.playerMode?.() || 'orbit';
      let p = null;
      if (lc.ridingActiva && lc.activa) p = lc.activa.position;
      else if (lc.boating) {
        const st = lc.boats?.getActiveState?.();
        if (st) { has = true; x = st.x; y = st.y; z = waterZ; }
      } else if (lc.ridingTram) p = viewer.camera?.position;
      else if (lc.avatarMode || lc.seated) p = viewer.walker?.position;
      if (p) { has = true; x = p.x; y = -p.z; z = p.y; }
    }
    if (has && player.has && !skipSpeed && dt > 1e-4) {
      const v = Math.hypot(x - player.lx, y - player.ly) / dt;
      player.speed += (Math.min(v, 40) - player.speed) * Math.min(1, dt * 6);
    } else player.speed = 0;
    skipSpeed = false;
    player.has = has; player.x = x; player.y = y; player.z = z; player.mode = mode;
    player.lx = x; player.ly = y;
  }

  function modeOk(need) {
    if (!need) return true;
    const m = player.mode;
    if (m === need) return true;
    // Until the vehicles module reports which machine is ridden, the scooter stands in for the bicycle and the cart.
    return m === 'scooter' && (need === 'bicycle' || need === 'golfCart') && !city.modules?.vehicles?.activeKind;
  }

  const groundZ = (x, y) => {
    let z = waterZ;
    try { z = Math.max(waterZ, sampler?.landHeight?.(x, y) ?? waterZ); } catch { /* outside the terrain */ }
    return z;
  };

  // ---- world markers -------------------------------------------------------------------------------------------------
  const gold = new THREE.Color('#f3c466'), cream = new THREE.Color('#fff1cf'), sage = new THREE.Color('#bfe0b4');
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uGain: { value: 1 }, uCore: { value: new THREE.Color('#fff6e0') } },
    vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  glowMat.name = 'dream-gameplay-glow';
  const gateMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  gateMat.name = 'dream-gameplay-gate';
  const columnGeo = markerGeometry([{ geo: new THREE.CylinderGeometry(0.55, 1, 1, 28, 1, true).translate(0, 0.5, 0), kind: 1 }]);
  const veil = new THREE.CylinderGeometry(1, 1, 0.9, 56, 1, true).translate(0, 0.2, 0);
  const ringGeo = markerGeometry([{ geo: flatBand(0.86, 1.0, 0.07), kind: 0 }, { geo: veil, kind: 2 }]);
  const gateGeo = gateGeometry();
  const makeInstanced = (geo, mat, cap, name, tinted) => {
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.name = name;
    m.frustumCulled = false;
    m.castShadow = false;
    m.receiveShadow = false;
    m.matrixAutoUpdate = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (tinted) {
      const tint = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      tint.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aTint', tint);
    } else {
      for (let i = 0; i < cap; i++) m.setColorAt(i, cream);     // the colour attribute must exist before the prewarm
      m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    group.add(m);
    return m;
  };
  const columns = makeInstanced(columnGeo, glowMat, 1, 'dream-gameplay-beacon', true);
  const rings = makeInstanced(ringGeo, glowMat, RING_CAP, 'dream-gameplay-rings', true);
  const gates = makeInstanced(gateGeo, gateMat, GATE_CAP, 'dream-gameplay-gates', false);
  rings.renderOrder = 4;
  columns.renderOrder = 5;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color();
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const objective = { has: false, x: 0, y: 0, z: 0, r: 3, fade: 1 };

  function setTint(mesh, i, color, alpha) {
    const a = mesh.geometry.attributes.aTint;
    a.setXYZW(i, color.r, color.g, color.b, alpha);
    a.needsUpdate = true;
  }

  function placeRing(i, x, y, z, r) {
    _p.set(x, z, -y);
    _s.set(r, 1, r);
    _m.compose(_p, _q.identity(), _s);
    rings.setMatrixAt(i, _m);
  }

  function placeColumn(x, y, z, r, h) {
    _p.set(x, z, -y);
    _s.set(r, h, r);
    _m.compose(_p, _q.identity(), _s);
    columns.setMatrixAt(0, _m);
    columns.instanceMatrix.needsUpdate = true;
  }

  const isLive = (r, i) => {
    if (r.done[i]) return false;
    const steps = r.def.steps;
    for (let k = 0; k < i; k++) if (!r.done[k] && !(steps[i].free && steps[k].free)) return false;
    return true;
  };

  function pickObjective(r) {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < r.def.steps.length; i++) {
      if (!isLive(r, i)) continue;
      const s = r.def.steps[i];
      const d = player.has && s.pos ? Math.hypot(s.pos[0] - player.x, s.pos[1] - player.y) : best < 0 ? 1e9 : Infinity;
      if (d < bestD) { best = i; bestD = d; }
    }
    return best;
  }

  const markersWanted = () => (challenge && !hudHidden && Boolean(run)) || prewarm;

  // Rebuilt only when the step layout changes (start / step / abandon / mode switch), never per frame.
  function layoutMarkers() {
    markersDirty = false;
    const on = markersWanted();
    group.visible = on;
    if (!on) return;
    let ringN = 2, gateN = 0;
    objective.has = false;
    if (run) {
      const steps = run.def.steps;
      const obj = steps[run.obj];
      if (obj?.pos) {
        objective.has = true; objective.x = obj.pos[0]; objective.y = obj.pos[1]; objective.z = groundZ(obj.pos[0], obj.pos[1]);
        objective.r = obj.type === 'tour' ? 5 : clamp(obj.radius || 3, 1.4, 9);
      }
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        if (run.done[i] || !s.pos || s.quiet) continue;
        if (s.type === 'gate' && gateN < GATE_CAP) {
          // Each gate faces along the route (previous checkpoint towards the next one).
          const a = steps[Math.max(0, i - 1)].pos || s.pos, b = steps[Math.min(steps.length - 1, i + 1)].pos || s.pos;
          const yaw = Math.atan2(b[0] - a[0], -(b[1] - a[1]));
          const scale = clamp((s.radius || 5) * 0.62, 2.4, 4.2);
          _p.set(s.pos[0], groundZ(s.pos[0], s.pos[1]) - 0.02, -s.pos[1]);
          _s.setScalar(scale);
          _m.compose(_p, _q.setFromAxisAngle(Y_AXIS, yaw), _s);
          gates.setMatrixAt(gateN, _m);
          gates.setColorAt(gateN, _c.copy(cream).multiplyScalar(i === run.obj ? 1 : 0.62));
          gateN++;
        } else if (i !== run.obj && ringN < RING_CAP && (s.free ? isLive(run, i) : s.type === 'goto')) {
          placeRing(ringN, s.pos[0], s.pos[1], groundZ(s.pos[0], s.pos[1]), clamp(s.radius || 3, 1.2, 6) * 0.8);
          setTint(rings, ringN, s.free ? gold : cream, s.free ? 0.42 : 0.26);
          ringN++;
        }
      }
    } else {
      // Prewarm only: one of everything in front of the boot camera so every program is compiled.
      objective.has = true; objective.x = 0; objective.y = 0; objective.z = groundZ(0, 0); objective.r = 3;
      gates.setMatrixAt(0, _m.identity());
      gateN = 1;
    }
    columns.count = objective.has ? 1 : 0;
    columns.visible = columns.count > 0;
    rings.count = objective.has ? ringN : 0;
    rings.visible = rings.count > 0;
    gates.count = gateN;
    gates.visible = gateN > 0;
    gates.instanceMatrix.needsUpdate = true;
    if (gates.instanceColor) gates.instanceColor.needsUpdate = true;
    animateMarkers(0, 0);
  }

  function animateMarkers(dt, time) {
    if (!group.visible || !objective.has) return;
    glowMat.uniforms.uTime.value = reduceMotion ? 0 : time;
    const cam = viewer.camera?.position;
    const dist = cam ? Math.hypot(cam.x - objective.x, -cam.z - objective.y) : 60;
    // Near the goal the column steps back so it never stands in the player's face (or in a postcard).
    const near = player.has ? Math.hypot(player.x - objective.x, player.y - objective.y) : dist;
    const fadeTo = clamp((near - objective.r * 1.1) / 9, 0.12, 1);
    objective.fade += (fadeTo - objective.fade) * (dt > 0 ? Math.min(1, dt * 5) : 1);
    // On piers, bridges and terraces the walking surface sits above the terrain: lift the ring to the player's feet.
    let z = objective.z;
    if (player.has && near < objective.r * 1.3 && player.z > z && player.z < z + 4) z = player.z;
    placeColumn(objective.x, objective.y, z, clamp(dist / 85, 0.36, 2.6), 34);
    setTint(columns, 0, gold, 0.92 * objective.fade);
    const pulse = reduceMotion ? 0 : Math.sin(time * 2.2);
    placeRing(0, objective.x, objective.y, z, objective.r * (1 + 0.025 * pulse));
    setTint(rings, 0, gold, (0.86 + 0.1 * pulse) * (0.45 + 0.55 * objective.fade));
    const ripple = reduceMotion ? 0.6 : (time * 0.42) % 1;
    placeRing(1, objective.x, objective.y, z, objective.r * (0.28 + 0.72 * ripple));
    setTint(rings, 1, cream, 0.5 * (1 - ripple) * (1 - ripple) * (0.45 + 0.55 * objective.fade));
    rings.instanceMatrix.needsUpdate = true;
  }

  // ---- HUD -----------------------------------------------------------------------------------------------------------
  const releaseStyles = useDreamStyles();
  addDreamStyles('gameplay', CSS);
  const root = dreamRoot(viewer);
  const hud = el('div', 'dlc-gameplay-hud');
  root?.appendChild(hud);
  const shown = new Map();
  const text = new Map();
  const setShown = (node, on) => { if (shown.get(node) !== on) { shown.set(node, on); node.hidden = !on; } };
  const setText = (node, value) => { if (text.get(node) !== value) { text.set(node, value); node.textContent = value; } };

  // tracker
  const tk = {};
  tk.root = el('div', 'dlc-panel dlc-gameplay-tracker', null, { hidden: true });
  tk.head = el('div', 'dlc-gameplay-tk-head');
  tk.icon = glyph('pin');
  tk.kind = el('span', 'dlc-gameplay-tk-kind', '');
  tk.time = el('span', 'dlc-gameplay-tk-time');
  tk.clock = el('span', null, '');
  tk.par = el('small', null, '');
  tk.time.append(tk.clock, tk.par);
  tk.head.append(tk.icon, tk.kind, tk.time);
  tk.title = el('div', 'dlc-gameplay-tk-title', '');
  tk.obj = el('div', 'dlc-gameplay-tk-obj');
  tk.objText = el('div', 'dlc-gameplay-tk-objtext', '');
  tk.compass = el('div', 'dlc-gameplay-compass');
  tk.needle = el('span', 'dlc-gameplay-needle');
  tk.needle.innerHTML = svg(GLYPH.arrow, 15);
  const dial = el('div', 'dlc-gameplay-dial');
  dial.appendChild(tk.needle);
  tk.dist = el('span', 'dlc-gameplay-dist', '');
  tk.compass.append(dial, tk.dist);
  tk.obj.append(tk.objText, tk.compass);
  tk.dots = el('div', 'dlc-gameplay-dots');
  tk.carry = el('div', 'dlc-gameplay-carry', null, { hidden: true });
  tk.carryText = el('span', null, '');
  tk.carry.append(glyph('carry', 13), tk.carryText);
  tk.hold = el('div', 'dlc-meter dlc-gameplay-hold', null, { hidden: true });
  tk.holdBar = el('i');
  tk.hold.appendChild(tk.holdBar);
  tk.hint = el('div', 'dlc-gameplay-tk-hint', '', { hidden: true });
  tk.actions = el('div', 'dlc-gameplay-tk-actions');
  tk.wait = button('Wait until golden hour', { cls: 'sm primary', onClick: () => waitForWindow() });
  tk.book = button('Quest book', { cls: 'sm', kbd: 'Q', onClick: () => city.modules?.ui?.toggleDrawer?.('play') });
  tk.next = button('Begin', { cls: 'sm primary', onClick: () => { const d = suggestion(); if (d) startQuest(d.id); } });
  tk.actions.append(tk.wait, tk.next, tk.book);
  tk.root.append(tk.head, tk.title, tk.obj, tk.dots, tk.carry, tk.hold, tk.hint, tk.actions);

  // toasts (three pooled pills)
  const toastBox = el('div', 'dlc-gameplay-toasts');
  const toastPool = [0, 1, 2].map(() => {
    const node = el('div', 'dlc-gameplay-toast', null, { hidden: true });
    const icon = el('span', 'dlc-gameplay-ico');
    const tag = el('b', null, '');
    const body = el('span', 't', '');
    node.append(icon, tag, body);
    toastBox.appendChild(node);
    return { node, icon, tag, body, life: 0 };
  });
  const toastQueue = [];

  function toast(message, { tag = '', icon = 'leaf', ms = 3200 } = {}) {
    if (disposed || !root) return;
    if (toastQueue.length > 5) toastQueue.shift();
    toastQueue.push({ message, tag, icon, life: ms / 1000 });
  }

  function updateToasts(dt) {
    for (const t of toastPool) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) t.node.hidden = true;
      else if (t.life < 0.2) t.node.classList.add('is-out');
    }
    if (!toastQueue.length) return;
    const free = toastPool.find((t) => t.life <= 0);
    if (!free) return;
    const next = toastQueue.shift();
    free.icon.innerHTML = svg(GLYPH[next.icon] || GLYPH.leaf, 13);
    free.tag.textContent = next.tag;
    free.tag.hidden = !next.tag;
    free.body.textContent = next.message;
    free.node.classList.remove('is-out');
    free.node.hidden = false;
    toastBox.appendChild(free.node);          // newest at the bottom of the stack
    free.life = next.life;
  }

  // celebration (passport stamp)
  const cele = {};
  cele.root = el('div', 'dlc-panel dlc-gameplay-cele', null, { hidden: true, title: 'Dismiss', role: 'status', onclick: () => { cele.life = Math.min(cele.life, 0.2); } });
  cele.seal = el('div', 'dlc-gameplay-cele-seal');
  cele.seal.innerHTML = SEAL;
  cele.kicker = el('div', 'dlc-gameplay-cele-kicker', '');
  cele.title = el('div', 'dlc-gameplay-cele-title', '');
  cele.lines = el('div');
  const celeText = el('div');
  celeText.append(cele.kicker, cele.title, cele.lines);
  cele.root.append(cele.seal, celeText);
  cele.life = 0;
  const celeQueue = [];

  function celebrate(payload) {
    if (disposed || !root) return;
    celeQueue.push(payload);
  }

  function updateCelebration(dt) {
    if (cele.life > 0) {
      cele.life -= dt;
      if (cele.life <= 0) cele.root.hidden = true;
      else if (cele.life < 0.2) cele.root.classList.add('is-out');
      return;
    }
    if (!celeQueue.length || hudHidden) return;
    const next = celeQueue.shift();
    cele.kicker.textContent = next.kicker;
    cele.title.textContent = next.title;
    cele.lines.replaceChildren(...next.lines.map((l, i) => el('div', `dlc-gameplay-cele-line${i === 0 ? ' is-key' : ''}`, l)));
    cele.root.classList.remove('is-out');
    cele.root.hidden = false;
    cele.life = 2.4;
  }

  // photo layer: viewfinder, shutter flash, polaroid card
  const view = {};
  view.root = el('div', 'dlc-gameplay-view', null, { hidden: true });
  for (const c of ['tl', 'tr', 'bl', 'br']) view.root.appendChild(el('i', `dlc-gameplay-corner ${c}`));
  view.reticle = el('div', 'dlc-gameplay-reticle');
  view.subject = el('div', 'dlc-gameplay-subject', null, { hidden: true });
  view.bar = el('div', 'dlc-panel dlc-gameplay-shutter');
  view.text = el('span', 'dlc-gameplay-shutter-text', '');
  view.bar.append(el('i', 'dlc-gameplay-shutter-led'), view.text, button('Capture', { cls: 'sm primary', kbd: 'F', onClick: () => takePhoto() }));
  view.root.append(view.reticle, view.subject, view.bar);
  view.framed = false;
  const flash = el('div', 'dlc-gameplay-flash');
  const flashFrame = el('div', 'dlc-gameplay-flashframe');
  const pola = {};
  pola.root = el('div', 'dlc-gameplay-polaroid', null, { hidden: true });
  pola.img = el('img', null, null, { alt: '' });
  pola.noimg = el('div', 'dlc-gameplay-noimg', null, { hidden: true });
  pola.noimg.innerHTML = svg(GLYPH.photo, 34);
  pola.cap = el('div', 'dlc-gameplay-polaroid-cap', '');
  pola.sub = el('div', 'dlc-gameplay-polaroid-sub', '');
  pola.actions = el('div', 'dlc-row');
  pola.actions.append(
    button('Save PNG', { cls: 'sm', onClick: () => { if (pola.entry) savePhoto(pola.entry); } }),
    button('Close', { cls: 'sm ghost', onClick: () => { pola.life = Math.min(pola.life, 0.2); } }),
  );
  pola.root.append(pola.img, pola.noimg, pola.cap, pola.sub, pola.actions);
  pola.life = 0;
  pola.entry = null;

  hud.append(view.root, tk.root, toastBox, cele.root, pola.root, flashFrame, flash);

  function applyVisibility() {
    setShown(hud, !hudHidden);
    setShown(tk.root, challenge && !hudHidden);
    if (!(challenge && !hudHidden)) setShown(view.root, false);
    markersDirty = true;
    hudClock = 1;
  }

  const suggestion = () => defs.find((d) => statusOf(d) === 'available') || null;

  let dotsKey = '';
  function renderDots(r) {
    const key = `${r.def.id}:${r.done.join('')}:${r.obj}`;
    if (key === dotsKey) return;
    dotsKey = key;
    const nodes = r.def.steps.map((_, i) => el('i', `dlc-gameplay-dot${r.done[i] ? ' is-done' : i === r.obj ? ' is-now' : ''}`));
    nodes.push(el('span', 'dlc-gameplay-dotcount', `${r.count} / ${r.def.steps.length}`));
    tk.dots.replaceChildren(...nodes);
  }

  function photoCheck(step) {
    const cam = viewer.camera;
    const out = photoCheck.out;
    out.atSpot = false; out.framed = false; out.visible = false;
    if (!cam || !step.pos) return out;
    const px = player.has ? player.x : cam.position.x, py = player.has ? player.y : -cam.position.z;
    out.atSpot = Math.hypot(px - step.pos[0], py - step.pos[1]) <= step.radius * 1.15;
    if (!step.target) { out.framed = true; return out; }
    const e = cam.matrixWorld.elements;
    const dx = step.target.x - cam.position.x, dy = step.target.y - cam.position.y, dz = step.target.z - cam.position.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const cos = (-e[8] * dx - e[9] * dy - e[10] * dz) / dist;
    _p.copy(step.target).project(cam);
    out.visible = cos > 0 && Math.abs(_p.x) < 1.04 && Math.abs(_p.y) < 1.04;
    out.sx = _p.x; out.sy = _p.y;
    // The chase camera cannot tilt far, so "centred" is judged on the bearing; vertically the subject only has to sit in frame.
    const fx = -e[8], fz = -e[10];
    const bearing = Math.abs(Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz));
    out.framed = out.visible && Math.abs(_p.y) < 0.86 && bearing <= (step.tol * Math.PI) / 180
      && dist >= (step.minDist ?? 0) && dist <= (step.maxDist ?? Infinity);
    return out;
  }
  photoCheck.out = { atSpot: false, framed: false, visible: false, sx: 0, sy: 0 };

  const windowOk = (def) => !def.window || !def.strictWindow || inWindow(hour, def.window);

  function objectiveLabel(r, step) {
    if (step.type === 'photo' && photoCheck(step).atSpot) return step.subject ? `Frame ${step.subject} and press F` : 'Frame the view and press F';
    return step.label;
  }

  function hintFor(r, step) {
    const def = r.def;
    if (!windowOk(def)) return `Best during ${windowName(def)} · ${fmtHour(def.window[0])} – ${fmtHour(def.window[1])}`;
    const d = player.has && step.pos ? Math.hypot(step.pos[0] - player.x, step.pos[1] - player.y) : Infinity;
    if (step.type === 'gate' || step.type === 'ride') {
      if (!modeOk(step.mode)) {
        const ride = RIDE[step.mode];
        if (step.mode === 'walk') return 'This one is on foot · step down and stroll';
        return ride ? `Take the ${ride.label}${ride.key ? ` · ${ride.key}` : ''}` : null;
      }
      return r.timing ? null : 'The clock starts at the first gate — there is no hurry';
    }
    if (step.type === 'goto') {
      if (d <= step.radius && player.speed >= 3) return 'Ease to a gentle stop to hand over';
      const ride = RIDE[def.vehicle];
      if (ride && ride.key && player.mode === 'walk' && d > 60) return `A ${ride.label} suits this round · ${ride.key}`;
      return def.window && !inWindow(hour, def.window) ? `Loveliest between ${fmtHour(def.window[0])} and ${fmtHour(def.window[1])}` : null;
    }
    if (step.type === 'photo') {
      const c = photoCheck(step);
      if (!c.atSpot) return def.brief;
      return c.framed ? 'Subject in frame' : 'Turn until the marker lines up with the ring';
    }
    if (step.type === 'sit') return r.hold > 0 ? 'Stay a little while…' : d < step.radius + 6 ? 'Take a seat nearby · E' : null;
    if (step.type === 'event') return d < step.radius + 4 ? 'Step close and press E' : null;
    if (step.type === 'tour') return 'Walk in through the gate and take the stairs';
    if (step.type === 'greet') return 'Walk up to a resident and press E';
    return null;
  }

  let needleDeg = 0;
  function refreshTracker() {
    if (!challenge || hudHidden) return;
    const r = run;
    setShown(tk.obj, true);
    if (!r) {
      const next = suggestion();
      if (text.get(tk.icon) !== 'idle') { text.set(tk.icon, 'idle'); tk.icon.innerHTML = svg(GLYPH.stamp); }
      setText(tk.kind, 'Challenge Mode');
      setText(tk.clock, ''); setText(tk.par, '');
      setText(tk.title, next ? 'Choose a gentle quest' : 'Every quest is complete');
      setText(tk.objText, next ? `Next in the book · ${next.title}` : 'Replay any quest for a brighter medal, or simply wander.');
      setShown(tk.compass, false); setShown(tk.dots, false); setShown(tk.carry, false); setShown(tk.hold, false);
      setShown(tk.hint, true);
      setText(tk.hint, 'F takes a photo anywhere · M returns to Free Roam');
      setShown(tk.wait, false);
      setShown(tk.next, Boolean(next));
      setShown(tk.book, Boolean(city.modules?.ui?.toggleDrawer));
      setShown(tk.actions, Boolean(next) || Boolean(city.modules?.ui?.toggleDrawer));
      return;
    }
    const def = r.def;
    const step = def.steps[r.obj] || def.steps[def.steps.length - 1];
    if (text.get(tk.icon) !== def.kind) { text.set(tk.icon, def.kind); tk.icon.innerHTML = svg(GLYPH[def.kind] || GLYPH.pin); }
    setText(tk.kind, KIND_LABEL[def.kind] || 'Quest');
    setText(tk.title, def.title);
    if (def.parSeconds) {
      setText(tk.clock, r.timing || r.elapsed > 0 ? fmtClock(r.elapsed) : '');
      setText(tk.par, `par ${fmtClock(def.parSeconds)}`);
    } else { setText(tk.clock, ''); setText(tk.par, ''); }
    setText(tk.objText, objectiveLabel(r, step));
    setShown(tk.dots, true);
    renderDots(r);
    // compass: bearing of the objective relative to where the camera looks
    const cam = viewer.camera;
    const ox = player.has ? player.x : cam ? cam.position.x : 0, oy = player.has ? player.y : cam ? -cam.position.z : 0;
    if (step.pos && cam) {
      const dx = step.pos[0] - ox, dy = step.pos[1] - oy;
      const e = cam.matrixWorld.elements;
      const fx = -e[8], fy = e[10];
      const rel = Math.atan2(fx * dy - fy * dx, fx * dx + fy * dy);
      let deg = Math.round((-rel * 180) / Math.PI / 3) * 3;
      deg += Math.round((needleDeg - deg) / 360) * 360;      // shortest way round, so the needle never spins
      if (deg !== needleDeg) { needleDeg = deg; tk.needle.style.transform = `rotate(${deg}deg)`; }
      setText(tk.dist, fmtDist(Math.hypot(dx, dy)));
      setShown(tk.compass, true);
    } else setShown(tk.compass, false);
    const carrying = def.kind === 'delivery' && r.carried;
    setShown(tk.carry, carrying);
    if (carrying) setText(tk.carryText, `${ITEM[def.item] || 'Parcel'} · ${def.steps.length - r.count} to deliver`);
    const holding = step.type === 'sit' && r.hold > 0;
    setShown(tk.hold, holding);
    if (holding) tk.holdBar.style.width = `${Math.round(clamp(r.hold / step.hold, 0, 1) * 100)}%`;
    const hint = hintFor(r, step);
    setShown(tk.hint, Boolean(hint));
    if (hint) setText(tk.hint, hint);
    const needWait = Boolean(def.window) && !inWindow(hour, def.window) && !ease;
    setShown(tk.wait, needWait);
    if (needWait) setText(tk.wait, `Wait until ${windowName(def)}`);
    setShown(tk.next, false); setShown(tk.book, false);
    setShown(tk.actions, needWait);
  }

  function refreshViewfinder() {
    const step = challenge && !hudHidden && run ? run.def.steps[run.obj] : null;
    if (!step || step.type !== 'photo') { setShown(view.root, false); return; }
    const c = photoCheck(step);
    setShown(view.root, c.atSpot);
    if (!c.atSpot) return;
    const ok = c.framed && windowOk(run.def);
    if (ok !== view.framed) { view.framed = ok; view.root.classList.toggle('is-framed', ok); }
    setShown(view.subject, c.visible);
    if (c.visible) {
      view.subject.style.left = `${((c.sx * 0.5 + 0.5) * 100).toFixed(1)}%`;
      view.subject.style.top = `${((0.5 - c.sy * 0.5) * 100).toFixed(1)}%`;
    }
    setText(view.text, !windowOk(run.def) ? `Wait for ${windowName(run.def)}` : c.framed ? 'Subject in frame' : c.visible ? 'Line the marker up with the ring' : 'Turn towards the view');
  }

  // ---- photo mode ----------------------------------------------------------------------------------------------------
  const thumbCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;

  // Renders one clean frame (markers hidden) and copies it while the drawing buffer is still valid.
  function captureFrame() {
    const canvas = viewer.canvas;
    if (!canvas || !thumbCanvas) return null;
    const wasVisible = group.visible;
    group.visible = false;
    try {
      let blob = null;
      if (typeof viewer.snapshot === 'function') blob = viewer.snapshot();
      else if (viewer.renderer && viewer.scene && viewer.camera) viewer.renderer.render(viewer.scene, viewer.camera);
      const w = canvas.width, h = canvas.height;
      if (!w || !h) return null;
      const tw = Math.min(THUMB_W, w), th = Math.max(1, Math.round((tw * h) / w));
      thumbCanvas.width = tw; thumbCanvas.height = th;
      thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, tw, th);
      const thumb = thumbCanvas.toDataURL('image/jpeg', 0.84);
      if (!blob && canvas.toBlob) blob = new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      return { thumb, blob: Promise.resolve(blob).catch(() => null), w, h };
    } catch {
      return null;
    } finally {
      group.visible = wasVisible;
      viewer.dirty = true;
    }
  }

  function nearestLandmark(x, y, within) {
    let best = null, bestD = within;
    for (const d of discoverables) {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist < bestD) { best = d; bestD = dist; }
    }
    return best;
  }

  function savePhoto(entry) {
    if (typeof document === 'undefined') return;
    try {
      if (lastUrl) { URL.revokeObjectURL(lastUrl); lastUrl = null; }
      const href = entry.blob ? (lastUrl = URL.createObjectURL(entry.blob)) : entry.thumb;
      if (!href) return;
      const a = el('a', null, null, { href, download: `dream-lake-city-${entry.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo'}-${entry.id}.${entry.blob ? 'png' : 'jpg'}` });
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch { /* downloads may be blocked; the album keeps the frame */ }
  }

  function showPolaroid(entry) {
    pola.entry = entry;
    setShown(pola.img, Boolean(entry.thumb));
    setShown(pola.noimg, !entry.thumb);
    if (entry.thumb) pola.img.src = entry.thumb;
    pola.cap.textContent = entry.title;
    pola.sub.textContent = entry.sub;
    pola.root.classList.remove('is-out');
    pola.root.hidden = true;
    void pola.root.offsetWidth;                // restart the slide-in for a second photo
    pola.root.hidden = false;
    pola.life = 7;
    for (const f of [flash, flashFrame]) { f.classList.remove('is-on'); void f.offsetWidth; f.classList.add('is-on'); }
  }

  function takePhoto() {
    if (disposed) return false;
    const r = challenge && run ? run : null;
    const idx = r ? r.def.steps.findIndex((s, i) => s.type === 'photo' && isLive(r, i)) : -1;
    const step = idx >= 0 ? r.def.steps[idx] : null;
    let ok = !step, reason = null;
    if (step) {
      const c = photoCheck(step);
      reason = !c.atSpot ? 'spot' : !windowOk(r.def) ? 'window' : !c.framed ? 'frame' : null;
      ok = !reason;
    }
    const cam = viewer.camera;
    const px = player.has ? player.x : cam ? cam.position.x : 0, py = player.has ? player.y : cam ? -cam.position.z : 0;
    const place = nearestLandmark(px, py, 36);
    const shot = captureFrame();
    const entry = {
      id: ++albumSeq, thumb: shot?.thumb || null, blob: null, w: shot?.w || 0, h: shot?.h || 0, questId: step && ok ? r.def.id : null,
      title: step && ok ? r.def.title : place ? place.label : 'Somewhere in the Lake City', sub: `${fmtHour(hour)}${step && ok ? ` · ${step.place}` : ''}`,
    };
    shot?.blob.then((b) => { if (!disposed && album.includes(entry)) entry.blob = b || null; });
    album.push(entry);
    while (album.length > ALBUM_MAX) album.shift();
    save.photos += 1;
    persist();
    if (!hudHidden) showPolaroid(entry);
    city.emit?.('photo', { questId: step ? r.def.id : undefined, spotId: place?.landmark ? place.id : undefined, ok });
    if (step && ok) completeStep(idx);
    else {
      if (reason === 'spot') toast(`Saved to the album — the postcard view is at ${step.place}`, { icon: 'photo' });
      else if (reason === 'window') toast(`Saved to the album — this postcard glows at ${windowName(r.def)}`, { icon: 'photo' });
      else if (reason === 'frame') toast('Saved to the album — turn a little more towards the view', { icon: 'photo' });
      refreshProgress();
      city.emit?.('progress', progressOut);
      syncPanel();
    }
    return ok;
  }

  // ---- time of day (free in this city: one tap eases the clock into a quest's window) -------------------------------
  function waitForWindow() {
    const def = run?.def;
    if (!def?.window || inWindow(hour, def.window)) return false;
    const to = clamp(windowHour(def.window), 5, 22.5);
    if (reduceMotion || !lc.setTimeOfDay) {
      if (lc.setTimeOfDay) lc.setTimeOfDay(to); else lc.timeOfDay = to;
      city.modules?.ui?.sync?.();
    } else ease = { from: hour, to, t: 0 };
    toast(`The light turns towards ${windowName(def)}`, { icon: 'clock' });
    hudClock = 1;
    return true;
  }

  function updateEase(dt) {
    ease.t = Math.min(1, ease.t + dt / 2.4);
    const k = ease.t * ease.t * (3 - 2 * ease.t);
    lc.setTimeOfDay(ease.from + (ease.to - ease.from) * k);
    if (ease.t >= 1) { ease = null; city.modules?.ui?.sync?.(); hudClock = 1; }
  }

  // ---- quest engine --------------------------------------------------------------------------------------------------
  function announce(type, def) {
    refreshRows();
    city.emit?.('quest', { type, id: def.id, quest: rowById.get(def.id) });
  }

  function startQuest(id) {
    const def = byId.get(id);
    if (!def || disposed) return false;
    if (isLocked(def)) { toast(`${def.chapter} opens with ${chapterGate(def.chapter)} passport stamps`, { icon: 'lock' }); return false; }
    if (run?.def === def) { if (!challenge) enableChallenge(); return true; }
    if (run) abandonQuest(true);
    enableChallenge();
    run = { def, done: def.steps.map(() => 0), count: 0, elapsed: 0, timing: false, obj: 0, hold: 0, swing: 0, usedVillas: new Set(), carried: false };
    run.obj = Math.max(0, pickObjective(run));
    markersDirty = true; hudClock = 1; dotsKey = '';
    announce('start', def);
    syncPanel();
    viewer.dirty = true;
    return true;
  }

  function enableChallenge() {
    if (challenge) return;
    city.setChallengeMode?.(true);
    if (!challenge) setChallengeMode(true);     // a host without the city toggle still switches the module
  }

  function abandonQuest(quiet = false) {
    if (!run) return false;
    const def = run.def;
    run = null;
    markersDirty = true; hudClock = 1;
    announce('abandon', def);
    if (quiet !== true) toast(`${def.title} is set aside — pick it up whenever you like`, { icon: 'leaf' });
    syncPanel();
    viewer.dirty = true;
    return true;
  }

  function completeStep(i, note) {
    const r = run;
    if (!r || r.done[i]) return;
    const def = r.def, step = def.steps[i];
    r.done[i] = 1; r.count += 1; r.hold = 0; r.swing = 0;
    if (step.type === 'goto' && step.beat === 'pickup') {
      r.carried = true; r.timing = true;
      toast(`${ITEM[def.item] || 'Parcel'} · ${def.steps.length - r.count} stops ahead`, { tag: 'Collected', icon: 'carry' });
    } else if (step.type === 'goto' && step.beat === 'handover') {
      toast(step.place || 'Handed over', { tag: 'Handed over', icon: 'check' });
    } else if ((step.type === 'gate' || step.type === 'ride') && !r.timing) {
      r.timing = true;
      if (def.parSeconds) toast(`A gentle par of ${fmtClock(def.parSeconds)} — enjoy the ride`, { tag: 'Under way', icon: 'trial' });
    } else if (step.type === 'event' || step.type === 'sit' || step.type === 'tour' || step.type === 'greet') {
      if (r.count < def.steps.length) toast(note || step.place || step.label, { tag: `${r.count} of ${def.steps.length}`, icon: 'check' });
    }
    if (r.count >= def.steps.length) { finishQuest(); return; }
    r.obj = Math.max(0, pickObjective(r));
    markersDirty = true; hudClock = 1;
    announce('step', def);
    viewer.dirty = true;
  }

  function finishQuest(forcedSeconds) {
    const r = run;
    if (!r) return;
    const def = r.def;
    const seconds = Number.isFinite(forcedSeconds) ? forcedSeconds : r.elapsed;
    const before = progressOut;
    const prev = questSave(def.id);
    const first = !prev?.done;
    let medal = null;
    if (def.parSeconds) medal = seconds <= def.parSeconds ? 'gold' : seconds <= def.parSeconds * 1.4 ? 'silver' : 'bronze';
    const better = def.parSeconds && (prev?.best == null || seconds < prev.best);
    save.quests[def.id] = {
      done: true, best: def.parSeconds ? (better ? Math.round(seconds * 10) / 10 : prev.best) : null,
      medal: (MEDAL_ORDER[medal] || 0) >= (MEDAL_ORDER[prev?.medal] || 0) ? medal : prev.medal,
    };
    if (def.reward?.postcard) save.postcards[def.reward.postcard] = 1;
    persist();
    run = null;
    markersDirty = true; hudClock = 1;
    const now = refreshProgress();
    const lines = [];
    const stamps = def.reward?.stamps || 0;
    const medalText = medal ? `${MEDAL_LABEL[medal]} medal · ${fmtClock(seconds)}${!first && better ? ' · new best' : ''}` : null;
    if (first) lines.push([stamps ? `+${stamps} ${stamps === 1 ? 'stamp' : 'stamps'}` : null, medalText].filter(Boolean).join(' · ') || 'Beautifully done');
    else lines.push(medalText || 'A favourite, revisited');
    if (first && def.reward?.unlock && unlockLabels[def.reward.unlock]) lines.push(`Unlocked · ${unlockLabels[def.reward.unlock]}`);
    if (first && def.reward?.postcard) lines.push(`Postcard collected · ${titleCase(def.reward.postcard)}`);
    if (now.rank.title !== before.rank.title) lines.push(`New rank · ${now.rank.title}`);
    celebrate({ kicker: first ? `${stampsName} stamped` : 'Quest complete', title: def.title, lines });
    announce('complete', def);
    city.emit?.('progress', now);
    syncPanel();
    viewer.dirty = true;
  }

  function onRitual(e) {
    if (!e || disposed) return;
    discover(e.type, FIRSTS[e.type]);
    const r = challenge ? run : null;
    if (!r) return;
    hour = lc.timeOfDay ?? hour;
    const steps = r.def.steps;
    const pos = point(e.pos);
    // A jhula ride also counts as sitting on the swing, for cities where the swing is an interactable, not a seat.
    if (e.type === 'jhula') {
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        if (s.type === 'sit' && isLive(r, i) && (!pos || Math.hypot(pos[0] - s.pos[0], pos[1] - s.pos[1]) <= s.radius + 3)) { r.swing = s.hold + 2; return; }
      }
    }
    let hit = -1, hitD = Infinity;
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (s.type !== 'event' || s.event !== e.type || !isLive(r, i)) continue;
      const d = pos && s.pos ? Math.hypot(pos[0] - s.pos[0], pos[1] - s.pos[1]) : (Number.isInteger(e.index) && steps.filter((x) => x.type === 'event').indexOf(s) === e.index ? 0 : 1e6);
      if (d <= Math.max(3, s.radius + 1) && d < hitD) { hit = i; hitD = d; }
    }
    if (hit < 0) return;
    if (!windowOk(r.def)) {
      toast(`Lovely — it will count during ${windowName(r.def)}`, { icon: 'clock' });
      hudClock = 1;
      return;
    }
    completeStep(hit);
  }

  function onGreet(e) {
    if (disposed) return;
    discover('greet', FIRSTS.greet);
    const r = challenge ? run : null;
    if (!r) return;
    const i = r.def.steps.findIndex((s, k) => s.type === 'greet' && isLive(r, k) && (!s.who || s.who === e?.id));
    if (i >= 0) completeStep(i, e?.name ? `Namaste, ${e.name}` : null);
  }

  function stepQuest(dt, slow) {
    const r = run;
    if (r.timing) r.elapsed += dt;
    if (!player.has) return;
    const steps = r.def.steps;
    let sitting = false;
    for (let i = 0; i < steps.length; i++) {
      if (r.done[i]) continue;
      const s = steps[i];
      if (!isLive(r, i)) continue;
      const d = s.pos ? Math.hypot(s.pos[0] - player.x, s.pos[1] - player.y) : 0;
      if (s.type === 'goto') {
        if (d <= s.radius && (player.mode === 'walk' || player.mode === 'seated' || player.speed < 3)) { completeStep(i); return; }
      } else if (s.type === 'gate') {
        if (d <= s.radius && modeOk(s.mode)) { completeStep(i); return; }
      } else if (s.type === 'ride') {
        if (modeOk(s.mode)) { completeStep(i); return; }
      } else if (s.type === 'sit') {
        if (d <= s.radius + 0.8 && (player.mode === 'seated' || r.swing > 0) && windowOk(r.def)) {
          sitting = true;
          r.hold += dt;
          if (r.hold >= s.hold) { completeStep(i); return; }
        }
      } else if (s.type === 'tour' && slow && windowOk(r.def)) {
        const inside = lc.villas?.findInsideShowcase?.(player.x, player.y, player.z);
        const id = inside?.placement?.id;
        // Homes that are not walk-in showcases count from their garden.
        const fallback = !inside && s.villa && d <= 9 && !(lc.villas?.showcasePlacements || []).some((p) => p.id === s.villa);
        if (fallback || (id && (s.villa ? id === s.villa : !r.usedVillas.has(id)) && (s.floor == null || inside.floorIdx === s.floor))) {
          if (id) r.usedVillas.add(id);
          completeStep(i);
          return;
        }
      }
    }
    if (r.swing > 0) r.swing -= dt;
    if (!sitting && r.hold > 0) r.hold = 0;
    if (slow) {
      const obj = pickObjective(r);
      if (obj >= 0 && obj !== r.obj) { r.obj = obj; markersDirty = true; }
    }
  }

  // ---- discoveries (count in both modes) -----------------------------------------------------------------------------
  function discover(id, label) {
    if (!id || !label || save.discoveries[id]) return;
    const before = progressOut;
    save.discoveries[id] = 1;
    persist();
    const now = refreshProgress();
    toast(label, { tag: 'Discovered', icon: 'pin', ms: 2800 });
    if (now.stamps > before.stamps) toast(`${now.discoveries} discoveries · a passport stamp for the curious`, { tag: '+1 stamp', icon: 'stamp' });
    if (now.rank.title !== before.rank.title) toast(now.rank.title, { tag: 'New rank', icon: 'stamp', ms: 4200 });
    refreshRows();
    city.emit?.('progress', now);
    syncPanel();
  }

  function scanDiscoveries() {
    for (const d of discoverables) {
      if (save.discoveries[d.id]) continue;
      if (Math.abs(d.x - player.x) < d.r && Math.abs(d.y - player.y) < d.r && Math.hypot(d.x - player.x, d.y - player.y) < d.r) { discover(d.id, d.label); return; }
    }
  }

  // ---- travel ---------------------------------------------------------------------------------------------------------
  function travelSpot(def, step) {
    const [x, y] = step.pos || def.steps.find((s) => s.pos)?.pos || [0, 0];
    const near = (dream?.fastTravel || []).find((f) => point(f.pos) && Math.hypot(f.pos[0] - x, f.pos[1] - y) < 14);
    if (step.type === 'ride' && near) return { x: near.pos[0], y: near.pos[1], yaw: near.yaw || 0 };
    if (step.type === 'tour') {
      const home = homes.get(step.villa);
      const pl = (lc.villas?.showcasePlacements || []).find((p) => p.id === step.villa);
      if (home) {
        const yaw = home.yaw || 0, depth = (pl?.hd ?? 9) + 4;
        return { x: home.center[0] + Math.sin(yaw) * depth, y: home.center[1] - Math.cos(yaw) * depth, yaw };
      }
    }
    const wet = (px, py) => { try { return Boolean(sampler?.isWater?.(px, py, 0.4)); } catch { return false; } };
    if (wet(x, y)) {
      // Water starts (boat glides, pier postcards): arrive on the nearest pier deck instead of in the lake.
      let pier = null, best = Infinity;
      for (const p of spec.piers || []) {
        const d = Math.hypot(p.pos[0] - x, p.pos[1] - y);
        if (d < best) { best = d; pier = p; }
      }
      if (pier && step.onPier && best < 30) return { x, y, z: (pier.z ?? -0.82) + 0.06, yaw: step.lookAt ? Math.atan2(-(step.lookAt[0] - x), step.lookAt[1] - y) : 0 };
      if (pier) {
        const out = [Math.sin(pier.yaw || 0), -Math.cos(pier.yaw || 0)];
        return { x: pier.pos[0] + out[0] * 2, y: pier.pos[1] + out[1] * 2, z: (pier.z ?? -0.82) + 0.06, yaw: Math.atan2(-out[0], out[1]) };
      }
    }
    if (step.type === 'gate') {
      // Arrive a few steps before the first gate, facing it, with room to mount.
      const i = def.steps.indexOf(step);
      const nextPos = def.steps[i + 1]?.pos;
      if (nextPos) {
        const dx = x - nextPos[0], dy = y - nextPos[1], len = Math.hypot(dx, dy) || 1, back = step.radius + 2.5;
        const bx = x + (dx / len) * back, by = y + (dy / len) * back;
        if (!wet(bx, by)) return { x: bx, y: by, yaw: Math.atan2(dx, -dy) };
      }
    }
    return { x, y, yaw: step.lookAt ? Math.atan2(-(step.lookAt[0] - x), step.lookAt[1] - y) : 0 };
  }

  function travelToStart(id) {
    const def = byId.get(id) || run?.def;
    if (!def) return false;
    const step = run?.def === def ? def.steps[run.obj] : def.steps[0];
    const t = travelSpot(def, step);
    const ok = city.teleportAvatar?.(t.x, t.y, { yaw: t.yaw, ...(t.z != null ? { z: t.z } : {}) });
    if (ok) viewer.onStatus?.(`${def.title} · ${step.place || 'start'}`);
    return Boolean(ok);
  }

  // ---- quest book + passport panel -----------------------------------------------------------------------------------
  let panel = null;
  const collapsed = new Map();

  function mountPanel(container) {
    if (!container || disposed) return;
    panel?.root.remove();
    const p = { root: el('div', 'dlc-gameplay-book'), cards: new Map(), chapters: new Map(), selected: null, albumKey: '', confirm: false };
    // passport
    const pass = el('div', 'dlc-gameplay-pass');
    const top = el('div', 'dlc-gameplay-pass-top');
    const seal = el('div', 'dlc-gameplay-pass-seal');
    seal.innerHTML = SEAL;
    const who = el('div', 'dlc-grow');
    p.rank = el('div', 'dlc-gameplay-rank', '');
    who.append(el('div', 'dlc-gameplay-kicker', stampsName), p.rank);
    top.append(seal, who);
    p.next = el('div', 'dlc-gameplay-pass-next');
    p.nextA = el('span', null, '');
    p.nextB = el('span', null, '');
    p.next.append(p.nextA, p.nextB);
    p.meter = el('div', 'dlc-meter');
    p.meterBar = el('i');
    p.meter.appendChild(p.meterBar);
    const stats = el('div', 'dlc-gameplay-stats');
    p.stat = {};
    for (const [key, label] of [['quests', 'Quests'], ['medals', 'Gold'], ['found', 'Found'], ['photos', 'Photos']]) {
      const cell = el('div', 'dlc-gameplay-stat');
      p.stat[key] = el('b', null, '0');
      cell.append(p.stat[key], el('span', null, label));
      stats.appendChild(cell);
    }
    p.unlocks = el('div', 'dlc-gameplay-unlocks');
    p.unlockChips = Object.entries(unlockLabels).map(([id, label]) => {
      const chip = el('span', 'dlc-chip', null, { title: label });
      const ico = glyph('lock', 11);
      chip.append(ico, el('span', null, label));
      p.unlocks.appendChild(chip);
      return { id, chip, ico };
    });
    pass.append(top, p.next, p.meter, stats, p.unlocks);
    // play mode
    const mode = el('div', 'dlc-gameplay-mode');
    p.free = button('Free Roam', { title: 'Wander with a clear screen. Quests pause and discoveries still count.', onClick: () => { city.setChallengeMode?.(false); if (challenge) setChallengeMode(false); } });
    p.chal = button('Challenge Mode', { kbd: 'M', title: 'Show the quest tracker and waypoint beacons.', onClick: () => enableChallenge() });
    mode.append(p.free, p.chal);
    p.modeNote = el('div', 'dlc-sub', '');
    p.root.append(pass, mode, p.modeNote);
    // chapters
    for (const chapter of chapters) {
      const head = el('button', 'dlc-gameplay-chapter', null, { type: 'button' });
      const note = el('span', 'dlc-gameplay-chapter-note', '');
      head.append(glyph('chev', 12), el('span', 'dlc-gameplay-chapter-title', chapter), note);
      const list = el('div', 'dlc-gameplay-quests');
      head.onclick = (e) => { e.preventDefault(); collapsed.set(chapter, !collapsed.get(chapter)); head.blur(); syncPanel(); };
      p.chapters.set(chapter, { head, note, list });
      const wrap = el('div');
      wrap.append(head, list);
      p.root.appendChild(wrap);
      for (const def of defs.filter((d) => d.chapter === chapter)) {
        const c = { root: el('div', 'dlc-card dlc-gameplay-q') };
        const h = el('div', 'dlc-gameplay-q-head');
        c.status = el('span', 'dlc-chip', '');
        h.append(glyph(def.kind), el('div', 'dlc-card-title dlc-grow', def.title), c.status);
        c.meta = el('div', 'dlc-gameplay-q-meta');
        const ride = RIDE[def.vehicle];
        if (ride) c.meta.appendChild(el('span', 'dlc-chip', def.kind === 'trial' ? titleCase(ride.label) : `${titleCase(ride.label)} suggested`));
        if (def.window) c.meta.appendChild(el('span', 'dlc-chip', `${fmtHour(def.window[0])} – ${fmtHour(def.window[1])}`));
        if (def.parSeconds) c.meta.appendChild(el('span', 'dlc-chip', `Par ${fmtClock(def.parSeconds)}`));
        c.best = el('span', 'dlc-chip', null, { hidden: true });
        c.bestDot = el('i', 'dlc-gameplay-medal');
        c.bestText = el('span', null, '');
        c.best.append(c.bestDot, c.bestText);
        const stamps = def.reward?.stamps || 0;
        c.reward = el('span', 'dlc-chip', `${stamps} ${stamps === 1 ? 'stamp' : 'stamps'}${def.reward?.unlock && unlockLabels[def.reward.unlock] ? ` · ${unlockLabels[def.reward.unlock]}` : ''}`);
        c.meta.append(c.best, c.reward);
        c.actions = el('div', 'dlc-gameplay-q-actions');
        c.start = button('Start', { cls: 'sm primary', onClick: () => startQuest(def.id) });
        c.abandon = button('Set aside', { cls: 'sm', onClick: () => abandonQuest() });
        c.travel = button('Travel to start', { cls: 'sm ghost', onClick: () => travelToStart(def.id) });
        c.actions.append(c.start, c.abandon, c.travel);
        c.root.append(h, el('div', 'dlc-gameplay-q-brief', def.brief), c.meta, c.actions);
        list.appendChild(c.root);
        p.cards.set(def.id, c);
      }
    }
    // album
    p.albumHead = el('div', 'dlc-h2', 'Photo album');
    p.album = el('div', 'dlc-gameplay-album dlc-scroll');
    p.albumEmpty = el('div', 'dlc-sub', 'Press F in Challenge Mode, or use the shutter, to keep a view. The album holds your last twelve photos for this visit.');
    p.preview = el('div', 'dlc-card dlc-gameplay-preview', null, { hidden: true });
    p.root.append(p.albumHead, p.album, p.albumEmpty, p.preview);
    // reset
    p.reset = el('div', 'dlc-row');
    p.root.append(el('hr', 'dlc-sep'), p.reset);
    container.appendChild(p.root);
    panel = p;
    syncPanel();
  }

  function renderAlbum(p) {
    const key = `${album.map((a) => a.id).join(',')}|${p.selected}`;
    if (key === p.albumKey) return;
    p.albumKey = key;
    p.albumHead.textContent = album.length ? `Photo album · ${album.length} of ${ALBUM_MAX}` : 'Photo album';
    setShown(p.albumEmpty, !album.length);
    setShown(p.album, album.length > 0);
    p.album.replaceChildren(...[...album].reverse().map((entry) => {
      const b = el('button', `dlc-gameplay-thumb${entry.id === p.selected ? ' is-on' : ''}`, null, { type: 'button', title: `${entry.title} · ${entry.sub}`, 'aria-label': entry.title });
      if (entry.thumb) b.style.backgroundImage = `url(${entry.thumb})`;
      b.onclick = (e) => { e.preventDefault(); p.selected = p.selected === entry.id ? null : entry.id; b.blur(); syncPanel(); };
      return b;
    }));
    const sel = album.find((a) => a.id === p.selected) || null;
    setShown(p.preview, Boolean(sel));
    if (!sel) return;
    const img = sel.thumb ? el('img', null, null, { src: sel.thumb, alt: sel.title }) : el('div', 'dlc-gameplay-noimg');
    if (!sel.thumb) img.innerHTML = svg(GLYPH.photo, 30);
    const row = el('div', 'dlc-row');
    row.append(
      button('Save PNG', { cls: 'sm primary', onClick: () => savePhoto(sel) }),
      button('Remove', { cls: 'sm ghost', onClick: () => { album.splice(album.indexOf(sel), 1); p.selected = null; syncPanel(); } }),
    );
    p.preview.replaceChildren(img, el('div', 'dlc-card-title', sel.title), el('div', 'dlc-sub', `${sel.sub}${sel.w ? ` · ${sel.w} × ${sel.h}` : ''}`), el('div', null, null, { style: { height: '8px' } }), row);
  }

  function renderReset(p) {
    if (p.confirm) {
      p.reset.replaceChildren(
        el('span', 'dlc-sub dlc-grow', 'Clear every stamp, medal and discovery?'),
        button('Reset', { cls: 'sm primary', onClick: () => { p.confirm = false; resetProgress(); } }),
        button('Keep', { cls: 'sm', onClick: () => { p.confirm = false; renderReset(p); } }),
      );
    } else {
      p.reset.replaceChildren(button('Reset progress', { cls: 'sm ghost', onClick: () => { p.confirm = true; renderReset(p); } }));
    }
  }

  function syncPanel() {
    const p = panel;
    if (!p || disposed) return;
    const pr = progressOut;
    refreshRows();
    p.rank.textContent = pr.rank.title;
    p.nextA.textContent = `${pr.stamps} ${pr.stamps === 1 ? 'stamp' : 'stamps'}`;
    p.nextB.textContent = pr.nextRank ? `${pr.nextRank.stamps - pr.stamps} more to ${pr.nextRank.title}` : 'The highest honour of the city';
    const span = pr.nextRank ? pr.nextRank.stamps - pr.rank.stamps : 1;
    p.meterBar.style.width = `${Math.round(clamp(pr.nextRank ? (pr.stamps - pr.rank.stamps) / span : 1, 0, 1) * 100)}%`;
    p.stat.quests.textContent = `${pr.completed.length}/${pr.questsTotal}`;
    p.stat.medals.textContent = String(pr.medals.gold);
    p.stat.found.textContent = `${pr.discoveries}/${pr.discoveriesTotal}`;
    p.stat.photos.textContent = String(pr.photos);
    for (const u of p.unlockChips) {
      const on = unlocked.has(u.id);
      u.chip.className = `dlc-chip${on ? ' gold' : ' is-locked'}`;
      u.ico.hidden = on;
    }
    p.free.setAttribute('aria-pressed', String(!challenge));
    p.chal.setAttribute('aria-pressed', String(challenge));
    p.modeNote.textContent = challenge
      ? 'Challenge Mode · the tracker and a soft beacon guide you. Nothing can be failed.'
      : run ? `Free Roam · ${run.def.title} is paused and waiting for you.` : 'Free Roam · a clear screen. Discoveries still fill your passport.';
    const focus = run?.def.chapter || suggestion()?.chapter || chapters[0];
    for (const chapter of chapters) {
      const c = p.chapters.get(chapter);
      const list = defs.filter((d) => d.chapter === chapter);
      const done = list.filter((d) => questSave(d.id)?.done).length;
      const locked = list.every((d) => isLocked(d));
      if (!collapsed.has(chapter)) collapsed.set(chapter, chapter !== focus);
      const open = !collapsed.get(chapter);
      c.head.setAttribute('aria-expanded', String(open));
      c.note.textContent = locked ? `Opens at ${chapterGate(chapter)} stamps` : `${done} / ${list.length}`;
      c.list.hidden = !open;
    }
    for (const def of defs) {
      const c = p.cards.get(def.id);
      const row = rowById.get(def.id);
      const st = row.status;
      c.root.classList.toggle('is-active', st === 'active');
      c.root.classList.toggle('is-locked', st === 'locked');
      c.status.className = `dlc-chip${st === 'active' ? ' gold' : st === 'done' ? ' sage' : ''}`;
      c.status.textContent = st === 'active' ? (challenge ? 'Active' : 'Paused') : st === 'done' ? 'Complete' : st === 'locked' ? 'Locked' : 'Open';
      c.best.hidden = !row.medal;
      if (row.medal) { c.bestDot.className = `dlc-gameplay-medal ${row.medal}`; c.bestText.textContent = `${MEDAL_LABEL[row.medal]} · ${fmtClock(row.bestSeconds)}`; }
      c.reward.hidden = st === 'done';
      c.start.hidden = st === 'active' && challenge;
      c.start.disabled = st === 'locked';
      setText(c.start.firstChild, st === 'active' ? 'Resume' : st === 'done' ? 'Replay' : 'Start');
      c.abandon.hidden = st !== 'active';
      c.travel.hidden = st === 'locked';
      setText(c.travel.firstChild, st === 'active' ? 'Travel to objective' : 'Travel to start');
    }
    renderAlbum(p);
    renderReset(p);
  }

  // ---- public API -----------------------------------------------------------------------------------------------------
  function setChallengeMode(on) {
    on = Boolean(on);
    if (challenge === on) return;
    challenge = on;
    applyVisibility();
    if (on && run) toast(`${run.def.title} resumes where you left it`, { icon: 'leaf' });
    if (run) refreshRows();
    refreshTracker();
    syncPanel();
    viewer.dirty = true;
  }

  function setHudHidden(on) {
    on = Boolean(on);
    if (hudHidden === on) return;
    hudHidden = on;
    applyVisibility();
    refreshTracker();
    viewer.dirty = true;
  }

  function resetProgress() {
    if (run) abandonQuest(true);
    save = cleanSave(null);
    store.clear();
    refreshProgress();
    refreshRows();
    collapsed.clear();
    hudClock = 1;
    toast('A fresh passport — the city is yours to rediscover', { icon: 'stamp' });
    city.emit?.('progress', progressOut);
    syncPanel();
  }

  const activeOut = { id: '', title: '', kind: '', stepIndex: 0, stepCount: 0, objective: { label: '', pos: [0, 0] }, elapsed: 0, parSeconds: null, hint: null, paused: false };
  function active() {
    if (!run) return null;
    const def = run.def, step = def.steps[run.obj] || def.steps[0];
    activeOut.id = def.id; activeOut.title = def.title; activeOut.kind = def.kind;
    activeOut.stepIndex = run.count; activeOut.stepCount = def.steps.length;
    activeOut.objective.label = objectiveLabel(run, step);
    const pos = step.pos || def.steps.find((s) => s.pos)?.pos;
    activeOut.objective.pos[0] = pos ? pos[0] : 0; activeOut.objective.pos[1] = pos ? pos[1] : 0;
    activeOut.elapsed = run.elapsed; activeOut.parSeconds = def.parSeconds;
    activeOut.hint = hintFor(run, step);
    activeOut.paused = !challenge;
    return activeOut;
  }

  const waypointOut = { pos: [0, 0], label: '' };
  function waypoint() {
    if (!run || !challenge) return null;
    const step = run.def.steps[run.obj];
    if (!step?.pos) return null;
    waypointOut.pos[0] = step.pos[0]; waypointOut.pos[1] = step.pos[1];
    waypointOut.label = step.place || step.label;
    return waypointOut;
  }

  unsub.push(city.on?.('ritual', onRitual), city.on?.('greet', onGreet), city.on?.('teleport', () => { skipSpeed = true; slowClock = 1; hudClock = 1; }));
  applyVisibility();
  layoutMarkers();

  return {
    group,

    update(dt, time, st) {
      if (disposed) return;
      hour = st?.hour ?? lc.timeOfDay ?? 12;
      trackPlayer(dt);
      if (ease) updateEase(dt);
      slowClock += dt;
      const slow = slowClock >= 0.25;
      if (slow) {
        slowClock = 0;
        if (player.has) scanDiscoveries();
      }
      if (run && challenge) stepQuest(dt, slow);
      if (markersDirty) layoutMarkers();
      animateMarkers(dt, time);
      updateToasts(dt);
      updateCelebration(dt);
      if (pola.life > 0) {
        pola.life -= dt;
        if (pola.life <= 0) pola.root.hidden = true;
        else if (pola.life < 0.2) pola.root.classList.add('is-out');
      }
      hudClock += dt;
      if (hudClock >= 0.1) { hudClock = 0; refreshTracker(); }
      if (challenge && !hudHidden && run?.def.kind === 'photo') refreshViewfinder();
      else if (shown.get(view.root)) setShown(view.root, false);
    },

    updateLighting(grade) {
      const gain = GRADE_GAIN[grade] ?? 1;
      glowMat.uniforms.uGain.value = gain;
      gateMat.color.setScalar(0.55 + 0.5 * gain);
    },

    setPrewarmVisible(on) {
      prewarm = Boolean(on);
      layoutMarkers();
    },

    quests: () => refreshRows(),
    startQuest,
    abandonQuest: () => abandonQuest(),
    active,
    progress: () => progressOut,
    isUnlocked: (id) => unlocked.has(id),
    resetProgress,
    waypoint,
    setChallengeMode,
    setHudHidden,
    takePhoto,
    waitForWindow,
    travelToStart,
    album: () => album,
    toast: (message, opts) => toast(message, opts),
    mountPanel,
    syncPanel,

    telemetry: () => ({ challenge, active: run?.def.id || null, stamps: progressOut.stamps, rank: progressOut.rank.title, completed: progressOut.completed.length }),

    // Automation hooks for the capture harness and tests (never used by the game itself).
    _debug: {
      completeStep() { if (run) completeStep(run.obj); },
      completeQuest(id, seconds) { if (id && run?.def.id !== id && !startQuest(id)) return false; if (!run) return false; finishQuest(seconds ?? (run.def.parSeconds ? run.def.parSeconds * 0.9 : 0)); return true; },
      setPlayer(x, y, z, mode = 'walk') { debugPlayer = x == null ? null : { x, y, z: z ?? groundZ(x, y), mode }; skipSpeed = true; },
      state: () => ({ challenge, hudHidden, run: run && { id: run.def.id, done: [...run.done], obj: run.obj, elapsed: run.elapsed, timing: run.timing, hold: run.hold }, player: { ...player }, markers: { visible: group.visible, columns: columns.count, rings: rings.count, gates: gates.count } }),
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const off of unsub) off?.();
      unsub.length = 0;
      run = null;
      ease = null;
      toastQueue.length = 0;
      celeQueue.length = 0;
      album.length = 0;
      if (lastUrl) { try { URL.revokeObjectURL(lastUrl); } catch { /* already gone */ } lastUrl = null; }
      panel?.root.remove();
      panel = null;
      hud.remove();
      releaseDreamRoot(viewer);
      releaseStyles();
      group.removeFromParent();
      for (const g of [columnGeo, ringGeo, gateGeo]) g.dispose();
      for (const m of [columns, rings, gates]) m.dispose();
      glowMat.dispose();
      gateMat.dispose();
    },
  };
}
