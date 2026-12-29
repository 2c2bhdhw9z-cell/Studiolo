// Cabinet: the Studiolo file manager. Folders, places, starred, recent, trash, search,
// keyboard selection, inline rename, copy/cut/paste across windows, drag and drop, uploads, previews.
import { html, useState, useEffect, useRef, useMemo, useLayoutEffect } from '/os/lib.js';
import { api } from '/os/api.js';
import { APPS } from '/os/apps.js';
import {
  Button, Glyph, SearchField, MenuButton, Segmented, Sidebar, SidebarHeading, SidebarItem, showContextMenu,
  confirm, prompt, toast, Dialog, ProgressBar, EmptyState, Spinner, formatBytes, formatDate, formatTime, formatRelative, cx,
} from '/ui/index.js';
import {
  enc, parentOf, join, baseName, splitName, isInside, PLACES, TAGS, pigmentOfTag, kindOf, kindIcon, kindLabel, previewKind,
  freeName, uploadFile, downloadEntry, sortEntries,
} from './util.js';
import { Preview, PreviewPane } from './preview.js';

// One clipboard for every Cabinet window in this tab, so Ctrl+C in one window and Ctrl+V in another works.
const clip = { mode: null, paths: [], subs: new Set() };
function setClip(mode, paths) {
  clip.mode = paths.length ? mode : null;
  clip.paths = paths;
  for (const fn of [...clip.subs]) fn();
}

// trash id -> the Undo toast that can still bring it back; dismissed once the item is restored or gone.
const undoToasts = new Map();
function dropUndo(ids) {
  for (const id of ids) {
    undoToasts.get(id)?.dismiss();
    undoToasts.delete(id);
  }
}

const DRAG_TYPE = 'application/x-studiolo-paths';
const SORT_KEYS = [
  { key: 'name', label: 'Name' },
  { key: 'mtime', label: 'Date modified' },
  { key: 'size', label: 'Size' },
  { key: 'kind', label: 'Kind' },
];
const VIEW_LABEL = { starred: 'Starred', recent: 'Recent', trash: 'Trash' };

const iconState = new Map(); // kind -> 'ok' | 'missing' | Promise
function useKindIcon(kind) {
  const [, force] = useState(0);
  const st = iconState.get(kind);
  useEffect(() => {
    if (st === 'ok' || st === 'missing') return undefined;
    let alive = true;
    let p = iconState.get(kind);
    if (p === 'ok' || p === 'missing') {
      force((n) => n + 1);
      return undefined;
    }
    if (!p) {
      p = new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve('ok');
        img.onerror = () => resolve('missing');
        img.src = `/theme/icons/files/${kind}.svg`;
      }).then((r) => iconState.set(kind, r));
      iconState.set(kind, p);
    }
    p.then(() => alive && force((n) => n + 1));
    return () => {
      alive = false;
    };
  }, [kind, st]);
  return iconState.get(kind) === 'ok';
}

function KindIcon({ entry, big }) {
  const kind = kindIcon(kindOf(entry));
  const ok = useKindIcon(kind);
  if (ok) return html`<img class="cab-kind" src=${`/theme/icons/files/${kind}.svg`} alt="" draggable="false" />`;
  const ext = entry.type === 'dir' ? '' : (splitName(entry.name)[1] || '').slice(1, 5);
  return html`<span class=${cx('cab-glyph', entry.type === 'dir' ? 'cab-glyph--folder' : 'cab-glyph--file', big && 'cab-glyph--big')} aria-hidden="true">${big && ext ? html`<span class="cab-glyph__ext">${ext}</span>` : null}</span>`;
}

function Thumb({ entry }) {
  const [bad, setBad] = useState(false);
  if (kindOf(entry) === 'image' && !bad && entry.path && !entry.trashId) {
    return html`<img class="cab-thumb" src=${`/api/fs/thumb?path=${enc(entry.path)}&size=256&v=${entry.mtime || 0}`} alt="" loading="lazy" draggable="false" onError=${() => setBad(true)} />`;
  }
  return html`<${KindIcon} entry=${entry} big />`;
}

function TagDots({ tags }) {
  if (!tags?.length) return null;
  return html`<span class="cab-tags" aria-label=${`Tags: ${tags.join(', ')}`}>${tags.map((t) => {
    const p = pigmentOfTag(t);
    return p ? html`<span class="cab-tagdot" data-accent=${p} title=${t}></span>` : html`<span class="cab-tagchip" title=${t}>${t}</span>`;
  })}</span>`;
}

function Highlight({ text, q }) {
  if (!text) return null;
  const needle = q.trim().toLowerCase();
  if (!needle) return text;
  const out = [];
  const lower = text.toLowerCase();
  let i = 0;
  while (i < text.length) {
    const j = lower.indexOf(needle, i);
    if (j < 0) {
      out.push(text.slice(i));
      break;
    }
    if (j > i) out.push(text.slice(i, j));
    out.push(html`<mark>${text.slice(j, j + needle.length)}</mark>`);
    i = j + needle.length;
  }
  return out;
}

