// Desk on the wall: the files and folders in /Desk, as labelled icons on the wall of every room.
// Click selects, double-click (or Enter) opens; the list follows `fs.changed`.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { api, events } from '/os/api.js';
import { openFile } from '/os/sdk.js';
import { fileIcon } from '/os/shell/fileicon.js';
import { openWindow } from '/os/shell/store.js';

const CELL_W = 96;
const CELL_H = 96;
const PAD = 16;
const SHELF_H = 52;

export function DeskIcons({ height }) {
  const [entries, setEntries] = useState([]);
  const [sel, setSel] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const root = await api.get('/api/fs/list?path=%2F');
        const desk = (root.entries || []).find((e) => e.name === 'Desk' && e.type === 'dir');
        const list = desk ? (await api.get('/api/fs/list?path=%2FDesk')).entries || [] : [];
        if (alive) setEntries(list.filter((e) => !e.name.startsWith('.')));
      } catch {
        if (alive) setEntries([]);
      }
    };
    load();
    const off = events.on('fs.changed', (d) => {
      const paths = (d && d.paths) || [];
      if (paths.length && !paths.some((p) => p === '/' || p === '/Desk' || String(p).startsWith('/Desk/'))) return;
      clearTimeout(timer.current);
      timer.current = setTimeout(load, 150);
    });
    return () => {
      alive = false;
      off();
      clearTimeout(timer.current);
    };
  }, []);

  if (!entries.length) return null;
  const rows = Math.max(1, Math.floor((height - SHELF_H - PAD * 2) / CELL_H));
  const open = (e) => (e.type === 'dir' ? openWindow('cabinet', { path: e.path }) : openFile(e.path));
  // Arrow keys move along the columns the icons are laid out in; Enter opens.
  function onKey(ev, e, i) {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      open(e);
      return;
    }
    const step = { ArrowDown: i % rows < rows - 1 ? 1 : 0, ArrowUp: i % rows > 0 ? -1 : 0, ArrowRight: rows, ArrowLeft: -rows }[ev.key];
    if (step === undefined || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault();
    const j = i + step;
    if (!step || j < 0 || j >= entries.length) return;
    ev.currentTarget.closest('.st-deskicons')?.querySelectorAll('.st-deskicon')[j]?.focus();
  }
  return html`<ul class="st-deskicons" aria-label="Desk">
    ${entries.map((e, i) => html`<li key=${e.path} style=${`left:${PAD + Math.floor(i / rows) * CELL_W}px;top:${PAD + (i % rows) * CELL_H}px`}>
      <button type="button" class=${`st-deskicon${sel === e.path ? ' is-selected' : ''}`} title=${e.name} aria-label=${`${e.name}, ${e.type === 'dir' ? 'folder' : 'file'} on the desk. Double-click to open.`}
        onClick=${() => setSel(e.path)} onDblClick=${() => open(e)} onKeyDown=${(ev) => onKey(ev, e, i)} onFocus=${() => setSel(e.path)}
        onBlur=${() => setSel((s) => (s === e.path ? null : s))}>
        <img src=${fileIcon(e)} width="40" height="40" alt="" draggable=${false} />
        <span class="st-deskicon-name">${e.name}</span>
      </button>
    </li>`)}
  </ul>`;
}
