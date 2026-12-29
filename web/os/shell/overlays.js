// Command bar (Ctrl+K), keyboard-shortcuts card, the shell context menu and toasts.
import { html, useEffect, useLayoutEffect, useRef, useState } from '/os/lib.js';
import { runAction } from '/os/shell/notes.js';
import { closeMenu, dismissToast, menu, toasts, useStore } from '/os/shell/store.js';

const SHORTCUTS = [
  ['Ctrl+K', 'Open the Commonplace bar: find apps, commands, files, notes and tasks; add a task or a note'],
  ['Ctrl+Alt+1 … 9', 'Switch to room 1 to 9'],
  ['Ctrl+Alt+L', 'Lock the screen'],
  ['Ctrl+Alt+← / →', 'Snap the focused window to the left or right half'],
  ['Ctrl+Alt+↑ / ↓', 'Maximize the focused window / restore it (or minimize it)'],
  ['Alt+`', 'Bring the next window of this room to the front'],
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
