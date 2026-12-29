// Command bar (Ctrl+K), keyboard-shortcuts card, the shell context menu and toasts.
import { html, useEffect, useLayoutEffect, useRef, useState } from '/os/lib.js';
import { APPS } from '/os/apps.js';
import { settings } from '/os/sdk.js';
import { AppIcon } from '/os/shell/window.js';
import { runAction } from '/os/shell/notes.js';
import { addRoom, closeMenu, desk, dismissToast, menu, openWindow, showToast, switchRoom, toasts, useStore } from '/os/shell/store.js';

function commandList(actions) {
  const s = desk.get();
  const theme = (t, label) => ({ label: `Theme: ${label}`, keywords: 'appearance colour color look', run: () => settings.set('theme', t).catch((err) => showToast({ title: 'The theme was not changed', body: err.message })) });
  return [
    { label: 'Lock screen', hint: 'Ctrl+Alt+L', keywords: 'lock away', run: actions.lock },
    { label: 'Sign out', keywords: 'log out logout exit leave', run: actions.signOut },
    ...s.rooms.map((r, i) => ({ label: `Switch to room: ${r.name}`, hint: i < 9 ? `Ctrl+Alt+${i + 1}` : '', keywords: 'room go', run: () => switchRoom(r.id) })),
    { label: 'New room', keywords: 'add create room', run: () => switchRoom(addRoom()) },
    theme('day', 'Day'),
    theme('lamplight', 'Lamplight'),
    theme('auto', 'Auto'),
    { label: 'Open App Cabinet', keywords: 'all apps', run: actions.cabinet },
    { label: 'Keyboard shortcuts', hint: 'Ctrl+/', keywords: 'keys help', run: actions.shortcuts },
  ];
}

function search(q, actions) {
  const query = q.trim().toLowerCase();
  const apps = APPS.map((a) => ({ kind: 'App', app: a, label: a.name, sub: a.subtitle, hay: `${a.name} ${a.subtitle || ''}`.toLowerCase(), run: () => openWindow(a.id) }));
  const cmds = commandList(actions).map((c) => ({ kind: 'Command', ...c, hay: `${c.label} ${c.keywords || ''}`.toLowerCase() }));
  if (!query) return [...apps, ...cmds];
  const score = (it) => (it.label.toLowerCase().startsWith(query) ? 0 : it.hay.split(/[\s:]+/).some((w) => w.startsWith(query)) ? 1 : it.hay.includes(query) ? 2 : -1);
  return [...apps, ...cmds].map((it) => ({ it, sc: score(it) })).filter((x) => x.sc >= 0).sort((a, b) => a.sc - b.sc).map((x) => x.it);
}

