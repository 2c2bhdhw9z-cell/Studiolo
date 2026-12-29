// The cornice: Studiolo mark and menu, rooms, search trigger, bell and tray, clock, user name.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { G } from '/os/shell/glyphs.js';
import { addRoom, desk, openWindow, removeRoom, renameRoom, showMenu, showToast, switchRoom, useStore } from '/os/shell/store.js';
import { clearNotes, markAllRead, notes, openNote } from '/os/shell/notes.js';

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
export const formatTime = (d, h24 = true, seconds = false) =>
  d.toLocaleTimeString([], { hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}), hour12: !h24 });
export const fullDate = (d) => d.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

function relTime(iso) {
  const t = Date.parse(iso || '');
  if (!t) return '';
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const d = new Date(t);
  if (s < 86400 && d.getDate() === new Date().getDate()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}

/** Closes when the pointer goes down outside `ref` or on Escape. */
function useDismiss(ref, onClose, ignoreRef) {
  useEffect(() => {
    const down = (e) => {
      if (ref.current?.contains(e.target) || ignoreRef?.current?.contains(e.target)) return;
      onClose();
    };
    const key = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key);
    };
  }, []);
}

function RoomNameInput({ room, onDone }) {
  const [v, setV] = useState(room.name);
  const ref = useRef();
  const done = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const finish = (save) => {
    if (done.current) return;
    done.current = true;
    if (save && v.trim()) renameRoom(room.id, v);
    onDone();
  };
  return html`<input ref=${ref} class="st-room-input" aria-label="Room name" value=${v} maxlength="32"
    onInput=${(e) => setV(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') { e.stopPropagation(); finish(false); } }} onBlur=${() => finish(true)} />`;
}

function Rooms({ s }) {
  const [editing, setEditing] = useState(null);
  const counts = {};
  for (const w of s.wins) counts[w.room] = (counts[w.room] || 0) + 1;
  const newRoom = () => {
    const id = addRoom();
    switchRoom(id);
    setEditing(id);
  };
  function roomMenu(e, room) {
    e.preventDefault();
    showMenu(e.clientX, e.clientY, [
      { label: 'Rename room', run: () => setEditing(room.id) },
      {
        label: 'Remove room',
        disabled: s.rooms.length <= 1,
        run: () => {
          const first = removeRoom(room.id);
          if (first) showToast({ title: `Removed ${room.name}`, body: counts[room.id] ? `Its windows moved to ${first.name}.` : '' });
        },
      },
      { separator: true },
      { label: 'New room', run: newRoom },
    ]);
  }
  return html`<nav class="st-rooms" aria-label="Rooms">
    <div role="tablist" class="st-room-tabs">
      ${s.rooms.map((room, i) =>
        editing === room.id
          ? html`<${RoomNameInput} key=${room.id} room=${room} onDone=${() => setEditing(null)} />`
          : html`<button key=${room.id} type="button" role="tab" aria-selected=${s.room === room.id ? 'true' : 'false'} class=${`st-room${s.room === room.id ? ' is-active' : ''}`}
              title=${`${room.name}${i < 9 ? ` (Ctrl+Alt+${i + 1})` : ''}. Double-click to rename, right-click for more.`}
              onClick=${() => switchRoom(room.id)} onDblClick=${() => setEditing(room.id)} onContextMenu=${(e) => roomMenu(e, room)}>
              ${room.name}${counts[room.id] ? html`<span class="st-room-count" aria-label=${`${counts[room.id]} windows`}>${counts[room.id]}</span>` : null}
            </button>`,
      )}
    </div>
    <button type="button" class="st-icon-btn st-room-add" aria-label="New room" title="New room" onClick=${newRoom}>${G.plus()}</button>
  </nav>`;
}

