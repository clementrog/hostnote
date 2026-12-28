// The notes layer: marks, rectangles, cards and the note field, in a shadow root over the page.
(() => {
  if (window.__hostnote) return;
  window.__hostnote = true;
  const API = '/__hostnote';

  // Colours follow the page behind each note, not prefers-color-scheme: on a light page the amber
  // is the light-page one and the card is dark; .on-dark (a dark page) turns both round.
  const css = `
    :host { --mark: rgba(245,173,26,.50); --lit: rgba(245,163,13,.90); --lines: rgba(255,255,255,.85); --fill: rgba(245,173,26,.08);
      --ok: #16a34a; --ring: rgba(255,255,255,.28); --bg: #1e1e1e; --sep: rgba(255,255,255,.12); --text: #f2f2f2; --text2: #a0a0a0; }
    .on-dark { --mark: rgba(250,194,71,.55); --lit: rgba(255,199,77,.95); --lines: rgba(26,26,26,.55); --fill: rgba(250,194,71,.08);
      --ring: rgba(0,0,0,.24); --bg: #fff; --sep: rgba(0,0,0,.1); --text: #1d1d1f; --text2: #6e6e73; }
    /* What became of a note: open is amber, as above. */
    [data-state=done] { --mark: rgba(22,163,74,.55); --lit: rgba(22,150,70,.95); --fill: rgba(22,163,74,.08); }
    [data-state=ask] { --mark: rgba(37,99,235,.60); --lit: rgba(45,110,245,.95); --fill: rgba(37,99,235,.08); }
    [data-state=removed] { --mark: rgba(110,110,118,.55); --lit: rgba(120,120,128,.95); --fill: rgba(110,110,118,.08); }
    .on-dark[data-state=done], .on-dark [data-state=done] { --mark: rgba(74,222,128,.55); --lit: rgba(74,222,128,.95); --fill: rgba(74,222,128,.08); }
    .on-dark[data-state=ask], .on-dark [data-state=ask] { --mark: rgba(96,165,250,.65); --lit: rgba(96,165,250,.95); --fill: rgba(96,165,250,.08); }
    .on-dark[data-state=removed], .on-dark [data-state=removed] { --mark: rgba(170,170,178,.55); --lit: rgba(180,180,188,.95); --fill: rgba(170,170,178,.08); }
    * { box-sizing: border-box; }
    [hidden] { display: none !important; }
    button { all: unset; box-sizing: border-box; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .ui { font: 13px/1.35 system-ui, -apple-system, sans-serif; }
    .mark { position: fixed; z-index: 1; width: 19px; height: 20px; padding: 3px; pointer-events: auto; cursor: pointer; }
    .picking .mark { pointer-events: none; }
    .mark svg { display: block; }
    .mark path { fill: var(--mark); }
    .mark rect { fill: var(--lines); }
    .mark:hover path, .mark.lit path { fill: var(--lit); }
    .outline { position: fixed; outline: 1px solid var(--mark); border-radius: 2px; pointer-events: none; }
    .outline.faint { opacity: .5; }
    .outline.hover { outline-color: var(--lit); }
    .insert { position: fixed; border-radius: 2px; background: var(--lit); pointer-events: none; }
    .insert.faint { background: var(--mark); }
    .line { position: fixed; height: 2px; border-radius: 1px; background: var(--mark); pointer-events: none; }
    .line.lit { background: var(--lit); }
    .box { position: fixed; border: 1.5px solid var(--mark); border-radius: 3px; background: var(--fill); pointer-events: none; }
    .box.lit { border-color: var(--lit); }
    .ink { position: fixed; overflow: visible; pointer-events: none; stroke: var(--lit); stroke-width: 3px; fill: none;
      stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 1px 1px rgba(0,0,0,.4)); }
    .ink.lit { stroke-width: 4px; }
    .ink-pad { position: fixed; inset: 0; z-index: 1; pointer-events: auto; touch-action: none; cursor: crosshair;
      user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; }
    .card { position: fixed; z-index: 2; display: flex; flex-direction: column; width: 480px; max-width: calc(100vw - 8px); max-height: calc(100vh - 8px);
      padding: 12px 16px 8px 18px; font-size: 16px; line-height: 24px; background: var(--bg); color: var(--text); border: 1px solid var(--sep); border-radius: 6px;
      box-shadow: 0 4px 16px rgba(0,0,0,.12), 0 1px 3px rgba(0,0,0,.08); pointer-events: auto; }
    .card::before { content: ''; position: absolute; left: 0; top: 6px; bottom: 6px; width: 3px; background: var(--mark); }
    .card .text { cursor: text; }
    .card .text, textarea { min-height: 72px; overflow: auto; overscroll-behavior: contain; white-space: pre-wrap; overflow-wrap: anywhere; }
    .card[data-state=removed] .text { cursor: default; }
    .card .quote, .card .reply { flex: none; max-height: min(30vh, var(--context)); margin-top: 6px; overflow: auto; overscroll-behavior: contain; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text2); }
    .card .quote { margin: 0 0 6px; font-size: 13px; line-height: 18px; }
    .card.answering .reply { margin: 0 0 10px; }
    .card .reply b { color: var(--text); font-weight: 600; }
    .dot { display: inline-block; flex: none; width: 8px; height: 8px; margin-right: 6px; border-radius: 4px; background: var(--lit); }
    .card .acts, .controls { display: flex; flex: none; justify-content: flex-end; gap: 4px; margin: 3px -5px 0 0; }
    .card .acts button, .controls button, .hint button { display: flex; align-items: center; gap: 5px; padding: 4px; border-radius: 4px; font-size: 12px; line-height: 14px; color: var(--text2); cursor: pointer; }
    .card .acts button:hover, .controls button:hover, .hint button:hover, .modes button:hover { color: var(--text); background: var(--sep); }
    .controls { align-items: center; }
    .controls .save, .card .answer { font-weight: 600; color: var(--text); }
    .controls .error { margin-right: auto; font-size: 12px; line-height: 16px; }
    .controls button { padding: 6px 10px; }
    .controls .save { background: var(--sep); }
    button:focus-visible { outline: 2px solid var(--lit) !important; }
    .card .acts svg { display: block; }
    .field { position: fixed; z-index: 2; display: flex; flex-direction: column; width: 480px; max-width: calc(100vw - 8px); max-height: calc(100vh - 8px); padding: 12px 16px; font-size: 16px; line-height: 24px; background: var(--bg); color: var(--text); border: 1px solid var(--sep);
      border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08); pointer-events: auto; }
    textarea { display: block; width: 100%; margin: 0; padding: 0; border: 0; outline: 0; resize: none; background: none; font: inherit; color: var(--text); }
    textarea::placeholder { color: var(--text2); }
    .hint.warning { z-index: 4; max-width: calc(100vw - 16px); color: var(--text); white-space: normal; }
    .add { position: fixed; z-index: 2; display: flex; align-items: center; gap: 6px; padding: 4px 8px; background: var(--bg); color: var(--text);
      border: 1px solid var(--sep); border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08);
      white-space: nowrap; pointer-events: auto; cursor: pointer; user-select: none; -webkit-user-select: none; }
    .add svg { display: block; width: 11px; height: 12px; }
    .add path { fill: var(--lit); }
    .add rect { fill: var(--lines); }
    .add span { color: var(--text2); font-size: 11px; }
    .hint { position: fixed; z-index: 2; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); padding: 4px 10px; background: var(--bg); color: var(--text2);
      border: 1px solid var(--sep); border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08); white-space: nowrap; pointer-events: none; }
    .hint button { display: inline-flex; margin-left: 8px; pointer-events: auto; }
    .hint b { color: var(--text); font-weight: 600; }
    .hint .cancel svg { rotate: 45deg; }
    /* Never wider than the panel of tools, which opens over it. */
    .tools { position: fixed; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); max-width: min(372px, calc(100vw - 24px)); display: flex; align-items: center; gap: 5px; }
    .tools button { padding: 4px 10px; border-radius: 14px; background: var(--bg); color: var(--text); font-size: 12px; pointer-events: auto; text-align: center; white-space: nowrap; }
    .tools .new, .tools .send { flex: none; font-weight: 600; }
    .tools .new { display: flex; align-items: center; justify-content: center; gap: 4px; }
    .tools .new svg { margin: 2px 0; }
    .tools .send { min-width: 80px; } /* as wide whatever it says */
    .tools[inert] { visibility: hidden; transition: visibility 0s 120ms; } /* once the panel covers it */
    .tools .pill { background: #f7c566; color: #372509; }
    .tools button:hover { box-shadow: inset 0 0 0 1px currentColor; }
    .panel { position: fixed; z-index: 3; right: 12px; bottom: var(--above-tools, 44px); display: flex; flex-direction: column; width: 400px; max-width: calc(100vw - 24px); max-height: min(560px, calc(100vh - var(--above-tools, 44px) - 12px));
      overflow: hidden; background: var(--bg); color: var(--text); border: 1px solid var(--sep); border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08); pointer-events: auto; }
    /* The + opens into this panel: .shape starts as the button and uncovers the tools as it grows, the + turns into the ×
       and leads them out. All of it is inside .shape, so nothing is ever drawn ahead of it. .on opens and .back closes,
       from wherever the other one was. */
    .modes { position: fixed; z-index: 3; right: max(12px, env(safe-area-inset-right)); bottom: max(12px, env(safe-area-inset-bottom)); width: 372px; max-width: calc(100vw - 24px);
      border-radius: 16px; color: var(--text); pointer-events: auto; }
    .modes.on { box-shadow: 0 4px 16px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08); transition: box-shadow 60ms ease 140ms; }
    .modes .shape { display: flex; padding: 3px; border: 1px solid var(--sep); border-radius: inherit; background: var(--bg); clip-path: var(--button); }
    .modes.on .shape { clip-path: inset(0 round 16px); transition: clip-path 200ms cubic-bezier(.23,1,.32,1); }
    .modes.back .shape { transition: clip-path 130ms cubic-bezier(.23,1,.32,1); }
    .modes .choices { position: relative; display: flex; flex: 1; min-width: 0; padding-right: 4px; clip-path: inset(-4px var(--tools) -4px -4px); } /* up to the +, as it goes */
    .modes.on .choices { clip-path: inset(-4px); transition: clip-path 200ms cubic-bezier(.23,1,.32,1); }
    .modes.back .choices { transition: clip-path 130ms cubic-bezier(.23,1,.32,1); }
    .modes .choices::after { content: ''; position: absolute; right: 0; top: 10px; bottom: 10px; width: 1px; background: var(--sep); }
    .modes button { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 52px; gap: 4px; border-radius: 12px; font-size: 12px; }
    .modes .choices button { flex: 1 1 0; min-width: 0; }
    .modes .choices svg { width: 20px; height: 20px; }
    .modes .choices button[aria-pressed=true] { background: #f7c566; color: #372509; }
    .modes .cancel { flex: none; width: 40px; margin-left: 4px; }
    .modes .cancel svg { translate: var(--plus); pointer-events: none; }
    .modes.on .cancel svg { translate: 0 0; rotate: 45deg; transition: translate 200ms cubic-bezier(.23,1,.32,1), rotate 200ms cubic-bezier(.23,1,.32,1); }
    .modes.back .cancel svg { transition: translate 130ms cubic-bezier(.23,1,.32,1), rotate 130ms cubic-bezier(.23,1,.32,1); }
    @media (prefers-reduced-motion: reduce) {
      .modes { opacity: 0; transition: opacity 130ms ease; }
      .modes.on { opacity: 1; transition: opacity 130ms ease; }
      .modes * { transition: none !important; }
      .modes .shape, .modes .choices { clip-path: none; }
      .modes .cancel svg { translate: 0 0; rotate: 45deg; }
    }
    .notice { width: 220px; }
    .tip { position: fixed; z-index: 5; display: flex; align-items: center; gap: 8px; max-width: calc(100vw - 8px); padding: 4px 5px 4px 9px; background: var(--bg); color: var(--text);
      border: 1px solid var(--sep); border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,.14), 0 1px 3px rgba(0,0,0,.08); font-size: 12px; line-height: 16px; white-space: nowrap; pointer-events: none;
      visibility: hidden; opacity: 0; translate: 0 2px; transition: opacity 100ms ease, translate 100ms ease, visibility 100ms; }
    .tip.on { visibility: visible; opacity: 1; translate: 0; transition: opacity 140ms cubic-bezier(.23,1,.32,1), translate 140ms cubic-bezier(.23,1,.32,1); }
    .tip.now { transition: none; }
    .tip kbd { min-width: 16px; padding: 0 4px; border-radius: 4px; box-shadow: inset 0 0 0 1px var(--ring); color: var(--text2); font: inherit; font-size: 11px; text-align: center; }
    .tip:has(kbd[hidden]) { padding-right: 9px; }
    @media (prefers-reduced-motion: reduce) { .tip, .tip.on { translate: 0; transition: none; } }
    .list .rows { flex: 1; min-height: 0; padding: 5px; overflow: auto; overscroll-behavior: contain; overflow-anchor: none; }
    .list .row { display: flex; align-items: flex-start; border-radius: 5px; }
    .list .open { display: flex; flex: 1; align-items: baseline; min-width: 0; padding: 7px 8px; border-radius: 5px; }
    .list .open > :last-child { flex: 1; min-width: 0; }
    .list .text, .list .reply { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; }
    .list .reply, .list .meta { color: var(--text2); }
    .list .meta { margin-top: 1px; font-size: 11px; overflow-wrap: anywhere; }
    /* As far from the top of every row, so that the next one comes under the pointer. */
    .list .check { position: relative; display: grid; flex: none; place-items: center; width: 28px; height: 28px; margin: 18px 8px 0 4px; border-radius: 50%;
      box-shadow: inset 0 0 0 1px var(--ring); color: var(--text2); transition: background-color 120ms ease, color 120ms ease, box-shadow 120ms ease, scale 120ms ease; }
    .list .row:not(:has(.reply)) .check { margin-top: 9px; }
    .panel .bar { display: flex; flex: none; align-items: center; justify-content: space-between; min-height: 44px; padding: 0 13px; color: var(--text2); font-variant-numeric: tabular-nums; }
    .list .head { border-bottom: 1px solid var(--sep); }
    .list .handoff { flex: none; border-top: 1px solid var(--sep); }
    .list .handoff .send { justify-content: center; height: 32px; padding: 0 12px; border-radius: 20px; font-weight: 600; background: #f7c566; color: #372509; box-shadow: none; }
    .list .handoff button:hover { box-shadow: inset 0 0 0 1px currentColor; }
    .request { padding: 0 13px 10px; white-space: normal; user-select: all; -webkit-user-select: all; }
    .failed.panel { width: auto; }
    .failed .bar { flex-wrap: wrap; justify-content: flex-end; gap: 6px; padding: 7px 8px 7px 13px; }
    .failed .bar .count { flex: 1 1 200px; margin-right: 6px; color: var(--text); }
    .failed .bar button { flex: none; white-space: nowrap; }
    .failed .bar .cancel { width: 28px; padding: 0; justify-content: center; box-shadow: none; }
    .failed .cancel svg { rotate: 45deg; }
    .list .undo { border-top: 1px solid var(--sep); }
    .list .rows[hidden] + .undo { border-top: 0; }
    .panel .bar button { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px 0 9px; border-radius: 14px; box-shadow: inset 0 0 0 1px var(--ring); color: var(--text); transition: background-color 120ms ease, color 120ms ease, box-shadow 120ms ease, scale 120ms ease; }
    .list .check:active, .list .bar button:active { scale: .97; }
    .list .check:focus-visible, .list .check:active, .list .all:focus-visible, .list .all:active { background: var(--ok); color: #fff; box-shadow: none; }
    @media (hover: hover) {
      .list .row:hover, .panel .undo button:hover { background: var(--sep); }
      .list .check:hover, .list .all:hover { background: var(--ok); color: #fff; box-shadow: none; }
    }
    @media (pointer: coarse) {
      .tools button, .add, .card .acts button, .controls button, .hint button, .panel .bar button { min-width: 44px; min-height: 44px; font-size: 14px; justify-content: center; }
      .tools .pill { font-size: 13px; }
      .tools .new { font-size: 16px; border-radius: 22px; }
      .tools .send { min-width: 88px; }
      .tools .send:not([data-now]) { display: none; }
      .modes { right: max(6px, env(safe-area-inset-right)); max-width: calc(100vw - 12px); }
      .modes .shape { padding: 1px; }
      .modes .choices { padding-right: 2px; }
      .modes .cancel { width: 44px; margin-left: 0; }
      .add span { display: none; }
      .mark::after { content: ''; position: absolute; inset: -12px; }
      .list .check { width: 44px; height: 44px; margin: 8px 4px 0; }
      .list .open { min-height: 44px; font-size: 15px; }
      .panel .bar { min-height: 54px; }
      .failed .bar .cancel { width: 44px; }
      .card .text, textarea { min-height: 32px; }
      .card .acts { justify-content: space-between; }
      .card .acts svg { display: none; }
      .card .acts .del svg { display: block; width: 18px; height: 18px; }
    }
  `;
  // The mark: a bubble with lines (a note), a frame (layout) or a plus (add).
  const GLYPHS = {
    note: '<rect x="3" y="3" width="7" height="1"/><rect x="3" y="6" width="5" height="1"/>',
    layout: '<rect x="3" y="2" width="7" height="1"/><rect x="3" y="7" width="7" height="1"/><rect x="3" y="3" width="1" height="4"/><rect x="9" y="3" width="1" height="4"/>',
    add: '<rect x="6" y="2" width="1" height="6"/><rect x="3.5" y="4.5" width="6" height="1"/>',
  };
  const markSvg = (flag) => '<svg width="13" height="14" viewBox="0 0 13 14"><path d="M3 0h7a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H3a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3z"/>' +
    `<path d="M3 9.5V13L7 9.5z"/>${GLYPHS[flag] || GLYPHS.note}</svg>`;
  const icon = (path) => `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  // One + for the button that opens the tools and, turned, for the × that closes them.
  const PLUS = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 1.5v9M1.5 6h9"/></svg>';
  const ICONS = {
    note: icon('M4 1.5h6a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2.5 2.5H6l-3.5 2.3v-2.6a2.5 2.5 0 0 1-1-2.2V4A2.5 2.5 0 0 1 4 1.5Z M4 5h6M4 7.5h4'),
    circle: icon('M12.5 7A5.5 5.5 0 1 1 1.5 7a5.5 5.5 0 0 1 11 0Z'),
    draw: icon('M1.5 8C5-1 9-.5 5 6S3 14 7 9s4-4 3-.5 0 4 3 1'),
    arrow: icon('M2 12 12 2M4.5 2H12v7.5'),
    layout: icon('M2 2h10v10H2zM2 5.5h10M6 5.5V12'),
    add: icon('M7 1.5v11M1.5 7h11'),
    del: icon('M1.5 3.5h11M5 3.5v-2h4v2M2.8 3.5l.6 9h7.2l.6-9M5.6 6v4M8.4 6v4'),
    close: icon('M2 7.5l3.5 3.5L12 3.5'),
    reopen: icon('M2.2 2v3.3h3.3M2.5 5.2A5 5 0 1 1 2 8'),
    back: icon('M5 2.5L2 5.5l3 3M2 5.5h6.5a3.2 3.2 0 0 1 0 6.4H6'),
  };

  const host = document.createElement('hostnote-layer');
  host.setAttribute('style', 'all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${css}</style><div class="ui"></div>`;
  const ui = root.querySelector('.ui');
  const attach = () => { if (!host.isConnected) document.documentElement.appendChild(host); };
  attach();
  // The room between the window's edges. innerWidth also counts the page's scrollbar.
  const viewWidth = () => host.clientWidth;
  const pickStyle = document.createElement('style');
  pickStyle.textContent = 'html[data-hostnote-pick], html[data-hostnote-pick] * { cursor: crosshair !important; }';
  (document.head || document.documentElement).appendChild(pickStyle);

  const div = (cls, parent = ui) => { const d = document.createElement('div'); d.className = cls; parent.appendChild(d); return d; };
  const oneLine = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const ours = (e) => e.composedPath().includes(host);

  // ---- The page's lightness ---------------------------------------------------------------

  // Any CSS colour (oklch too) as sRGB 0–255 and alpha 0–1, through a 1×1 canvas.
  const ctx = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
  const colours = new Map();
  function rgba(c) {
    if (!colours.has(c)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = 'rgba(0,0,0,0)';
      ctx.fillStyle = c;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      colours.set(c, [r, g, b, a / 255]);
    }
    return colours.get(c);
  }

  // Whether the background behind an element is dark: its own and its ancestors' backgrounds up
  // to the first opaque one, laid over white.
  function isDark(el) {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] > 0) layers.push(c);
      if (c[3] >= 1) break;
    }
    let [r, g, b] = [255, 255, 255];
    for (const [lr, lg, lb, a] of layers.reverse()) { r += (lr - r) * a; g += (lg - g) * a; b += (lb - b) * a; }
    return 0.299 * r + 0.587 * g + 0.114 * b < 128;
  }
  const tone = (el, dark, state) => { el.classList.toggle('on-dark', dark); if (state) el.dataset.state = state; };
  const pageDark = () => isDark(document.body || document.documentElement);

  // ---- Anchors --------------------------------------------------------------------------------

  function query(selector) { try { return document.querySelector(selector); } catch { return null; } }

  function selectorOf(el) {
    if (!el || el === document.body || el === document.documentElement) return 'body';
    const parts = [];
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      if (e === document.body) { parts.unshift('body'); break; }
      if (e.id && /^[A-Za-z][\w-]*$/.test(e.id) && document.querySelectorAll('#' + CSS.escape(e.id)).length === 1) {
        parts.unshift('#' + CSS.escape(e.id));
        break;
      }
      let part = CSS.escape(e.localName);
      const same = e.parentElement ? [...e.parentElement.children].filter((c) => c.localName === e.localName) : [];
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(e) + 1})`;
      parts.unshift(part);
      if (document.querySelectorAll(parts.join(' > ')).length === 1) break;
    }
    return parts.join(' > ');
  }

  // The quoted text inside an element, matched without whitespace (a selection and the DOM's
  // text do not agree on line breaks between blocks).
  function findText(el, note) {
    const needle = note.text.replace(/\s+/g, '');
    if (!needle) return null;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(n.parentNode.nodeName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    let flat = '';
    const nodes = [], offsets = [];
    for (let n; (n = walker.nextNode());) {
      const t = n.data;
      for (let i = 0; i < t.length; i++) if (!/\s/.test(t[i])) { flat += t[i]; nodes.push(n); offsets.push(i); }
      if (flat.length > 300000) break;
    }
    const at = note.offset ?? flat.indexOf(needle);
    if (at < 0 || !flat.startsWith(needle, at)) return null;
    // Never move a repeated selection onto another copy when one is edited away.
    if (note.offset != null ? flat.length !== note.length : flat.indexOf(needle, at + 1) !== -1) return null;
    const end = at + needle.length - 1;
    const range = document.createRange();
    range.setStart(nodes[at], offsets[at]);
    range.setEnd(nodes[end], offsets[end] + 1);
    return range;
  }

  // note id → its Range (text) or element (element note), or null when not found; cleared when
  // the DOM or the notes change.
  const anchors = new Map();
  // An element's first 60 characters, as the notes file keeps them.
  const excerpt = (e) => oneLine(oneLine(e.textContent).slice(0, 60));

  // A range's line boxes: its text nodes' rects only, not the boxes of the elements it holds.
  function lineRects(range) {
    const c = range.commonAncestorContainer;
    let rects = [];
    if (c.nodeType === Node.TEXT_NODE) rects = [...range.getClientRects()];
    else {
      const walker = document.createTreeWalker(c, NodeFilter.SHOW_TEXT);
      for (let n; (n = walker.nextNode());) {
        if (!range.intersectsNode(n)) continue;
        const r = document.createRange();
        r.selectNodeContents(n);
        if (n === range.startContainer) r.setStart(n, range.startOffset);
        if (n === range.endContainer) r.setEnd(n, range.endOffset);
        rects.push(...r.getClientRects());
        if (n === range.endContainer) break;
      }
    }
    return rects.filter((r) => r.width && r.height);
  }

  // The box of the closest sibling on one side that shows.
  function siblingBox(el, side) {
    for (let e = el[side]; e; e = e[side]) {
      const r = e.getBoundingClientRect();
      if (r.width && r.height) return r;
    }
    return null;
  }

  // How an element's siblings sit: in a row or not, and whether the next one comes first on
  // screen (right to left, a reversed flex).
  function flow(el) {
    const r = el.getBoundingClientRect();
    const prev = siblingBox(el, 'previousElementSibling'), next = siblingBox(el, 'nextElementSibling');
    const beside = (b) => b && (b.right <= r.left + 1 || b.left >= r.right - 1) && Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > Math.min(b.height, r.height) / 2;
    const row = !!(beside(prev) || beside(next));
    const of = row ? (beside(next) ? next : prev) : next || prev;
    const start = row ? 'left' : 'top';
    return { r, row, reversed: !!of && (of === next ? of[start] < r[start] : of[start] > r[start]) };
  }

  // Where an addition goes for a click at x, y: before or after the element, in the body.
  function placeAt(el, x, y) {
    if (el === document.body) return 'in';
    const { r, row, reversed } = flow(el);
    const first = row ? x - r.left < r.right - x : y - r.top < r.bottom - y;
    return first !== reversed ? 'before' : 'after';
  }

  // The insertion line on that edge.
  function insertRect(el, place) {
    const { r, row, reversed } = flow(el);
    const first = (place === 'before') !== reversed;
    return row ? new DOMRect((first ? r.left : r.right) - 1.5, r.top, 3, r.height) : new DOMRect(r.left, (first ? r.top : r.bottom) - 1.5, r.width, 3);
  }
  const onEdge = (n) => n.flag === 'add' && (n.place === 'before' || n.place === 'after');

  // Where a note is on screen now: { rect, lines and line (text: its line boxes, the last), el },
  // or null.
  function resolve(n) {
    if (!anchors.has(n.id)) anchors.set(n.id, n.kind === 'box' && !n.ink ? query(n.selector) : find(n));
    const found = anchors.get(n.id);
    if (!found) return null;
    if (n.kind === 'box') {
      const r = found.getBoundingClientRect();
      return { el: found, rect: new DOMRect(r.left + n.x, r.top + n.y, n.w, n.h), changed: n.ink && excerpt(found) !== n.text };
    }
    if (found instanceof Range) {
      const lines = lineRects(found);
      if (!lines.length) return null;
      return { el: found.startContainer.parentElement, rect: found.getBoundingClientRect(), lines, line: lines[lines.length - 1] };
    }
    let rect = found.getBoundingClientRect();
    if (n.kind === 'text') {
      const contents = document.createRange();
      contents.selectNodeContents(found);
      const copy = contents.getBoundingClientRect();
      if (copy.width && copy.height) rect = copy;
    }
    if (!rect.width && !rect.height) return null;
    const changed = n.kind === 'text' || excerpt(found) !== n.text;
    return { el: found, rect: onEdge(n) ? insertRect(found, n.place) : rect, changed };
  }

  function find(n) {
    let matches;
    try { matches = document.querySelectorAll(n.selector); } catch { return null; }
    if (matches.length !== 1) return null;
    const el = matches[0];
    // An id or unique structural path can still locate edited copy. A sibling index cannot.
    const stable = !n.selector.includes(':') && el !== document.body && el !== document.documentElement;
    if (n.kind === 'text') return findText(el, n) || (stable ? el : null);
    // The selector may now name a sibling: the element must still start with the saved text,
    // or be the only one of its tag that does.
    if (stable || (n.ink && el === document.body) || excerpt(el) === n.text) return el;
    const same = [...document.getElementsByTagName(el.localName)].filter((e) => excerpt(e) === n.text);
    return same.length === 1 ? same[0] : null;
  }

  function markSpot(n, at) {
    let x, y;
    if (n.ink === 'arrow') { x = at.rect.left + n.points[0][0] - 10; y = at.rect.top + n.points[0][1] - 10; }
    else if (at.line) { x = at.line.right - 4; y = at.line.top - 9; }
    else { x = at.rect.right - 10; y = at.rect.top - 10; }
    return { x: Math.min(Math.max(x, 2), viewWidth() - 21), y: Math.min(Math.max(y, 2), innerHeight - 22) };
  }

  function elementAt(x, y) {
    const el = document.elementsFromPoint(x, y).find((e) => e !== host);
    return !el || el === document.documentElement ? document.body : el;
  }

  function targetAt(x, y) {
    const el = elementAt(x, y);
    return el.closest('button, a[href], [role="button"], [role="link"]') || el;
  }

  // ---- State ------------------------------------------------------------------------------

  let loaded = []; // the notes as the server has them
  let notes = []; // approved notes leave the view before they leave the file
  // Approved: id → { note (as displayed), state, over (its time to undo), sent (its DELETE) }.
  const held = new Map();
  const waiting = () => [...held.values()].filter((h) => !h.over); // can be undone
  function stateOf(n) {
    if (n.removed) return 'removed';
    if (n.reply == null) return 'open';
    if (/^ask\s*:/i.test(n.reply)) return 'ask';
    return /^done:\s*\S/i.test(n.reply) ? 'done' : 'check';
  }
  const replyOf = (n) => stateOf(n) === 'check' ? n.reply : (n.reply || '').replace(/^(ask|done)\s*:\s*/i, '');
  const labelOf = (n) => ({ open: 'Open', ask: 'Question', check: 'Check reply', done: 'Done', removed: n.reply ? 'Removed' : 'Removed without a reply' })[stateOf(n)];
  const drawn = new Map(); // id → { mark, outline, box, at }
  let card = null; // { id, el, pinned, shown (the note as drawn), reveal (scroll to it once placed), edit (the textarea while its text is edited) }
  let field = null; // { el, input, pending, anchor, spot, above }
  const saving = () => card?.saving || field?.saving;
  let pick = null; // the selected tool while picking a place
  let pad = null;
  let gesture = null; // { x, y, dragging }
  let pressing = false; // the mouse is down on the page: a selection may be under way
  let add = null; // the "Add note" button over the selected text
  let selectedOn = null; // the path the selection was made on
  let swallow = false;
  let hoverOutline = null, dragBox = null, hint = null;
  let pill = null, unplaced = [], notice = null, failure = null;
  let modes = null, closing = 0; // the panel of tools, and the time it has to go back into the +
  let list = null; // every note, open above the pill: { el, head, body, undo, rows (by note id), shown, top (the scroll at the last approval) }
  let current = null; // the note Next/Previous went to last
  let agent = null; // the session hostnote sends to: { label, state (what its Send is doing), message (why it failed) }
  let page = location.pathname;

  // The note to open on the page a row of the list went to.
  const WANTED = 'hostnote-open';

  // One at a time: asked for during one, another starts after it.
  let loading = null, again = null;
  function load() {
    if (loading) return again ??= loading.then(() => { again = null; return load(); });
    return loading = fetchNotes().finally(() => { loading = null; });
  }

  async function fetchNotes() {
    try {
      const [res, to] = await Promise.all([fetch(API + '/notes', { cache: 'no-store' }), findAgent()]);
      if (!res.ok) return;
      loaded = await res.json();
      agent = to;
    } catch { return; }
    anchors.clear();
    show();
    const wanted = sessionStorage.getItem(WANTED);
    if (wanted) {
      sessionStorage.removeItem(WANTED);
      openNote(wanted, true);
    }
  }

  function show() {
    // Approved, then changed in the file or gone from it: no longer what was approved.
    for (const [id, h] of held) {
      if (!h.sent && JSON.stringify(loaded.find((n) => n.id === id)) !== JSON.stringify(h.note)) {
        held.delete(id);
        warn('A note changed. Check it again before approving.');
      }
    }
    notes = loaded.filter((n) => !held.has(n.id));
    // An open card follows the file: gone when its line is, its new text when edited.
    const shown = card && notes.find((n) => n.id === card.id);
    if (card && !shown && !card.edit) hideCard();
    else if (shown) fillCard();
    schedule();
  }

  let message, messageTimer;
  function warn(text) {
    clearTimeout(messageTimer);
    message ??= div('hint warning');
    tone(message, pageDark());
    message.setAttribute('role', 'alert');
    message.textContent = text;
    messageTimer = setTimeout(() => { message.remove(); message = null; }, 6000);
  }

  // Older servers have no etag. For newer ones, use the version on the card or row, even
  // when a change has already reached the page behind an open editor.
  const match = (n) => n?.etag ? { 'If-Match': n.etag } : {};
  const conflict = (status, editing) => status === 409 ? 'Two notes share an ID. Check the notes file.'
    : status === 412 || status === 404 ? 'This note changed. ' + (editing ? 'Copy your draft, then choose Cancel to see the new version.' : 'Review it again.') : '';

  async function remove(n, keepalive = false) {
    let res;
    try { res = await fetch(`${API}/notes/${n.id}`, { method: 'DELETE', headers: match(n), keepalive }); } catch {}
    if (!res?.ok) warn(conflict(res?.status) || 'Could not remove the note. Try again.');
    return res?.ok;
  }

  async function save(owner, body, n) {
    if (owner.saving) return false;
    owner.saving = true;
    const input = owner.input || owner.edit;
    if (input) input.readOnly = true;
    let error = owner.el.querySelector('.error');
    if (error) error.textContent = '';
    let res, saved;
    try {
      res = await fetch(API + '/notes' + (n ? '/' + n.id : ''), { method: n ? 'PATCH' : 'POST',
        headers: { 'content-type': 'application/json', ...match(n) }, body: JSON.stringify(body) });
      if (res.ok) saved = await res.json();
    } catch {}
    owner.saving = false;
    if (input) input.readOnly = false;
    if (saved?.id) {
      const i = loaded.findIndex((x) => x.id === saved.id);
      if (i < 0) loaded.push(saved);
      else loaded[i] = saved;
      anchors.clear();
      show();
      return true;
    }
    const changed = n && conflict(res?.status, input);
    if (changed) load();
    if (input?.isConnected) {
      error ??= saveButtons(owner.el, owner.submit, owner.endEdit).querySelector('.error');
      error.textContent = 'Not saved. ' + (changed || 'Try again.');
      input.focus({ preventScroll: true });
      schedule();
    } else if (owner.el.isConnected) warn(changed || 'Not saved. Try again.');
    return false;
  }

  // ---- Drawing ----------------------------------------------------------------------------

  let frame = 0;
  function schedule() { if (!frame) frame = requestAnimationFrame(draw); }

  function draw() {
    frame = 0;
    attach();
    const here = notes.filter((n) => n.page === location.pathname);
    const ids = new Set(here.map((n) => n.id));
    for (const [id, d] of drawn) if (!ids.has(id)) { d.mark.remove(); d.outline?.remove(); d.box?.remove(); d.lines?.forEach((l) => l.remove()); drawn.delete(id); }
    unplaced = [];
    for (const n of here) {
      let d = drawn.get(n.id);
      if (!d) { d = makeDrawn(n); drawn.set(n.id, d); }
      if (d.note && d.note !== n && (n.ink || d.note.ink)) {
        d.box?.remove();
        d.box = n.ink ? inkShape(n) : div('box');
      }
      const at = resolve(n);
      d.at = at;
      d.note = n;
      const show = !!at;
      d.mark.style.display = show ? '' : 'none';
      if (!show) {
        unplaced.push(n);
        for (const el of [d.outline, d.box, ...(d.lines || [])]) if (el) el.style.display = 'none';
        continue;
      }
      d.dark = isDark(at.el);
      const spot = markSpot(n, at);
      place(d.mark, spot.x, spot.y);
      const lit = card?.id === n.id || !!d.hover;
      d.mark.classList.toggle('lit', lit);
      const state = stateOf(n);
      tone(d.mark, d.dark, state);
      if (d.box) { d.box.style.display = ''; placeRect(d.box, at.rect); d.box.classList.toggle('lit', lit); tone(d.box, d.dark, state); }
      // What the note is on stays shown with its card closed: a faint outline, an underline.
      if (d.outline) { d.outline.style.display = ''; placeRect(d.outline, at.rect); d.outline.classList.toggle('faint', !lit); tone(d.outline, d.dark, state); }
      if (d.lines) {
        drawLines(d.lines, at.lines || [], lit, d.dark, state);
      }
    }
    drawPill();
    if (field) {
      placeField();
      const dark = isDark(field.anchor);
      tone(field.el, dark);
      if (field.range) drawLines(field.lines, lineRects(field.range), true, dark);
      else {
        const at = resolve(field.pending);
        if (!field.shape) field.shape = field.pending.ink ? inkShape(field.pending) : div(field.pending.kind === 'box' ? 'box' : onEdge(field.pending) ? 'insert' : 'outline');
        if (at) placeRect(field.shape, at.rect);
        field.shape.style.display = at ? '' : 'none';
        tone(field.shape, dark);
      }
    }
    if (card?.reveal && drawn.get(card.id)?.at) {
      card.reveal = false;
      scrollToNote(drawn.get(card.id));
      schedule();
    }
    if (card) { fillCard(); placeCard(); }
    if (hint) tone(hint, pageDark());
    placeTip();
    drawAdd();
  }

  function drawLines(lines, rects, lit, dark, state) {
    while (lines.length < rects.length) lines.push(div('line'));
    while (lines.length > rects.length) lines.pop().remove();
    rects.forEach((r, i) => {
      const l = lines[i];
      l.style.display = '';
      place(l, r.left, r.bottom - 1);
      l.style.width = r.width + 'px';
      l.classList.toggle('lit', lit);
      tone(l, dark, state);
    });
  }

  function makeDrawn(n) {
    const d = { mark: div('mark') };
    d.mark.innerHTML = markSvg(n.flag);
    d.mark.dataset.id = n.id;
    if (n.kind === 'element') d.outline = div(onEdge(n) ? 'insert' : 'outline');
    if (n.kind === 'box') d.box = n.ink ? inkShape(n) : div('box');
    if (n.kind === 'text') d.lines = [];
    d.mark.addEventListener('mouseenter', () => { if (field || pick) return; d.hover = true; cancelHide(); if (!card?.pinned) showCard(n.id, false); schedule(); });
    d.mark.addEventListener('mouseleave', () => { d.hover = false; laterHide(); schedule(); });
    d.mark.addEventListener('mousedown', (e) => e.preventDefault()); // the field keeps its focus, and what is typed in it
    d.mark.addEventListener('click', (e) => { e.stopPropagation(); showCard(n.id, true); if (e.pointerType !== 'touch') editCard(); });
    return d;
  }

  function place(el, x, y) { el.style.left = x + 'px'; el.style.top = y + 'px'; }
  function placeRect(el, r) { place(el, r.left, r.top); el.style.width = r.width + 'px'; el.style.height = r.height + 'px'; }

  function button(cls, html, parent, does) {
    const b = document.createElement('button');
    b.className = cls;
    b.innerHTML = html;
    b.addEventListener('click', (e) => { e.stopPropagation(); does(); });
    parent.appendChild(b);
    return b;
  }

  // ---- Tooltips ---------------------------------------------------------------------------

  // One for all the controls: how it works and its key, centred above the one under the mouse or
  // reached with Tab. The first waits, the next ones show at once.
  let tip = null, tipFor = null, tipTimer = 0, tipSeen = -Infinity;

  function tooltip(el, text, key) {
    el.setAttribute('aria-keyshortcuts', key);
    const enter = () => {
      if (tipFor === el) return;
      hideTip();
      tipFor = el;
      const now = performance.now() - tipSeen < 300;
      const show = () => {
        tip ??= div('tip');
        tip.setAttribute('role', 'tooltip');
        tip.innerHTML = '<span></span><kbd></kbd>';
        tip.firstChild.textContent = text();
        tip.firstChild.hidden = !text();
        tip.lastChild.textContent = key;
        tip.lastChild.hidden = el.hasAttribute('data-now'); // on its way: the key no longer sends
        tip.classList.toggle('now', now);
        placeTip();
        tip.classList.add('on');
        // Terminal Browser says nothing when the mouse leaves its pane: count that as leaving.
        if (navigator.userAgent.includes('terminal-browser/')) tipTimer = setTimeout(leave, 3000);
      };
      if (now) show();
      else tipTimer = setTimeout(show, 300);
    };
    const leave = () => { if (tipFor === el) { hideTip(); tipFor = null; } };
    // On a move, not on entering: a control that opens under a still mouse says nothing.
    el.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') enter(); });
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) enter(); });
    el.addEventListener('blur', leave);
  }

  // tipFor stays, so that a press hides it until the next visit.
  function hideTip() {
    clearTimeout(tipTimer);
    if (!tip?.classList.contains('on')) return;
    tipSeen = performance.now();
    tip.classList.remove('on', 'now');
  }

  function placeTip() {
    const at = tipFor?.getBoundingClientRect();
    if (!at?.width) { hideTip(); tipFor = null; return; } // its control has gone
    if (!tip) return;
    const { top } = (tipFor.closest('.modes') || tipFor).getBoundingClientRect();
    const w = tip.offsetWidth;
    tone(tip, pageDark());
    place(tip, Math.max(4, Math.min(at.left + (at.width - w) / 2, viewWidth() - w - 4)), top - tip.offsetHeight - 6);
  }

  const tools = div('tools');
  const create = button('new', PLUS + '<span>Note</span>', tools, () => setPick('note', true));
  create.setAttribute('aria-label', 'New note');
  tooltip(create, () => (notes.length ? 'New note' : 'Press'), 'C');
  const send = sendButton('send', 'Send', tools);

  // Its × is the only thing in it that is not a tool.
  function openModes() {
    clearTimeout(closing);
    if (!modes) {
      modes = div('modes');
      const shape = div('shape', modes);
      const choices = div('choices', shape);
      for (const [mode, [label, , how]] of Object.entries(HINTS)) {
        const b = button('pick-' + mode, ICONS[mode] + label, choices, () => setPick(mode));
        b.setAttribute('aria-pressed', mode === pick);
        tooltip(b, () => how, Object.keys(MODES).find((k) => MODES[k] === mode).toUpperCase());
      }
      cancelButton(shape, () => setPick(null));
      tone(modes, pageDark());
      aimModes();
      modes.getBoundingClientRect(); // drawn once as the button, to grow from there
    }
    modes.inert = false;
    tools.inert = true;
    modes.classList.remove('back');
    modes.classList.add('on');
  }

  // Where the + is in the panel, for its shape, its tools and its ×.
  function aimModes() {
    const from = create.getBoundingClientRect(), to = modes.getBoundingClientRect();
    const plus = create.firstChild.getBoundingClientRect(), x = modes.querySelector('.cancel').getBoundingClientRect();
    // 20px more: gone just before the shape is the button, with no stray letter beside the +.
    modes.style.setProperty('--tools', modes.querySelector('.choices').getBoundingClientRect().right - from.left + 20 + 'px');
    modes.style.setProperty('--button', `inset(${from.top - to.top}px ${to.right - from.right}px ${to.bottom - from.bottom}px ${from.left - to.left}px round ${getComputedStyle(create).borderRadius})`);
    modes.style.setProperty('--plus', `${plus.left + plus.width / 2 - x.left - x.width / 2}px ${plus.top + plus.height / 2 - x.top - x.height / 2}px`);
  }

  // Back into the +, or gone at once when a tool or a note takes its place.
  function closeModes(now) {
    clearTimeout(closing);
    if (!modes) return;
    tools.inert = false;
    if (now) { modes.remove(); modes = null; return; }
    aimModes();
    modes.inert = true;
    modes.classList.replace('on', 'back');
    closing = setTimeout(() => closeModes(true), 130);
  }

  function cancelButton(parent, does) {
    const b = button('cancel', PLUS, parent, does);
    b.setAttribute('aria-label', 'Cancel');
    tooltip(b, () => '', 'Escape');
  }

  function showList() {
    hideCard();
    openList();
    draw();
  }

  // The count covers every page. Leave a way to make the first note.
  function drawPill() {
    const dark = pageDark();
    tone(tools, dark);
    if (modes) tone(modes, dark);
    tools.hidden = !!(field || (pick && !modes));
    create.lastChild.hidden = !!notes.length;
    if (!notes.length) {
      pill?.remove();
      pill = null;
      if (!waiting().length) closeList();
    } else {
      if (!pill) pill = button('pill', '', tools, () => { if (list) closeList(); else showList(); });
      const labels = { ask: 'question', done: 'done', open: 'open', check: 'to check', removed: 'removed' };
      pill.textContent = Object.entries(labels).map(([state, name]) => {
        const count = notes.filter((n) => stateOf(n) === state).length;
        return count && `${count} ${name}${state === 'ask' && count > 1 ? 's' : ''}`;
      }).filter(Boolean).join(' · ');
    }
    send.hidden = !agent || !sendable();
    drawSend(send);
    // One line, in a narrow pane too.
    if (tools.scrollWidth > tools.clientWidth + 1) pill.textContent = notes.length + ' notes';
    if (!tools.hidden) ui.style.setProperty('--above-tools', (innerHeight - (pick ? modes : tools).getBoundingClientRect().top + 8) + 'px');
    if (list) drawList();
    const gone = waiting();
    if (!list && gone.length) {
      if (!notice) notice = makeUndo(div('notice panel'));
      tone(notice.parentElement, dark);
      notice.querySelector('.count').textContent = `${gone.length} approved`;
    } else if (notice) {
      notice.parentElement.remove();
      notice = null;
    }
    drawFailure(dark);
  }

  const ORDER = ['ask', 'check', 'removed', 'done', 'open'];

  const CHECK = icon('M2.5 7.5l3 3 6-6.5');

  function makeUndo(parent) {
    const undo = div('bar undo', parent);
    div('count', undo).setAttribute('role', 'status');
    button('back', ICONS.back + 'Undo', undo, undoApprove);
    return undo;
  }

  const REQUEST = 'Read my feedbacks and fix. In .hostnote.md, act on each note with no → reply. Append " → done: what changed" or " → ask: question". Never delete a line.';

  async function findAgent() {
    try {
      const to = await (await fetch(API + '/agent', { cache: 'no-store' })).json();
      return to?.label ? to : null;
    } catch { return null; }
  }

  // ---- Sending the open notes ---------------------------------------------------------------

  // The server sends, waits for a busy session and says where it is at. The page asks, or calls it off.
  const SENDING = { sending: 'Sending…', waiting: 'Waiting', sent: 'Sent' };
  const sendable = () => !!SENDING[agent?.state] || notes.some((n) => stateOf(n) === 'open');

  function pressSend() {
    const { state } = agent;
    if (state === 'sending' || state === 'sent') return;
    agent = { ...agent, state: state === 'waiting' ? undefined : 'sending' };
    draw();
    tellServer(state === 'waiting' ? 'DELETE' : 'POST');
  }

  async function tellServer(method) {
    const { label } = agent;
    const res = await fetch(API + '/send', { method }).catch(() => null);
    if (!res) warn(`No answer from hostnote. Check ${label} before you send again.`);
    // An older hostnote still running serves this page too, without this.
    else if (res.status === 404) warn('Not sent. Restart hostnote, then try again.');
    load();
  }

  function sendButton(cls, text, parent) {
    const b = button(cls, text, parent, pressSend);
    b.dataset.text = text;
    b.setAttribute('aria-live', 'polite');
    tooltip(b, () => (agent?.state === 'waiting' ? `Sends when ${agent.label} is free` : 'To ' + agent?.label), 'S');
    return b;
  }

  function drawSend(b) {
    const now = SENDING[agent?.state];
    b.toggleAttribute('data-now', !!now);
    if (b.textContent !== (now || b.dataset.text)) b.textContent = now || b.dataset.text;
  }

  // Why the last one failed, in the list when it is open, else over the toolbar, until it is closed or Send is pressed again.
  function drawFailure(dark) {
    const text = agent?.state === 'failed' && !field && !pick && !notice && agent.message;
    if (!text) { failure?.remove(); failure = null; return; }
    if (!failure) {
      failure = div('failed');
      const bar = div('bar', failure);
      div('count', bar).setAttribute('role', 'alert');
      copyButton(bar, failure);
      button('cancel', PLUS, bar, () => { agent = { ...agent, state: undefined }; draw(); tellServer('DELETE'); }).setAttribute('aria-label', 'Close');
    }
    const home = list?.handoff || ui;
    if (failure.parentElement !== home) home.prepend(failure);
    failure.classList.toggle('panel', !list);
    tone(failure, dark);
    const line = failure.querySelector('.count');
    if (line.textContent !== text) line.textContent = text;
  }

  function copyButton(bar, parent) {
    const request = div('request', parent);
    request.textContent = REQUEST;
    request.hidden = true;
    const copy = button('copy', 'Copy request', bar, async () => {
      try {
        await navigator.clipboard.writeText(REQUEST);
        copy.textContent = 'Copied';
        request.hidden = true;
      } catch {
        copy.textContent = 'Select and copy below';
        request.hidden = false;
      }
    });
  }

  function offerHandoff(parent) {
    const bar = div('bar offer', parent);
    div('count', bar);
    if (!agent) return copyButton(bar, parent);
    const b = sendButton('send', 'Send to ' + agent.label, bar);
    b.style.minWidth = b.offsetWidth + 'px'; // as wide whatever it says
    drawSend(b);
  }

  function openList() {
    const el = div('list panel');
    const head = div('bar head', el), rows = div('rows', el);
    list = { el, head, body: rows, undo: makeUndo(el), rows: new Map() };
    list.handoff = div('handoff', el);
    div('count', head);
    button('all', CHECK + 'Approve all', head, () => approve(list.visible.filter((n) => stateOf(n) === 'done')));
  }

  function drawList() {
    tone(list.el, pageDark());
    list.visible = notes;
    const rows = notes.map((n) => ({ id: n.id, state: stateOf(n), note: n.note, reply: replyOf(n),
      meta: [labelOf(n), n.page, drawn.get(n.id)?.at?.changed && 'Text changed', unplaced.includes(n) && 'not placed'].filter(Boolean).join(' · ') }))
      .sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
    const sender = list.handoff.querySelector('.send');
    if (sender) drawSend(sender);
    const gone = waiting();
    // Drawn again only when something changed, row by row: the list keeps its scroll and focus.
    const shown = JSON.stringify([rows, gone.length]);
    if (list.shown === shown) return;
    list.shown = shown;
    const open = rows.filter((r) => r.state === 'open').length;
    list.handoff.hidden = !open;
    if (open) {
      if (!list.handoff.querySelector('.offer')) offerHandoff(list.handoff);
      list.handoff.querySelector('.offer .count').textContent = `${open} open`;
    }
    const done = rows.filter((r) => r.state === 'done').length;
    list.head.hidden = !done && !(rows.length && gone.length);
    list.head.querySelector('.count').textContent = `${done} done · all pages`;
    list.head.querySelector('.all').hidden = !done;
    list.undo.hidden = !gone.length;
    if (gone.length) list.undo.querySelector('.count').textContent = `${gone.length} ${gone.every((h) => h.state === 'removed') ? 'closed' : 'approved'}`;
    else list.el.style.minHeight = '';
    const wanted = new Map(rows.map((r) => [r.id, r]));
    for (const [id, row] of list.rows) if (!wanted.has(id)) leave(id, row);
    let at = list.body.firstChild;
    for (const r of rows) {
      while (at?.inert) at = at.nextSibling;
      const is = JSON.stringify(r);
      let row = list.rows.get(r.id);
      if (row?.is !== is) {
        const made = { is, el: makeRow(r) };
        if (row) { if (at === row.el) at = made.el; row.el.replaceWith(made.el); }
        list.rows.set(r.id, row = made);
      }
      if (row.el === at) at = at.nextSibling;
      else list.body.insertBefore(row.el, at);
    }
    list.body.hidden = !list.body.firstChild;
  }

  function makeRow(r) {
    const row = document.createElement('div');
    row.className = 'row';
    row.dataset.state = r.state;
    const open = document.createElement('button');
    open.className = 'open';
    div('dot', open);
    const body = div('', open);
    div('text', body).textContent = r.note;
    if (r.reply) div('reply', body).textContent = '→ ' + r.reply;
    div('meta', body).textContent = r.meta;
    open.addEventListener('click', (e) => { e.stopPropagation(); openNote(r.id); });
    row.append(open);
    if (r.state !== 'open') {
      const check = document.createElement('button');
      check.className = 'check';
      check.title = r.state === 'removed' ? 'Close' : 'Approve';
      check.setAttribute('aria-label', check.title);
      check.innerHTML = CHECK;
      check.addEventListener('click', (e) => { e.stopPropagation(); approve(list.visible.filter((n) => n.id === r.id)); });
      row.append(check);
    }
    return row;
  }

  // An approved row closes up; any other one just goes.
  function leave(id, { el }) {
    const { body } = list;
    list.rows.delete(id);
    if (!held.has(id) || matchMedia('(prefers-reduced-motion: reduce)').matches) return el.remove();
    el.inert = true;
    el.style.overflow = 'hidden';
    el.animate([{ height: el.offsetHeight + 'px', opacity: 1 }, { height: 0, opacity: 0 }], { duration: 180, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'forwards' })
      .onfinish = () => { el.remove(); body.hidden = !body.firstChild; };
  }

  // ---- Approving notes ----------------------------------------------------------------------

  // The notes go from view at once, and from the file when the time to undo ends.
  let undoTimer = 0;
  function approve(selected) {
    const ids = selected.map((n) => n.id);
    const focused = root.activeElement, row = focused?.closest('.row'), keys = focused?.matches(':focus-visible');
    const checks = list ? [...list.body.querySelectorAll('.row:not([inert]) .check')] : [];
    const others = checks.filter((c) => !ids.includes(rowId(c.parentElement)));
    const next = others.find((c) => row && row.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING) || others.at(-1);
    if (list) {
      list.top = list.body.scrollTop;
      // One row less leaves the others where they are, the next one under the pointer.
      list.el.style.minHeight = ids.length === 1 && notes.length > 1 ? list.el.offsetHeight + 'px' : '';
    }
    for (const n of selected) held.set(n.id, { note: n, state: stateOf(n) });
    clearTimeout(undoTimer);
    undoTimer = setTimeout(sendApproved, 6000);
    show();
    draw();
    if (focused) (row && next ? next : (list?.undo || notice)?.querySelector('button'))?.focus({ preventScroll: !keys });
  }
  const rowId = (el) => [...list.rows].find(([, r]) => r.el === el)?.[0];

  function undoApprove() {
    clearTimeout(undoTimer);
    const back = [...held.keys()].filter((id) => !held.get(id).over);
    for (const id of back) held.delete(id);
    show();
    draw();
    if (!list) return;
    list.body.scrollTop = list.top;
    list.rows.get(back[0])?.el.querySelector('.check').focus({ preventScroll: true });
  }

  // A few DELETEs at a time; all at once when the page goes away. The notes stay out of view until
  // a load that started after the last one; one that failed comes back.
  const queue = [];
  function sendNext() {
    const id = queue.shift(), h = held.get(id);
    if (!id) return null;
    if (!h?.over) return Promise.resolve();
    h.sent = true;
    return remove(h.note, true).then((ok) => {
      if (ok) loaded = loaded.filter((n) => n.id !== id);
      else { held.delete(id); show(); }
    });
  }
  async function sendApproved() {
    clearTimeout(undoTimer);
    const sending = [...held].filter(([, h]) => !h.over);
    if (!sending.length) return;
    for (const [id, h] of sending) { h.over = true; queue.push(id); }
    schedule();
    const worker = async () => { for (let sent; (sent = sendNext());) await sent; };
    await Promise.all([worker(), worker(), worker(), worker()]);
    await load();
    for (const [id, h] of sending) if (held.get(id) === h) held.delete(id);
    show();
  }
  addEventListener('pagehide', () => { sendApproved(); while (sendNext()); });

  function closeList() {
    if (!list) return;
    list.el.remove();
    list = null;
    sendApproved();
    schedule();
  }

  // A note's card, on its page: there first when it is another one.
  function openNote(id, arrived) {
    const n = notes.find((x) => x.id === id);
    if (!n) return;
    closeList();
    const url = URL.canParse(n.page, location.origin) && new URL(n.page, location.origin);
    // The page is text from the file: never off to another site.
    if (!arrived && url && url.origin === location.origin && url.pathname !== location.pathname ) {
      sessionStorage.setItem(WANTED, id);
      location.assign(url.href); // the URL that was checked: its path alone may start with //
      return;
    }
    hideCard();
    showCard(id, true);
    card.reveal = true;
  }

  // ---- The card ---------------------------------------------------------------------------

  let hideTimer = 0;
  function cancelHide() { clearTimeout(hideTimer); }
  function laterHide() { cancelHide(); hideTimer = setTimeout(() => { if (card && !card.pinned) hideCard(); }, 200); }

  function showCard(id, pinned) {
    const n = notes.find((x) => x.id === id);
    if (!n) return;
    if (card?.id !== id) {
      hideCard();
      const el = div('card');
      el.addEventListener('mouseenter', cancelHide);
      el.addEventListener('mouseleave', laterHide);
      card = { id, el, pinned };
      fillCard();
    }
    if (pinned) closeList();
    card.pinned = card.pinned || pinned;
    placeCard();
    schedule();
  }

  // The card's text, the reply under it, and what can be done about it.
  function fillCard() {
    const c = card;
    const n = notes.find((x) => x.id === c.id);
    const at = drawn.get(c.id)?.at;
    const changed = at?.changed || (!at && !!n?.text);
    const shown = JSON.stringify([n, changed, !!at]);
    if (!n || c.edit || c.shown === shown) return;
    c.shown = shown;
    c.note = n;
    const state = stateOf(n);
    c.el.replaceChildren();
    c.el.dataset.state = state;
    if (changed) div('quote', c.el).textContent = `${at ? 'Text changed' : 'Not placed'} · “${n.text}”`;
    const text = div('text', c.el);
    text.textContent = n.note;
    if (state !== 'removed') text.addEventListener('click', (e) => { e.stopPropagation(); editCard(); });
    if (state !== 'open') {
      const reply = div('reply', c.el);
      div('dot', reply);
      reply.appendChild(document.createElement('b')).textContent = labelOf(n);
      if (n.reply) reply.append(': ' + replyOf(n));
    }
    const acts = div('acts', c.el);
    const button = (name, label, does) => {
      const b = document.createElement('button');
      b.className = name;
      b.title = label;
      b.setAttribute('aria-label', label);
      b.innerHTML = ICONS[name] || '';
      if (name !== 'del') b.append(label);
      b.addEventListener('mousedown', (e) => e.preventDefault()); // an open field keeps its focus, and what is typed in it
      b.addEventListener('click', (e) => { e.stopPropagation(); does(); });
      acts.appendChild(b);
    };
    const close = async () => {
      c.saving = true;
      const ok = await remove(n);
      c.saving = false;
      if (ok && card === c) hideCard();
      else if (card === c && c.edit) c.endEdit();
      load();
    };
    if (state === 'open') return button('del', 'Delete', close);
    if (state === 'removed') {
      button('back', 'Put back', async () => {
        await fetch(`${API}/notes/${n.id}`, { method: 'POST' }).catch(() => {});
        load();
      });
    } else button('reopen', 'Reopen', reopen);
    if (state === 'ask') button('answer', 'Answer', () => { c.endEdit?.(); editCard(true); });
    if (state === 'removed') button('close', 'Close', close);
    else button('close', 'Approve', () => { c.endEdit?.(); approve([n]); });
  }

  function hideCard() { cancelHide(); card?.el.remove(); card = null; schedule(); }

  // The card's text becomes a field of the same size: Return saves, Escape or a click elsewhere
  // cancels. Saving an answered note's new text opens it again.
  function editCard(answering = false) {
    const n = card?.note;
    if (!n || card.edit || card.saving || stateOf(n) === 'removed' || (answering && stateOf(n) !== 'ask')) return;
    const c = card;
    c.pinned = true;
    cancelHide();
    const text = c.el.querySelector('.text');
    const input = document.createElement('textarea');
    input.className = 'edit';
    input.spellcheck = true;
    input.value = answering ? '' : n.note;
    if (answering) input.placeholder = 'Your answer';
    c.edit = input;
    text.style.display = 'none';
    const acts = c.el.querySelector('.acts');
    c.el.classList.toggle('answering', answering);
    if (answering) acts.before(input);
    else text.after(input);
    const explicit = answering || matchMedia('(pointer: coarse)').matches;
    acts.hidden = explicit;
    const end = c.endEdit = () => {
      if (c.edit !== input) return;
      c.edit = null;
      input.remove();
      c.el.querySelector('.controls')?.remove();
      acts.hidden = false;
      c.el.classList.remove('answering');
      text.style.display = '';
      if (card === c) show();
      schedule();
    };
    const submit = c.submit = async () => {
      if (c.saving) return;
      const typed = oneLine(input.value);
      if (!typed || (!answering && typed === n.note)) return end();
      const note = answering ? `${n.note} · Question: ${replyOf(n)} · Answer: ${typed}` : typed;
      if (await save(c, { note }, n)) end();
    };
    if (explicit) saveButtons(c.el, submit, end);
    oneLineField(input, submit, end);
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length, input.value.length);
    placeCard();
    input.scrollTop = input.scrollHeight; // the cursor, at the end, in sight
    schedule();
  }

  // Saved as open at once, with what is typed in its field; then the field, to say what is still wrong.
  async function reopen() {
    const c = card, n = c.note, input = c.edit;
    if (!await save(c, { note: oneLine(input?.value) || n.note }, n) || card !== c || c.edit !== input) return;
    const typed = input?.value;
    if (c.edit) c.endEdit();
    editCard();
    if (typed) { c.edit.value = typed; placeCard(); }
  }

  function placeCard() {
    const d = drawn.get(card.id);
    let anchor;
    const view = fit(card.el);
    if (card.edit) grow(card.edit);
    tone(card.el, d?.at ? d.dark : pageDark());
    if (d?.at) anchor = d.mark.getBoundingClientRect();
    else if (pill) anchor = pill.getBoundingClientRect();
    else return;
    const w = card.el.offsetWidth, h = card.el.offsetHeight;
    const x = Math.min(Math.max(anchor.left + anchor.width / 2 - 16, 4), viewWidth() - w - 4);
    let y = anchor.top - h - 2;
    if (y < 4) y = anchor.bottom + 2;
    place(card.el, x, Math.max(view.top, Math.min(y, view.bottom - h)));
  }

  // ---- The note field ---------------------------------------------------------------------

  // A phone keyboard can shrink and pan the visible part of the window without a resize.
  function fit(el) {
    const top = (window.visualViewport?.offsetTop || 0) + 4;
    const height = (window.visualViewport?.height || innerHeight) - 8;
    el.style.maxHeight = height + 'px';
    el.style.maxWidth = viewWidth() - 8 + 'px';
    el.style.setProperty('--context', Math.max(20, (height - 116) / 2) + 'px');
    return { top, bottom: top + height };
  }

  function grow(input) {
    input.style.height = '0';
    input.style.height = input.scrollHeight + 'px';
  }

  function saveButtons(el, save, cancel) {
    const controls = div('controls', el);
    div('error', controls).setAttribute('role', 'alert');
    button('cancel', 'Cancel', controls, cancel);
    button('save', 'Save', controls, save);
    controls.addEventListener('mousedown', (e) => e.preventDefault());
    return controls;
  }

  // A field of ours for one line of text, which wraps and grows: pasted line breaks become spaces, the page hears none of its keys,
  // Return calls enter, Escape and a click elsewhere call cancel.
  function oneLineField(input, enter, cancel) {
    input.addEventListener('paste', (e) => {
      if (input.readOnly) return;
      const text = e.clipboardData?.getData('text');
      if (text == null) return;
      e.preventDefault();
      input.setRangeText(text.replace(/\s*[\r\n]+\s*/g, ' '), input.selectionStart, input.selectionEnd, 'end');
      schedule();
    });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!e.repeat) enter(); }
      else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    });
    input.addEventListener('input', schedule);
    for (const type of ['keyup', 'keypress', 'input']) input.addEventListener(type, (e) => e.stopPropagation());
    input.addEventListener('blur', (e) => {
      // Moving to a button or dismissing the touch keyboard keeps the draft.
      if (input.readOnly || input.parentElement?.contains(e.relatedTarget) || matchMedia('(pointer: coarse)').matches) return;
      cancel();
    });
  }

  const PLACEHOLDERS = { layout: 'What should change here?', add: 'What should go here?' };

  function openField(pending, spot, anchor, range) {
    closeField();
    closeModes(true);
    anchors.delete(undefined); // the last field's anchor: a pending note has no id
    const el = div('field');
    const input = document.createElement('textarea');
    input.rows = 1;
    input.placeholder = PLACEHOLDERS[pending.flag] || 'Note for the agent';
    input.spellcheck = true;
    el.appendChild(input);
    const f = { el, input, pending, anchor, spot, range, lines: [], done: false };
    saveButtons(el, () => submit(f), closeField);
    field = f;
    tone(el, isDark(anchor));
    f.above = spot.bottom + 6 + el.offsetHeight > innerHeight - 4;
    placeField();
    oneLineField(input, () => submit(f), () => { if (field === f) closeField(); });
    input.focus({ preventScroll: true });
    schedule();
  }

  // It opens below its spot, or above when there is no room, and grows away from it.
  function placeField() {
    const { el, spot, above, input } = field;
    const view = fit(el);
    grow(input);
    const w = el.offsetWidth, h = el.offsetHeight;
    const y = above ? spot.top - h - 6 : spot.bottom + 6;
    place(el, Math.max(4, Math.min(spot.left, viewWidth() - w - 4)), Math.max(view.top, Math.min(y, view.bottom - h)));
  }

  function closeField() {
    if (!field) return;
    const f = field;
    field = null;
    f.done = true;
    f.el.remove();
    f.shape?.remove();
    f.lines.forEach((l) => l.remove());
    schedule();
  }

  async function submit(f) {
    if (f.done || f.saving) return;
    const note = oneLine(f.input.value);
    if (!note) return closeField();
    const body = { ...f.pending, note, page: location.pathname };
    if (await save(f, body) && field === f) closeField();
  }

  // ---- Adding -----------------------------------------------------------------------------

  // The selected text: { range, el (the element that holds it), text }, or null.
  function selected() {
    const sel = getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount || !oneLine(sel.toString())) return null;
    const range = sel.getRangeAt(0).cloneRange();
    // A triple-click ends at the start of the next block: back to the last text it holds.
    if (!range.endOffset && !range.collapsed) {
      const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
      let last = null;
      for (let n; (n = walker.nextNode());) if (n !== range.endContainer && oneLine(n.data) && range.intersectsNode(n)) last = n;
      if (last) range.setEnd(last, last.length);
    }
    let el = range.commonAncestorContainer;
    if (el.nodeType !== 1) el = el.parentElement;
    if (!el || host.contains(el)) return null;
    return { range, el, text: oneLine(range.toString()).slice(0, 300) };
  }

  function addNote() {
    const s = selected();
    if (s) textNote(s);
    else setPick('note');
  }

  function textNote({ range, el, text }) {
    const rects = [...range.getClientRects()].filter((r) => r.width || r.height);
    const last = rects[rects.length - 1] || range.getBoundingClientRect();
    const pending = { kind: 'text', selector: selectorOf(el), text };
    const flat = el.textContent.replace(/\s/g, ''), needle = text.replace(/\s/g, '');
    if (flat.indexOf(needle) !== flat.lastIndexOf(needle)) {
      const prefix = document.createRange();
      prefix.selectNodeContents(el);
      prefix.setEnd(range.startContainer, range.startOffset);
      pending.offset = prefix.toString().replace(/\s/g, '').length;
      pending.length = flat.length;
    }
    openField(pending, last, el, range);
  }

  // ---- The "Add note" button ----------------------------------------------------------------

  // The part of the window an element's text shows in: the window, less what its scrolling or
  // clipping ancestors cut off.
  function viewOf(el) {
    const v = { left: 0, top: 0, right: viewWidth(), bottom: innerHeight };
    let position = 'static';
    for (let e = el; e && e !== document.body && e !== document.documentElement && position !== 'fixed'; e = e.parentElement) {
      const c = getComputedStyle(e);
      if (position === 'absolute' && c.position === 'static') continue;
      position = c.position;
      const r = e.getBoundingClientRect();
      if (c.overflowX !== 'visible') { v.left = Math.max(v.left, r.left); v.right = Math.min(v.right, r.right); }
      if (c.overflowY !== 'visible') { v.top = Math.max(v.top, r.top); v.bottom = Math.min(v.bottom, r.bottom); }
    }
    return v;
  }

  // Where the selected text is on screen, its visible lines only: { el, left, top, right, bottom }.
  function selectionSpot() {
    if (field || pick || gesture || pressing || card?.pinned || selectedOn !== location.pathname) return null;
    const s = selected();
    if (!s || s.range.collapsed || !s.text || s.el.isContentEditable || s.el.closest('input, textarea, select')) return null;
    const v = viewOf(s.el);
    const rects = lineRects(s.range).filter((r) => r.bottom > v.top && r.top < v.bottom && r.right > v.left && r.left < v.right);
    if (!rects.length) return null;
    return {
      el: s.el,
      left: Math.max(v.left, Math.min(...rects.map((r) => r.left))), right: Math.min(v.right, Math.max(...rects.map((r) => r.right))),
      top: Math.max(v.top, Math.min(...rects.map((r) => r.top))), bottom: Math.min(v.bottom, Math.max(...rects.map((r) => r.bottom))),
    };
  }

  function drawAdd() {
    const at = selectionSpot();
    if (!at) { add?.remove(); add = null; return; }
    if (!add) {
      add = div('add');
      add.innerHTML = markSvg() + 'Add note<span>C</span>';
    }
    tone(add, isDark(at.el));
    const w = add.offsetWidth, h = add.offsetHeight;
    let y = at.top - h - 6;
    if (y < 4) y = Math.min(at.bottom + 6, innerHeight - h - 4);
    place(add, Math.min(Math.max((at.left + at.right - w) / 2, 4), viewWidth() - w - 4), y);
  }

  document.addEventListener('selectionchange', () => { selectedOn = location.pathname; schedule(); });

  // A press on the button reaches neither the page nor the selection.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) {
    addEventListener(type, (e) => {
      if (!add || !e.composedPath().includes(add)) return;
      e.stopImmediatePropagation();
      if (type === 'mousedown') e.preventDefault();
      const s = type === 'click' && e.button === 0 && selected();
      if (s) textNote(s);
    }, true);
  }

  // Each tool's name, how to use it in the bar shown once it is picked, and in its tooltip.
  const HINTS = {
    note: ['Note', 'click an element or drag a box', 'Click, or drag a box'],
    circle: ['Circle', 'tap an item or drag an oval', 'Click, or drag an oval'],
    draw: ['Draw', 'draw a line on the page', 'Draw a line'],
    arrow: ['Arrow', 'drag toward the target', 'Drag to the target'],
    layout: ['Layout', 'click an element or drag a box', 'Click to save size and position'],
    add: ['Add', 'click where it goes or drag an area', 'Click where it goes'],
  };

  function setPick(mode, choose = false) {
    pick = mode;
    if (!choose) closeModes(!!mode);
    pad?.remove();
    pad = null;
    resetGesture();
    closeList();
    hoverOutline?.remove();
    hoverOutline = null;
    hint?.remove();
    hint = null;
    ui.classList.toggle('picking', !!mode);
    if (mode) {
      hideCard();
      document.documentElement.setAttribute('data-hostnote-pick', '');
      if (choose) return openModes();
      if (['circle', 'draw', 'arrow'].includes(mode)) pad = inkPad(mode);
      hint = div('hint');
      hint.innerHTML = `<b>${HINTS[mode][0]}</b>: ${!pad && matchMedia('(pointer: coarse)').matches ? 'tap the page' : HINTS[mode][1]}`;
      cancelButton(hint, () => setPick(null));
    } else document.documentElement.removeAttribute('data-hostnote-pick');
    schedule();
  }

  // What a flag adds to a note: a layout note, the window's size.
  const facts = (flag) => (flag === 'layout' ? { flag, winW: innerWidth, winH: innerHeight } : flag === 'add' ? { flag } : {});

  function elementNote(x, y, flag, touch) {
    const el = touch && flag === 'note' ? targetAt(x, y) : elementAt(x, y);
    const pending = { kind: 'element', selector: selectorOf(el), text: excerpt(el), ...facts(flag) };
    if (flag === 'add') pending.place = placeAt(el, x, y);
    if (flag === 'layout') {
      const r = el.getBoundingClientRect();
      Object.assign(pending, { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) });
    }
    openField(pending, new DOMRect(x, y, 0, 0), el);
  }

  function boxNote(r, flag) {
    // Kept relative to the smallest element that holds the whole rectangle.
    let el = elementAt(r.left + r.width / 2, r.top + r.height / 2);
    const holds = (b) => b.left <= r.left + 1 && b.top <= r.top + 1 && b.right >= r.right - 1 && b.bottom >= r.bottom - 1;
    while (el && el !== document.body && !holds(el.getBoundingClientRect())) el = el.parentElement;
    if (!el || el === document.documentElement) el = document.body;
    const b = el.getBoundingClientRect();
    const pending = { kind: 'box', selector: selectorOf(el), x: Math.round(r.left - b.left), y: Math.round(r.top - b.top), w: Math.round(r.width), h: Math.round(r.height), ...facts(flag) };
    openField(pending, r, el);
  }

  // ---- Finger, pen or mouse drawing --------------------------------------------------------

  // A single SVG for the live stroke, the draft and the saved note. Its coordinates are
  // local to the box, so a scroll only moves the SVG.
  function inkShape(n, parent = ui) {
    const make = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const svg = make('svg');
    svg.classList.add('ink');
    svg.dataset.ink = n.ink;
    svg.append(make(n.ink === 'circle' ? 'ellipse' : 'path'));
    parent.append(svg);
    paintInk(svg, n);
    return svg;
  }

  function paintInk(svg, { ink, points, w, h }) {
    const shape = svg.firstChild;
    if (ink === 'circle') {
      for (const name of ['cx', 'rx']) shape.setAttribute(name, w / 2);
      for (const name of ['cy', 'ry']) shape.setAttribute(name, h / 2);
      return;
    }
    let d = 'M' + points.join(' ');
    if (ink === 'arrow') {
      const [[x, y], [u, v]] = points;
      const angle = Math.atan2(v - y, u - x), length = Math.min(17, Math.hypot(u - x, v - y) * .45);
      const wing = (a) => [u - length * Math.cos(a), v - length * Math.sin(a)];
      d += `M${wing(angle - .52)} L${u},${v} ${wing(angle + .52)}`;
    }
    shape.setAttribute('d', d);
  }

  function inkBox(ink, path) {
    // Keep both ends even for a long stroke. A vertical or horizontal line still has a box.
    const points = path.length <= 128 ? path : Array.from({ length: 128 }, (_, i) => path[Math.round(i * (path.length - 1) / 127)]);
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
    const left = Math.min(...xs), top = Math.min(...ys);
    const w = Math.max(1, Math.max(...xs) - left), h = Math.max(1, Math.max(...ys) - top);
    const box = { ink, w, h };
    if (ink !== 'circle') box.points = points.map(([x, y]) => [x - left, y - top]);
    return { box, rect: new DOMRect(left, top, w, h) };
  }

  function inkPad(ink) {
    const surface = div('ink-pad');
    let id, path, preview;
    const cancel = () => {
      id = null;
      preview?.remove();
      preview = null;
      if (hint) hint.hidden = false;
    };
    const point = (e) => [Math.round(e.clientX), Math.round(e.clientY)];
    surface.addEventListener('contextmenu', stop);
    surface.addEventListener('touchstart', stop, { passive: false });
    surface.addEventListener('pointerdown', (e) => {
      stop(e);
      if (id != null || !e.isPrimary || e.button !== 0) return cancel();
      surface.setPointerCapture(e.pointerId);
      id = e.pointerId;
      path = [point(e)];
      hint.hidden = true;
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(type, (e) => { if (id === e.pointerId) cancel(); });
    }
    const trace = (e) => {
      const [x, y] = point(e), [lastX, lastY] = path.at(-1);
      if (x !== lastX || y !== lastY) {
        if (ink === 'draw') path.push([x, y]);
        else path[1] = [x, y];
      }
      return inkBox(ink, path);
    };
    surface.addEventListener('pointermove', (e) => {
      if (id !== e.pointerId) return;
      stop(e);
      const { box, rect } = trace(e);
      if (path.length < 2) return;
      if (!preview) {
        preview = inkShape(box, surface);
        tone(preview, isDark(elementAt(...path[0])));
      } else paintInk(preview, box);
      placeRect(preview, rect);
    });
    surface.addEventListener('pointerup', (e) => {
      if (id !== e.pointerId) return;
      stop(e);
      let { box, rect } = trace(e);
      const tap = Math.max(box.w, box.h) < 5;
      if (tap && ink !== 'circle') return cancel();
      // Aim inside a loop, just above an underline, or at the arrowhead.
      const underline = ink === 'draw' && box.h < 16 && box.w > box.h * 2;
      const target = ink === 'arrow' ? path.at(-1)
        : [rect.left + box.w / 2, rect.top + box.h / 2 - (underline ? 12 : 0)];
      const el = targetAt(...target);
      const b = el.getBoundingClientRect();
      if (tap) {
        const pad = Math.max(8, Math.round(Math.min(b.width, b.height) / 4));
        if (b.width >= innerWidth || b.height > innerHeight / 2) {
          box.w = box.h = 56;
          rect = new DOMRect(target[0] - 28, target[1] - 28, 56, 56);
        } else {
          box.w = Math.round(b.width) + pad * 2;
          box.h = Math.round(b.height) + pad * 2;
          rect = new DOMRect(b.left - pad, b.top - pad, box.w, box.h);
        }
      }
      setPick(null);
      openField({ kind: 'box', ...box, selector: selectorOf(el), text: excerpt(el),
        x: Math.round(rect.left - b.left), y: Math.round(rect.top - b.top), winW: innerWidth, winH: innerHeight }, rect, el);
    });
    return surface;
  }

  // ---- Next and Previous ------------------------------------------------------------------

  function go(step) {
    const placed = [...drawn.values()].filter((d) => d.at && d.note.page === location.pathname);
    if (!placed.length) return;
    const top = (d) => d.at.rect.top + scrollY;
    placed.sort((a, b) => top(a) - top(b) || a.at.rect.left - b.at.rect.left);
    let i = placed.findIndex((d) => d.note.id === (card?.id || current));
    if (i < 0) {
      i = placed.findIndex((d) => d.at.rect.top >= 0);
      if (i < 0) i = 0;
      if (step < 0) i = (i - 1 + placed.length) % placed.length;
    } else i = (i + step + placed.length) % placed.length;
    const d = placed[i];
    current = d.note.id;
    scrollToNote(d);
    hideCard();
    draw();
    showCard(d.note.id, true);
  }

  function scrollToNote(d) {
    if (d.note.kind !== 'box') d.at.el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = resolve(d.note)?.rect;
    if (r && (r.top < 0 || r.bottom > innerHeight)) scrollBy(0, r.top - innerHeight / 3);
  }

  // ---- Events -----------------------------------------------------------------------------

  // One key for each tool, N and ⇧N for the next and previous note, S to send the open ones, as
  // Figma's C for comments: single keys, because macOS and the browser own the ⌘ ones (⌥⌘M hides
  // every window). Not while typing. By letter, for AZERTY; by place on a keyboard of other letters.
  const MODES = { c: 'note', o: 'circle', d: 'draw', l: 'arrow', w: 'layout', a: 'add' };
  const letter = (e) => ((e.key?.length === 1 && e.key > '~' ? e.code?.replace('Key', '') : e.key) || '').toLowerCase();
  const typing = (e) => {
    const t = e.composedPath()[0];
    return t instanceof Element && (t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])') !== null);
  };
  addEventListener('keydown', (e) => {
    hideTip();
    const on = e.composedPath()[0];
    if (on === field?.input || on === card?.edit) return;
    if (saving() && e.key !== 'Escape') return;
    const k = letter(e);
    const sends = k === 's' && sendable();
    if (!e.metaKey && !e.altKey && !e.ctrlKey && !e.repeat && (MODES[k] || k === 'n' || sends) && !typing(e)) {
      if (k !== 'n' && e.shiftKey) return;
      stop(e);
      if (field) return;
      if (k === 'n') { if (pick) setPick(null); go(e.shiftKey ? -1 : 1); }
      else if (sends) {
        if (pick) setPick(null);
        if (agent) pressSend();
        else if (!list) showList();
      } else if (k === 'c' && !pick) addNote();
      else setPick(MODES[k]);
      return;
    }
    // Return, Space and Tab on a button of ours are its own; Tab from the page goes to the pinned
    // card's buttons or the list's rows. A held Return presses once.
    if (ours(e) && ['Tab', 'Enter', ' '].includes(e.key)) { if (e.repeat && e.key === 'Enter') e.preventDefault(); e.stopImmediatePropagation(); return; }
    const panel = card?.pinned ? card.el : list?.el;
    if (panel && e.key === 'Tab' && !typing(e)) { stop(e); panel.querySelector('.acts button, .bar:not([hidden]) button:not([hidden]), .row .open').focus(); return; }
    if (e.key === 'Escape' && field) { stop(e); closeField(); return; }
    if (e.key === 'Escape' && list) { stop(e); closeList(); return; }
    if (e.key === 'Escape' && pick) { stop(e); setPick(null); return; }
    if (card?.pinned && !['Shift', 'Alt', 'Meta', 'Control', 'CapsLock'].includes(e.key)) hideCard();
  }, true);

  // A click on a mark or the pill must not replace a draft before its request answers.
  ui.addEventListener('click', (e) => { if (saving()) stop(e); }, true);
  addEventListener('pointerdown', (e) => {
    hideTip();
    tipSeen = -Infinity;
    if (ours(e) || saving()) return;
    if (field || card?.edit) {
      if (e.pointerType === 'touch') return;
      closeField();
    }
    if (card?.pinned) hideCard();
    closeList();
    if (e.button === 0) { pressing = true; schedule(); }
    const alt = e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey;
    if (e.button !== 0 || !(pick || alt)) return;
    e.stopImmediatePropagation();
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, dragging: false };
    swallow = true;
  }, true);

  addEventListener('pointermove', (e) => {
    // A release the page never heard of (a context menu took it).
    if (pressing && !e.buttons) { pressing = false; schedule(); }
    if (gesture) {
      if (e.pointerType === 'touch' || e.pointerId !== gesture.id) return; // let a swipe scroll the page
      e.stopImmediatePropagation();
      const dx = e.clientX - gesture.x, dy = e.clientY - gesture.y;
      if (!gesture.dragging && Math.hypot(dx, dy) > 4) {
        gesture.dragging = true;
        hoverOutline?.remove();
        hoverOutline = null;
        dragBox = div('box');
        tone(dragBox, isDark(elementAt(gesture.x, gesture.y)));
      }
      if (gesture.dragging) placeRect(dragBox, gesture.rect = rectOf(gesture.x, gesture.y, e.clientX, e.clientY));
      return;
    }
    if (pick && !ours(e)) {
      const el = elementAt(e.clientX, e.clientY);
      const place = pick === 'add' ? placeAt(el, e.clientX, e.clientY) : 'in';
      if (!hoverOutline) hoverOutline = div('');
      hoverOutline.className = place === 'in' ? 'outline hover' : 'insert';
      placeRect(hoverOutline, place === 'in' ? el.getBoundingClientRect() : insertRect(el, place));
      tone(hoverOutline, isDark(el));
    }
  }, true);

  addEventListener('pointerup', (e) => {
    if (pressing) { pressing = false; schedule(); }
    if (!gesture || gesture.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    const g = gesture;
    gesture = null;
    setTimeout(() => { swallow = false; }, 400);
    const flag = pick;
    setPick(null);
    if (g.dragging && g.rect.width > 2 && g.rect.height > 2) boxNote(g.rect, flag);
    else elementNote(g.x, g.y, flag, e.pointerType === 'touch');
  }, true);

  function resetGesture() {
    if (gesture) swallow = false;
    pressing = false;
    gesture = null;
    dragBox?.remove();
    dragBox = null;
  }
  addEventListener('pointercancel', resetGesture, true);

  // While a gesture runs, the page gets no click (no link followed, no ⌥-click download),
  // no focus change, no text selection and no drag.
  for (const type of ['mousedown', 'mouseup', 'click', 'auxclick', 'dblclick', 'dragstart', 'selectstart', 'contextmenu']) {
    addEventListener(type, (e) => {
      if (!swallow || ours(e)) return;
      stop(e);
      if (type === 'click') swallow = false;
    }, true);
  }

  function rectOf(x1, y1, x2, y2) { return new DOMRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1)); }

  addEventListener('scroll', schedule, { capture: true, passive: true });
  addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('resize', schedule);
  window.visualViewport?.addEventListener('scroll', schedule);
  new MutationObserver(() => { anchors.clear(); schedule(); })
    .observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true });
  setInterval(() => {
    if (location.pathname !== page) { page = location.pathname; current = null; setPick(null); hideCard(); closeField(); sendApproved(); }
    schedule();
  }, 250);

  // Closed when the page goes away: a page Chrome keeps for Back would keep its connection too, and
  // after six of them no request gets through.
  let events = null;
  const listen = () => { events = new EventSource(API + '/events'); events.onopen = events.onmessage = load; load(); };
  addEventListener('pagehide', () => { setPick(null); events.close(); });
  addEventListener('pageshow', (e) => { if (e.persisted) listen(); });
  listen();
})();
