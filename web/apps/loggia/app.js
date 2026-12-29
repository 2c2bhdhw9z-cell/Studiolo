// Loggia: the photo gallery. The Library shows every picture in the person's files (Trash skipped),
// grouped by folder or by month; albums live in /api/data/loggia/albums ({ name, paths }) and follow
// files moved or renamed while Loggia is open (fs.changed); Favourites are the files' stars.
// A viewer (zoom, pan, info), a slideshow and a non-destructive editor (edit.js) sit over the grid.
import { html, useEffect, useState, useRef, useMemo } from '/os/lib.js';
import {
  Button, IconButton, SearchField, Segmented, MenuButton, Sidebar, SidebarHeading, SidebarItem,
  EmptyState, Spinner, confirm, prompt, toast, showContextMenu, formatBytes, formatDate, formatTime,
} from '/ui/index.js';
import { clientId } from '/os/api.js';
import { Editor } from './edit.js';

const EXTS = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'];
const EASEL = ['.jpg', '.jpeg', '.png', '.webp'];
const isPic = (name) => EXTS.some((x) => name.toLowerCase().endsWith(x));
const extOf = (p) => (p.match(/\.[^./]+$/) || [''])[0].toLowerCase();
const baseName = (p) => p.split('/').pop();
const parentOf = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const enc = encodeURIComponent;
const readUrl = (e) => `/api/fs/read?path=${enc(e.path)}&v=${e.mtime}`;
const thumbUrl = (e) => `/api/fs/thumb?path=${enc(e.path)}&size=256&v=${e.mtime}`;
const ROW = 180; // target row height of the justified grid
const ratios = new Map(); // `${path}|${mtime}` -> width / height, kept while the page lives
const SPEEDS = [{ value: 3, label: '3 s' }, { value: 5, label: '5 s' }, { value: 10, label: '10 s' }];
const handledMoves = new Set(); // one album fix per move even with several Loggia windows
const MONTH = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

async function walk(api) {
  const out = [];
  let level = ['/'];
  for (let depth = 0; level.length && depth < 40; depth++) {
    const lists = await Promise.all(level.map((p) => api.get(`/api/fs/list?path=${enc(p)}`).catch(() => null)));
    const next = [];
    for (const l of lists) {
      if (!l) continue;
      for (const e of l.entries || []) {
        if (e.type === 'dir') {
          if (e.name.startsWith('.') || (l.path === '/' && /^trash$/i.test(e.name))) continue;
          next.push(e.path);
        } else if (isPic(e.name)) out.push(e);
      }
    }
    level = next.slice(0, 400);
  }
  return out;
}

