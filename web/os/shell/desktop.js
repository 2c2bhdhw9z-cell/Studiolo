// The desktop: cornice, shelf, desk with windows, overlays, keyboard shortcuts.
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '/os/lib.js';
import { createOS, loadSettings, settings } from '/os/sdk.js';
import { applyTheme } from '/os/shell/theme.js';
import { Cornice } from '/os/shell/cornice.js';
import { AppCabinet, Shelf } from '/os/shell/shelf.js';
import { ContextMenu, ShortcutsCard, Toasts } from '/os/shell/overlays.js';
import { CommandBar } from '/os/shell/commandbar.js';
import { Window } from '/os/shell/window.js';
import { startNotes, stopNotes } from '/os/shell/notes.js';
import { adoptNewerLayout, closeMenu, desk, deskSize, loadLayout, openWindow, resetDesk, saveLayoutOnExit, switchRoom, useStore } from '/os/shell/store.js';
import { api } from '/os/api.js';
import { findApp } from '/os/apps.js';

const WELCOME_URL = '/api/data/shell/state/welcome';

// A new account sees Welcome once; the server remembers that it was shown.
async function firstRun() {
  if (!findApp('welcome')) return;
  try {
    await api.get(WELCOME_URL);
    return;
  } catch (err) {
    if (err.status !== 404) return;
  }
  try {
    await api.put(WELCOME_URL, { shown: true, at: Date.now() });
  } catch {
    return;
  }
  if (!desk.get().wins.some((w) => w.appId === 'welcome')) openWindow('welcome');
}

export function Desktop({ user, onLock, onSignOut }) {
  const s = useStore(desk);
  const [, setTick] = useState(0);
  const [overlay, setOverlay] = useState(null);
  const [d, setD] = useState({ w: deskSize.w, h: deskSize.h });
  const deskRef = useRef();
  const lastFocus = useRef(null);
  const os = useMemo(() => createOS(user), [user]);

  const show = (name) => {
    closeMenu();
    if (name && !overlay) lastFocus.current = document.activeElement;
    setOverlay(name);
    if (!name) setTimeout(() => lastFocus.current?.focus?.({ preventScroll: true }), 0);
  };

  useLayoutEffect(() => {
    const measure = () => {
      const r = deskRef.current?.getBoundingClientRect();
      if (!r) return;
      deskSize.w = Math.round(r.width);
      deskSize.h = Math.round(r.height);
      setD({ w: deskSize.w, h: deskSize.h });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useEffect(() => {
    let alive = true;
    const offTheme = settings.on(() => {
      applyTheme(settings.get());
      if (alive) setTick((n) => n + 1);
    });
    loadSettings().catch(() => applyTheme({})).finally(() => alive && loadLayout().then(() => alive && firstRun()));
    startNotes();
    const minute = setInterval(() => applyTheme(settings.get()), 60000);
    window.addEventListener('pagehide', saveLayoutOnExit);
    const onBack = () => document.visibilityState === 'visible' && adoptNewerLayout();
    document.addEventListener('visibilitychange', onBack);
    window.addEventListener('focus', onBack);
    return () => {
      document.removeEventListener('visibilitychange', onBack);
      window.removeEventListener('focus', onBack);
      alive = false;
      offTheme();
      clearInterval(minute);
      window.removeEventListener('pagehide', saveLayoutOnExit);
      stopNotes();
      resetDesk();
      os.dispose?.();
    };
  }, []);

  useEffect(() => {
    function onKey(e) {
      if (e.defaultPrevented || e.repeat) return;
      if (e.getModifierState && e.getModifierState('AltGraph')) return;
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        show(overlay === 'command' ? null : 'command');
      } else if (ctrl && !e.altKey && (e.key === '/' || e.code === 'Slash')) {
        e.preventDefault();
        show(overlay === 'shortcuts' ? null : 'shortcuts');
      } else if (e.ctrlKey && e.altKey && !e.metaKey && !e.shiftKey) {
        const m = /^Digit([1-9])$/.exec(e.code);
        if (m) {
          const room = desk.get().rooms[Number(m[1]) - 1];
          if (room) {
            e.preventDefault();
            switchRoom(room.id);
          }
        } else if (e.code === 'KeyL') {
          e.preventDefault();
          onLock();
        }
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [overlay, onLock]);

  const actions = { lock: onLock, signOut: onSignOut, cabinet: () => show('cabinet'), shortcuts: () => show('shortcuts') };
  const visibleHere = s.wins.some((w) => w.room === s.room && !w.min);
  const roomIndex = Math.max(0, s.rooms.findIndex((r) => r.id === s.room));
  return html`<div class="st-shell">
    <${Cornice} s=${s} user=${os.user} h24=${settings.get('clock24') !== false} onLock=${onLock} onSignOut=${onSignOut} onSearch=${() => show('command')} onShortcuts=${() => show('shortcuts')} />
    <${Shelf} s=${s} pinnedSetting=${settings.get('pinned')} onCabinet=${() => show('cabinet')} />
    <main class="st-desk" ref=${deskRef} data-room=${s.room} data-room-index=${roomIndex} aria-label=${`Room: ${s.rooms[roomIndex]?.name || ''}`}>
      ${s.loaded
        ? s.wins.map((w) => html`<${Window} key=${w.id} w=${w} d=${d} visible=${w.room === s.room && !w.min} focused=${s.focused === w.id} os=${os} />`)
        : html`<p class="st-desk-note">Bringing back your rooms…</p>`}
      ${s.loaded && !visibleHere ? html`<p class="st-desk-note">${s.rooms[roomIndex]?.name || 'This room'} is empty. Open an app from the shelf on the left, or press Ctrl+K.</p>` : null}
      ${s.preview ? html`<div class=${`st-snap-preview is-${s.preview}`} aria-hidden="true"></div>` : null}
    </main>
    ${overlay === 'command' ? html`<${CommandBar} onClose=${() => show(null)} actions=${actions} />` : null}
    ${overlay === 'cabinet' ? html`<${AppCabinet} onClose=${() => show(null)} />` : null}
    ${overlay === 'shortcuts' ? html`<${ShortcutsCard} onClose=${() => show(null)} />` : null}
    <${ContextMenu} />
    <${Toasts} />
  </div>`;
}
