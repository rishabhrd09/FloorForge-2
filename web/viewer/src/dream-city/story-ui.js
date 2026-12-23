// Dream Lake City — story mode DOM: the caption card (title, leela name, narration), the fade curtain used for
// scene changes, and the "Story & Character Studio" panel mounted into the Atmosphere drawer by ./ui.js.
// Created lazily the first time an episode plays or the panel is opened; removed by dispose().
import { el, button, addDreamStyles, dreamRoot, releaseDreamRoot } from './ui-kit.js';

const CSS = `
.dlc-story-curtain{position:absolute;inset:0;background:#0d0a12;opacity:0;pointer-events:none;transition:opacity .7s ease;z-index:30}
.dlc-story-cap{position:absolute;left:50%;bottom:max(28px,6vh);transform:translateX(-50%);width:min(760px,calc(100% - 32px));pointer-events:none;z-index:31;
  text-align:center;color:#fff7e8;font-family:var(--dlc-serif,Georgia,serif);text-shadow:0 1px 3px rgba(20,10,0,.75),0 0 18px rgba(30,16,4,.45)}
.dlc-story-cap .t{font-size:clamp(19px,2.6vw,30px);letter-spacing:.02em;opacity:0;transform:translateY(8px);transition:opacity .9s ease,transform .9s ease}
.dlc-story-cap .l{display:block;margin-top:4px;font:italic 500 clamp(13px,1.5vw,16px)/1.3 var(--dlc-serif,Georgia,serif);color:#f6d99a;opacity:0;transition:opacity .9s ease .25s}
.dlc-story-cap .n{margin-top:10px;font:400 clamp(14px,1.55vw,18px)/1.45 var(--dlc-sans,system-ui,sans-serif);opacity:0;transition:opacity .8s ease;
  background:rgba(22,14,10,.34);border-radius:12px;padding:8px 14px;display:inline-block;backdrop-filter:blur(3px)}
/* phones: the Atmosphere drawer opens over the lower screen, so the caption card moves up under the top bar */
:has(> .dlc-ui-shell.is-narrow .dlc-ui-drawer.is-open) > .dlc-story-cap{bottom:auto;top:76px}
.dlc-story-cap.show-t .t{opacity:1;transform:none}.dlc-story-cap.show-t .l{opacity:1}.dlc-story-cap.show-n .n{opacity:1}
.dlc-story-cap.off{display:none}
.dlc-story-studio{display:flex;flex-direction:column;gap:9px}
.dlc-story-eps{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px}
.dlc-story-eps .dlc-btn{min-height:44px;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px;padding:6px 10px;text-align:left;white-space:normal;line-height:1.15}
.dlc-story-eps .dlc-btn span,.dlc-story-eps .dlc-btn small{display:block}
.dlc-story-eps .dlc-btn small{color:var(--dlc-gold);font-size:11px;font-style:italic;margin-top:2px}
.dlc-story-eps .dlc-btn[aria-pressed="true"] small{color:inherit;opacity:.75}
.dlc-story-eps .dlc-btn[aria-pressed="true"]{border-color:var(--dlc-gold);box-shadow:inset 0 0 0 1px var(--dlc-gold)}
.dlc-story-row{display:flex;flex-wrap:wrap;gap:6px}
.dlc-story-row .dlc-btn{flex:1 1 auto;min-height:34px}
.dlc-story-sl{display:grid;grid-template-columns:minmax(92px,auto) 1fr;align-items:center;gap:4px 10px;font-size:12px;color:var(--dlc-dim)}
.dlc-story-sl input{min-height:24px}
.dlc-story-now{font-size:12px;color:var(--dlc-dim);min-height:16px}
`;