export default function Cabinet({ win, os, args }) {
  const winKey = `app.cabinet.windows`;
  const initialPath = () => {
    const perWin = (os.settings.get(winKey) || {})[win.id];
    // A reload brings each window back where it was; a new window starts at args.path, else the last folder.
    return perWin || args?.path || os.settings.get('app.cabinet.last') || '/';
  };
  const [loc, setLoc] = useState(() => ({ kind: 'folder', path: initialPath() }));
  const locRef = useRef(loc);
  locRef.current = loc;
  const hist = useRef({ back: [], fwd: [] });
  const [, bump] = useState(0);

  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sel, setSel] = useState(() => new Set());
  const selRef = useRef(sel);
  selRef.current = sel;
  const [cursor, setCursor] = useState(null); // key with keyboard focus
  const anchor = useRef(null);
  const [renaming, setRenaming] = useState(null); // { key, value }
  const renamingRef = useRef(null);
  renamingRef.current = renaming;
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null); // search hits or null
  const [searching, setSearching] = useState(false);
  const [view, setView] = useState(() => os.settings.get('app.cabinet.view') || 'list');
  const [sort, setSort] = useState(() => os.settings.get('app.cabinet.sort') || 'name:asc');
  const [pane, setPane] = useState(() => os.settings.get('app.cabinet.pane') === true);
  const [trashCount, setTrashCount] = useState(0);
  const [usage, setUsage] = useState(null);
  const [uploads, setUploads] = useState([]);
  const [dropTarget, setDropTarget] = useState(null);
  const [dropWindow, setDropWindow] = useState(false);
  const [preview, setPreview] = useState(null); // entry
  const [props, setProps] = useState(null); // { entry, items? }
  const [, clipTick] = useState(0);
  const [selectedPathAfterLoad, setSelectAfter] = useState(null);
  const filesRef = useRef(null);
  const rootRef = useRef(null);
  const uploadInput = useRef(null);
  const loadSeq = useRef(0);
  const typeBuf = useRef({ text: '', at: 0 });
  const band = useRef(null);
  const [bandRect, setBandRect] = useState(null);

  const [recentSort, setRecentSort] = useState('mtime:desc');
  const effSort = loc.kind === 'recent' ? recentSort : sort;
  const [sortKey, sortDir] = effSort.split(':');
  const inFolder = loc.kind === 'folder';
  const isTrash = loc.kind === 'trash';
  const searchOn = inFolder && query.trim().length > 0;
  const h24 = os.settings.get('clock24');
  const when = (ms) => (ms ? `${formatDate(ms, { style: 'medium' })}, ${formatTime(ms, { hour24: h24 })}` : '');

  useEffect(() => os.settings.on('app.cabinet.view', (v) => v && setView(v)), []);
  useEffect(() => os.settings.on('app.cabinet.sort', (v) => v && setSort(v)), []);
  useEffect(() => os.settings.on('app.cabinet.pane', (v) => setPane(v === true)), []);
  useEffect(() => {
    const fn = () => clipTick((n) => n + 1);
    clip.subs.add(fn);
    return () => clip.subs.delete(fn);
  }, []);

  // ---- loading
  async function load(l = locRef.current) {
    const seq = ++loadSeq.current;
    try {
      let list;
      if (l.kind === 'folder') list = (await api.get(`/api/fs/list?path=${enc(l.path)}`)).entries;
      else if (l.kind === 'starred') list = (await api.get('/api/fs/starred')).entries;
      else if (l.kind === 'recent') list = (await api.get('/api/fs/recent?limit=60')).entries;
      else {
        const items = (await api.get('/api/fs/trash')).items || [];
        list = items.map((t) => ({ ...t, key: `trash:${t.id}`, trashId: t.id, path: t.originalPath, mtime: t.deletedAt }));
        setTrashCount(items.length);
      }
      if (seq !== loadSeq.current) return;
      setEntries(list);
      setError(null);
      const keys = new Set(list.map(keyOf));
      setSel((s) => {
        const next = new Set([...s].filter((k) => keys.has(k)));
        return next.size === s.size ? s : next;
      });
    } catch (err) {
      if (seq !== loadSeq.current) return;
      if (l.kind === 'folder' && err.code === 'not_dir') {
        // Opened on a file (args.path): show its folder with the file selected.
        setSelectAfter(l.path);
        setLoc({ kind: 'folder', path: parentOf(l.path) });
        return;
      }
      setEntries([]);
      setError(err.status === 404 ? 'gone' : err.message);
    } finally {
      if (seq === loadSeq.current) setLoading(false);
    }
  }
  async function loadSide() {
    try {
      const [t, u] = await Promise.all([api.get('/api/fs/trash'), api.get('/api/fs/usage')]);
      setTrashCount((t.items || []).length);
      setUsage(u);
    } catch {
      /* the sidebar keeps its last numbers */
    }
  }

  useEffect(() => {
    setLoading(true);
    load(loc);
    if (loc.kind === 'folder') {
      const map = { ...(os.settings.get(winKey) || {}) };
      if (map[win.id] !== loc.path || os.settings.get('app.cabinet.last') !== loc.path) {
        map[win.id] = loc.path;
        const keys = Object.keys(map);
        if (keys.length > 24) delete map[keys[0]];
        os.settings.set({ 'app.cabinet.last': loc.path, [winKey]: map }).catch(() => {});
      }
    }
    const label = loc.kind === 'folder' ? (loc.path === '/' ? 'Home' : baseName(loc.path)) : VIEW_LABEL[loc.kind];
    win.setTitle(`Cabinet — ${label}`);
  }, [loc.kind, loc.path]);
  useEffect(() => {
    loadSide();
  }, []);

  // A window opened on a file (args.path) shows its folder with the file selected.
  useEffect(() => {
    if (error === 'gone' && loc.kind === 'folder' && loc.path !== '/') {
      api.get(`/api/fs/stat?path=${enc(loc.path)}`).then((st) => {
        if (st.type === 'file') {
          setSelectAfter(st.path);
          setLoc({ kind: 'folder', path: parentOf(st.path) });
        }
      }).catch(() => {});
    }
  }, [error]);
  useEffect(() => {
    if (!selectedPathAfterLoad) return;
    if (entries.some((e) => e.path === selectedPathAfterLoad)) {
      setSel(new Set([selectedPathAfterLoad]));
      setCursor(selectedPathAfterLoad);
      anchor.current = selectedPathAfterLoad;
      setSelectAfter(null);
      requestAnimationFrame(() => filesRef.current?.querySelector('.cab-item.is-cursor')?.scrollIntoView({ block: 'nearest' }));
    }
  }, [entries, selectedPathAfterLoad]);

  // Live: refresh on fs.changed (any tab, any window), keeping selection, scroll and rename.
  useEffect(() => {
    let t = null;
    const off = os.events.on('fs.changed', () => {
      clearTimeout(t);
      t = setTimeout(() => {
        load();
        loadSide();
        if (locRef.current.kind === 'folder' && queryRef.current.trim()) runSearch(queryRef.current);
      }, 120);
    });
    return () => {
      off();
      clearTimeout(t);
    };
  }, []);

  // ---- search
  const queryRef = useRef(query);
  queryRef.current = query;
  const searchSeq = useRef(0);
  async function runSearch(q) {
    const seq = ++searchSeq.current;
    const base = locRef.current.kind === 'folder' ? locRef.current.path : '/';
    setSearching(true);
    try {
      const res = await api.get(`/api/fs/search?q=${enc(q.trim())}&path=${enc(base)}&limit=100`);
      if (seq === searchSeq.current) setResults(res.entries || []);
    } catch (err) {
      if (seq === searchSeq.current) {
        setResults([]);
        toast(err.message, { kind: 'error' });
      }
    } finally {
      if (seq === searchSeq.current) setSearching(false);
    }
  }
  useEffect(() => {
    if (!searchOn) {
      searchSeq.current++;
      setResults(null);
      setSearching(false);
      return undefined;
    }
    const t = setTimeout(() => runSearch(query), 220);
    return () => clearTimeout(t);
  }, [query, searchOn, loc.path]);

  // ---- what is shown
  const shown = useMemo(() => {
    if (searchOn) return results || [];
    if (isTrash) return sortEntries(entries, sortKey === 'mtime' ? 'mtime' : sortKey, sortKey === 'name' ? sortDir : sortDir);
    return sortEntries(entries, sortKey, sortDir);
  }, [entries, results, searchOn, effSort, loc.kind]);
  const shownRef = useRef(shown);
  shownRef.current = shown;

  function keyOf(e) {
    return e.key || e.path;
  }
  const selectedEntries = () => shownRef.current.filter((e) => selRef.current.has(keyOf(e)));
  const curFolder = () => (locRef.current.kind === 'folder' ? locRef.current.path : null);

  // ---- navigation
  function go(next, { push = true } = {}) {
    const cur = locRef.current;
    if (cur.kind === next.kind && cur.path === next.path) {
      load();
      return;
    }
    if (push) {
      hist.current.back.push(cur);
      hist.current.fwd = [];
    }
    setQuery('');
    setSel(new Set());
    setCursor(null);
    setRenaming(null);
    anchor.current = null;
    setLoc(next);
    filesRef.current?.scrollTo?.(0, 0);
    bump((n) => n + 1);
  }
  const goFolder = (path) => go({ kind: 'folder', path });
  function back() {
    const prev = hist.current.back.pop();
    if (!prev) return;
    hist.current.fwd.push(locRef.current);
    go(prev, { push: false });
  }
  function forward() {
    const next = hist.current.fwd.pop();
    if (!next) return;
    hist.current.back.push(locRef.current);
    go(next, { push: false });
  }
  function up() {
    const l = locRef.current;
    if (l.kind === 'folder' && l.path !== '/') {
      const from = l.path;
      setSelectAfter(from);
      goFolder(parentOf(from));
    }
  }

  // ---- opening
  const appsFor = (e) => {
    const lower = e.name.toLowerCase();
    return APPS.filter((a) => a.id !== 'cabinet' && (a.fileTypes || []).some((ext) => lower.endsWith(String(ext).toLowerCase())));
  };
  function open(e) {
    if (!e) return;
    if (e.trashId) {
      toast('Restore it first to open it.', { kind: 'info' });
      return;
    }
    if (e.type === 'dir') {
      goFolder(e.path);
      return;
    }
    if (appsFor(e).length) os.openFile(e.path);
    else setPreview(e);
  }
  // One item opens; several open every file among them, or the first folder when there are only folders.
  function openMany(list) {
    if (list.length <= 1) return open(list[0]);
    const files = list.filter((e) => e.type === 'file');
    if (files.length) files.forEach(open);
    else open(list.find((e) => e.type === 'dir'));
  }
  function openSelection() {
    openMany(selectedEntries());
  }

  // ---- actions
  const fail = (err) => toast(err?.message || String(err), { kind: 'error' });

  async function newFolder() {
    const dir = curFolder();
    if (!dir) return;
    try {
      const name = await freeName(dir, 'New folder', { isDir: true });
      const entry = await api.post('/api/fs/mkdir', { path: join(dir, name) });
      await load();
      setSel(new Set([entry.path]));
      setCursor(entry.path);
      anchor.current = entry.path;
      setRenaming({ key: entry.path, value: entry.name });
    } catch (err) {
      fail(err);
    }
  }
  async function newTextFile() {
    const dir = curFolder();
    if (!dir) return;
    const suggestion = await freeName(dir, 'Untitled.txt').catch(() => 'Untitled.txt');
    const name = await prompt({
      title: 'New text file',
      label: 'Name',
      value: suggestion,
      confirmLabel: 'Create',
      validate: (s) => (!s.trim() ? 'A file needs a name.' : /\//.test(s) ? 'A name cannot contain “/”.' : null),
    });
    if (!name) return;
    try {
      const path = join(dir, name.trim());
      await api.put(`/api/fs/write?path=${enc(path)}`, '');
      await load();
      setSel(new Set([path]));
      setCursor(path);
      anchor.current = path;
    } catch (err) {
      fail(err);
    }
  }
  function startRename(e) {
    if (!e || e.trashId) return;
    setSel(new Set([keyOf(e)]));
    setCursor(keyOf(e));
    setRenaming({ key: keyOf(e), value: e.name });
  }
  async function commitRename() {
    const r = renamingRef.current;
    if (!r) return;
    setRenaming(null);
    renamingRef.current = null;
    const e = shownRef.current.find((x) => keyOf(x) === r.key);
    const name = r.value.trim();
    const reopen = () => {
      setRenaming({ key: r.key, value: r.value }); // keep what was typed so it can be fixed
      requestAnimationFrame(() => renameInput.current?.focus());
    };
    if (!e || !name || name === e.name) {
      filesRef.current?.focus();
      return;
    }
    if (name.includes('/')) {
      toast('A name cannot contain “/”.', { kind: 'error' });
      reopen();
      return;
    }
    filesRef.current?.focus();
    const to = join(parentOf(e.path), name);
    try {
      const moved = await api.post('/api/fs/move', { from: e.path, to });
      await load();
      setSel(new Set([moved.path]));
      setCursor(moved.path);
      anchor.current = moved.path;
    } catch (err) {
      fail(err);
      reopen();
    }
  }
  function cancelRename() {
    renamingRef.current = null; // before focus moves, so the input's blur does not commit
    setRenaming(null);
    filesRef.current?.focus();
  }

  async function duplicate(list) {
    for (const e of list) {
      try {
        const dir = parentOf(e.path);
        const name = await freeName(dir, e.name, { style: 'copy', isDir: e.type === 'dir', alwaysChange: true });
        await api.post('/api/fs/copy', { from: e.path, to: join(dir, name) });
      } catch (err) {
        fail(err);
      }
    }
    load();
  }

  async function transfer(paths, dest, mode) {
    let done = 0;
    let lastName = '';
    for (const from of paths) {
      const e = { name: baseName(from), path: from };
      if (mode === 'move' && parentOf(from) === dest) continue;
      if (isInside(dest, from)) {
        toast(`“${e.name}” cannot go inside itself.`, { kind: 'error' });
        continue;
      }
      try {
        let st = null;
        try {
          st = await api.get(`/api/fs/stat?path=${enc(from)}`);
        } catch {
          toast(`“${e.name}” is no longer there.`, { kind: 'error' });
          continue;
        }
        const sameDir = parentOf(from) === dest;
        const name = await freeName(dest, e.name, { style: sameDir ? 'copy' : 'number', isDir: st.type === 'dir', alwaysChange: sameDir });
        await api.post(mode === 'move' ? '/api/fs/move' : '/api/fs/copy', { from, to: join(dest, name) });
        done++;
        lastName = e.name;
      } catch (err) {
        fail(err);
      }
    }
    if (done) {
      const where = dest === '/' ? 'Home' : baseName(dest);
      toast(`${mode === 'move' ? 'Moved' : 'Copied'} ${done === 1 ? `“${lastName}”` : `${done} items`} to ${where}.`, { kind: 'success' });
    }
    load();
    return done;
  }

  function copySel(mode) {
    const list = selectedEntries().filter((e) => !e.trashId);
    if (!list.length) return;
    setClip(mode, list.map((e) => e.path));
    toast(`${list.length === 1 ? `“${list[0].name}”` : `${list.length} items`} ${mode === 'cut' ? 'cut' : 'copied'}. Paste with Ctrl+V.`);
  }
  async function paste(dest = curFolder()) {
    if (!dest || !clip.paths.length) return;
    const { mode, paths } = clip;
    const n = await transfer(paths, dest, mode === 'cut' ? 'move' : 'copy');
    if (mode === 'cut' && n) setClip(null, []);
  }

  async function trashList(list) {
    const items = [];
    for (const e of list) {
      try {
        items.push(await api.post('/api/fs/trash', { path: e.path }));
      } catch (err) {
        fail(err);
      }
    }
    if (!items.length) return;
    load();
    loadSide();
    const label = items.length === 1 ? `“${items[0].name}” moved to the Trash.` : `${items.length} items moved to the Trash.`;
    const handle = toast(label, {
      action: {
        label: 'Undo',
        onClick: async () => {
          dropUndo(items.map((t) => t.id));
          let back = 0;
          for (const t of items) {
            try {
              await api.post('/api/fs/restore', { id: t.id });
              back++;
            } catch (err) {
              fail(err);
            }
          }
          if (back) toast(back === 1 ? `“${items[0].name}” is back.` : `${back} items are back.`, { kind: 'success' });
          await load();
          if (locRef.current.kind === 'folder') setSel(new Set(items.map((t) => t.originalPath)));
          loadSide();
        },
      },
    });
    for (const t of items) undoToasts.set(t.id, handle);
  }
  async function restore(list) {
    dropUndo(list.map((e) => e.trashId));
    for (const e of list) {
      try {
        const res = await api.post('/api/fs/restore', { id: e.trashId });
        const dir = parentOf(res.path);
        toast(`Restored “${baseName(res.path)}” to ${dir === '/' ? 'Home' : dir}.`, {
          kind: 'success',
          action: { label: 'Show', onClick: () => { setSelectAfter(res.path); goFolder(dir); } },
        });
      } catch (err) {
        fail(err);
      }
    }
    load();
    loadSide();
  }
  async function purge(list) {
    if (!list.length) return;
    const ok = await confirm({
      title: list.length === 1 ? `Delete “${list[0].name}” forever?` : `Delete ${list.length} items forever?`,
      message: 'This cannot be undone.',
      confirmLabel: 'Delete forever',
      danger: true,
    });
    if (!ok) return;
    dropUndo(list.map((e) => e.trashId));
    for (const e of list) {
      try {
        await api.del(`/api/fs/trash/${enc(e.trashId)}`);
      } catch (err) {
        fail(err);
      }
    }
    load();
    loadSide();
  }
  async function emptyTrash() {
    if (!trashCount) return;
    const ok = await confirm({
      title: 'Empty the Trash?',
      message: `${trashCount === 1 ? 'The item' : `All ${trashCount} items`} in the Trash will be deleted forever. This cannot be undone.`,
      confirmLabel: 'Empty Trash',
      danger: true,
    });
    if (!ok) return;
    dropUndo([...undoToasts.keys()]);
    try {
      const res = await api.del('/api/fs/trash');
      toast(`Trash emptied (${res.removed ?? trashCount} ${res.removed === 1 ? 'item' : 'items'}).`, { kind: 'success' });
    } catch (err) {
      fail(err);
    }
    load();
    loadSide();
  }

  async function setMeta(list, patch) {
    for (const e of list) {
      try {
        const body = { path: e.path };
        if ('starred' in patch) body.starred = patch.starred;
        if (patch.tags) body.tags = patch.tags(e.tags || []);
        await api.post('/api/fs/meta', body);
      } catch (err) {
        fail(err);
      }
    }
    load();
  }
  const toggleStar = (list) => setMeta(list, { starred: !list.every((e) => e.starred) });
  function toggleTag(list, tag) {
    const all = list.every((e) => (e.tags || []).includes(tag));
    setMeta(list, { tags: (t) => (all ? t.filter((x) => x !== tag) : t.includes(tag) ? t : [...t, tag]) });
  }
  async function customTag(list) {
    const name = await prompt({
      title: 'Custom tag',
      label: 'Tag',
      value: '',
      placeholder: 'For example: taxes',
      confirmLabel: 'Add tag',
      validate: (s) => (!s.trim() ? 'Type a tag.' : [...s.trim()].length > 32 ? 'Tags can be at most 32 characters long.' : null),
    });
    if (!name) return;
    const tag = name.trim();
    setMeta(list, { tags: (t) => (t.includes(tag) ? t : [...t, tag]) });
  }

  async function showProps(e) {
    let count = null;
    if (e.type === 'dir' && !e.trashId) {
      try {
        count = (await api.get(`/api/fs/list?path=${enc(e.path)}`)).entries.length;
      } catch {
        count = null;
      }
    }
    setProps({ entry: e, count });
  }

  // ---- uploads (button, drop from the computer)
  async function upload(files, dest = curFolder()) {
    if (!dest || !files?.length) return;
    let done = 0;
    for (const file of files) {
      const id = Math.random().toString(36).slice(2);
      let name = file.name;
      try {
        name = await freeName(dest, file.name);
      } catch {
        /* keep the name; the server refuses to overwrite */
      }
      setUploads((u) => [...u, { id, name, progress: 0 }]);
      try {
        await uploadFile(join(dest, name), file, (p) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: p } : x))));
        done++;
        if (name !== file.name) toast(`“${file.name}” was already there, so the upload is called “${name}”.`);
      } catch (err) {
        fail(new Error(`${file.name}: ${err.message}`));
      } finally {
        setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: 1, done: true } : x)));
        setTimeout(() => setUploads((u) => u.filter((x) => x.id !== id)), 1200);
      }
    }
    if (done) toast(`Uploaded ${done === 1 ? `“${files[0].name}”` : `${done} files`}.`, { kind: 'success' });
    load();
    loadSide();
  }

  // Folders dropped from the computer: make the same tree here (never overwriting), then upload its files.
  async function uploadFolders(dirs, dest) {
    const readAll = async (dirEntry) => {
      const reader = dirEntry.createReader();
      const out = [];
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) return out;
        out.push(...batch);
      }
    };
    for (const d of dirs) {
      try {
        const name = await freeName(dest, d.name, { isDir: true });
        const top = join(dest, name);
        const folders = [top];
        const files = [];
        const walk = async (entry, at) => {
          for (const child of await readAll(entry)) {
            if (child.name.startsWith('.')) continue; // .DS_Store and other hidden files
            const p = join(at, child.name);
            if (child.isDirectory) {
              folders.push(p);
              await walk(child, p);
            } else if (child.isFile) {
              files.push({ path: p, file: await new Promise((res, rej) => child.file(res, rej)) });
            }
          }
        };
        await walk(d, top);
        for (const f of folders) await api.post('/api/fs/mkdir', { path: f, parents: true });
        let done = 0;
        for (const { path, file } of files) {
          const id = Math.random().toString(36).slice(2);
          setUploads((u) => [...u, { id, name: path.slice(top.length - name.length), progress: 0 }]);
          try {
            await uploadFile(path, file, (pr) => setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: pr } : x))));
            done++;
          } finally {
            setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: 1, done: true } : x)));
            setTimeout(() => setUploads((u) => u.filter((x) => x.id !== id)), 1200);
          }
        }
        toast(`Uploaded the folder “${name}” (${done} ${done === 1 ? 'file' : 'files'}).`, { kind: 'success' });
      } catch (err) {
        fail(new Error(`${d.name}: ${err.message}`));
      }
      load();
      loadSide();
    }
  }

  // ---- drag and drop
  const hasPaths = (e) => [...(e.dataTransfer?.types || [])].includes(DRAG_TYPE);
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  function onDragStart(ev, e) {
    if (renamingRef.current || e.trashId) {
      ev.preventDefault();
      return;
    }
    let list = selRef.current.has(keyOf(e)) ? selectedEntries() : [e];
    if (!selRef.current.has(keyOf(e))) {
      setSel(new Set([keyOf(e)]));
      anchor.current = keyOf(e);
    }
    list = list.filter((x) => !x.trashId);
    ev.dataTransfer.setData(DRAG_TYPE, JSON.stringify(list.map((x) => x.path)));
    ev.dataTransfer.setData('text/plain', list.map((x) => x.path).join('\n'));
    ev.dataTransfer.effectAllowed = 'copyMove';
  }
  function dropOn(dest) {
    return {
      onDragOver: (ev) => {
        if (!hasPaths(ev) && !hasFiles(ev)) return;
        ev.preventDefault();
        ev.stopPropagation();
        ev.dataTransfer.dropEffect = hasFiles(ev) || ev.ctrlKey || ev.metaKey ? 'copy' : 'move';
        if (dropTarget !== dest) setDropTarget(dest);
        setDropWindow(false);
      },
      onDragLeave: (ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) setDropTarget((d) => (d === dest ? null : d));
      },
      onDrop: (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        setDropTarget(null);
        setDropWindow(false);
        handleDrop(ev, dest);
      },
    };
  }
  function handleDrop(ev, dest) {
    if (hasPaths(ev)) {
      let paths = [];
      try {
        paths = JSON.parse(ev.dataTransfer.getData(DRAG_TYPE) || '[]');
      } catch {
        paths = [];
      }
      paths = paths.filter((p) => p !== dest);
      if (paths.length) transfer(paths, dest, ev.ctrlKey || ev.metaKey ? 'copy' : 'move');
      return;
    }
    // Entries must be read now: the browser empties dataTransfer once the drop event is over.
    const items = [...(ev.dataTransfer.items || [])];
    const kinds = items.map((it) => (it.kind === 'file' ? it.webkitGetAsEntry?.() || null : null));
    const dirs = kinds.filter((en) => en && en.isDirectory);
    const files = [...(ev.dataTransfer.files || [])].filter((f, i) => !kinds[i]?.isDirectory);
    if (files.length) upload(files, dest);
    if (dirs.length) uploadFolders(dirs, dest);
  }
  const windowDrop = {
    onDragOver: (ev) => {
      if (!curFolder() || (!hasPaths(ev) && !hasFiles(ev))) return;
      ev.preventDefault();
      ev.dataTransfer.dropEffect = hasFiles(ev) || ev.ctrlKey || ev.metaKey ? 'copy' : 'move';
      if (!dropWindow) setDropWindow(true);
      if (dropTarget) setDropTarget(null);
    },
    onDragLeave: (ev) => {
      if (!ev.currentTarget.contains(ev.relatedTarget)) setDropWindow(false);
    },
    onDrop: (ev) => {
      setDropWindow(false);
      const dest = curFolder();
      if (!dest) return;
      ev.preventDefault();
      handleDrop(ev, dest);
    },
  };

  // ---- selection
  function clickItem(ev, e) {
    const key = keyOf(e);
    const list = shownRef.current;
    if (ev.shiftKey && anchor.current) {
      const a = list.findIndex((x) => keyOf(x) === anchor.current);
      const b = list.findIndex((x) => keyOf(x) === key);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        const range = list.slice(lo, hi + 1).map(keyOf);
        setSel(new Set(ev.ctrlKey || ev.metaKey ? [...selRef.current, ...range] : range));
        setCursor(key);
        return;
      }
    }
    if (ev.ctrlKey || ev.metaKey) {
      const next = new Set(selRef.current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      setSel(next);
    } else {
      setSel(new Set([key]));
    }
    anchor.current = key;
    setCursor(key);
  }
  function moveCursor(delta, ev) {
    const list = shownRef.current;
    if (!list.length) return;
    const i = list.findIndex((x) => keyOf(x) === cursor);
    let j = i < 0 ? (delta > 0 ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, i + delta));
    if (delta === Infinity) j = list.length - 1;
    if (delta === -Infinity) j = 0;
    const key = keyOf(list[j]);
    if (ev.shiftKey) {
      if (!anchor.current) anchor.current = cursor || key;
      const a = list.findIndex((x) => keyOf(x) === anchor.current);
      const [lo, hi] = a < j ? [a, j] : [j, a];
      setSel(new Set(list.slice(lo, hi + 1).map(keyOf)));
    } else if (!(ev.ctrlKey || ev.metaKey)) {
      setSel(new Set([key]));
      anchor.current = key;
    }
    setCursor(key);
    requestAnimationFrame(() => filesRef.current?.querySelector(`[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' }));
  }
  function gridCols() {
    const items = filesRef.current?.querySelectorAll('.cab-item');
    if (!items?.length) return 1;
    const top = items[0].offsetTop;
    let n = 0;
    for (const it of items) {
      if (it.offsetTop !== top) break;
      n++;
    }
    return n || 1;
  }
  const isGrid = view === 'grid' && !searchOn && !isTrash;

  // ---- keys: only while this window is focused and nobody is typing in a field
  function onKeyDown(ev) {
    if (!win.focused || ev.defaultPrevented) return;
    const t = ev.target;
    if (t.closest?.('input, textarea, select, [contenteditable="true"], [contenteditable=""]')) return;
    if (preview || props) return;
    const inFiles = !!t.closest?.('.cab-files') || t === rootRef.current;
    const mod = ev.ctrlKey || ev.metaKey;
    const k = ev.key;
    const list = selectedEntries();
    const stop = () => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    if (mod && ev.shiftKey && (k === 'N' || k === 'n')) return stop(), newFolder();
    if (ev.altKey && k === 'ArrowLeft') return stop(), back();
    if (ev.altKey && k === 'ArrowRight') return stop(), forward();
    if (ev.altKey && k === 'ArrowUp') return stop(), up();
    if (!inFiles) return;
    if (mod && (k === 'a' || k === 'A')) {
      stop();
      setSel(new Set(shownRef.current.map(keyOf)));
      return;
    }
    if (mod && (k === 'c' || k === 'C')) return stop(), copySel('copy');
    if (mod && (k === 'x' || k === 'X')) return stop(), copySel('cut');
    if (mod && (k === 'v' || k === 'V')) return stop(), paste();
    if (mod && (k === 'f' || k === 'F')) {
      stop();
      rootRef.current?.querySelector('.cab-search input')?.focus();
      return;
    }
    if (k === 'ContextMenu' || (k === 'F10' && ev.shiftKey)) {
      stop();
      const key = cursor && selRef.current.has(cursor) ? cursor : keyOf(list[0] || {});
      const el = key && filesRef.current?.querySelector(`[data-key="${CSS.escape(key)}"]`);
      const box = (el || filesRef.current).getBoundingClientRect();
      const fake = { preventDefault() {}, stopPropagation() {}, clientX: box.left + 24, clientY: box.top + Math.min(box.height, 24), target: el || filesRef.current };
      if (el) itemMenu(fake, shownRef.current.find((x) => keyOf(x) === key));
      else areaMenu({ ...fake, target: filesRef.current });
      return;
    }
    if (k === 'F2') return stop(), list.length === 1 && startRename(list[0]);
    if (k === 'Delete') return stop(), list.length && (isTrash ? purge(list) : trashList(list));
    if (k === 'Backspace') return stop(), up();
    if (k === 'Enter') return stop(), isTrash ? list.length && restore(list) : openSelection();
    if (k === 'Escape') {
      if (sel.size) stop();
      setSel(new Set());
      return;
    }
    if (k === 'ArrowDown') return stop(), moveCursor(isGrid ? gridCols() : 1, ev);
    if (k === 'ArrowUp') return stop(), moveCursor(isGrid ? -gridCols() : -1, ev);
    if (k === 'ArrowRight' && isGrid) return stop(), moveCursor(1, ev);
    if (k === 'ArrowLeft' && isGrid) return stop(), moveCursor(-1, ev);
    if (k === 'Home') return stop(), moveCursor(-Infinity, ev);
    if (k === 'End') return stop(), moveCursor(Infinity, ev);
    if (k === ' ' && cursor) {
      stop();
      const next = new Set(mod ? selRef.current : []);
      if (mod && next.has(cursor)) next.delete(cursor);
      else next.add(cursor);
      setSel(next);
      return;
    }
    // Type to select: letters jump to the first name that starts with what was typed.
    if (k.length === 1 && !mod && !ev.altKey && k !== ' ') {
      const now = Date.now();
      const buf = typeBuf.current;
      buf.text = now - buf.at > 800 ? k : buf.text + k;
      buf.at = now;
      const needle = buf.text.toLowerCase();
      const hit = shownRef.current.find((x) => x.name.toLowerCase().startsWith(needle));
      if (hit) {
        stop();
        const key = keyOf(hit);
        setSel(new Set([key]));
        setCursor(key);
        anchor.current = key;
        requestAnimationFrame(() => filesRef.current?.querySelector(`[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest' }));
      }
    }
  }

  // ---- rubber-band selection (drag on empty space)
  function onFilesPointerDown(ev) {
    if (ev.button !== 0 || ev.target.closest('.cab-item, .cab-colhead, button, input')) return;
    const box = filesRef.current;
    const r = box.getBoundingClientRect();
    const start = { x: ev.clientX - r.left + box.scrollLeft, y: ev.clientY - r.top + box.scrollTop };
    const base = ev.ctrlKey || ev.metaKey ? new Set(selRef.current) : new Set();
    band.current = { start, base, moved: false };
    box.setPointerCapture?.(ev.pointerId);
  }
  function onFilesPointerMove(ev) {
    const b = band.current;
    if (!b) return;
    const box = filesRef.current;
    const r = box.getBoundingClientRect();
    const x = ev.clientX - r.left + box.scrollLeft;
    const y = ev.clientY - r.top + box.scrollTop;
    if (!b.moved && Math.abs(x - b.start.x) + Math.abs(y - b.start.y) < 5) return;
    b.moved = true;
    const rect = { left: Math.min(x, b.start.x), top: Math.min(y, b.start.y), right: Math.max(x, b.start.x), bottom: Math.max(y, b.start.y) };
    setBandRect(rect);
    const next = new Set(b.base);
    for (const el of box.querySelectorAll('.cab-item')) {
      const top = el.offsetTop;
      const left = el.offsetLeft;
      if (left < rect.right && left + el.offsetWidth > rect.left && top < rect.bottom && top + el.offsetHeight > rect.top) next.add(el.dataset.key);
    }
    setSel(next);
  }
  function onFilesPointerUp(ev) {
    const b = band.current;
    band.current = null;
    setBandRect(null);
    if (b && !b.moved && !(ev.ctrlKey || ev.metaKey)) {
      setSel(new Set());
      setCursor(null);
    }
  }

  // ---- menus
  function sortMenu() {
    return [
      ...SORT_KEYS.map((s) => ({ label: s.label, checked: sortKey === s.key, onClick: () => changeSort(`${s.key}:${sortDir}`) })),
      '-',
      { label: 'Ascending', checked: sortDir === 'asc', onClick: () => changeSort(`${sortKey}:asc`) },
      { label: 'Descending', checked: sortDir === 'desc', onClick: () => changeSort(`${sortKey}:desc`) },
    ];
  }
  function changeSort(v) {
    if (locRef.current.kind === 'recent') {
      setRecentSort(v); // Recent keeps newest-first as its own default
      return;
    }
    setSort(v);
    os.settings.set('app.cabinet.sort', v).catch(fail);
  }
  function togglePane() {
    const v = !pane;
    setPane(v);
    os.settings.set('app.cabinet.pane', v).catch(fail);
  }
  function changeView(v) {
    setView(v);
    os.settings.set('app.cabinet.view', v).catch(fail);
  }
  function itemMenu(ev, e) {
    ev.preventDefault();
    ev.stopPropagation();
    const key = keyOf(e);
    if (!selRef.current.has(key)) {
      setSel(new Set([key]));
      anchor.current = key;
      setCursor(key);
    }
    const list = selRef.current.has(key) ? selectedEntries() : [e];
    const one = list.length === 1 ? list[0] : null;
    if (isTrash) {
      showContextMenu(ev, [
        { label: list.length > 1 ? `Restore ${list.length} items` : 'Restore', shortcut: 'Enter', onClick: () => restore(list) },
        '-',
        { label: 'Delete forever…', danger: true, shortcut: 'Delete', onClick: () => purge(list) },
        one && { label: 'Properties', onClick: () => showProps(one) },
      ]);
      return;
    }
    const allStarred = list.every((x) => x.starred);
    const apps = one && one.type === 'file' ? appsFor(one) : [];
    const tagItems = [
      ...TAGS.map((t) => ({ label: t.id, checked: list.every((x) => (x.tags || []).includes(t.id)), onClick: () => toggleTag(list, t.id) })),
      ...[...new Set(list.flatMap((x) => x.tags || []))].filter((t) => !pigmentOfTag(t)).map((t) => ({
        label: t, checked: list.every((x) => (x.tags || []).includes(t)), onClick: () => toggleTag(list, t),
      })),
      '-',
      { label: 'Custom tag…', onClick: () => customTag(list) },
    ];
    showContextMenu(ev, [
      { label: list.length > 1 ? `Open ${list.length} items` : 'Open', shortcut: 'Enter', onClick: openSelectionFrom(list) },
      one && one.type === 'file' && {
        label: 'Open with',
        items: [
          ...apps.map((a) => ({ label: a.name, onClick: () => os.openApp(a.id, { path: one.path }) })),
          apps.length ? '-' : null,
          { label: 'Preview', disabled: !previewKind(one), onClick: () => setPreview(one) },
        ],
      },
      (loc.kind !== 'folder' || searchOn) && one && { label: 'Show in folder', onClick: () => { setSelectAfter(one.path); goFolder(parentOf(one.path)); } },
      one && one.type === 'dir' && { label: 'Open in Console', onClick: () => os.openApp('console', { cwd: one.path }) },
      '-',
      one && { label: 'Rename', shortcut: 'F2', onClick: () => startRename(one) },
      { label: 'Duplicate', onClick: () => duplicate(list) },
      { label: 'Copy', shortcut: 'Ctrl+C', onClick: () => copySel('copy') },
      { label: 'Cut', shortcut: 'Ctrl+X', onClick: () => copySel('cut') },
      one && one.type === 'dir' && clip.paths.length && { label: `Paste into “${one.name}”`, onClick: () => paste(one.path).then(() => {}) },
      '-',
      { label: allStarred ? 'Unstar' : 'Star', onClick: () => toggleStar(list) },
      { label: 'Tags', items: tagItems },
      list.every((x) => x.type === 'file') && { label: 'Download', onClick: () => list.forEach(downloadEntry) },
      '-',
      { label: 'Move to Trash', danger: true, shortcut: 'Delete', onClick: () => trashList(list) },
      one && { label: 'Properties', onClick: () => showProps(one) },
    ]);
  }
  const openSelectionFrom = (list) => () => openMany(list);
  function areaMenu(ev) {
    if (ev.target.closest('.cab-item')) return;
    ev.preventDefault();
    setSel(new Set());
    if (isTrash) {
      showContextMenu(ev, [{ label: 'Empty Trash…', danger: true, disabled: !trashCount, onClick: emptyTrash }]);
      return;
    }
    const folder = curFolder();
    showContextMenu(ev, [
      folder && { label: 'New folder', shortcut: 'Ctrl+Shift+N', onClick: newFolder },
      folder && { label: 'New text file…', onClick: newTextFile },
      folder && { label: 'Upload…', onClick: () => uploadInput.current?.click() },
      folder && { label: 'Paste', shortcut: 'Ctrl+V', disabled: !clip.paths.length, onClick: () => paste() },
      folder && { label: 'Open in Console', onClick: () => os.openApp('console', { cwd: folder }) },
      folder && '-',
      !searchOn && { label: 'Sort by', items: sortMenu() },
      !searchOn && { label: 'View', items: [
        { label: 'List', checked: view === 'list', onClick: () => changeView('list') },
        { label: 'Grid', checked: view === 'grid', onClick: () => changeView('grid') },
      ] },
    ]);
  }
  function sideMenu(ev, path) {
    showContextMenu(ev, [
      { label: 'Open', onClick: () => goFolder(path) },
      { label: 'Open in new window', onClick: () => os.openApp('cabinet', { path }) },
      { label: 'Open in Console', onClick: () => os.openApp('console', { cwd: path }) },
      { label: 'Paste here', disabled: !clip.paths.length, onClick: () => paste(path) },
    ]);
  }

  // ---- rename input focus: select the name without its extension, once per rename
  const renameInput = useRef(null);
  useLayoutEffect(() => {
    if (!renaming) return;
    const el = renameInput.current;
    if (!el) return;
    el.focus();
    const e = shownRef.current.find((x) => keyOf(x) === renaming.key);
    const stem = e ? splitName(e.name, e.type === 'dir')[0].length : el.value.length;
    el.setSelectionRange(0, stem);
  }, [renaming?.key]);

  // ---- render
  const crumbs = useMemo(() => {
    if (!inFolder) return [{ label: VIEW_LABEL[loc.kind], path: null }];
    const parts = loc.path.split('/').filter(Boolean);
    const out = [{ label: 'Home', path: '/' }];
    parts.forEach((p, i) => out.push({ label: p, path: `/${parts.slice(0, i + 1).join('/')}` }));
    return out;
  }, [loc.kind, loc.path]);

  const selList = shown.filter((e) => sel.has(keyOf(e)));
  const selBytes = selList.reduce((n, e) => n + (e.size || 0), 0);
  const cutSet = clip.mode === 'cut' ? new Set(clip.paths) : null;

  function nameCell(e) {
    const key = keyOf(e);
    if (renaming && renaming.key === key) {
      return html`<input
        class="cab-rename"
        ref=${renameInput}
        value=${renaming.value}
        aria-label="New name"
        spellcheck="false"
        onInput=${(ev) => setRenaming({ key, value: ev.target.value })}
        onKeyDown=${(ev) => {
          ev.stopPropagation();
          if (ev.key === 'Enter') {
            ev.preventDefault();
            commitRename();
          } else if (ev.key === 'Escape') {
            ev.preventDefault();
            cancelRename();
          }
        }}
        onBlur=${() => renamingRef.current?.key === key && commitRename()}
        onClick=${(ev) => ev.stopPropagation()}
        onDblClick=${(ev) => ev.stopPropagation()}
      />`;
    }
    return html`<span class="cab-name__text" title=${e.name}>${searchOn ? html`<${Highlight} text=${e.name} q=${query} />` : e.name}</span>`;
  }

  function itemId(key) {
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    return `cab-${win.id}-${(h >>> 0).toString(36)}-${key.length}`;
  }
  function itemProps(e) {
    const key = keyOf(e);
    const selected = sel.has(key);
    const dir = e.type === 'dir' && !e.trashId;
    return {
      key,
      'data-key': key,
      role: 'option',
      'aria-selected': selected ? 'true' : 'false',
      id: itemId(key),
      class: cx('cab-item', selected && 'is-selected', cursor === key && 'is-cursor', cutSet?.has(e.path) && 'is-cut', dropTarget === e.path && dir && 'is-drop'),
      draggable: !e.trashId && !(renaming && renaming.key === key),
      onClick: (ev) => clickItem(ev, e),
      onDblClick: () => (isTrash ? restore([e]) : open(e)),
      onContextMenu: (ev) => itemMenu(ev, e),
      onDragStart: (ev) => onDragStart(ev, e),
      ...(dir ? dropOn(e.path) : {}),
    };
  }

  const showLocation = !inFolder || searchOn;
  function listView() {
    // Search results keep their own order (name matches first), so their column heads are plain labels.
    const colClick = (k) => (searchOn ? undefined : () => changeSort(sortKey === k ? `${k}:${sortDir === 'asc' ? 'desc' : 'asc'}` : `${k}:asc`));
    const arrow = (k) => (!searchOn && sortKey === k ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '');
    return html`<div class=${cx('cab-list', isTrash && 'cab-list--trash', showLocation && !isTrash && 'cab-list--loc')}>
      <div class="cab-colhead" role="presentation">
        <button type="button" disabled=${searchOn} onClick=${colClick('name')}>Name${arrow('name')}</button>
        ${isTrash
          ? html`<span>Original location</span><button type="button" disabled=${searchOn} onClick=${colClick('mtime')}>Deleted${arrow('mtime')}</button>`
          : html`${showLocation && html`<span>Location</span>`}<button type="button" disabled=${searchOn} onClick=${colClick('mtime')}>Modified${arrow('mtime')}</button>`}
        <button type="button" class="cab-num" disabled=${searchOn} onClick=${colClick('size')}>Size${arrow('size')}</button>
        ${!isTrash && html`<button type="button" disabled=${searchOn} onClick=${colClick('kind')}>Kind${arrow('kind')}</button>`}
      </div>
      ${shown.map((e) => html`<div ...${itemProps(e)}>
        <span class="cab-name">
          <span class="cab-icon"><${KindIcon} entry=${e} /></span>
          <span class="cab-name__main">
            <span class="cab-name__row">${nameCell(e)}${e.starred && html`<span class="cab-star" title="Starred" role="img" aria-label="Starred"></span>`}<${TagDots} tags=${e.tags} /></span>
            ${searchOn && e.snippet && html`<span class="cab-snippet"><${Highlight} text=${e.snippet} q=${query} /></span>`}
          </span>
        </span>
        ${isTrash
          ? html`<span class="cab-dim" title=${e.originalPath}>${parentOf(e.originalPath)}</span><span class="cab-dim">${when(e.deletedAt)}</span>`
          : html`${showLocation && html`<span class="cab-dim cab-ellipsis" title=${parentOf(e.path)}>${parentOf(e.path) === '/' ? 'Home' : parentOf(e.path)}</span>`}<span class="cab-dim" title=${when(e.mtime)}>${formatRelative(e.mtime)}</span>`}
        <span class="cab-dim cab-num">${e.type === 'dir' ? '—' : formatBytes(e.size || 0)}</span>
        ${!isTrash && html`<span class="cab-dim cab-ellipsis">${kindLabel(e)}</span>`}
      </div>`)}
    </div>`;
  }
  function gridView() {
    return html`<div class="cab-grid">
      ${shown.map((e) => html`<div ...${itemProps(e)}>
        <span class="cab-tile"><${Thumb} entry=${e} />${e.starred && html`<span class="cab-star cab-star--tile" role="img" aria-label="Starred"></span>`}</span>
        <span class="cab-tile__name">${nameCell(e)}</span>
        <${TagDots} tags=${e.tags} />
      </div>`)}
    </div>`;
  }

  function body() {
    if (error === 'gone') {
      return html`<${EmptyState} icon="folder" title="This folder is not here any more." text="It may have been moved, renamed or put in the Trash." action=${{ label: 'Go to Home', onClick: () => goFolder('/') }} />`;
    }
    if (error) return html`<${EmptyState} icon="folder" title="Cabinet could not open this." text=${error} action=${{ label: 'Try again', onClick: () => load() }} />`;
    if (loading && !entries.length) return html`<div class="cab-center"><${Spinner} label="Loading files" /></div>`;
    if (searchOn && results === null) return html`<div class="cab-center"><${Spinner} label="Searching" /></div>`;
    if (!shown.length) {
      if (searchOn) return html`<${EmptyState} icon="search" title=${`Nothing matches “${query.trim()}”.`} text=${`Searched names and text inside files in ${loc.path === '/' ? 'Home' : baseName(loc.path)} and its folders.`} />`;
      if (isTrash) return html`<${EmptyState} icon="trash" title="The Trash is empty." text="Things you delete wait here until you empty the Trash." />`;
      if (loc.kind === 'starred') return html`<${EmptyState} icon="star" title="Nothing is starred yet." text="Right-click a file or folder and choose Star to keep it here." />`;
      if (loc.kind === 'recent') return html`<${EmptyState} icon="clock" title="No recent files yet." text="Files you make or change show up here." />`;
      return html`<${EmptyState} icon="folder" title="This folder is empty." text="Drop files here from your computer, or make something new." action=${{ label: 'New folder', onClick: newFolder }} />`;
    }
    return isGrid ? gridView() : listView();
  }

  const focusedCls = win.focused ? 'is-focused' : 'is-blurred';
  const back_ = hist.current.back.length > 0;
  const fwd_ = hist.current.fwd.length > 0;

  return html`<div class=${cx('cab', focusedCls)} data-win=${win.id} ref=${rootRef} onKeyDown=${onKeyDown}>
    <div class="cab-toolbar" role="toolbar" aria-label="Cabinet">
      <${Button} variant="quiet" size="s" class="cab-nav" aria-label="Back" title="Back (Alt+Left)" disabled=${!back_} onClick=${back}><${Glyph} name="chevron-right" class="cab-nav__g cab-nav__g--back" /><//>
      <${Button} variant="quiet" size="s" class="cab-nav" aria-label="Forward" title="Forward (Alt+Right)" disabled=${!fwd_} onClick=${forward}><${Glyph} name="chevron-right" class="cab-nav__g" /><//>
      <${Button} variant="quiet" size="s" class="cab-nav" aria-label="Up" title="Up to the enclosing folder (Backspace)" disabled=${!inFolder || loc.path === '/'} onClick=${up}><${Glyph} name="chevron-right" class="cab-nav__g cab-nav__g--up" /><//>
      <nav class="cab-crumbs" aria-label="Path">
        ${crumbs.map((c, i) => html`${i > 0 && html`<span class="cab-crumbs__sep" aria-hidden="true">›</span>`}${c.path !== null && i < crumbs.length - 1
          ? html`<button type="button" class=${cx('cab-crumb', dropTarget === c.path && 'is-drop')} onClick=${() => goFolder(c.path)} ...${dropOn(c.path)}>${c.label}</button>`
          : html`<span class="cab-crumb is-current" aria-current="page">${c.label}</span>`}`)}
      </nav>
      <div class="cab-toolbar__actions">
        ${inFolder && html`<${Button} size="s" onClick=${newFolder} title="New folder (Ctrl+Shift+N)">New folder<//>`}
        ${inFolder && html`<${Button} size="s" onClick=${() => uploadInput.current?.click()}>Upload<//>`}
        ${isTrash && html`<${Button} size="s" variant="danger" disabled=${!trashCount} onClick=${emptyTrash}>Empty Trash<//>`}
        ${!isTrash && !searchOn && html`<${Segmented} size="s" label="View" value=${view} onChange=${changeView} options=${[{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }]} />`}
        ${!searchOn && html`<${MenuButton} label="Sort" size="s" variant="quiet" align="end" items=${sortMenu}>Sort<//>`}
        <${Button} size="s" variant="quiet" aria-pressed=${pane ? 'true' : 'false'} class=${cx('cab-panebtn', pane && 'is-on')} title="Show or hide the preview pane" onClick=${togglePane}>Preview<//>
        ${inFolder && html`<${SearchField} class="cab-search" value=${query} onChange=${setQuery} placeholder=${`Search ${loc.path === '/' ? 'Home' : baseName(loc.path)}`} label="Search this folder"
          onKeyDown=${(ev) => {
            if (ev.key === 'Enter' && shownRef.current.length) {
              ev.preventDefault();
              const first = selectedEntries()[0] || shownRef.current[0];
              open(first);
            } else if (ev.key === 'ArrowDown' && shownRef.current.length) {
              ev.preventDefault();
              filesRef.current?.focus();
              moveCursor(1, ev);
            }
          }} />`}
      </div>
    </div>
    <input type="file" multiple hidden ref=${uploadInput} onChange=${(ev) => {
      const files = [...ev.target.files];
      ev.target.value = '';
      upload(files);
    }} />
    <div class=${cx('cab-body', pane && 'cab-body--pane')}>
      <${Sidebar} label="Places" class="cab-side">
        <${SidebarHeading}>Places<//>
        ${PLACES.map((p) => html`<${SidebarItem}
          key=${p.path}
          label=${p.label}
          active=${inFolder && loc.path === p.path}
          class=${cx(dropTarget === p.path && 'is-drop')}
          onClick=${() => goFolder(p.path)}
          onContextMenu=${(ev) => sideMenu(ev, p.path)}
          ...${dropOn(p.path)}
        />`)}
        <${SidebarHeading}>Collections<//>
        <${SidebarItem} label="Starred" active=${loc.kind === 'starred'} onClick=${() => go({ kind: 'starred' })} />
        <${SidebarItem} label="Recent" active=${loc.kind === 'recent'} onClick=${() => go({ kind: 'recent' })} />
        <${SidebarItem} label="Trash" count=${trashCount} active=${isTrash} onClick=${() => go({ kind: 'trash' })} />
        ${usage && html`<div class="cab-usage">
          <${ProgressBar} value=${Math.min(1, usage.used / (usage.quota || 1))} label="Storage used" />
          <div class="cab-usage__text">${formatBytes(usage.used)} of ${formatBytes(usage.quota)} used${usage.trash ? html`<br />${formatBytes(usage.trash)} in the Trash` : null}</div>
        </div>`}
      <//>
      <div class=${cx('cab-main', dropWindow && 'is-dropzone')} ...${windowDrop}>
        <div
          class="cab-files"
          ref=${filesRef}
          tabindex="0"
          role="listbox"
          aria-multiselectable="true"
          aria-activedescendant=${cursor && shown.some((e) => keyOf(e) === cursor) ? itemId(cursor) : undefined}
          aria-label=${searchOn ? 'Search results' : 'Files'}
          onContextMenu=${areaMenu}
          onPointerDown=${onFilesPointerDown}
          onPointerMove=${onFilesPointerMove}
          onPointerUp=${onFilesPointerUp}
          onPointerCancel=${onFilesPointerUp}
        >
          ${body()}
          ${bandRect && html`<div class="cab-band" style=${{ left: `${bandRect.left}px`, top: `${bandRect.top}px`, width: `${bandRect.right - bandRect.left}px`, height: `${bandRect.bottom - bandRect.top}px` }}></div>`}
        </div>
        ${uploads.length > 0 && html`<div class="cab-uploads" aria-live="polite">
          ${uploads.map((u) => html`<div class="cab-upload" key=${u.id}>
            <span class="cab-ellipsis">${u.done ? 'Uploaded' : 'Uploading'} ${u.name}</span>
            <${ProgressBar} value=${u.progress} label=${`Upload of ${u.name}`} />
          </div>`)}
        </div>`}
        ${dropWindow && html`<div class="cab-dropnote" aria-hidden="true">Drop to put it in ${loc.path === '/' ? 'Home' : baseName(loc.path)}</div>`}
      </div>
      ${pane && html`<${PreviewPane} entry=${selList.length === 1 ? selList[0] : null} count=${selList.length}
        fallback=${selList.length === 1 ? html`<${KindIcon} entry=${selList[0]} big />` : null}
        details=${selList.length === 1 ? html`<dl class="cab-props cab-props--pane">
          <dt>Kind</dt><dd>${kindLabel(selList[0])}</dd>
          <dt>Size</dt><dd>${selList[0].type === 'dir' ? '—' : formatBytes(selList[0].size || 0)}</dd>
          <dt>${selList[0].trashId ? 'Deleted' : 'Modified'}</dt><dd>${when(selList[0].trashId ? selList[0].deletedAt : selList[0].mtime)}</dd>
          <dt>${selList[0].trashId ? 'Was in' : 'Where'}</dt><dd>${parentOf(selList[0].path) === '/' ? 'Home' : parentOf(selList[0].path)}</dd>
          ${selList[0].tags?.length ? html`<dt>Tags</dt><dd>${selList[0].tags.join(', ')}</dd>` : null}
        </dl>` : null} />`}
    </div>
    <div class="cab-status" role="status">
      <span>${searching ? 'Searching…' : searchOn ? `${shown.length} ${shown.length === 1 ? 'result' : 'results'}` : `${shown.length} ${shown.length === 1 ? 'item' : 'items'}`}</span>
      ${selList.length > 0 && html`<span>${selList.length} selected${selBytes ? ` · ${formatBytes(selBytes)}` : ''}</span>`}
      ${clip.paths.length > 0 && html`<span class="cab-dim">${clip.paths.length} ${clip.mode === 'cut' ? 'cut' : 'copied'}, ready to paste</span>`}
    </div>
    ${preview && html`<${Preview} entry=${preview} apps=${appsFor(preview)} os=${os} onClose=${() => {
      setPreview(null);
      filesRef.current?.focus();
    }} />`}
    ${props && html`<${Dialog} open=${true} title="Properties" onClose=${() => setProps(null)}
      footer=${html`<${Button} variant="primary" onClick=${() => setProps(null)}>Close<//>`}>
      <dl class="cab-props">
        <dt>Name</dt><dd>${props.entry.name}</dd>
        <dt>${props.entry.trashId ? 'Was in' : 'Location'}</dt><dd>${parentOf(props.entry.path) === '/' ? 'Home' : parentOf(props.entry.path)}</dd>
        <dt>Size</dt><dd>${props.entry.type === 'dir' ? (props.count === null ? '—' : `${props.count} ${props.count === 1 ? 'item' : 'items'}`) : `${formatBytes(props.entry.size || 0)} (${(props.entry.size || 0).toLocaleString()} bytes)`}</dd>
        <dt>Kind</dt><dd>${kindLabel(props.entry)}</dd>
        ${props.entry.ctime ? html`<dt>Created</dt><dd>${when(props.entry.ctime)}</dd>` : null}
        ${props.entry.trashId ? html`<dt>Deleted</dt><dd>${when(props.entry.deletedAt)}</dd>` : html`<dt>Modified</dt><dd>${when(props.entry.mtime)}</dd>`}
        ${!props.entry.trashId && html`<dt>Tags</dt><dd>${props.entry.tags?.length ? props.entry.tags.join(', ') : 'None'}</dd>
        <dt>Starred</dt><dd>${props.entry.starred ? 'Yes' : 'No'}</dd>`}
      </dl>
    <//>`}
  </div>`;
}