export function CommandBar({ onClose, actions }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef();
  const list = useRef();
  useEffect(() => input.current?.focus(), []);
  const items = search(q, actions);
  const cur = Math.max(0, Math.min(sel, items.length - 1));
  useEffect(() => list.current?.querySelector(`[data-idx="${cur}"]`)?.scrollIntoView({ block: 'nearest' }), [cur]);
  const run = (it) => {
    onClose();
    it.run();
  };
  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel(Math.min(items.length - 1, cur + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel(Math.max(0, cur - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[cur]) run(items[cur]);
    }
  }
  return html`<div class="st-overlay is-top" onPointerDown=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="st-command" role="dialog" aria-label="Command bar" onKeyDown=${onKey}>
      <input ref=${input} class="st-command-input" type="text" role="combobox" aria-expanded="true" aria-controls="st-command-list" aria-activedescendant=${items[cur] ? `st-cmd-${cur}` : ''}
        placeholder="Find an app or run a command" aria-label="Find an app or run a command" value=${q} onInput=${(e) => { setQ(e.target.value); setSel(0); }} />
      <ul id="st-command-list" class="st-command-list" role="listbox" ref=${list}>
        ${items.length
          ? items.map((it, i) => html`<li key=${`${it.kind}-${it.label}`} id=${`st-cmd-${i}`} role="option" data-idx=${i} aria-selected=${i === cur ? 'true' : 'false'} class=${`st-command-item${i === cur ? ' is-selected' : ''}`}
              onPointerMove=${() => i !== cur && setSel(i)} onClick=${() => run(it)}>
              ${it.app ? html`<${AppIcon} app=${it.app} size=${20} />` : html`<span class="st-command-glyph" aria-hidden="true">›</span>`}
              <span class="st-command-label">${it.label}${it.sub ? html`<span class="st-command-sub">${it.sub}</span>` : null}</span>
              ${it.hint ? html`<kbd>${it.hint}</kbd>` : null}<span class="st-command-kind">${it.kind}</span>
            </li>`)
          : html`<li class="st-empty">Nothing matches “${q.trim()}”.</li>`}
      </ul>
    </div>
  </div>`;
}

const SHORTCUTS = [
  ['Ctrl+K', 'Open the command bar: find apps and run commands'],
  ['Ctrl+Alt+1 … 9', 'Switch to room 1 to 9'],
  ['Ctrl+Alt+L', 'Lock the screen'],
  ['Ctrl+/', 'Show this list of shortcuts'],
  ['Double-click a title bar', 'Maximize or restore the window'],
  ['Drag a title bar to an edge', 'Left or right: half the screen. Top: maximized'],
  ['Right-click a title bar', 'Minimize, maximize, move to another room, close'],
  ['Double-click a room tab', 'Rename the room (right-click for more)'],
  ['Escape', 'Close the command bar, App Cabinet, menus and this card'],
];

export function ShortcutsCard({ onClose }) {
  const ref = useRef();
  useEffect(() => ref.current?.focus(), []);
  return html`<div class="st-overlay" onPointerDown=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="st-shortcuts" role="dialog" aria-label="Keyboard shortcuts" tabindex="-1" ref=${ref} onKeyDown=${(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }}>
      <header class="st-pop-head"><h2>Keyboard shortcuts</h2><button type="button" class="st-btn is-small" onClick=${onClose}>Close</button></header>
      <dl>${SHORTCUTS.map(([k, v]) => html`<div class="st-shortcut"><dt><kbd>${k}</kbd></dt><dd>${v}</dd></div>`)}</dl>
    </div>
  </div>`;
}

export function ContextMenu() {
  const m = useStore(menu);
  const ref = useRef();
  const [pos, setPos] = useState(null);
  useLayoutEffect(() => {
    if (!m || !ref.current) return setPos(null);
    const r = ref.current.getBoundingClientRect();
    setPos({ x: Math.max(4, Math.min(m.x, window.innerWidth - r.width - 4)), y: Math.max(4, Math.min(m.y, window.innerHeight - r.height - 4)) });
    ref.current.querySelector('button:not([disabled])')?.focus({ preventScroll: true });
  }, [m?.key]);
  useEffect(() => {
    if (!m) return undefined;
    const down = (e) => !ref.current?.contains(e.target) && closeMenu();
    const blur = () => closeMenu();
    document.addEventListener('pointerdown', down, true);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      window.removeEventListener('blur', blur);
    };
  }, [m?.key]);
  if (!m) return null;
  function onKey(e) {
    const btns = [...ref.current.querySelectorAll('button:not([disabled])')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      btns[(i + 1) % btns.length]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      btns[(i - 1 + btns.length) % btns.length]?.focus();
    }
  }
  return html`<div ref=${ref} class="st-menu" role="menu" style=${pos ? `left:${pos.x}px;top:${pos.y}px` : `left:${m.x}px;top:${m.y}px;visibility:hidden`} onKeyDown=${onKey} onContextMenu=${(e) => e.preventDefault()}>
    ${m.items.map((it, i) =>
      it.separator
        ? html`<div key=${i} class="st-menu-sep" role="separator"></div>`
        : it.heading
          ? html`<div key=${i} class="st-menu-heading">${it.heading}</div>`
          : html`<button key=${i} type="button" role="menuitem" class="st-menu-item" disabled=${!!it.disabled} onClick=${() => { closeMenu(); it.run?.(); }}>
              <span>${it.label}</span>${it.hint ? html`<kbd>${it.hint}</kbd>` : null}</button>`,
    )}
  </div>`;
}

export function Toasts() {
  const list = useStore(toasts);
  return html`<div class="st-toasts" role="status" aria-live="polite">
    ${list.map((t) => html`<div key=${t.id} class="st-toast">
      <button type="button" class="st-toast-main" onClick=${() => { dismissToast(t.id); if (t.note) runAction(t.note); else if (t.app || t.action) runAction(t); }}>
        <span class="st-toast-title">${t.title}</span>${t.body ? html`<span class="st-toast-body">${t.body}</span>` : null}
      </button>
      <button type="button" class="st-toast-x" aria-label="Dismiss" onClick=${() => dismissToast(t.id)}>×</button>
    </div>`)}
  </div>`;
}
