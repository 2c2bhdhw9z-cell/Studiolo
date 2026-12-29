// The shelf (pinned apps on the left rail) and the App Cabinet overlay.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { APPS, findApp } from '/os/apps.js';
import { settings } from '/os/sdk.js';
import { G } from '/os/shell/glyphs.js';
import { AppIcon } from '/os/shell/window.js';
import { focusWindow, openWindow, showMenu, showToast } from '/os/shell/store.js';

const DEFAULT_PINNED = ['cabinet', 'commonplace', 'docket', 'almanac', 'folio', 'abacus', 'letters', 'salon', 'console', 'settings'];

export function pinnedIds(setting) {
  if (Array.isArray(setting)) return setting.filter((id) => findApp(id));
  const ids = DEFAULT_PINNED.filter((id) => findApp(id));
  return ids.length ? ids : APPS.slice(0, 8).map((a) => a.id);
}

function activate(app, ws, focusedId) {
  if (!ws.length) return openWindow(app.id);
  const sorted = [...ws].sort((a, b) => b.z - a.z);
  const minimized = sorted.find((w) => w.min);
  if (minimized) return focusWindow(minimized.id);
  if (sorted[0].id === focusedId && sorted.length > 1) return focusWindow(sorted[sorted.length - 1].id);
  return focusWindow(sorted[0].id);
}

export function Shelf({ s, pinnedSetting, onCabinet }) {
  const pinned = pinnedIds(pinnedSetting);
  const here = s.wins.filter((w) => w.room === s.room);
  const extra = [...new Set(here.map((w) => w.appId))].filter((id) => !pinned.includes(id));

  function shelfMenu(e, app) {
    e.preventDefault();
    const isPinned = pinned.includes(app.id);
    const save = (list) => settings.set('pinned', list).catch((err) => showToast({ title: 'The shelf was not saved', body: err.message }));
    showMenu(e.clientX, e.clientY, [
      { label: 'Open a new window', disabled: !!app.single && s.wins.some((w) => w.appId === app.id), run: () => openWindow(app.id) },
      isPinned ? { label: 'Remove from shelf', run: () => save(pinned.filter((id) => id !== app.id)) } : { label: 'Keep on shelf', run: () => save([...pinned, app.id]) },
    ]);
  }

  const item = (id) => {
    const app = findApp(id);
    if (!app) return null;
    const ws = here.filter((w) => w.appId === id);
    const allMin = ws.length > 0 && ws.every((w) => w.min);
    const isFocused = ws.some((w) => w.id === s.focused && !w.min);
    const state = ws.length ? (allMin ? ', minimized' : `, ${ws.length} open`) : '';
    const cls = ['st-shelf-app', ws.length && 'is-open', allMin && 'is-min', isFocused && 'is-focused'].filter(Boolean).join(' ');
    return html`<li key=${id}><button type="button" class=${cls} aria-label=${`${app.name}${state}`} title=${`${app.name}: ${app.subtitle || ''}${state}`}
      onClick=${() => activate(app, ws, s.focused)} onContextMenu=${(e) => shelfMenu(e, app)}><${AppIcon} app=${app} size=${26} /></button></li>`;
  };

  return html`<nav class="st-shelf" aria-label="Shelf">
    <ul class="st-shelf-apps">
      ${pinned.map(item)}
      ${extra.length ? html`<li class="st-shelf-sep" role="separator"></li>` : null}
      ${extra.map(item)}
    </ul>
    <button type="button" class="st-shelf-cabinet" aria-label="App Cabinet" title="App Cabinet: every app" onClick=${onCabinet}>${G.cabinet()}</button>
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
