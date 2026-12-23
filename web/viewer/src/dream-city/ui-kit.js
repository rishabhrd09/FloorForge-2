// Dream Lake City — shared DOM design kit (one stylesheet, one visual language for drawers, HUD and studio panels).
//
// Every Dream module that draws DOM uses these helpers so the game reads as one product: deep lake-night glass
// panels, warm brass accents, a serif display face for titles (system fonts only — the sample runs offline).
// Module-specific rules are registered with addDreamStyles(id, css) and must be prefixed `.dlc-<module>-`.

const STYLE_ID = 'dlc-kit-style';
let refs = 0;
const extra = new Map();

export const DLC_CSS = `
.dlc-root{--dlc-ink:#f4efe4;--dlc-dim:rgba(244,239,228,.66);--dlc-faint:rgba(244,239,228,.38);--dlc-gold:#e8c27a;--dlc-gold-2:#f6dfae;
  --dlc-rose:#e9a6a0;--dlc-sage:#a9c6a4;--dlc-sky:#9fc9e6;--dlc-bg:rgba(16,24,34,.78);--dlc-bg-2:rgba(28,38,52,.72);--dlc-line:rgba(232,194,122,.26);
  --dlc-radius:14px;--dlc-shadow:0 18px 48px rgba(4,10,18,.42);--dlc-serif:'Iowan Old Style','Palatino Linotype',Palatino,Georgia,'Times New Roman',serif;
  --dlc-sans:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;
  position:absolute;inset:0;pointer-events:none;z-index:30;font:13px/1.45 var(--dlc-sans);color:var(--dlc-ink);-webkit-font-smoothing:antialiased;user-select:none}
.dlc-root *{box-sizing:border-box}
.dlc-root [hidden]{display:none!important}
.dlc-panel{pointer-events:auto;background:var(--dlc-bg);border:1px solid var(--dlc-line);border-radius:var(--dlc-radius);box-shadow:var(--dlc-shadow);
  backdrop-filter:blur(14px) saturate(1.15);-webkit-backdrop-filter:blur(14px) saturate(1.15)}
.dlc-h{font:600 19px/1.2 var(--dlc-serif);letter-spacing:.01em;color:var(--dlc-gold-2);margin:0}
.dlc-h2{font:600 11px/1.2 var(--dlc-sans);letter-spacing:.14em;text-transform:uppercase;color:var(--dlc-gold);margin:14px 0 7px}
.dlc-sub{color:var(--dlc-dim);font-size:12px}
.dlc-faint{color:var(--dlc-faint);font-size:11px}
.dlc-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dlc-col{display:flex;flex-direction:column;gap:8px}
.dlc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:8px}
.dlc-grow{flex:1 1 auto;min-width:0}
.dlc-btn{pointer-events:auto;appearance:none;border:1px solid var(--dlc-line);background:var(--dlc-bg-2);color:var(--dlc-ink);font:500 12.5px/1 var(--dlc-sans);
  padding:8px 12px;border-radius:999px;cursor:pointer;transition:background .16s,border-color .16s,transform .12s,color .16s;white-space:nowrap}
.dlc-btn:hover{background:rgba(232,194,122,.16);border-color:rgba(232,194,122,.6)}
.dlc-btn:active{transform:translateY(1px)}
.dlc-btn:focus-visible{outline:2px solid var(--dlc-gold);outline-offset:2px}
.dlc-btn[aria-pressed="true"],.dlc-btn.is-on{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae;color:#2a2010;font-weight:600}
.dlc-btn.primary{background:linear-gradient(180deg,#f3d79c,#dfb163);border-color:#f6dfae;color:#2a2010;font-weight:600}
.dlc-btn.ghost{background:transparent}
.dlc-btn.sm{padding:5px 9px;font-size:11.5px}
.dlc-btn:disabled{opacity:.42;cursor:default;pointer-events:none}
.dlc-kbd{display:inline-block;min-width:17px;padding:1px 5px;margin-left:5px;border-radius:5px;border:1px solid currentColor;opacity:.62;font:600 10px/1.3 var(--dlc-sans);text-align:center}
.dlc-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 9px;border-radius:999px;background:rgba(244,239,228,.09);border:1px solid rgba(244,239,228,.14);font-size:11px;color:var(--dlc-dim)}
.dlc-chip.gold{color:#2a2010;background:var(--dlc-gold);border-color:var(--dlc-gold-2);font-weight:600}
.dlc-chip.sage{color:#14301a;background:var(--dlc-sage);border-color:transparent;font-weight:600}
.dlc-card{pointer-events:auto;background:var(--dlc-bg-2);border:1px solid rgba(244,239,228,.1);border-radius:12px;padding:10px 12px;transition:border-color .16s,background .16s}
.dlc-card.is-click{cursor:pointer}
.dlc-card.is-click:hover{border-color:rgba(232,194,122,.55);background:rgba(232,194,122,.1)}
.dlc-card.is-active{border-color:var(--dlc-gold);box-shadow:inset 0 0 0 1px rgba(232,194,122,.35)}
.dlc-card-title{font:600 14px/1.25 var(--dlc-serif);color:var(--dlc-ink)}
.dlc-list{display:flex;flex-direction:column;gap:6px}
.dlc-sep{height:1px;background:var(--dlc-line);margin:12px 0;border:0}
.dlc-range{pointer-events:auto;appearance:none;-webkit-appearance:none;width:100%;height:4px;border-radius:4px;background:linear-gradient(90deg,#33507a,#f2c27c 42%,#fff3d6 55%,#f0a868 78%,#27324f);outline:none}
.dlc-range.plain{background:rgba(244,239,228,.22)}
.dlc-range::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#fff6e2;border:2px solid var(--dlc-gold);cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.dlc-range::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#fff6e2;border:2px solid var(--dlc-gold);cursor:pointer}
.dlc-select,.dlc-input{pointer-events:auto;appearance:none;background:var(--dlc-bg-2);color:var(--dlc-ink);border:1px solid var(--dlc-line);border-radius:9px;padding:6px 9px;font:500 12px/1.2 var(--dlc-sans)}
.dlc-select option{background:#1c2634;color:#f4efe4}
.dlc-scroll{overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(232,194,122,.45) transparent}
.dlc-scroll::-webkit-scrollbar{width:6px;height:6px}
.dlc-scroll::-webkit-scrollbar-thumb{background:rgba(232,194,122,.4);border-radius:6px}
.dlc-meter{height:5px;border-radius:5px;background:rgba(244,239,228,.14);overflow:hidden}
.dlc-meter>i{display:block;height:100%;background:linear-gradient(90deg,#dfb163,#f6dfae);border-radius:5px;transition:width .4s}
@media (prefers-reduced-motion:reduce){.dlc-root *{transition:none!important;animation:none!important}}
`;