function Tray({ onClose, bellRef }) {
  const n = useStore(notes);
  const ref = useRef();
  useDismiss(ref, onClose, bellRef);
  return html`<div ref=${ref} class="st-popover st-tray" role="dialog" aria-label="Notifications">
    <header class="st-pop-head">
      <h2>Notifications</h2>
      <button type="button" class="st-btn is-small" disabled=${!n.unread} onClick=${markAllRead}>Mark all read</button>
      <button type="button" class="st-btn is-small" disabled=${!n.items.length} onClick=${clearNotes}>Clear</button>
    </header>
    ${n.items.length
      ? html`<ul class="st-note-list">${n.items.map((x) => html`<li key=${x.id}>
          <button type="button" class=${`st-note${x.read ? '' : ' is-unread'}`} onClick=${() => { openNote(x); onClose(); }}>
            <span class="st-note-title">${x.title}</span>
            ${x.body && html`<span class="st-note-body">${x.body}</span>`}
            <span class="st-note-time">${relTime(x.createdAt || x.at)}</span>
          </button></li>`)}</ul>`
      : html`<p class="st-empty">No notifications.</p>`}
  </div>`;
}

function Bell() {
  const n = useStore(notes);
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const label = n.unread ? `Notifications, ${n.unread} unread` : 'Notifications';
  return html`<div class="st-bell-wrap">
    <button ref=${ref} type="button" class="st-icon-btn st-bell" aria-label=${label} title=${label} aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen(!open)}>
      ${G.bell()}${n.unread ? html`<span class="st-badge">${n.unread > 99 ? '99+' : n.unread}</span>` : null}
    </button>
    ${open && html`<${Tray} onClose=${() => setOpen(false)} bellRef=${ref} />`}
  </div>`;
}

function Clock({ h24 }) {
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const ref = useRef();
  const pop = useRef();
  return html`<div class="st-clock-wrap">
    <button ref=${ref} type="button" class="st-clock" aria-label=${`${formatTime(now, h24)}, ${fullDate(now)}`} aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen(!open)}>${formatTime(now, h24)}</button>
    ${open && html`<${DatePop} now=${now} h24=${h24} onClose=${() => setOpen(false)} clockRef=${ref} popRef=${pop} />`}
  </div>`;
}
function DatePop({ now, h24, onClose, clockRef, popRef }) {
  useDismiss(popRef, onClose, clockRef);
  return html`<div ref=${popRef} class="st-popover st-datepop" role="dialog" aria-label="Today">
    <div class="st-datepop-date">${fullDate(now)}</div>
    <div class="st-datepop-time">${formatTime(now, h24, true)}</div>
    <div class="st-datepop-zone">${Intl.DateTimeFormat().resolvedOptions().timeZone || ''}</div>
  </div>`;
}

export function Cornice({ s, user, h24, onLock, onSignOut, onSearch, onShortcuts }) {
  const markRef = useRef();
  function markMenu() {
    const r = markRef.current.getBoundingClientRect();
    showMenu(r.left, r.bottom + 4, [
      { label: 'About Studiolo', run: () => openWindow('welcome') },
      { label: 'Keyboard shortcuts', hint: 'Ctrl+/', run: onShortcuts },
      { separator: true },
      { label: 'Lock screen', hint: 'Ctrl+Alt+L', run: onLock },
      { label: 'Sign out', run: onSignOut },
    ]);
  }
  return html`<header class="st-cornice">
    <button ref=${markRef} type="button" class="st-mark" aria-label="Studiolo menu" title="Studiolo menu" onClick=${markMenu}>
      <img src="/theme/icons/studiolo.svg" alt="" width="20" height="20" /><span class="st-mark-name">Studiolo</span>
    </button>
    <${Rooms} s=${s} />
    <div class="st-cornice-right">
      <button type="button" class="st-search-trigger" onClick=${onSearch} aria-label="Search and commands (Ctrl+K)">${G.search()}<span>Search</span><kbd>Ctrl K</kbd></button>
      <${Bell} />
      <${Clock} h24=${h24} />
      <span class="st-user" title=${`Signed in as ${user.username}`}>${user.displayName}</span>
    </div>
  </header>`;
}
