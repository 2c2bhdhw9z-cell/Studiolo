// The shelf (pinned apps on a rail along the bottom of the wall) and the App Cabinet overlay.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { APPS, findApp } from '/os/apps.js';
import { settings } from '/os/sdk.js';
import { G } from '/os/shell/glyphs.js';
import { AppIcon } from '/os/shell/window.js';
import { focusWindow, openWindow, showMenu, showToast, switchRoom } from '/os/shell/store.js';

const DEFAULT_PINNED = ['cabinet', 'commonplace', 'docket', 'almanac', 'folio', 'abacus', 'letters', 'salon', 'console', 'settings'];

export function pinnedIds(setting) {
  if (Array.isArray(setting)) return setting.filter((id) => findApp(id));
  const ids = DEFAULT_PINNED.filter((id) => findApp(id));
  return ids.length ? ids : APPS.slice(0, 8).map((a) => a.id);
}

function activate(app, all, s) {
  const here = all.filter((w) => w.room === s.room);
  if (!all.length) return openWindow(app.id);
  if (!here.length) {
    // Only open in another room: go there and bring the newest window forward.
    const top = [...all].sort((a, b) => b.z - a.z)[0];
    switchRoom(top.room);
    return focusWindow(top.id);
  }
  const sorted = [...here].sort((a, b) => b.z - a.z);
  const minimized = sorted.find((w) => w.min);
  if (minimized) return focusWindow(minimized.id);
  if (sorted[0].id === s.focused && sorted.length > 1) return focusWindow(sorted[sorted.length - 1].id);
  return focusWindow(sorted[0].id);
}

const savePinned = (list) => settings.set('pinned', list).catch((err) => showToast({ title: 'The shelf was not saved', body: err.message }));