function styleEl() {
  return typeof document === 'undefined' ? null : document.getElementById(STYLE_ID);
}

function render() {
  const st = styleEl();
  if (st) st.textContent = DLC_CSS + [...extra.values()].join('\n');
}

/** Inject the shared stylesheet (ref-counted). Returns a release function for dispose(). */
export function useDreamStyles() {
  if (typeof document === 'undefined') return () => {};
  if (!styleEl()) {
    const st = document.createElement('style');
    st.id = STYLE_ID;
    document.head.appendChild(st);
  }
  refs += 1;
  render();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    refs -= 1;
    if (refs <= 0) { refs = 0; extra.clear(); styleEl()?.remove(); }
  };
}

/** Register module-scoped rules (selectors must start with `.dlc-<module>-`). Call after useDreamStyles(). */
export function addDreamStyles(id, css) {
  extra.set(id, css);
  render();
}

/** Tiny element factory: el('button', 'dlc-btn primary', 'Play', { onclick, title, 'aria-label': … }). */
export function el(tag, cls, text, props) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null) continue;
      if (k === 'style' && typeof v === 'object') Object.assign(n.style, v);
      else if (k.startsWith('on') && typeof v === 'function') n[k] = v;
      else if (k in n && k !== 'list') n[k] = v;
      else n.setAttribute(k, v);
    }
  }
  return n;
}

/** Button that never steals keyboard focus from the 3D canvas (so WASD keeps working after a click). */
export function button(label, { cls = '', kbd = null, title = null, onClick } = {}) {
  const b = el('button', `dlc-btn ${cls}`.trim(), label, { type: 'button', title });
  if (kbd) b.appendChild(el('span', 'dlc-kbd', kbd));
  b.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick?.(e);
    b.blur();
  };
  return b;
}

/** The overlay root every Dream DOM tree lives in (one per viewer canvas). Created on demand, removed when empty. */
export function dreamRoot(viewer) {
  const parent = viewer?.canvas?.parentElement;
  if (!parent || typeof document === 'undefined') return null;
  let root = parent.querySelector(':scope > .dlc-root');
  if (!root) {
    root = document.createElement('div');
    root.className = 'dlc-root';
    parent.appendChild(root);
  }
  return root;
}

export function releaseDreamRoot(viewer) {
  const root = viewer?.canvas?.parentElement?.querySelector(':scope > .dlc-root');
  if (root && !root.childElementCount) root.remove();
}

export function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtHour(h) {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const m2 = mm === 60 ? 0 : mm;
  const h2 = mm === 60 ? hh + 1 : hh;
  const ap = h2 >= 12 ? 'pm' : 'am';
  return `${((h2 + 11) % 12) + 1}:${String(m2).padStart(2, '0')} ${ap}`;
}