export function createStoryUI(viewer) {
  let root = null, curtain = null, cap = null, capT = null, capL = null, capN = null, panel = null;
  let captionsOn = true;
  const ensure = () => {
    if (root) return true;
    root = dreamRoot(viewer);
    if (!root) return false;
    addDreamStyles('dlc-story-ui', CSS);
    curtain = el('div', 'dlc-story-curtain', null, { 'aria-hidden': 'true' });
    cap = el('div', 'dlc-story-cap', null, { role: 'status', 'aria-live': 'polite' });
    capT = el('div', 't'); capL = el('span', 'l'); capN = el('div', 'n');
    const head = el('div'); head.append(capT, capL);
    cap.append(head, capN);
    root.append(curtain, cap);
    return true;
  };
  const api = {
    fade(on) { if (ensure()) curtain.style.opacity = on ? '1' : '0'; },
    title(t, leela) {
      if (!ensure()) return;
      capT.textContent = t || ''; capL.textContent = leela ? `${leela}` : '';
      cap.classList.toggle('show-t', Boolean(t));
    },
    line(text) {
      if (!ensure()) return;
      if (!text) { cap.classList.remove('show-n'); return; }
      capN.textContent = text; cap.classList.add('show-n');
    },
    clear() { if (cap) { cap.classList.remove('show-t', 'show-n'); } if (curtain) curtain.style.opacity = '0'; },
    setCaptions(on) { captionsOn = Boolean(on); if (ensure()) cap.classList.toggle('off', !captionsOn); },
    get captions() { return captionsOn; },
    mountPanel(body, story) {
      ensure();
      panel?.remove();
      panel = el('div', 'dlc-story-studio');
      const now = el('div', 'dlc-story-now', '', { 'aria-live': 'polite' });
      const eps = el('div', 'dlc-story-eps', null, { role: 'group', 'aria-label': 'Episodes' });
      const epBtns = [];
      story.episodes().forEach((e, i) => {
        const b = button('', { title: `${e.title} (${e.leela})`, onClick: () => story.playEpisode(i) });
        b.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-label', `Play episode ${i + 1}: ${e.title}, ${e.leela}`);
        b.append(el('span', null, `${i + 1}. ${e.title}`), el('small', null, e.leela));
        eps.appendChild(b); epBtns.push(b);
      });
      const row = el('div', 'dlc-story-row');
      const playB = button('Play', { onClick: () => story.togglePause() });
      playB.setAttribute('aria-label', 'Play or pause the episode');
      const nextB = button('Next', { onClick: () => story.next() }); nextB.setAttribute('aria-label', 'Next episode');
      const allB = button('Play all', { onClick: () => story.playAll() }); allB.setAttribute('aria-label', 'Play all six episodes in order');
      const stopB = button('Stop', { onClick: () => story.stop() }); stopB.setAttribute('aria-label', 'Stop the story and give the camera back');
      row.append(playB, nextB, allB, stopB);
      const capSw = el('button', 'dlc-ui-sw', null, { type: 'button', role: 'switch', 'aria-checked': String(captionsOn) });
      capSw.append(el('span', null, 'Captions'), el('i'));
      capSw.onclick = (e) => { e.preventDefault(); e.stopPropagation(); api.setCaptions(!captionsOn); capSw.setAttribute('aria-checked', String(captionsOn)); capSw.blur(); };
      const sliders = el('div', 'dlc-story-sl');
      const knobs = story.knobs();
      const defs = [['mood', 'Mood', 'Calm to joyful'], ['smile', 'Smile', 'Smile'], ['eyes', 'Eyes open', 'Eye openness'], ['gaze', 'Gaze to camera', 'Gaze toward camera'], ['wind', 'Wind in cloth', 'Wind in cloth and hair']];
      for (const [key, label, aria] of defs) {
        const id = `dlc-story-${key}`;
        const r = el('input', 'dlc-range', null, { type: 'range', min: '0', max: '1', step: '0.01', id, 'aria-label': aria });
        r.value = String(knobs[key]);
        r.oninput = () => story.setKnob(key, Number(r.value));
        sliders.append(el('label', null, label, { htmlFor: id }), r);
      }
      panel.append(el('div', 'dlc-sub', 'Six little leelas of Bal Krishna and Balram, played in the city’s Vrindavan.'), eps, row, now, capSw, sliders);
      body.appendChild(panel);
      const sync = () => {
        const s = story.status();
        epBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === s.index && s.active)));
        playB.firstChild.textContent = s.active && !s.paused ? 'Pause' : 'Play';
        now.textContent = s.active ? `${s.index + 1}/${epBtns.length} · ${s.title} · ${Math.floor(s.t)} / ${Math.round(s.duration)} s${s.paused ? ' · paused' : ''}${s.all ? ' · playing all' : ''}` : 'Pick an episode to begin.';
      };
      story.onChange = sync;
      sync();
      return panel;
    },
    dispose() {
      panel?.remove(); panel = null;
      curtain?.remove(); cap?.remove(); curtain = cap = null;
      if (root) releaseDreamRoot(viewer);
      root = null;
    },
  };
  return api;
}