function download(e) {
  const a = document.createElement('a');
  a.href = `/api/fs/read?path=${enc(e.path)}&download=1`;
  a.download = e.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function Loggia({ win, os, args }) {
  const [pics, setPics] = useState(null); // null while the first walk runs
  const [loadError, setLoadError] = useState(null);
  const [albums, setAlbums] = useState([]);
  const [view, setView] = useState('library'); // library | favourites | <album id>
  const [group, setGroup] = useState(os.settings.get('app.loggia.group') || 'folder');
  const [sort, setSort] = useState(os.settings.get('app.loggia.sort') || 'newest');
  const [speed, setSpeed] = useState(Number(os.settings.get('app.loggia.speed')) || 5);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(() => new Set());
  const anchor = useRef(null);
  const [viewer, setViewer] = useState(null); // { list: [path], i }
  const [show, setShow] = useState(null); // slideshow { list: [path], i }
  const [editing, setEditing] = useState(null); // path
  const [, bump] = useState(0);
  const bumpRaf = useRef(0);
  const root = useRef();
  const upload = useRef();
  const loadSeq = useRef(0);
  const reloadTimer = useRef(0);
  const albumsRef = useRef(albums);
  albumsRef.current = albums;
  const pendingPath = useRef(args.path || null);

  async function loadPics() {
    const seq = ++loadSeq.current;
    try {
      const list = await walk(os.api);
      if (seq !== loadSeq.current) return;
      setPics(list);
      setLoadError(null);
    } catch (err) {
      if (seq === loadSeq.current) setLoadError(err.message);
    }
  }
  async function loadAlbums() {
    try {
      const { items } = await os.api.get('/api/data/loggia/albums');
      setAlbums(items.sort((a, b) => a.name.localeCompare(b.name)));
    } catch (err) {
      toast(`Could not load the albums: ${err.message}`, { kind: 'error' });
    }
  }
  useEffect(() => { loadPics(); loadAlbums(); }, []);
  useEffect(() => os.events.on('fs.changed', (e) => {
    if (e.op === 'move' && e.paths?.length === 2) followMove(e.paths[0], e.paths[1]);
    clearTimeout(reloadTimer.current);
    reloadTimer.current = setTimeout(loadPics, 250);
  }), []);
  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app === 'loggia' && e.collection === 'albums' && e.origin !== clientId) loadAlbums();
  }), []);
  useEffect(() => () => clearTimeout(reloadTimer.current), []);

  async function followMove(from, to) {
    const key = `${from}>${to}`;
    if (handledMoves.has(key)) return;
    handledMoves.add(key);
    setTimeout(() => handledMoves.delete(key), 5000);
    let list = albumsRef.current;
    try { list = (await os.api.get('/api/data/loggia/albums')).items; } catch { /* use what we have */ }
    for (const a of list) {
      let hit = false;
      const paths = (a.paths || []).map((p) => {
        if (p === from) { hit = true; return to; }
        if (p.startsWith(from + '/')) { hit = true; return to + p.slice(from.length); }
        return p;
      });
      if (hit) {
        try { await os.api.patch(`/api/data/loggia/albums/${a.id}`, { paths: [...new Set(paths)] }); } catch { /* next load shows it */ }
      }
    }
    loadAlbums();
  }

  const byPath = useMemo(() => new Map((pics || []).map((e) => [e.path, e])), [pics]);
  const album = albums.find((a) => a.id === view) || null;
  useEffect(() => { if (view !== 'library' && view !== 'favourites' && !album && albums.length >= 0 && pics) setView('library'); }, [albums]);

  // What the grid shows, in order, and its groups.
  const shown = useMemo(() => {
    let list = pics || [];
    if (view === 'favourites') list = list.filter((e) => e.starred);
    else if (album) list = (album.paths || []).map((p) => byPath.get(p)).filter(Boolean);
    const needle = q.trim().toLowerCase();
    if (needle) list = list.filter((e) => e.path.toLowerCase().includes(needle));
    const cmp = sort === 'name' ? (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }) || a.path.localeCompare(b.path)
      : (a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name);
    return [...list].sort(cmp);
  }, [pics, view, album, q, sort, byPath]);
  const groups = useMemo(() => {
    const m = new Map();
    for (const e of shown) {
      const key = group === 'folder' ? parentOf(e.path) : MONTH.format(new Date(e.mtime));
      if (!m.has(key)) m.set(key, { key, items: [], newest: 0 });
      const g = m.get(key);
      g.items.push(e);
      g.newest = Math.max(g.newest, e.mtime);
    }
    const out = [...m.values()];
    if (group === 'folder') out.sort((a, b) => a.key.localeCompare(b.key));
    else out.sort((a, b) => b.newest - a.newest);
    return out;
  }, [shown, group]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  // Selection follows the pictures that still exist.
  useEffect(() => {
    if (!pics) return;
    setSel((s) => {
      const next = new Set([...s].filter((p) => byPath.has(p)));
      return next.size === s.size ? s : next;
    });
  }, [byPath]);
  useEffect(() => { setSel(new Set()); }, [view]);

  // Title and args follow the picture on screen.
  const current = viewer ? byPath.get(viewer.list[viewer.i]) : null;
  const editEntry = editing ? byPath.get(editing) : null;
  const viewName = view === 'favourites' ? 'Favourites' : album ? album.name : 'Library';
  useEffect(() => {
    const p = editEntry ? `Editing ${editEntry.name}` : current ? current.name : viewName;
    win.setTitle(`Loggia — ${p}`);
  }, [current?.name, editEntry?.name, viewName]);
  const argPath = editEntry?.path || current?.path || null;
  useEffect(() => {
    if (!pics || pendingPath.current) return;
    if ((args.path || null) !== argPath) win.setArgs(argPath ? { path: argPath } : {});
  }, [argPath, pics]);

  // args.path opens that picture (from Cabinet, the command bar, or a reload).
  useEffect(() => { if (args.path && args.path !== argPath) pendingPath.current = args.path; }, [args.path]);
  useEffect(() => {
    const p = pendingPath.current;
    if (!p || !pics) return;
    if (byPath.has(p)) {
      pendingPath.current = null;
      setEditing(null);
      setShow(null);
      const i = flat.findIndex((e) => e.path === p);
      setViewer(i >= 0 ? { list: flat.map((e) => e.path), i } : { list: [p], i: 0 });
      return;
    }
    // A picture the walk does not reach (a hidden folder): show it alone.
    os.api.get(`/api/fs/stat?path=${enc(p)}`).then((e) => {
      if (pendingPath.current !== p) return;
      pendingPath.current = null;
      if (e.type === 'file' && isPic(e.name)) {
        setPics((list) => (list && !list.some((x) => x.path === e.path) ? [...list, e] : list));
        setViewer({ list: [e.path], i: 0 });
      }
    }).catch(() => {
      if (pendingPath.current !== p) return;
      pendingPath.current = null;
      toast(`“${baseName(p)}” is no longer there.`, { kind: 'warning' });
    });
  }, [args.path, pics, byPath, flat]);

  // When the picture in the viewer disappears (trashed elsewhere), step to a neighbour or close.
  useEffect(() => {
    if (!viewer || !pics) return;
    const list = viewer.list.filter((p) => byPath.has(p));
    if (list.length === viewer.list.length) return;
    if (!list.length) { setViewer(null); return; }
    const cur = viewer.list[viewer.i];
    let i = list.indexOf(cur);
    if (i < 0) i = Math.min(viewer.i, list.length - 1);
    setViewer({ list, i });
  }, [byPath]);
  useEffect(() => { if (editing && pics && !byPath.has(editing)) setEditing(null); }, [byPath]);

  function setAspect(e, img) {
    const k = `${e.path}|${e.mtime}`;
    if (ratios.has(k) || !img.naturalWidth || !img.naturalHeight) return;
    ratios.set(k, Math.min(4, Math.max(0.25, img.naturalWidth / img.naturalHeight)));
    if (!bumpRaf.current) bumpRaf.current = requestAnimationFrame(() => { bumpRaf.current = 0; bump((n) => n + 1); });
  }

  function openViewer(e) {
    const i = flat.findIndex((x) => x.path === e.path);
    setViewer({ list: flat.map((x) => x.path), i: Math.max(0, i) });
  }
  function closeViewer() {
    const p = viewer && viewer.list[viewer.i];
    setViewer(null);
    requestAnimationFrame(() => {
      const t = p && root.current?.querySelector(`.lg-tile[data-path="${CSS.escape(p)}"]`);
      if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); } else root.current?.focus();
    });
  }
  // After the slideshow or the editor: focus the viewer if it is open, else the grid.
  function focusBack() {
    requestAnimationFrame(() => {
      const v = root.current?.querySelector('.lg-viewer');
      (v || root.current)?.focus();
    });
  }
  function startShow(paths, i = 0) {
    if (!paths.length) { toast('There are no pictures to show.'); return; }
    setShow({ list: paths, i });
  }

  function tileClick(ev, e) {
    if (ev.shiftKey && anchor.current) {
      const a = flat.findIndex((x) => x.path === anchor.current), b = flat.findIndex((x) => x.path === e.path);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        setSel((s) => new Set([...s, ...flat.slice(lo, hi + 1).map((x) => x.path)]));
        return;
      }
    }
    if (ev.ctrlKey || ev.metaKey || sel.size) { toggle(e.path); return; }
    openViewer(e);
  }
  function toggle(p) {
    anchor.current = p;
    setSel((s) => {
      const n = new Set(s);
      if (n.has(p)) n.delete(p); else n.add(p);
      return n;
    });
  }

  // Actions on pictures.
  async function star(entries, on) {
    const list = entries.filter((e) => !!e.starred !== on);
    setPics((ps) => ps && ps.map((x) => (list.some((e) => e.path === x.path) ? { ...x, starred: on } : x)));
    try {
      for (const e of list) await os.api.post('/api/fs/meta', { path: e.path, starred: on });
    } catch (err) {
      toast(`Could not change the favourite: ${err.message}`, { kind: 'error' });
      loadPics();
    }
  }
  async function trash(entries) {
    const done = [];
    try {
      for (const e of entries) done.push(await os.api.post('/api/fs/trash', { path: e.path }));
    } catch (err) {
      toast(`Could not move to the Trash: ${err.message}`, { kind: 'error' });
    }
    if (!done.length) return;
    setPics((ps) => ps && ps.filter((x) => !entries.some((e) => e.path === x.path)));
    const what = done.length === 1 ? `“${entries[0].name}”` : `${done.length} pictures`;
    toast(`Moved ${what} to the Trash.`, {
      action: {
        label: 'Undo',
        onClick: async () => {
          try {
            for (const t of done) await os.api.post('/api/fs/restore', { id: t.id });
            toast(done.length === 1 ? `Put back “${entries[0].name}”.` : `Put back ${done.length} pictures.`, { kind: 'success' });
          } catch (err) {
            toast(`Could not put it back: ${err.message}`, { kind: 'error' });
          }
          loadPics();
        },
      },
    });
  }
  async function newAlbum(paths = []) {
    const name = await prompt({ title: 'New album', label: 'Name', value: 'New album', validate: (s) => (s.trim() ? null : 'An album needs a name.') });
    if (name == null) return null;
    try {
      const a = await os.api.post('/api/data/loggia/albums', { name: name.trim(), paths });
      setAlbums((l) => [...l, a].sort((x, y) => x.name.localeCompare(y.name)));
      if (paths.length) toast(`Added ${paths.length === 1 ? '1 picture' : `${paths.length} pictures`} to “${a.name}”.`, { kind: 'success', action: { label: 'Open album', onClick: () => setView(a.id) } });
      return a;
    } catch (err) {
      toast(`Could not make the album: ${err.message}`, { kind: 'error' });
      return null;
    }
  }
  async function addTo(a, paths) {
    const before = a.paths || [];
    const merged = [...new Set([...before, ...paths])];
    const added = merged.length - before.length;
    try {
      const saved = await os.api.patch(`/api/data/loggia/albums/${a.id}`, { paths: merged });
      setAlbums((l) => l.map((x) => (x.id === a.id ? saved : x)));
      toast(added ? `Added ${added === 1 ? '1 picture' : `${added} pictures`} to “${a.name}”.` : `Already in “${a.name}”.`, { kind: added ? 'success' : 'info', action: { label: 'Open album', onClick: () => setView(a.id) } });
      setSel(new Set());
    } catch (err) {
      toast(`Could not add to the album: ${err.message}`, { kind: 'error' });
    }
  }
  async function removeFrom(a, paths) {
    const drop = new Set(paths);
    try {
      const saved = await os.api.patch(`/api/data/loggia/albums/${a.id}`, { paths: (a.paths || []).filter((p) => !drop.has(p)) });
      setAlbums((l) => l.map((x) => (x.id === a.id ? saved : x)));
      setSel(new Set());
      toast(`Removed ${paths.length === 1 ? '1 picture' : `${paths.length} pictures`} from “${a.name}”.`, {
        action: { label: 'Undo', onClick: () => addTo(saved, paths) },
      });
    } catch (err) {
      toast(`Could not change the album: ${err.message}`, { kind: 'error' });
    }
  }
  async function renameAlbum(a) {
    const name = await prompt({ title: 'Rename album', label: 'Name', value: a.name, validate: (s) => (s.trim() ? null : 'An album needs a name.') });
    if (name == null || name.trim() === a.name) return;
    try {
      const saved = await os.api.patch(`/api/data/loggia/albums/${a.id}`, { name: name.trim() });
      setAlbums((l) => l.map((x) => (x.id === a.id ? saved : x)).sort((x, y) => x.name.localeCompare(y.name)));
    } catch (err) {
      toast(`Could not rename the album: ${err.message}`, { kind: 'error' });
    }
  }
  async function deleteAlbum(a) {
    if (!(await confirm({ title: `Delete the album “${a.name}”?`, message: 'The pictures stay in your files; only the album goes.', confirmLabel: 'Delete album', danger: true }))) return;
    try {
      await os.api.del(`/api/data/loggia/albums/${a.id}`);
      setAlbums((l) => l.filter((x) => x.id !== a.id));
      if (view === a.id) setView('library');
      toast(`Deleted the album “${a.name}”.`);
    } catch (err) {
      toast(`Could not delete the album: ${err.message}`, { kind: 'error' });
    }
  }
  async function uploadFiles(files) {
    const list = [...files].filter((f) => isPic(f.name));
    if (!list.length) { toast('Choose JPG, PNG, WebP, GIF or SVG pictures.', { kind: 'warning' }); return; }
    try { await os.api.post('/api/fs/mkdir', { path: '/Pictures', parents: true }); } catch { /* it exists */ }
    let ok = 0;
    for (const f of list) {
      const stem = f.name.replace(/\.[^.]+$/, ''), ext = extOf(f.name);
      try {
        let name = null;
        for (let n = 1; n < 100 && !name; n++) {
          const cand = n === 1 ? f.name : `${stem} ${n}${ext}`;
          try { await os.api.get(`/api/fs/stat?path=${enc('/Pictures/' + cand)}`); } catch (err) {
            if (err.status === 404) name = cand; else throw err;
          }
        }
        if (!name) throw new Error('too many pictures with that name');
        await os.api.put(`/api/fs/write?path=${enc('/Pictures/' + name)}`, f);
        ok++;
      } catch (err) {
        toast(`Could not upload “${f.name}”: ${err.message}`, { kind: 'error' });
      }
    }
    if (ok) toast(`Uploaded ${ok === 1 ? '1 picture' : `${ok} pictures`} to Pictures.`, { kind: 'success' });
    loadPics();
  }

  function albumItems(paths) {
    return [
      ...albums.map((a) => ({ label: a.name, onClick: () => addTo(a, paths) })),
      albums.length ? '-' : null,
      { label: 'New album…', icon: 'plus', onClick: () => newAlbum(paths) },
    ];
  }
  function menuFor(e) {
    const paths = sel.has(e.path) && sel.size > 1 ? [...sel] : [e.path];
    const entries = paths.map((p) => byPath.get(p)).filter(Boolean);
    const many = entries.length > 1;
    return [
      !many && { label: 'Open', shortcut: 'Enter', onClick: () => openViewer(e) },
      !many && { label: 'Edit', icon: 'sliders', onClick: () => setEditing(e.path) },
      { label: sel.has(e.path) ? 'Deselect' : 'Select', onClick: () => toggle(e.path) },
      { label: 'Add to album', items: albumItems(paths) },
      album && { label: 'Remove from album', onClick: () => removeFrom(album, paths) },
      { label: entries.every((x) => x.starred) ? 'Remove from Favourites' : 'Add to Favourites', icon: 'star', onClick: () => star(entries, !entries.every((x) => x.starred)) },
      '-',
      !many && { label: 'Open in Easel', icon: 'brush', disabled: !EASEL.includes(extOf(e.path)), onClick: () => os.openFile(e.path, { app: 'easel' }) },
      !many && { label: 'Show in Cabinet', icon: 'cabinet', onClick: () => os.openApp('cabinet', { path: e.path }) },
      !many && { label: 'Download', icon: 'download', onClick: () => download(e) },
      '-',
      { label: 'Move to Trash', icon: 'trash', danger: true, onClick: () => trash(entries) },
    ];
  }

  function keys(ev) {
    if (viewer || show || editing) return;
    if (ev.target.closest('input, textarea, select, [role=menu], [role=dialog]')) return;
    const mod = ev.ctrlKey || ev.metaKey;
    if (mod && ev.key.toLowerCase() === 'a') { ev.preventDefault(); setSel(new Set(flat.map((e) => e.path))); }
    else if (ev.key === 'Escape' && sel.size) { ev.preventDefault(); ev.stopPropagation(); setSel(new Set()); }
    else if (ev.key === 'Delete' && sel.size) { ev.preventDefault(); trash([...sel].map((p) => byPath.get(p)).filter(Boolean)); }
    else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(ev.key) && ev.target.classList?.contains('lg-tile')) {
      ev.preventDefault();
      const tiles = [...root.current.querySelectorAll('.lg-grid .lg-tile')];
      const i = tiles.indexOf(ev.target);
      let j = i;
      if (ev.key === 'ArrowLeft') j = i - 1;
      else if (ev.key === 'ArrowRight') j = i + 1;
      else {
        const r = ev.target.getBoundingClientRect(), cx = r.left + r.width / 2;
        const down = ev.key === 'ArrowDown';
        let best = -1, bestD = Infinity;
        tiles.forEach((t, k) => {
          const tr = t.getBoundingClientRect();
          if (down ? tr.top <= r.top + 4 : tr.top >= r.top - 4) return;
          const dy = Math.abs(tr.top - r.top), dx = Math.abs(tr.left + tr.width / 2 - cx);
          const d = dy * 4 + dx;
          if (d < bestD) { bestD = d; best = k; }
        });
        if (best >= 0) j = best;
      }
      tiles[Math.max(0, Math.min(tiles.length - 1, j))]?.focus();
    }
  }

  const selEntries = [...sel].map((p) => byPath.get(p)).filter(Boolean);
  const favCount = (pics || []).filter((e) => e.starred).length;
  const empty = pics && !shown.length;
  const overlay = !!((viewer && current) || show || editEntry);

  return html`<div class="lg-app" ref=${root} tabindex="-1" onKeyDown=${keys}>
    <div class="lg-sidewrap" inert=${overlay}><${Sidebar} label="Loggia" class="lg-side">
      <${SidebarItem} icon="image" label="Library" count=${pics ? pics.length : undefined} active=${view === 'library'} onClick=${() => setView('library')} />
      <${SidebarItem} icon="star" label="Favourites" count=${favCount || undefined} active=${view === 'favourites'} onClick=${() => setView('favourites')} />
      <div class="lg-side-head">
        <${SidebarHeading}>Albums<//>
        <${IconButton} icon="plus" size="s" label="New album" onClick=${() => newAlbum().then((a) => a && setView(a.id))} />
      </div>
      ${albums.map((a) => html`<${SidebarItem} key=${a.id} icon="bookmark" label=${a.name}
        count=${(a.paths || []).filter((p) => byPath.has(p)).length || undefined} active=${view === a.id}
        onClick=${() => setView(a.id)}
        onContextMenu=${(ev) => showContextMenu(ev, [
          { label: 'Slideshow', icon: 'play', onClick: () => startShow((a.paths || []).filter((p) => byPath.has(p))) },
          { label: 'Rename…', icon: 'pencil', onClick: () => renameAlbum(a) },
          '-',
          { label: 'Delete album', icon: 'trash', danger: true, onClick: () => deleteAlbum(a) },
        ])} />`)}
      ${!albums.length && html`<p class="lg-side-hint">Select pictures, then Add to album.</p>`}
    <//></div>
    <section class="lg-main" inert=${overlay}>
      <div class="lg-toolbar" role="toolbar" aria-label="Library">
        ${sel.size ? html`
          <span class="lg-count">${sel.size} selected</span>
          <${MenuButton} label="Add to album" size="s" items=${() => albumItems([...sel])} />
          ${album && html`<${Button} size="s" onClick=${() => removeFrom(album, [...sel])}>Remove from album<//>`}
          <${Button} size="s" icon="star" onClick=${() => star(selEntries, !selEntries.every((e) => e.starred))}>${selEntries.every((e) => e.starred) ? 'Unfavourite' : 'Favourite'}<//>
          <${Button} size="s" icon="play" onClick=${() => startShow(flat.filter((e) => sel.has(e.path)).map((e) => e.path))}>Slideshow<//>
          <${Button} size="s" variant="danger" icon="trash" onClick=${() => trash(selEntries)}>Move to Trash<//>
          <span class="lg-spacer"></span>
          <${Button} size="s" variant="quiet" onClick=${() => setSel(new Set())}>Clear selection<//>
        ` : html`
          <h2 class="lg-heading">${viewName}</h2>
          ${album && html`<${MenuButton} label="Album" size="s" variant="quiet" items=${[
            { label: 'Rename…', icon: 'pencil', onClick: () => renameAlbum(album) },
            { label: 'Delete album', icon: 'trash', danger: true, onClick: () => deleteAlbum(album) },
          ]} />`}
          <span class="lg-spacer"></span>
          <${Segmented} size="s" label="Group by" value=${group} options=${[{ value: 'folder', label: 'Folders' }, { value: 'date', label: 'Dates' }]}
            onChange=${(v) => { setGroup(v); os.settings.set('app.loggia.group', v).catch(() => {}); }} />
          <${MenuButton} size="s" variant="quiet" icon="sort" label=${sort === 'name' ? 'By name' : 'Newest first'} items=${[
            { label: 'Newest first', checked: sort === 'newest', onClick: () => { setSort('newest'); os.settings.set('app.loggia.sort', 'newest').catch(() => {}); } },
            { label: 'By name', checked: sort === 'name', onClick: () => { setSort('name'); os.settings.set('app.loggia.sort', 'name').catch(() => {}); } },
          ]} />
          <${SearchField} value=${q} onChange=${setQ} placeholder="Filter pictures" label="Filter pictures" class="lg-filter" />
          <${Button} size="s" icon="play" disabled=${!flat.length} onClick=${() => startShow(flat.map((e) => e.path))}>Slideshow<//>
          <${IconButton} icon="upload" label="Upload pictures to Pictures" onClick=${() => upload.current?.click()} />
        `}
        <input type="file" ref=${upload} accept=${EXTS.join(',')} multiple hidden onChange=${(ev) => { uploadFiles(ev.target.files); ev.target.value = ''; }} />
      </div>
      <div class="lg-scroll">
        ${!pics && !loadError && html`<div class="lg-center"><${Spinner} /> <span class="lg-muted">Looking for pictures…</span></div>`}
        ${loadError && html`<div class="lg-center lg-error">Could not read your files: ${loadError} <${Button} size="s" onClick=${loadPics}>Try again<//></div>`}
        ${empty && (q.trim() ? html`<${EmptyState} icon="search" title=${`No pictures match “${q.trim()}”.`} text="The filter looks at names and folders." action=${{ label: 'Clear the filter', onClick: () => setQ('') }} />`
          : view === 'favourites' ? html`<${EmptyState} icon="star" title="No favourites yet." text="Open a picture and press the star (or F) to keep it here." />`
          : album ? html`<${EmptyState} icon="bookmark" title="This album is empty." text="In the Library, select pictures and choose Add to album." action=${{ label: 'Go to the Library', onClick: () => setView('library') }} />`
          : html`<${EmptyState} icon="image" title="No pictures yet." text="Pictures anywhere in your files appear here (JPG, PNG, WebP, GIF, SVG)." action=${{ label: 'Upload pictures', onClick: () => upload.current?.click() }} />`)}
        ${groups.map((g) => html`<section class="lg-group" key=${g.key}>
          <header class="lg-group-head">
            <h3 class="lg-group-title">${group === 'folder' ? (g.key === '/' ? 'Home' : g.key.slice(1)) : g.key}</h3>
            <span class="lg-muted">${g.items.length === 1 ? '1 picture' : `${g.items.length} pictures`}</span>
            <${Button} size="s" variant="quiet" icon="play" onClick=${() => startShow(g.items.map((e) => e.path))} aria-label=${`Slideshow of ${g.key}`}>Slideshow<//>
          </header>
          <div class="lg-grid">
            ${g.items.map((e) => {
              const ar = ratios.get(`${e.path}|${e.mtime}`) || 1.333;
              const on = sel.has(e.path);
              return html`<div key=${e.path} class=${'lg-cell' + (on ? ' is-selected' : '')} style=${`flex:${ar} 1 ${Math.round(ar * ROW)}px;`}>
                <button type="button" class="lg-tile" data-path=${e.path} title=${`${e.name} — ${formatBytes(e.size)}`}
                  aria-label=${`${e.name}, ${formatBytes(e.size)}${e.starred ? ', favourite' : ''}${on ? ', selected' : ''}`}
                  aria-pressed=${sel.size ? String(on) : undefined}
                  style=${`aspect-ratio:${ar}`}
                  onClick=${(ev) => tileClick(ev, e)} onContextMenu=${(ev) => showContextMenu(ev, menuFor(e))}>
                  <img src=${thumbUrl(e)} alt="" loading="lazy" decoding="async" draggable="false" onLoad=${(ev) => setAspect(e, ev.currentTarget)} />
                  <span class="lg-cap"><span class="lg-cap-name">${e.name}</span><span class="lg-cap-size">${formatBytes(e.size)}</span></span>
                  ${e.starred && html`<span class="lg-star" aria-hidden="true">★</span>`}
                </button>
                <button type="button" class=${'lg-check' + (on ? ' is-on' : '')} aria-label=${`${on ? 'Deselect' : 'Select'} ${e.name}`} aria-pressed=${String(on)}
                  onClick=${(ev) => { ev.stopPropagation(); if (ev.shiftKey) tileClick(ev, e); else toggle(e.path); }}>✓</button>
              </div>`;
            })}
            <div class="lg-fill" aria-hidden="true"></div>
          </div>
        </section>`)}
      </div>
    </section>
    ${viewer && current && html`<${Viewer} key="viewer" os=${os} entries=${viewer.list.map((p) => byPath.get(p)).filter(Boolean)} index=${viewer.i}
      setIndex=${(i) => setViewer((v) => v && { ...v, i })} onClose=${closeViewer}
      onEdit=${(e) => setEditing(e.path)} onStar=${(e) => star([e], !e.starred)} onTrash=${(e) => trash([e])}
      onShow=${() => startShow(viewer.list.filter((p) => byPath.has(p)), viewer.i)} albumItems=${albumItems} hidden=${!!(show || editEntry)} />`}
    ${show && html`<${Slideshow} entries=${show.list.map((p) => byPath.get(p)).filter(Boolean)} start=${show.i} speed=${speed}
      setSpeed=${(v) => { setSpeed(v); os.settings.set('app.loggia.speed', v).catch(() => {}); }}
      onClose=${(i) => { setShow(null); if (viewer) setViewer((v) => v && { ...v, i: Math.max(0, v.list.indexOf(show.list[i])) }); focusBack(); }} />`}
    ${editEntry && html`<${Editor} key=${editEntry.path} entry=${editEntry} os=${os} win=${win} onClose=${(saved) => {
      setEditing(null);
      if (saved) { pendingPath.current = saved.path; loadPics(); }
      focusBack();
    }} />`}
  </div>`;
}

// The viewer: one picture over the grid. Wheel, + and -, double-click zoom; drag pans; 0 fits.
function Viewer({ os, entries, index, setIndex, onClose, onEdit, onStar, onTrash, onShow, albumItems, hidden }) {
  const e = entries[Math.min(index, entries.length - 1)];
  const stage = useRef();
  const rootRef = useRef();
  const [natOf, setNatOf] = useState(null); // { key, w, h } of the loaded picture
  const key = e.path + '|' + e.mtime;
  const nat = natOf && natOf.key === key ? natOf : null;
  const [box, setBox] = useState({ w: 800, h: 600 });
  const [zoom, setZoom] = useState(null); // null = fit
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [info, setInfo] = useState(false);
  const drag = useRef(null);

  useEffect(() => { setZoom(null); setPan({ x: 0, y: 0 }); }, [key]);
  useEffect(() => { if (!hidden) rootRef.current?.focus(); }, [hidden]);
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [info]);
  // Preload the neighbours so next/previous are instant.
  useEffect(() => {
    for (const d of [1, -1]) {
      const n = entries[index + d];
      if (n) { const im = new Image(); im.src = readUrl(n); }
    }
  }, [index, entries.length]);

  const svg = extOf(e.path) === '.svg';
  const nw = nat?.w || 1, nh = nat?.h || 1;
  const fit = nat ? Math.min((box.w - 32) / nw, (box.h - 32) / nh, svg ? 8 : 1) : 1;
  const scale = zoom ?? fit;
  const clampZoom = (z) => Math.min(Math.max(z, Math.min(fit, 0.05)), 16);

  function zoomAt(factor, cx = 0, cy = 0) {
    const ns = clampZoom(scale * factor);
    const k = ns / scale;
    setPan((p) => ({ x: cx - (cx - p.x) * k, y: cy - (cy - p.y) * k }));
    setZoom(ns);
  }
  function fitNow() { setZoom(null); setPan({ x: 0, y: 0 }); }
  function centreOf(ev) {
    const r = stage.current.getBoundingClientRect();
    return [ev.clientX - r.left - r.width / 2, ev.clientY - r.top - r.height / 2];
  }
  function wheel(ev) {
    ev.preventDefault();
    const [cx, cy] = centreOf(ev);
    zoomAt(Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0018)), cx, cy);
  }
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  function dbl(ev) {
    const [cx, cy] = centreOf(ev);
    if (zoom == null || Math.abs(zoom - fit) < 0.001) zoomAt(Math.max(2 * fit, 1) / scale, cx, cy);
    else fitNow();
  }
  function down(ev) {
    if (ev.button !== 0) return;
    ev.preventDefault();
    stage.current.setPointerCapture?.(ev.pointerId);
    drag.current = { x: ev.clientX, y: ev.clientY, px: pan.x, py: pan.y };
  }
  function move(ev) {
    const d = drag.current;
    if (!d) return;
    setPan({ x: d.px + ev.clientX - d.x, y: d.py + ev.clientY - d.y });
    if (zoom == null) setZoom(fit);
  }
  function up() { drag.current = null; }

  const go = (d) => { const i = index + d; if (i >= 0 && i < entries.length) setIndex(i); };
  function keys(ev) {
    if (hidden || ev.target.closest('input, textarea, select')) return;
    const k = ev.key;
    const handled = () => { ev.preventDefault(); ev.stopPropagation(); };
    if (k === 'Escape') { handled(); onClose(); }
    else if (k === 'ArrowRight' || k === 'PageDown') { handled(); go(1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { handled(); go(-1); }
    else if (k === 'Home') { handled(); setIndex(0); }
    else if (k === 'End') { handled(); setIndex(entries.length - 1); }
    else if (k === '+' || k === '=') { handled(); zoomAt(1.25); }
    else if (k === '-' || k === '_') { handled(); zoomAt(0.8); }
    else if (k === '0') { handled(); fitNow(); }
    else if (k === '1') { handled(); zoomAt(1 / scale); }
    else if (k === 'i') { handled(); setInfo((v) => !v); }
    else if (k === 'f') { handled(); onStar(e); }
    else if (k === 'e') { handled(); onEdit(e); }
    else if (k === 'Delete') { handled(); onTrash(e); }
  }

  const folder = parentOf(e.path);
  return html`<div class=${'lg-viewer' + (hidden ? ' is-hidden' : '')} ref=${rootRef} tabindex="-1" onKeyDown=${keys} role="dialog" aria-label=${`Picture ${e.name}`}>
    <div class="lg-v-bar">
      <${IconButton} icon="arrow-left" label="Back to the pictures (Escape)" onClick=${onClose} />
      <div class="lg-v-title"><span class="lg-v-name">${e.name}</span><span class="lg-muted">${index + 1} of ${entries.length}</span></div>
      <span class="lg-spacer"></span>
      <${IconButton} icon="zoom-out" label="Zoom out (−)" onClick=${() => zoomAt(0.8)} />
      <button type="button" class="lg-zoom" onClick=${fitNow} title="Fit (0)" aria-label=${`Zoom ${Math.round(scale * 100)} percent; fit to the window`}>${Math.round(scale * 100)}%</button>
      <${IconButton} icon="zoom-in" label="Zoom in (+)" onClick=${() => zoomAt(1.25)} />
      <span class="lg-sep"></span>
      <${IconButton} icon="star" label=${e.starred ? 'Remove from Favourites (F)' : 'Add to Favourites (F)'} pressed=${!!e.starred} class=${e.starred ? 'lg-starred' : ''} onClick=${() => onStar(e)} />
      <${IconButton} icon="sliders" label="Edit (E)" onClick=${() => onEdit(e)} />
      <${IconButton} icon="play" label="Slideshow" onClick=${onShow} />
      <${IconButton} icon="info" label="Info (I)" pressed=${info} onClick=${() => setInfo(!info)} />
      <${MenuButton} size="s" variant="quiet" icon="more" label="More" align="end" items=${() => [
        { label: 'Add to album', items: albumItems([e.path]) },
        { label: 'Open in Easel', icon: 'brush', disabled: !EASEL.includes(extOf(e.path)), onClick: () => os.openFile(e.path, { app: 'easel' }) },
        { label: 'Show in Cabinet', icon: 'cabinet', onClick: () => os.openApp('cabinet', { path: e.path }) },
        { label: 'Download', icon: 'download', onClick: () => download(e) },
        '-',
        { label: 'Move to Trash', icon: 'trash', danger: true, shortcut: 'Delete', onClick: () => onTrash(e) },
      ]} />
    </div>
    <div class="lg-v-body">
      <div class=${'lg-v-stage' + (drag.current ? ' is-panning' : '')} ref=${stage} onDblClick=${dbl} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
        <img key=${e.path + e.mtime} class="lg-v-img" src=${readUrl(e)} alt=${e.name} draggable="false"
          onLoad=${(ev) => { const im = ev.currentTarget; setNatOf({ key, w: im.naturalWidth || 1200, h: im.naturalHeight || 1200 }); }}
          style=${`width:${nw}px;height:${nh}px;transform:translate(-50%,-50%) translate(${pan.x}px,${pan.y}px) scale(${scale});visibility:${nat ? 'visible' : 'hidden'}`} />
        ${index > 0 && html`<button type="button" class="lg-nav lg-nav--prev" aria-label="Previous picture (Left arrow)" onPointerDown=${(ev) => ev.stopPropagation()} onClick=${() => go(-1)}>‹</button>`}
        ${index < entries.length - 1 && html`<button type="button" class="lg-nav lg-nav--next" aria-label="Next picture (Right arrow)" onPointerDown=${(ev) => ev.stopPropagation()} onClick=${() => go(1)}>›</button>`}
      </div>
      ${info && html`<aside class="lg-info" aria-label="Info">
        <h3 class="lg-info-title">Info</h3>
        <dl>
          <dt>Name</dt><dd>${e.name}</dd>
          <dt>Folder</dt><dd><button type="button" class="lg-link" onClick=${() => os.openApp('cabinet', { path: e.path })}>${folder === '/' ? 'Home' : folder}</button></dd>
          <dt>Dimensions</dt><dd>${nat ? `${nat.w} × ${nat.h} px` : '…'}</dd>
          <dt>File size</dt><dd>${formatBytes(e.size)}</dd>
          <dt>Modified</dt><dd>${formatDate(e.mtime, { style: 'medium' })}, ${formatTime(e.mtime, { hour24: os.settings.get('clock24') !== false })}</dd>
          <dt>Type</dt><dd>${(e.mime || extOf(e.path).slice(1).toUpperCase())}</dd>
        </dl>
      </aside>`}
    </div>
  </div>`;
}

// The slideshow: fills the window, crossfades, speed choices, Space pauses, Escape ends.
function Slideshow({ entries, start, speed, setSpeed, onClose }) {
  const [i, setI] = useState(Math.min(start, Math.max(0, entries.length - 1)));
  const [paused, setPaused] = useState(false);
  const [idle, setIdle] = useState(false);
  const rootRef = useRef();
  const idleTimer = useRef(0);
  const n = entries.length;
  useEffect(() => { rootRef.current?.focus(); }, []);
  useEffect(() => {
    if (paused || n < 2) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), speed * 1000);
    return () => clearTimeout(t);
  }, [i, paused, speed, n]);
  useEffect(() => {
    const nx = entries[(i + 1) % n];
    if (nx) { const im = new Image(); im.src = readUrl(nx); }
  }, [i, n]);
  useEffect(() => { if (!n) onClose(0); }, [n]);
  function wake() {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), 2500);
  }
  useEffect(() => { wake(); return () => clearTimeout(idleTimer.current); }, []);
  function keys(ev) {
    const k = ev.key;
    const handled = () => { ev.preventDefault(); ev.stopPropagation(); wake(); };
    if (k === 'Escape') { handled(); onClose(i); }
    else if (k === ' ' || k === 'k') { if (ev.target.closest('button')) return; handled(); setPaused((p) => !p); }
    else if (k === 'ArrowRight') { handled(); setI((x) => (x + 1) % n); }
    else if (k === 'ArrowLeft') { handled(); setI((x) => (x - 1 + n) % n); }
  }
  const e = entries[i];
  if (!e) return null;
  return html`<div class=${'lg-show' + (idle && !paused ? ' is-idle' : '')} ref=${rootRef} tabindex="-1" onKeyDown=${keys} onPointerMove=${wake} role="dialog" aria-label="Slideshow">
    <img key=${e.path + e.mtime} class="lg-show-img" src=${readUrl(e)} alt=${e.name} draggable="false" />
    <div class="lg-show-bar" onPointerDown=${wake}>
      <span class="lg-show-name">${e.name} <span class="lg-show-pos">${i + 1} / ${n}</span></span>
      <${IconButton} icon="skip-prev" label="Previous (Left arrow)" onClick=${() => setI((x) => (x - 1 + n) % n)} />
      <${IconButton} icon=${paused ? 'play' : 'pause'} label=${paused ? 'Play (Space)' : 'Pause (Space)'} onClick=${() => setPaused(!paused)} />
      <${IconButton} icon="skip-next" label="Next (Right arrow)" onClick=${() => setI((x) => (x + 1) % n)} />
      <${Segmented} size="s" label="Speed" value=${speed} options=${SPEEDS} onChange=${setSpeed} />
      <${Button} size="s" onClick=${() => onClose(i)}>End slideshow<//>
    </div>
    ${paused && html`<div class="lg-show-paused" aria-live="polite">Paused</div>`}
  </div>`;
}
