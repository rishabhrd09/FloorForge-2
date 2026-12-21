// Optional scene-authored alternatives, shared by the studio and the offline walkthrough.
import { WINDOW_STYLES } from './bungalow-live/window-themes.js';
export function mountFinishControls(viewer) {
  const stage = viewer.canvas.parentElement;
  const toolbar = stage.querySelector('.tools') || stage.closest('#home-panel')?.querySelector('.view-tools');
  if (!toolbar) return null; // Bare canvas used for gallery renders.
  const groups = viewer.data.finishOptions;
  const themes = viewer.data.finishPresets;
  const title = themes ? 'Interior themes' : 'Home finishes';
  const toggle = document.createElement('button');
  toggle.id = 'finishBtn';
  toggle.type = 'button';
  toggle.textContent = themes ? title : 'Finishes';
  toggle.className = 'glass-btn';
  toggle.style.order = '-1';
  toggle.style.fontWeight = '600';
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', 'finishPanel');
  const camera = toolbar.querySelector('#cameraMenu');
  if (camera) camera.after(toggle);
  else toolbar.prepend(toggle);

  const panel = document.createElement('div');
  panel.id = 'finishPanel';
  panel.setAttribute('role', 'region');
  panel.setAttribute('aria-label', title);
  panel.hidden = true;
  panel.innerHTML = `<style>
    #finishPanel{position:absolute;z-index:20;right:12px;bottom:55px;box-sizing:border-box;
      width:min(345px,calc(100% - 24px));padding:15px 16px 16px;max-height:calc(100% - 138px);
      overflow:auto;overscroll-behavior:contain;border:1px solid #d8d8c9;border-radius:12px;
      background:#fcfaf4fa;box-shadow:0 8px 42px #0e261e29;color:#203e34;
      font:13px/1.32 system-ui,sans-serif;backdrop-filter:blur(12px)}
    #finishPanel[hidden]{display:none}
    #finishPanel .ff-title,#finishPanel label,#finishPanel .ff-sets{display:flex;align-items:center;justify-content:space-between;gap:7px}
    #finishPanel .ff-title{font:23px Georgia,serif;margin:0 0 10px}
    #finishPanel label{margin:0;padding:6px 0;border-top:1px solid #dddcd1;font-weight:550;color:inherit}
    #finishPanel label span{flex:1;font-size:12px;letter-spacing:normal}
    #finishPanel i{width:14px;height:14px;flex:none;border-radius:50%;border:1px solid #162b1c26}
    #finishPanel select,#finishPanel button{background:#fffefa;color:inherit;border:1px solid #d8d8cc;
      font:500 12px/1.4 system-ui,sans-serif;min-height:32px;border-radius:6px;padding:5px 7px;
      width:auto;box-sizing:border-box;cursor:pointer}
    #finishPanel select{width:48%;max-width:156px}
    #finishPanel .ff-sets{margin-top:10px}
    #finishPanel .ff-sets button{flex:1;min-height:35px}
    #finishPanel .ff-themes{display:grid;grid-template-columns:1fr;gap:5px;margin:0 0 15px}
    #finishPanel .ff-themes button{display:flex;align-items:center;justify-content:space-between;gap:10px;
      font-size:13px;padding:8px 10px;text-align:left}
    #finishPanel .ff-colours{display:flex;gap:2px}
    #finishPanel .ff-colours i{width:20px;height:19px;border-radius:3px}
    #finishPanel .ff-subhead{font-size:10px;text-transform:uppercase;letter-spacing:.13em;margin:0 0 7px;color:#756249;font-weight:650}
    #finishPanel .ff-mix{display:grid}
    #finishPanel button[aria-pressed=true],#finishBtn[aria-expanded=true]{background:#214439;color:white;border-color:#214439}
    #finishPanel #finishClose{background:transparent;border:0;font-size:21px;padding:0;width:32px}
    @media(max-width:760px){
      #finishPanel{bottom:9px;max-height:calc(100% - 76px);padding:10px 12px}
      #finishPanel label{padding:4px 0}
    }
  </style>
  <div class="ff-title">${title}<button id="finishClose" type="button" aria-label="Close finishes">×</button></div>
  <div class="ff-sets"><button type="button" data-set="original">All original</button>
  <button type="button" data-set="default">Preferred mix</button></div>`;
  stage.append(panel);
  const sets = panel.querySelector('.ff-sets');
  const mix = document.createElement('div');
  mix.className = 'ff-mix';
  sets.before(mix);
  if (themes) {
    sets.classList.add('ff-themes');
    sets.replaceChildren();
    mix.before(sets);
    for (const theme of themes) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.set = theme.id;
      button.textContent = theme.label;
      const strip = document.createElement('span');
      strip.className = 'ff-colours';
      for (const color of theme.colors) {
        const chip = document.createElement('i');
        chip.style.background = color;
        strip.append(chip);
      }
      button.append(strip);
      sets.append(button);
    }
    mix.innerHTML = '<div class="ff-subhead">Customise by room</div>';
  }
  const controls = new Map();
  for (const group of groups) {
    const row = document.createElement('label');
    const title = document.createElement('span');
    title.textContent = group.label;
    const dot = document.createElement('i');
    const select = document.createElement('select');
    select.id = 'finish-' + group.id;
    for (const option of group.options) select.add(new Option(option.label, option.id));
    select.onchange = () => viewer.setFinishes({ [group.id]: select.value });
    row.append(title, dot, select);
    mix.append(row);
    controls.set(group.id, { dot, select });
  }
  let winControl = null;
  if (viewer.bungalowLive?.windowThemes?.schedule?.length) {
    const wRow = document.createElement('label');
    const wTitle = document.createElement('span');
    wTitle.textContent = 'Window design';
    const wDot = document.createElement('i');
    const wSel = document.createElement('select');
    wSel.id = 'finish-window-style';
    for (const st of WINDOW_STYLES) wSel.add(new Option(st.label, st.id));
    wSel.onchange = () => viewer.bungalowLive.setWindowStyle(wSel.value);
    wRow.append(wTitle, wDot, wSel);
    mix.append(wRow);
    winControl = { dot: wDot, select: wSel };
  }
  const presets = new Map();
  for (const button of panel.querySelectorAll('[data-set]')) {
    const choices = Object.fromEntries(groups.map(g => [g.id, themes ? button.dataset.set :
      (button.dataset.set === 'default' ? g.default : 'original')]));
    button.onclick = () => viewer.setFinishes(choices);
    presets.set(button, choices);
  }
  const sync = () => {
    for (const group of groups) {
      const { select, dot } = controls.get(group.id);
      select.value = viewer.finishChoices[group.id];
      dot.style.background = group.options.find(o => o.id === select.value).color;
    }
    for (const [button, choices] of presets) {
      button.setAttribute('aria-pressed', String(groups.every(g => choices[g.id] === viewer.finishChoices[g.id])));
    }
    if (winControl && viewer.bungalowLive?.windowThemes) {
      const cur = viewer.bungalowLive.windowThemes.style;
      winControl.select.value = cur;
      const meta = WINDOW_STYLES.find((s) => s.id === cur) || WINDOW_STYLES[0];
      winControl.dot.style.background = meta.swatch;
    }
  };
  const open = show => {
    panel.hidden = !show;
    toggle.setAttribute('aria-expanded', String(show));
    if (show) panel.querySelector(themes ? '[data-set]' : 'select').focus({ preventScroll: true });
  };
  const close = () => { open(false); viewer.canvas.focus({ preventScroll: true }); };
  const outside = e => {
    if (!panel.hidden && !panel.contains(e.target) && !toggle.contains(e.target)) open(false);
  };
  const escape = e => {
    if (!panel.hidden && e.key === 'Escape') { e.stopPropagation(); close(); }
  };
  toggle.onclick = () => panel.hidden ? open(true) : close();
  panel.querySelector('#finishClose').onclick = close;
  document.addEventListener('pointerdown', outside);
  document.addEventListener('keydown', escape, true);
  if (themes) {
    const key = 'floorforge:themes:' + viewer.data.planHash;
    const requested = new URLSearchParams(location.search).get('theme');
    const preset = [...presets].find(([button]) => button.dataset.set === requested);
    if (preset) viewer.setFinishes(preset[1]);
    else {
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if (saved) viewer.setFinishes(saved);
      } catch { /* The offline viewer can also run without browser storage. */ }
    }
    const remember = () => {
      try { localStorage.setItem(key, JSON.stringify(viewer.finishChoices)); } catch { /* Storage disabled. */ }
    };
    mix.addEventListener('change', remember);
    sets.addEventListener('click', remember);
  }
  sync();
  return { sync, dispose() {
    document.removeEventListener('pointerdown', outside);
    document.removeEventListener('keydown', escape, true);
    panel.remove();
    toggle.remove();
  } };
}