export function Shelf({ s, pinnedSetting, onCabinet }) {
  const pinned = pinnedIds(pinnedSetting);
  const extra = [...new Set(s.wins.map((w) => w.appId))].filter((id) => !pinned.includes(id) && findApp(id));
  const [drag, setDrag] = useState(null); // { id, to }
  const suppressClick = useRef(false);
  const listRef = useRef();

  function shelfMenu(e, app) {
    e.preventDefault();
    const i = pinned.indexOf(app.id);
    const move = (d) => {
      const next = pinned.filter((id) => id !== app.id);
      next.splice(Math.max(0, Math.min(next.length, i + d)), 0, app.id);
      savePinned(next);
    };
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX || r.left;
    const y = e.clientY || r.top;
    showMenu(x, y, [
      { label: 'Open a new window', disabled: !!app.single && s.wins.some((w) => w.appId === app.id), run: () => openWindow(app.id) },
      i >= 0 ? { label: 'Unpin from shelf', run: () => savePinned(pinned.filter((id) => id !== app.id)) } : { label: 'Pin to shelf', run: () => savePinned([...pinned, app.id]) },
      ...(i >= 0 ? [{ separator: true }, { label: 'Move left', disabled: i === 0, run: () => move(-1) }, { label: 'Move right', disabled: i === pinned.length - 1, run: () => move(1) }] : []),
    ]);
  }

  // Drag a pinned app along the shelf to reorder (pointer events, so mouse, pen and touch all work).
  function startDrag(e, id) {
    if (e.button !== 0) return;
    const x0 = e.clientX;
    const items = [...listRef.current.querySelectorAll('[data-pinned]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.dataset.pinned, c: r.left + r.width / 2 };
    });
    let active = false;
    let to = pinned.indexOf(id);
    const move = (ev) => {
      if (!active && Math.abs(ev.clientX - x0) < 6) return;
      active = true;
      document.body.classList.add('st-dragging');
      const others = items.filter((it) => it.id !== id);
      to = others.filter((it) => it.c < ev.clientX).length;
      setDrag({ id, to });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.body.classList.remove('st-dragging');
      setDrag(null);
      if (!active) return;
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      const next = pinned.filter((x) => x !== id);
      next.splice(to, 0, id);
      if (next.join() !== pinned.join()) savePinned(next);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  }

  const item = (id, isPinned) => {
    const app = findApp(id);
    if (!app) return null;
    const all = s.wins.filter((w) => w.appId === id);
    const here = all.filter((w) => w.room === s.room);
    const allMin = here.length > 0 && here.every((w) => w.min);
    const isFocused = here.some((w) => w.id === s.focused && !w.min);
    const elsewhere = all.length - here.length;
    const state = all.length ? (here.length ? (allMin ? ', minimized' : `, ${here.length} open`) : '') + (elsewhere ? `, ${elsewhere} in other rooms` : '') : '';
    const cls = ['st-shelf-app', all.length && 'is-open', !here.length && all.length && 'is-elsewhere', allMin && 'is-min', isFocused && 'is-focused', drag?.id === id && 'is-dragging'].filter(Boolean).join(' ');
    return html`<li key=${id} data-pinned=${isPinned ? id : undefined}>
      <button type="button" class=${cls} aria-label=${`${app.name}${state}`} data-tip=${app.name}
        onPointerDown=${isPinned ? (e) => startDrag(e, id) : undefined}
        onClick=${() => !suppressClick.current && activate(app, all, s)} onContextMenu=${(e) => shelfMenu(e, app)}><${AppIcon} app=${app} size=${36} /></button></li>`;
  };

  let shown = pinned;
  if (drag) {
    shown = pinned.filter((x) => x !== drag.id);
    shown.splice(drag.to, 0, drag.id);
  }
  return html`<nav class="st-shelf" aria-label="Shelf" onDragStart=${(e) => e.preventDefault()}>
    <ul class="st-shelf-apps" ref=${listRef}>
      ${shown.map((id) => item(id, true))}
      ${extra.length ? html`<li class="st-shelf-sep" role="separator"></li>` : null}
      ${extra.map((id) => item(id, false))}
    </ul>
    <span class="st-shelf-sep" role="separator"></span>
    <button type="button" class="st-shelf-cabinet" aria-label="App Cabinet: every app" data-tip="App Cabinet" onClick=${onCabinet}>${G.cabinet()}</button>
  </nav>`;
}

const CATS = [['work', 'Work'], ['create', 'Create'], ['connect', 'Connect'], ['play', 'Play'], ['system', 'System'], ['other', 'Other']];

export function AppCabinet({ onClose }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const input = useRef();
  const list = useRef();
  useEffect(() => input.current?.focus(), []);
  const query = q.trim().toLowerCase();
  const matches = APPS.filter((a) => !query || `${a.name} ${a.subtitle || ''} ${a.id}`.toLowerCase().includes(query));
  const catOf = (a) => (CATS.some(([c]) => c === a.category) ? a.category : 'other');
  const groups = CATS.map(([cat, label]) => ({ cat, label, apps: matches.filter((a) => catOf(a) === cat) })).filter((g) => g.apps.length);
  const flat = groups.flatMap((g) => g.apps);
  const cur = Math.max(0, Math.min(sel, flat.length - 1));
  useEffect(() => {
    list.current?.querySelector(`[data-idx="${cur}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cur]);

  function vertical(dir) {
    const tiles = [...list.current.querySelectorAll('[data-idx]')];
    const el = tiles[cur];
    if (!el) return cur;
    const cr = el.getBoundingClientRect();
    const cx = cr.left + cr.width / 2;
    const cands = tiles.map((t, i) => ({ i, r: t.getBoundingClientRect() })).filter(({ r }) => (dir > 0 ? r.top > cr.top + 4 : r.top < cr.top - 4));
    if (!cands.length) return cur;
    const rowTop = dir > 0 ? Math.min(...cands.map((c) => c.r.top)) : Math.max(...cands.map((c) => c.r.top));
    const row = cands.filter((c) => Math.abs(c.r.top - rowTop) < 4);
    row.sort((a, b) => Math.abs(a.r.left + a.r.width / 2 - cx) - Math.abs(b.r.left + b.r.width / 2 - cx));
    return row[0].i;
  }
  const open = (app) => {
    onClose();
    openWindow(app.id);
  };
  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flat[cur]) open(flat[cur]);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSel(Math.min(flat.length - 1, cur + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSel(Math.max(0, cur - 1));
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setSel(vertical(e.key === 'ArrowDown' ? 1 : -1));
    }
  }
  let idx = 0;
  return html`<div class="st-overlay" onPointerDown=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="st-cabinet" role="dialog" aria-label="App Cabinet" onKeyDown=${onKey}>
      <header class="st-cabinet-head">
        <h2>App Cabinet</h2>
        <input ref=${input} class="st-input" type="search" placeholder="Filter apps" aria-label="Filter apps" value=${q} onInput=${(e) => { setQ(e.target.value); setSel(0); }} />
      </header>
      <div class="st-cabinet-body" ref=${list}>
        ${groups.length
          ? groups.map((g) => html`<section key=${g.cat} class="st-cabinet-shelf" aria-label=${g.label}>
              <h3>${g.label}</h3>
              <div class="st-cabinet-row">${g.apps.map((a) => {
                const i = idx++;
                return html`<button key=${a.id} type="button" data-idx=${i} class=${`st-tile${i === cur ? ' is-selected' : ''}`} aria-selected=${i === cur ? 'true' : 'false'} onClick=${() => open(a)} onPointerMove=${() => i !== cur && setSel(i)}>
                  <${AppIcon} app=${a} size=${40} /><span class="st-tile-name">${a.name}</span><span class="st-tile-sub">${a.subtitle || ''}</span></button>`;
              })}</div></section>`)
          : html`<p class="st-empty">No app matches “${q.trim()}”.</p>`}
      </div>
      <footer class="st-overlay-foot">Arrow keys to choose, Enter to open, Escape to close.</footer>
    </div>
  </div>`;
}
