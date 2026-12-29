// Commonplace: a commonplace book. Notes are Markdown files in /Notes; subfolders are notebooks.
import { html, useEffect, useMemo, useRef, useState } from '/os/lib.js';
import { api, clientId } from '/os/api.js';
import {
  Button,
  SearchField,
  Segmented,
  MenuButton,
  Sidebar,
  SidebarHeading,
  SidebarItem,
  ListView,
  EmptyState,
  SplitPane,
  Spinner,
  confirm,
  prompt,
  toast,
  showContextMenu,
  formatRelative,
} from '/ui/index.js';
import {
  renderMarkdown,
  tagsOf,
  wikiTargets,
  counts,
  outline,
  toggleTask,
  renameLinks,
  excerpt,
  snippet,
  listContinuation,
  exportHtml,
} from './md.js';

const ROOT = '/Notes';
const PIN_KEY = 'app.commonplace.pinned';
const SORT_KEY = 'app.commonplace.sort';
const MODE_KEY = 'app.commonplace.mode';
const OPEN_KEY = 'app.commonplace.open';
const SAVE_DELAY = 700;
const LIVE_PREVIEW_CHARS = 12000; // longer notes update the preview after a short pause

const enc = encodeURIComponent;
const baseName = (p) => p.slice(p.lastIndexOf('/') + 1);
const parentOf = (p) => p.slice(0, p.lastIndexOf('/')) || '/';
const titleOf = (p) => baseName(p).replace(/\.md$/i, '');
const bookLabel = (p) => (p === ROOT ? 'Unfiled' : p.slice(ROOT.length + 1));
const inside = (p, dir) => p === dir || p.startsWith(dir + '/');

function nameProblem(s, what = 'note') {
  const t = s.trim();
  if (!t) return `A ${what} needs a name.`;
  if (/[\\/]/.test(t)) return 'Names cannot contain / or \\.';
  if (/[[\]|]/.test(t)) return 'Names cannot contain [ ] or |, because links use them.';
  if (t.startsWith('.')) return 'Names cannot start with a dot.';
  if (/[\u0000-\u001f\u007f]/.test(t)) return 'Names cannot contain control characters.';
  if (new TextEncoder().encode(t).length > 200) return 'That name is too long.';
  return null;
}

async function readText(path) {
  const res = await api.request('GET', '/api/fs/read?path=' + enc(path), undefined, { raw: true });
  return res.text();
}

function todayPath() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${ROOT}/Daily/${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.md`;
}

function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function makeNote(entry, text) {
  return {
    path: entry.path,
    name: titleOf(entry.path),
    book: parentOf(entry.path),
    mtime: entry.mtime,
    text,
    lower: (titleOf(entry.path) + '\n' + text).toLowerCase(),
    tags: tagsOf(text),
    links: wikiTargets(text),
  };
}

function makeResolver(notes) {
  const byName = new Map();
  const byRel = new Map();
  for (const n of notes) {
    const k = n.name.toLowerCase();
    if (!byName.has(k) || n.book === ROOT) byName.set(k, n);
    byRel.set(n.path.slice(ROOT.length + 1).replace(/\.md$/i, '').toLowerCase(), n);
  }
  return (target) => {
    const t = String(target || '').trim().replace(/\.md$/i, '').replace(/^\/+/, '').toLowerCase();
    if (!t) return null;
    if (t.includes('/')) return byRel.get(t) || byRel.get(t.replace(/^notes\//, '')) || null;
    return byName.get(t) || null;
  };
}

export default function Commonplace({ win, os, args }) {
  const [notes, setNotes] = useState([]);
  const [books, setBooks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [view, setView] = useState({ kind: 'all' });
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState(os.settings.get(SORT_KEY) === 'title' ? 'title' : 'updated');
  const [mode, setMode] = useState(['edit', 'split', 'preview'].includes(os.settings.get(MODE_KEY)) ? os.settings.get(MODE_KEY) : 'split');
  const [pinned, setPinned] = useState(() => (Array.isArray(os.settings.get(PIN_KEY)) ? os.settings.get(PIN_KEY) : []));
  const [openPath, setOpenPath] = useState(null);
  const [text, setText] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [saveState, setSaveState] = useState('saved'); // saved | unsaved | saving | error | conflict
  const [saveError, setSaveError] = useState('');
  const [panel, setPanel] = useState('backlinks'); // backlinks | graph

  // Each window has its own origin, so two Commonplace windows in one tab still see each other's changes.
  const origin = useMemo(() => `${clientId}.${win.id}`.slice(0, 100), []);
  const mut = { headers: { 'X-Client-Id': origin } };
  // Which note each window shows, so a reload brings every window back to its own note.
  function remember(path) {
    const cur = os.settings.get(OPEN_KEY);
    const map = cur && typeof cur === 'object' && !Array.isArray(cur) ? { ...cur } : {};
    if (map[win.id] === path) return;
    delete map[win.id];
    map[win.id] = path;
    const keys = Object.keys(map);
    for (const k of keys.slice(0, Math.max(0, keys.length - 24))) delete map[k];
    os.settings.set(OPEN_KEY, map).catch(() => {});
  }
  const doc = useRef(null); // { path, text, saved, mtime, timer, running, again, force }
  const cache = useRef(new Map()); // path -> { mtime, text }
  const notesRef = useRef(notes);
  notesRef.current = notes;
  const pinnedRef = useRef(pinned);
  pinnedRef.current = pinned;
  const ta = useRef(null);
  const openToken = useRef(0);
  const refreshTimer = useRef(null);
  const refreshing = useRef(null);
  const refreshAgain = useRef(false);

  const resolve = useMemo(() => makeResolver(notes), [notes]);

  // ---------- loading ----------
  async function listTree() {
    const entries = [];
    const dirs = [];
    async function walk(dir) {
      let res;
      try {
        res = await api.get('/api/fs/list?path=' + enc(dir));
      } catch (err) {
        if (err.status === 404 && dir === ROOT) {
          await api.post('/api/fs/mkdir', { path: ROOT, parents: true }, mut);
          return;
        }
        throw err;
      }
      const subs = [];
      for (const e of res.entries) {
        if (e.type === 'dir') {
          if (e.name.startsWith('.')) continue;
          dirs.push(e.path);
          subs.push(walk(e.path));
        } else if (/\.md$/i.test(e.name)) entries.push(e);
      }
      await Promise.all(subs);
    }
    await walk(ROOT);
    return { entries, dirs };
  }

  async function refreshNow() {
    if (refreshing.current) {
      refreshAgain.current = true;
      return refreshing.current;
    }
    refreshing.current = (async () => {
      do {
        refreshAgain.current = false;
        try {
          const { entries, dirs } = await listTree();
          const list = await Promise.all(
            entries.map(async (e) => {
              let c = cache.current.get(e.path);
              if (!c || c.mtime < e.mtime) {
                try {
                  c = { mtime: e.mtime, text: await readText(e.path) };
                } catch {
                  c = { mtime: e.mtime, text: '' };
                }
                cache.current.set(e.path, c);
              }
              return makeNote({ ...e, mtime: Math.max(e.mtime, c.mtime) }, c.text);
            }),
          );
          setNotes(list);
          setBooks(dirs.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
          setLoadError(null);
          setLoaded(true);
          syncOpenDoc(list);
        } catch (err) {
          setLoadError(err.message);
          setLoaded(true);
        }
      } while (refreshAgain.current);
      refreshing.current = null;
    })();
    return refreshing.current;
  }

  function scheduleRefresh() {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(refreshNow, 250);
  }

  // After a refresh: follow changes made elsewhere to the open note, unless it has unsaved edits.
  function syncOpenDoc(list) {
    const d = doc.current;
    if (!d || d.running || d.text !== d.saved) return;
    const n = list.find((x) => x.path === d.path);
    if (!n) {
      if (inside(d.path, ROOT)) {
        closeDoc();
        toast(`“${titleOf(d.path)}” was moved or deleted somewhere else.`, { kind: 'info' });
      }
      return;
    }
    if (n.mtime > d.mtime && n.text !== d.text) {
      d.text = d.saved = n.text;
      d.mtime = n.mtime;
      setTextKeepCursor(n.text);
    } else if (n.mtime > d.mtime) d.mtime = n.mtime;
  }

  function setTextKeepCursor(t) {
    const el = ta.current;
    const focused = el && document.activeElement === el;
    const s = el?.selectionStart ?? 0;
    const e = el?.selectionEnd ?? 0;
    setText(t);
    if (focused) requestAnimationFrame(() => el.setSelectionRange(Math.min(s, t.length), Math.min(e, t.length)));
  }

  useEffect(() => {
    refreshNow();
    const offFs = os.events.on('fs.changed', (e) => {
      if (e.origin === origin) return;
      const paths = e.paths || [];
      if (!paths.some((p) => inside(p, ROOT) || inside(ROOT, p))) return;
      const d = doc.current;
      if (e.op === 'move' && d && paths.length >= 2 && inside(d.path, paths[0])) {
        d.path = paths[1] + d.path.slice(paths[0].length);
        setOpenPath(d.path);
        setTitleDraft(titleOf(d.path));
        remember(d.path);
      }
      scheduleRefresh();
    });
    const offPins = os.settings.on(PIN_KEY, (v) => setPinned(Array.isArray(v) ? v : []));
    const offClose = win.onBeforeClose(async () => {
      const d = doc.current;
      if (d) await saveDoc(d);
      if (d && (d.text !== d.saved || d.error)) return true; // the shell asks about unsaved work
      win.setDirty(false);
      return true;
    });
    return () => {
      offFs();
      offPins();
      offClose?.();
      clearTimeout(refreshTimer.current);
      const d = doc.current;
      if (d && d.text !== d.saved) saveDoc(d);
    };
  }, []);

  // Leaving the page (reload, sign-out, closing the tab): send the last edits with keepalive.
  useEffect(() => {
    const flush = () => {
      const d = doc.current;
      if (!d || d.text === d.saved) return;
      const q = d.running || d.force || d.mtime == null ? '&overwrite=1' : '&ifMtime=' + d.mtime;
      try {
        fetch('/api/fs/write?path=' + enc(d.path) + q, {
          method: 'PUT',
          keepalive: true,
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'studiolo', 'X-Client-Id': origin, 'Content-Type': 'text/plain;charset=utf-8' },
          body: d.text,
        }).catch(() => {});
      } catch {
        /* too big for keepalive: the debounced save already ran or will be asked about */
      }
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, []);

  // Open the note the shell passed (Cabinet, the command bar), or the last one.
  useEffect(() => {
    const p = args?.path;
    if (p && /\.md$/i.test(p)) openNote(p);
    else if (!doc.current) {
      const map = os.settings.get(OPEN_KEY);
      const last = map && typeof map === 'object' ? map[win.id] : null;
      if (typeof last === 'string' && last) openNote(last, { quiet: true });
    }
  }, [args?.path]);

  useEffect(() => {
    win.setTitle(openPath ? `Commonplace — ${titleOf(openPath)}` : 'Commonplace');
  }, [openPath]);

  // ---------- saving ----------
  function showState(d, state, message = '') {
    if (d !== doc.current) return;
    setSaveState(state);
    setSaveError(message);
    win.setDirty(state !== 'saved');
  }

  function saveDoc(d) {
    clearTimeout(d.timer);
    d.timer = null;
    if (d.running) {
      d.again = true;
      return d.running;
    }
    if (d.text === d.saved && !d.force) {
      showState(d, 'saved');
      return Promise.resolve();
    }
    d.running = (async () => {
      try {
        do {
          d.again = false;
          if (d.text === d.saved && !d.force) break;
          const body = d.text;
          showState(d, 'saving');
          const q = d.force || d.mtime == null ? '&overwrite=1' : '&ifMtime=' + d.mtime;
          const entry = await api.put('/api/fs/write?path=' + enc(d.path) + q, body, mut);
          d.force = false;
          d.mtime = entry.mtime;
          d.saved = body;
          d.error = null;
          cache.current.set(d.path, { mtime: entry.mtime, text: body });
          const note = makeNote(entry, body);
          setNotes((list) => (list.some((n) => n.path === d.path) ? list.map((n) => (n.path === d.path ? note : n)) : list));
        } while (d.again || d.text !== d.saved);
        showState(d, 'saved');
      } catch (err) {
        d.error = err;
        if (err.code === 'conflict') showState(d, 'conflict', 'This note was changed somewhere else since you opened it.');
        else showState(d, 'error', err.message);
      } finally {
        d.running = null;
      }
    })();
    return d.running;
  }

  function changed(next) {
    const d = doc.current;
    if (!d) return;
    d.text = next;
    setText(next);
    if (d.error && d.error.code === 'conflict') return; // wait for the person to choose
    clearTimeout(d.timer);
    d.timer = setTimeout(() => saveDoc(d), SAVE_DELAY);
    if (!d.running) showState(d, 'unsaved');
  }

  async function keepMine() {
    const d = doc.current;
    if (!d) return;
    d.error = null;
    d.force = true;
    await saveDoc(d);
  }

  async function loadTheirs() {
    const d = doc.current;
    if (!d) return;
    try {
      const st = await api.get('/api/fs/stat?path=' + enc(d.path));
      const t = await readText(d.path);
      d.text = d.saved = t;
      d.mtime = st.mtime;
      d.error = null;
      setText(t);
      showState(d, 'saved');
    } catch (err) {
      toast(`Could not load the other version: ${err.message}`, { kind: 'error' });
    }
  }

  // ---------- opening ----------
  function closeDoc() {
    doc.current = null;
    setOpenPath(null);
    setText('');
    setTitleDraft('');
    setSaveState('saved');
    win.setDirty(false);
  }

  async function openNote(path, { quiet = false, focus = false } = {}) {
    const old = doc.current;
    if (old && old.path === path) {
      if (focus) requestAnimationFrame(() => ta.current?.focus());
      return true;
    }
    const token = ++openToken.current;
    if (old) {
      await saveDoc(old);
      if (old.text !== old.saved && doc.current === old) {
        const why = old.error?.code === 'conflict' ? 'It was changed somewhere else.' : old.error?.message || 'The server did not answer.';
        const leave = await confirm({
          title: `“${titleOf(old.path)}” is not saved`,
          message: `${why} If you open another note now, your latest changes to this one are lost.`,
          confirmLabel: 'Discard my changes',
          cancelLabel: 'Stay here',
          danger: true,
        });
        if (!leave || token !== openToken.current) return false;
      }
    }
    let t;
    let st;
    try {
      st = await api.get('/api/fs/stat?path=' + enc(path));
      const c = cache.current.get(path);
      t = c && c.mtime === st.mtime ? c.text : await readText(path);
    } catch (err) {
      if (!quiet) toast(err.status === 404 ? `There is no note at ${path}.` : `Could not open the note: ${err.message}`, { kind: 'error' });
      return false;
    }
    if (token !== openToken.current) return false;
    doc.current = { path, text: t, saved: t, mtime: st.mtime, timer: null, running: null, again: false, force: false, error: null };
    setOpenPath(path);
    setText(t);
    setTitleDraft(titleOf(path));
    setSaveState('saved');
    setSaveError('');
    win.setDirty(false);
    remember(path);
    if (focus) requestAnimationFrame(() => ta.current?.focus());
    return true;
  }

  // ---------- notes ----------
  function folderForNew() {
    if (view.kind === 'book') return view.path;
    return ROOT;
  }

  async function createNote(name, folder = folderForNew(), body = null) {
    const path = `${folder}/${name.trim()}.md`;
    const initial = body ?? (view.kind === 'tag' ? `#${view.tag}\n\n` : '');
    try {
      if (folder !== ROOT) await api.post('/api/fs/mkdir', { path: folder, parents: true }, mut).catch((e) => {
        if (e.code !== 'exists') throw e;
      });
      await api.put('/api/fs/write?path=' + enc(path), initial, mut);
    } catch (err) {
      if (err.code === 'exists') toast(`There is already a note called “${name.trim()}” in ${bookLabel(folder)}.`, { kind: 'warning' });
      else toast(`Could not create the note: ${err.message}`, { kind: 'error' });
      return null;
    }
    await refreshNow();
    await openNote(path, { focus: true });
    if (initial && ta.current) requestAnimationFrame(() => ta.current?.setSelectionRange(initial.length, initial.length));
    return path;
  }

  async function newNote() {
    const name = await prompt({
      title: 'New note',
      label: 'Name',
      value: '',
      confirmLabel: 'Create',
      validate: (s) => nameProblem(s),
    });
    if (name) createNote(name);
  }

  async function openToday() {
    const path = todayPath();
    if (notesRef.current.some((n) => n.path === path)) return openNote(path, { focus: true });
    const heading = new Date().toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    try {
      await api.post('/api/fs/mkdir', { path: `${ROOT}/Daily`, parents: true }, mut).catch((e) => {
        if (e.code !== 'exists') throw e;
      });
      await api.put('/api/fs/write?path=' + enc(path), `# ${heading}\n\n`, mut).catch((e) => {
        if (e.code !== 'exists') throw e;
      });
    } catch (err) {
      toast(`Could not make today's note: ${err.message}`, { kind: 'error' });
      return;
    }
    await refreshNow();
    await openNote(path, { focus: true });
    requestAnimationFrame(() => {
      const el = ta.current;
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    });
  }

  async function setPins(next) {
    setPinned(next);
    try {
      await os.settings.set(PIN_KEY, next);
    } catch (err) {
      toast(`Could not save the pins: ${err.message}`, { kind: 'error' });
    }
  }
  const isPinned = (path) => pinned.includes(path);
  function togglePin(path) {
    const cur = pinnedRef.current;
    setPins(cur.includes(path) ? cur.filter((p) => p !== path) : [...cur, path]);
  }
  function movePins(from, to) {
    const cur = pinnedRef.current;
    if (!cur.some((p) => inside(p, from))) return;
    setPins(cur.map((p) => (inside(p, from) ? to + p.slice(from.length) : p)));
  }

  async function renameNote(path, newName) {
    const name = newName.trim();
    const problem = nameProblem(name);
    if (problem) {
      toast(problem, { kind: 'warning' });
      return false;
    }
    if (name === titleOf(path)) return true;
    const to = `${parentOf(path)}/${name}.md`;
    const d = doc.current && doc.current.path === path ? doc.current : null;
    if (d) await saveDoc(d);
    const before = notesRef.current;
    const oldResolve = makeResolver(before);
    try {
      await api.post('/api/fs/move', { from: path, to }, mut);
    } catch (err) {
      toast(err.code === 'exists' ? `There is already a note called “${name}” there.` : `Could not rename: ${err.message}`, { kind: 'error' });
      return false;
    }
    if (d) {
      d.path = to;
      if (doc.current === d) {
        setOpenPath(to);
        setTitleDraft(name);
        remember(to);
      }
    }
    cache.current.delete(path);
    movePins(path, to);
    // Rewrite [[links]] in other notes that pointed at the old name.
    const isOld = (t) => oldResolve(t)?.path === path;
    let fixed = 0;
    const skipped = [];
    for (const n of before) {
      if (n.path === path) continue;
      const open = doc.current && doc.current.path === n.path ? doc.current : null;
      if (open) {
        // The note in the editor: change its text in place, so the autosave writes it with the typing.
        const next = renameLinks(open.text, isOld, name);
        if (next !== open.text) {
          changed(next);
          fixed++;
        }
        continue;
      }
      if (!n.links.some(isOld)) continue;
      const next = renameLinks(n.text, isOld, name);
      if (next === n.text) continue;
      try {
        await api.put(`/api/fs/write?path=${enc(n.path)}&ifMtime=${n.mtime}`, next, mut);
        fixed++;
      } catch {
        skipped.push(n.name);
      }
    }
    await refreshNow();
    if (fixed) toast(`Renamed. Updated links in ${fixed} ${fixed === 1 ? 'note' : 'notes'}.`, { kind: 'success' });
    if (skipped.length) {
      toast(`Links in ${skipped.map((x) => `“${x}”`).join(', ')} still use the old name, because ${skipped.length === 1 ? 'that note' : 'those notes'} changed meanwhile.`, { kind: 'warning', timeout: 0 });
    }
    return true;
  }

  async function commitTitle() {
    const d = doc.current;
    if (!d) return;
    const ok = await renameNote(d.path, titleDraft);
    if (!ok) setTitleDraft(titleOf(doc.current?.path || d.path));
  }

  async function renameNotePrompt(n) {
    const name = await prompt({ title: 'Rename note', label: 'Name', value: n.name, confirmLabel: 'Rename', validate: (s) => nameProblem(s) });
    if (name) renameNote(n.path, name);
  }

  async function moveNote(n, folder) {
    if (n.book === folder) return;
    const to = `${folder}/${baseName(n.path)}`;
    const d = doc.current && doc.current.path === n.path ? doc.current : null;
    if (d) await saveDoc(d);
    try {
      await api.post('/api/fs/move', { from: n.path, to }, mut);
    } catch (err) {
      toast(err.code === 'exists' ? `${bookLabel(folder)} already has a note called “${n.name}”.` : `Could not move the note: ${err.message}`, { kind: 'error' });
      return;
    }
    if (d) {
      d.path = to;
      if (doc.current === d) {
        setOpenPath(to);
        remember(to);
      }
    }
    cache.current.delete(n.path);
    movePins(n.path, to);
    await refreshNow();
    toast(`Moved “${n.name}” to ${bookLabel(folder)}.`, { kind: 'success' });
  }

  async function deleteNote(n) {
    const ok = await confirm({
      title: `Delete “${n.name}”?`,
      message: 'The note moves to the Trash. You can undo this right after.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    const wasOpen = doc.current && doc.current.path === n.path;
    if (wasOpen) await saveDoc(doc.current);
    const at = visible.findIndex((x) => x.path === n.path);
    const neighbour = at >= 0 ? visible[at + 1] || visible[at - 1] : null;
    const wasPinned = pinnedRef.current.includes(n.path);
    let item;
    try {
      item = await api.post('/api/fs/trash', { path: n.path }, mut);
    } catch (err) {
      toast(`Could not delete the note: ${err.message}`, { kind: 'error' });
      return;
    }
    if (wasOpen) closeDoc();
    if (wasPinned) setPins(pinnedRef.current.filter((p) => p !== n.path));
    cache.current.delete(n.path);
    await refreshNow();
    if (wasOpen && neighbour && !doc.current) openNote(neighbour.path, { quiet: true });
    toast(`“${n.name}” moved to the Trash.`, {
      timeout: 8000,
      action: {
        label: 'Undo',
        onClick: async () => {
          try {
            const r = await api.post('/api/fs/restore', { id: item.id }, mut);
            if (wasPinned) setPins([...pinnedRef.current.filter((p) => p !== r.path), r.path]);
            await refreshNow();
            if (wasOpen) openNote(r.path);
            toast(`“${titleOf(r.path)}” is back.`, { kind: 'success' });
          } catch (err) {
            toast(`Could not bring it back: ${err.message}`, { kind: 'error' });
          }
        },
      },
    });
  }

  function exportNote(n, kind) {
    const isOpen = doc.current && doc.current.path === n.path;
    const body = isOpen ? doc.current.text : n.text;
    if (kind === 'md') download(`${n.name}.md`, 'text/markdown;charset=utf-8', body);
    else download(`${n.name}.html`, 'text/html;charset=utf-8', exportHtml(n.name, body));
  }

  // ---------- notebooks ----------
  async function newNotebook(parent = ROOT) {
    const name = await prompt({
      title: parent === ROOT ? 'New notebook' : `New notebook in ${bookLabel(parent)}`,
      label: 'Name',
      value: '',
      confirmLabel: 'Create',
      validate: (s) => nameProblem(s, 'notebook'),
    });
    if (!name) return;
    const path = `${parent}/${name.trim()}`;
    try {
      await api.post('/api/fs/mkdir', { path, parents: true }, mut);
    } catch (err) {
      toast(err.code === 'exists' ? `There is already a notebook called “${name.trim()}”.` : `Could not create the notebook: ${err.message}`, { kind: 'error' });
      return;
    }
    await refreshNow();
    setView({ kind: 'book', path });
  }

  async function renameNotebook(path) {
    const name = await prompt({ title: 'Rename notebook', label: 'Name', value: baseName(path), confirmLabel: 'Rename', validate: (s) => nameProblem(s, 'notebook') });
    if (!name || name.trim() === baseName(path)) return;
    const to = `${parentOf(path)}/${name.trim()}`;
    const d = doc.current;
    if (d && inside(d.path, path)) await saveDoc(d);
    try {
      await api.post('/api/fs/move', { from: path, to }, mut);
    } catch (err) {
      toast(err.code === 'exists' ? `There is already a notebook called “${name.trim()}”.` : `Could not rename the notebook: ${err.message}`, { kind: 'error' });
      return;
    }
    if (d && inside(d.path, path)) {
      d.path = to + d.path.slice(path.length);
      if (doc.current === d) {
        setOpenPath(d.path);
        remember(d.path);
      }
    }
    for (const k of [...cache.current.keys()]) if (inside(k, path)) cache.current.delete(k);
    movePins(path, to);
    if (view.kind === 'book' && inside(view.path, path)) setView({ kind: 'book', path: to + view.path.slice(path.length) });
    await refreshNow();
  }

  async function deleteNotebook(path) {
    const count = notesRef.current.filter((n) => inside(n.path, path)).length;
    const ok = await confirm({
      title: `Delete the notebook “${bookLabel(path)}”?`,
      message: count ? `It and its ${count} ${count === 1 ? 'note' : 'notes'} move to the Trash. You can undo this right after.` : 'The empty notebook moves to the Trash.',
      confirmLabel: 'Delete notebook',
      danger: true,
    });
    if (!ok) return;
    const d = doc.current;
    const wasOpen = d && inside(d.path, path);
    if (wasOpen) await saveDoc(d);
    let item;
    try {
      item = await api.post('/api/fs/trash', { path }, mut);
    } catch (err) {
      toast(`Could not delete the notebook: ${err.message}`, { kind: 'error' });
      return;
    }
    const openPathBefore = wasOpen ? d.path : null;
    const pinsInside = pinnedRef.current.filter((p) => inside(p, path));
    if (wasOpen) closeDoc();
    if (pinsInside.length) setPins(pinnedRef.current.filter((p) => !inside(p, path)));
    if (view.kind === 'book' && inside(view.path, path)) setView({ kind: 'all' });
    await refreshNow();
    toast(`The notebook “${bookLabel(path)}” moved to the Trash.`, {
      timeout: 8000,
      action: {
        label: 'Undo',
        onClick: async () => {
          try {
            const r = await api.post('/api/fs/restore', { id: item.id }, mut);
            const back = (p) => r.path + p.slice(path.length);
            if (pinsInside.length) setPins([...pinnedRef.current, ...pinsInside.map(back)]);
            await refreshNow();
            setView({ kind: 'book', path: r.path });
            if (openPathBefore) openNote(back(openPathBefore));
            toast(`The notebook “${bookLabel(r.path)}” is back.`, { kind: 'success' });
          } catch (err) {
            toast(`Could not bring it back: ${err.message}`, { kind: 'error' });
          }
        },
      },
    });
  }

  // ---------- editor ----------
  function edit(fn) {
    const el = ta.current;
    if (!el) return;
    el.focus();
    const s = el.selectionStart;
    const e = el.selectionEnd;
    const v = el.value;
    const r = fn(v, s, e);
    if (!r) return;
    el.setSelectionRange(r.from, r.to);
    const ok = document.execCommand('insertText', false, r.insert);
    if (!ok) {
      el.setRangeText(r.insert, r.from, r.to, 'end');
      changed(el.value);
    }
    if (r.select) el.setSelectionRange(r.select[0], r.select[1]);
  }

  function wrap(before, after, placeholder) {
    edit((v, s, e) => {
      const sel = v.slice(s, e);
      if (sel && v.slice(s - before.length, s) === before && v.slice(e, e + after.length) === after) {
        return { from: s - before.length, to: e + after.length, insert: sel, select: [s - before.length, e - before.length] };
      }
      const inner = sel || placeholder;
      return { from: s, to: e, insert: before + inner + after, select: [s + before.length, s + before.length + inner.length] };
    });
  }

  // Bold (2 stars) and italic (1 star) share one run of stars around the text, so they
  // combine (***fox***) and each one toggles off without taking the other with it.
  function emphasis(weight, placeholder) {
    edit((v, s, e) => {
      let a = s;
      let b = e;
      // A selection that already includes its stars counts them as part of the run.
      while (a < b && v[a] === '*') a++;
      while (b > a && v[b - 1] === '*') b--;
      if (a === b) { a = s; b = e; }
      let left = 0;
      while (a - left > 0 && v[a - left - 1] === '*') left++;
      let right = 0;
      while (b + right < v.length && v[b + right] === '*') right++;
      const run = Math.min(left, right, 3);
      if (a === b && run === 0) {
        const marks = '*'.repeat(weight);
        return { from: s, to: e, insert: marks + placeholder + marks, select: [s + weight, s + weight + placeholder.length] };
      }
      const has = weight === 2 ? run >= 2 : run === 1 || run === 3;
      const next = has ? run - weight : run + weight;
      const marks = '*'.repeat(next);
      const inner = v.slice(a, b);
      return { from: a - run, to: b + run, insert: marks + inner + marks, select: [a - run + next, a - run + next + inner.length] };
    });
  }

  function linePrefix(prefix, { heading = false } = {}) {
    edit((v, s, e) => {
      const start = v.lastIndexOf('\n', s - 1) + 1;
      let end = v.indexOf('\n', e > s && v[e - 1] === '\n' ? e - 1 : e);
      if (end < 0) end = v.length;
      const lines = v.slice(start, end).split('\n');
      const strip = heading ? /^#{1,6}\s+/ : null;
      const all = lines.every((l) => (strip ? strip.test(l) : l.startsWith(prefix)));
      const next = lines.map((l) => {
        if (all) return strip ? l.replace(strip, '') : l.slice(prefix.length);
        if (strip) return prefix + l.replace(strip, '');
        return prefix + l;
      });
      const insert = next.join('\n');
      return { from: start, to: end, insert, select: [start + insert.length, start + insert.length] };
    });
  }

  const tools = [
    { id: 'bold', glyph: 'B', label: 'Bold (Ctrl+B)', run: () => emphasis(2, 'bold text') },
    { id: 'italic', glyph: 'I', label: 'Italic (Ctrl+I)', run: () => emphasis(1, 'italic text') },
    { id: 'heading', glyph: 'H', label: 'Heading', run: () => linePrefix('## ', { heading: true }) },
    '-',
    { id: 'bullets', glyph: 'List', label: 'Bullet list', run: () => linePrefix('- ') },
    { id: 'tasks', glyph: 'Tasks', label: 'Checklist', run: () => linePrefix('- [ ] ') },
    { id: 'quote', glyph: 'Quote', label: 'Quote', run: () => linePrefix('> ') },
    { id: 'code', glyph: 'Code', label: 'Code', run: codeTool },
    '-',
    { id: 'link', glyph: 'Link', label: 'Link', run: linkTool },
    { id: 'wikilink', glyph: '[[ ]]', label: 'Link to a note', run: () => wrap('[[', ']]', 'Note name') },
  ];

  function codeTool() {
    edit((v, s, e) => {
      const sel = v.slice(s, e);
      if (sel.includes('\n')) {
        const insert = '```\n' + sel.replace(/\n$/, '') + '\n```\n';
        return { from: s, to: e, insert, select: [s + 4, s + 4 + sel.replace(/\n$/, '').length] };
      }
      const inner = sel || 'code';
      return { from: s, to: e, insert: '`' + inner + '`', select: [s + 1, s + 1 + inner.length] };
    });
  }

  function linkTool() {
    edit((v, s, e) => {
      const sel = v.slice(s, e) || 'link text';
      const insert = `[${sel}](https://)`;
      const urlAt = s + sel.length + 3;
      return { from: s, to: e, insert, select: [urlAt, urlAt + 8] };
    });
  }

  function onEditorKey(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && !e.altKey && !e.shiftKey && (e.key === 'b' || e.key === 'B')) {
      e.preventDefault();
      emphasis(2, 'bold text');
    } else if (mod && !e.altKey && !e.shiftKey && (e.key === 'i' || e.key === 'I')) {
      e.preventDefault();
      emphasis(1, 'italic text');
    } else if (mod && !e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      if (doc.current) saveDoc(doc.current);
    } else if (e.key === 'Enter' && !mod && !e.shiftKey && !e.altKey && !e.isComposing) {
      const el = e.currentTarget;
      if (el.selectionStart !== el.selectionEnd) return;
      const v = el.value;
      const at = el.selectionStart;
      const start = v.lastIndexOf('\n', at - 1) + 1;
      const c = listContinuation(v.slice(start, at));
      if (!c) return;
      e.preventDefault();
      if (c.end) edit(() => ({ from: start, to: at, insert: '' }));
      else edit((vv, s) => ({ from: s, to: s, insert: c.insert }));
    }
  }

  function jumpTo(offset) {
    if (mode === 'preview') {
      setMode('split');
    }
    requestAnimationFrame(() => {
      const el = ta.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(offset, offset);
      const lines = el.value.slice(0, offset).split('\n').length - 1;
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 20;
      el.scrollTop = Math.max(0, lines * lh - el.clientHeight / 3);
    });
  }

  async function followLink(target) {
    const found = resolve(target);
    if (found) return openNote(found.path);
    const ok = await confirm({
      title: `Create “${target}”?`,
      message: 'No note has that name yet. Make a new, empty note with it?',
      confirmLabel: 'Create note',
    });
    if (!ok) return;
    let folder = doc.current ? parentOf(doc.current.path) : ROOT;
    let name = target;
    if (target.includes('/')) {
      folder = `${ROOT}/${target.slice(0, target.lastIndexOf('/'))}`.replace(/\/Notes\/Notes(\/|$)/, '/Notes$1');
      name = target.slice(target.lastIndexOf('/') + 1);
    }
    if (!inside(folder, ROOT)) folder = ROOT;
    const problem = nameProblem(name);
    if (problem) return toast(problem, { kind: 'warning' });
    createNote(name, folder, '');
  }

  function onPreviewClick(e) {
    const box = e.target.closest?.('input.cp-task');
    if (box) {
      e.preventDefault();
      const n = Number(box.dataset.task);
      const d = doc.current;
      if (!d || !Number.isFinite(n)) return;
      changed(toggleTask(d.text, n));
      return;
    }
    const wl = e.target.closest?.('a.cp-wikilink');
    if (wl) {
      e.preventDefault();
      followLink(wl.dataset.note || wl.textContent);
      return;
    }
    const tg = e.target.closest?.('a.cp-tag');
    if (tg) {
      e.preventDefault();
      setView({ kind: 'tag', tag: tg.dataset.tag });
      setQuery('');
      return;
    }
    const a = e.target.closest?.('a[href]');
    if (a) {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('#') || /^(https?:|mailto:)/i.test(href)) {
        if (href === '#') e.preventDefault();
        return;
      }
      e.preventDefault();
      let p = href;
      try {
        p = decodeURI(href);
      } catch {
        /* as written */
      }
      if (!p.startsWith('/')) p = `${doc.current ? parentOf(doc.current.path) : ROOT}/${p}`;
      if (/\.md$/i.test(p)) openNote(p);
      else os.openFile(p);
    }
  }

  // ---------- derived ----------
  const current = openPath ? notes.find((n) => n.path === openPath) : null;
  const liveTags = useMemo(() => tagsOf(text), [text]);
  const tagCounts = useMemo(() => {
    const m = new Map();
    for (const n of notes) for (const t of n.path === openPath ? liveTags : n.tags) m.set(t, (m.get(t) || 0) + 1);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [notes, openPath, liveTags]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const visible = useMemo(() => {
    let list = notes;
    if (view.kind === 'book') list = list.filter((n) => n.book === view.path);
    else if (view.kind === 'tag') list = list.filter((n) => (n.path === openPath ? liveTags : n.tags).includes(view.tag));
    else if (view.kind === 'pinned') list = list.filter((n) => pinned.includes(n.path));
    if (words.length) list = list.filter((n) => words.every((w) => n.lower.includes(w)));
    const pin = new Set(pinned);
    return [...list].sort((a, b) => {
      const pa = pin.has(a.path) ? 0 : 1;
      const pb = pin.has(b.path) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      if (sort === 'title') return a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true });
      return b.mtime - a.mtime || a.name.localeCompare(b.name);
    });
  }, [notes, view, query, sort, pinned, openPath, liveTags]);

  // Long notes render the preview a moment after typing stops, so every key press stays quick.
  const [lateText, setLateText] = useState('');
  const lastPreviewPath = useRef(null);
  useEffect(() => {
    if (lastPreviewPath.current !== openPath || text.length < LIVE_PREVIEW_CHARS) {
      lastPreviewPath.current = openPath;
      setLateText(text);
      return undefined;
    }
    const t = setTimeout(() => setLateText(text), 250);
    return () => clearTimeout(t);
  }, [text, openPath]);
  const previewSource = text.length < LIVE_PREVIEW_CHARS ? text : lateText;
  const previewHtml = useMemo(
    () => (openPath && mode !== 'edit' ? renderMarkdown(previewSource, { resolve, folder: parentOf(openPath) }) : ''),
    [previewSource, resolve, mode, openPath],
  );
  const stats = useMemo(() => counts(text), [text]);
  const heads = useMemo(() => outline(text), [text]);
  const backlinks = useMemo(() => {
    if (!openPath) return [];
    const out = [];
    for (const n of notes) {
      if (n.path === openPath) continue;
      if (!n.links.some((t) => resolve(t)?.path === openPath)) continue;
      const line = n.text.split('\n').find((l) => [...l.matchAll(/\[\[([^\[\]|\n]+?)(?:\|[^\[\]\n]+?)?\]\]/g)].some((m) => resolve(m[1])?.path === openPath)) || '';
      out.push({ note: n, line: line.replace(/^\s*([-*+>]|#+)\s+/, '').trim() });
    }
    return out.sort((a, b) => a.note.name.localeCompare(b.note.name));
  }, [notes, openPath, resolve]);

  // A small graph: this note, the notes it links to, the notes that link here, and links among them.
  const graph = useMemo(() => {
    if (!openPath || panel !== 'graph') return null;
    const nodes = new Map();
    const add = (key, label, kind) => {
      if (!nodes.has(key) && nodes.size < 17) nodes.set(key, { key, label, kind });
      return nodes.has(key);
    };
    add(openPath, titleOf(openPath), 'self');
    for (const t of wikiTargets(text)) {
      const n = resolve(t);
      if (n) add(n.path, n.name, 'out');
      else add('missing:' + t.toLowerCase(), t, 'missing');
    }
    for (const b of backlinks) {
      if (nodes.has(b.note.path)) nodes.get(b.note.path).kind = nodes.get(b.note.path).kind === 'out' ? 'both' : nodes.get(b.note.path).kind;
      else add(b.note.path, b.note.name, 'in');
    }
    const list = [...nodes.values()];
    const W = 640;
    const H = 230;
    const others = list.slice(1);
    const rx = W / 2 - 90; // room for a label on each side
    const ry = H / 2 - 30;
    list[0].x = W / 2;
    list[0].y = H / 2;
    others.forEach((n, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, others.length);
      n.x = W / 2 + Math.cos(a) * rx;
      n.y = H / 2 + Math.sin(a) * ry;
    });
    const edges = others.map((n) => ({ a: list[0], b: n, kind: n.kind }));
    const byPath = new Map(others.filter((n) => !n.key.startsWith('missing:')).map((n) => [n.key, n]));
    for (const n of others) {
      const note = notes.find((x) => x.path === n.key);
      if (!note) continue;
      for (const t of note.links) {
        const m = resolve(t);
        const other = m && byPath.get(m.path);
        if (other && other !== n && other.key > n.key) edges.push({ a: n, b: other, kind: 'side' });
      }
    }
    return { nodes: list, edges, W, H };
  }, [openPath, panel, text, resolve, backlinks, notes]);

  // ---------- menus ----------
  const bookTargets = [ROOT, ...books];
  function moveItems(n) {
    return bookTargets.map((b) => ({ label: bookLabel(b), checked: n.book === b, disabled: n.book === b, onClick: () => moveNote(n, b) }));
  }
  function noteMenu(n) {
    return [
      { label: 'Open', onClick: () => openNote(n.path, { focus: true }) },
      { label: isPinned(n.path) ? 'Unpin' : 'Pin to the top', onClick: () => togglePin(n.path) },
      { label: 'Rename…', onClick: () => renameNotePrompt(n) },
      { label: 'Move to', items: moveItems(n) },
      { label: 'Export', items: [{ label: 'Markdown (.md)', onClick: () => exportNote(n, 'md') }, { label: 'Web page (.html)', onClick: () => exportNote(n, 'html') }] },
      '-',
      { label: 'Delete…', icon: 'trash', danger: true, onClick: () => deleteNote(n) },
    ];
  }
  function bookMenu(path) {
    if (path === ROOT) return [{ label: 'New notebook…', onClick: () => newNotebook(ROOT) }];
    return [
      { label: 'New note here…', onClick: () => { setView({ kind: 'book', path }); newNoteIn(path); } },
      { label: 'New notebook inside…', onClick: () => newNotebook(path) },
      { label: 'Rename…', onClick: () => renameNotebook(path) },
      '-',
      { label: 'Delete notebook…', icon: 'trash', danger: true, onClick: () => deleteNotebook(path) },
    ];
  }
  async function newNoteIn(folder) {
    const name = await prompt({ title: `New note in ${bookLabel(folder)}`, label: 'Name', value: '', confirmLabel: 'Create', validate: (s) => nameProblem(s) });
    if (name) createNote(name, folder);
  }

  // ---------- render ----------
  const openNoteObj = current || (openPath ? { path: openPath, name: titleOf(openPath), book: parentOf(openPath), text, tags: liveTags, links: [] } : null);
  const listTitle =
    view.kind === 'book' ? bookLabel(view.path) : view.kind === 'tag' ? `#${view.tag}` : view.kind === 'pinned' ? 'Pinned' : 'All notes';
  const stateText = {
    saved: 'Saved',
    unsaved: 'Edited',
    saving: 'Saving…',
    error: 'Not saved',
    conflict: 'Not saved',
  }[saveState];

  const left = html`<div class="cp-left">
    <div class="cp-left__top">
      <${Button} size="s" variant="primary" onClick=${newNote}>New note<//>
      <${Button} size="s" onClick=${openToday} title="Open or create today's note in Daily">Today<//>
    </div>
    <${Sidebar} label="Notebooks and tags">
      <${SidebarItem} label="All notes" count=${notes.length} active=${view.kind === 'all'} onClick=${() => setView({ kind: 'all' })} />
      ${pinned.length
        ? html`<${SidebarItem} label="Pinned" count=${notes.filter((n) => pinned.includes(n.path)).length} active=${view.kind === 'pinned'} onClick=${() => setView({ kind: 'pinned' })} />`
        : null}
      <div class="cp-heading-row">
        <${SidebarHeading}>Notebooks<//>
        <button type="button" class="cp-mini" title="New notebook" aria-label="New notebook" onClick=${() => newNotebook(ROOT)}>+</button>
      </div>
      ${bookTargets.map((b) => {
        const depth = b === ROOT ? 0 : b.slice(ROOT.length + 1).split('/').length - 1;
        return html`<${SidebarItem}
          key=${b}
          class=${'cp-book' + (depth ? ' cp-book--d' + Math.min(depth, 3) : '')}
          label=${b === ROOT ? 'Unfiled' : baseName(b)}
          title=${b === ROOT ? 'Notes directly in /Notes' : b}
          count=${notes.filter((n) => n.book === b).length}
          active=${view.kind === 'book' && view.path === b}
          onClick=${() => setView({ kind: 'book', path: b })}
          onContextMenu=${(e) => {
            e.preventDefault();
            showContextMenu(e, bookMenu(b));
          }}
          onDragOver=${(e) => {
            if (e.dataTransfer?.types?.includes('application/x-commonplace-note')) {
              e.preventDefault();
              e.currentTarget.classList.add('cp-drop');
            }
          }}
          onDragLeave=${(e) => e.currentTarget.classList.remove('cp-drop')}
          onDrop=${(e) => {
            e.currentTarget.classList.remove('cp-drop');
            const p = e.dataTransfer?.getData('application/x-commonplace-note');
            const n = p && notesRef.current.find((x) => x.path === p);
            if (n) {
              e.preventDefault();
              moveNote(n, b);
            }
          }}
        />`;
      })}
      ${view.kind === 'book' && view.path !== ROOT
        ? html`<div class="cp-book-actions">
            <${MenuButton} size="s" variant="quiet" label="Notebook actions" items=${() => bookMenu(view.path)}>Notebook…<//>
          </div>`
        : null}
      <${SidebarHeading}>Tags<//>
      ${tagCounts.length
        ? tagCounts.map(
            ([t, c]) => html`<${SidebarItem}
              key=${'tag:' + t}
              class="cp-tagitem"
              label=${'#' + t}
              count=${c}
              active=${view.kind === 'tag' && view.tag === t}
              onClick=${() => setView({ kind: 'tag', tag: t })}
            />`,
          )
        : html`<p class="cp-hint">Write #word in a note to tag it.</p>`}
    <//>
  </div>`;

  const middle = html`<div class="cp-middle">
    <div class="cp-middle__head">
      <div class="cp-middle__title">
        <h2>${listTitle}</h2>
        <${MenuButton}
          size="s"
          variant="quiet"
          align="end"
          label="Sort notes"
          items=${[
            { label: 'Last updated', checked: sort === 'updated', onClick: () => { setSort('updated'); os.settings.set(SORT_KEY, 'updated').catch(() => {}); } },
            { label: 'Title', checked: sort === 'title', onClick: () => { setSort('title'); os.settings.set(SORT_KEY, 'title').catch(() => {}); } },
          ]}
        >${sort === 'title' ? 'By title' : 'By date'}<//>
      </div>
      <${SearchField} value=${query} onChange=${setQuery} placeholder="Search notes" label="Search notes" />
    </div>
    ${!loaded
      ? html`<div class="cp-center"><${Spinner} /></div>`
      : loadError
        ? html`<div class="cp-center cp-error"><p>Could not load your notes: ${loadError}</p><${Button} size="s" onClick=${refreshNow}>Try again<//></div>`
        : visible.length === 0
          ? html`<${EmptyState}
              title=${words.length ? 'No notes match your search' : view.kind === 'tag' ? 'No notes with this tag' : 'No notes here yet'}
              text=${words.length ? 'Try fewer or different words.' : 'A note is a Markdown file in your Notes folder.'}
              action=${words.length ? { label: 'Clear search', onClick: () => setQuery('') } : { label: 'New note', onClick: newNote }}
            />`
          : html`<${ListView}
              class="cp-list"
              label="Notes"
              items=${visible}
              getKey=${(n) => n.path}
              selection=${openPath ? [openPath] : []}
              onSelectionChange=${(keys) => keys[0] && openNote(keys[0])}
              onOpen=${(n) => openNote(n.path, { focus: true })}
              onItemContextMenu=${(e, n) => showContextMenu(e, noteMenu(n))}
              renderItem=${(n) => html`<div
                class="cp-item"
                draggable="true"
                onDragStart=${(e) => {
                  e.dataTransfer.setData('application/x-commonplace-note', n.path);
                  e.dataTransfer.effectAllowed = 'move';
                }}
              >
                <div class="cp-item__title">
                  ${pinned.includes(n.path) ? html`<span class="cp-pin" title="Pinned" role="img" aria-label="Pinned"></span>` : null}
                  <span class="cp-item__name">${n.name}</span>
                </div>
                <div class="cp-item__text">${words.length ? snippet(n.text, words) : excerpt(n.text) || 'Empty note'}</div>
                <div class="cp-item__meta">
                  <span>${formatRelative(n.mtime)}</span>
                  ${view.kind !== 'book' && n.book !== ROOT ? html`<span class="cp-item__book">${bookLabel(n.book)}</span>` : null}
                </div>
              </div>`}
            />`}
  </div>`;

  const editor = !openNoteObj
    ? html`<div class="cp-editor cp-editor--empty">
        <${EmptyState}
          title=${notes.length ? 'Pick a note, or start a new one' : 'Your commonplace book is empty'}
          text="Notes link to each other with [[double brackets]] and gather under #tags."
          action=${{ label: 'New note', onClick: newNote }}
        />
      </div>`
    : html`<div class="cp-editor">
        <div class="cp-editor__head">
          <input
            class="cp-title"
            aria-label="Note title (renames the file)"
            title="The title is the file name. Press Enter to rename."
            value=${titleDraft}
            onInput=${(e) => setTitleDraft(e.currentTarget.value)}
            onKeyDown=${(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.blur();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setTitleDraft(titleOf(openPath));
                requestAnimationFrame(() => ta.current?.focus());
              }
            }}
            onBlur=${commitTitle}
          />
          <${Button}
            size="s"
            variant="quiet"
            class=${'cp-pinbtn' + (isPinned(openPath) ? ' is-on' : '')}
            aria-pressed=${isPinned(openPath) ? 'true' : 'false'}
            title=${isPinned(openPath) ? 'Unpin: stop keeping this note at the top' : 'Pin: keep this note at the top of the list'}
            onClick=${() => togglePin(openPath)}
          ><span class="cp-pin" aria-hidden="true"></span>${isPinned(openPath) ? 'Pinned' : 'Pin'}<//>
          <${Segmented}
            size="s"
            label="View"
            value=${mode}
            onChange=${(m) => {
              setMode(m);
              os.settings.set(MODE_KEY, m).catch(() => {});
            }}
            options=${[
              { value: 'edit', label: 'Edit' },
              { value: 'split', label: 'Split' },
              { value: 'preview', label: 'Preview' },
            ]}
          />
          <${MenuButton} size="s" variant="quiet" align="end" label="Note actions" items=${() => noteMenu(openNoteObj)}>More<//>
        </div>
        <div class="cp-toolbar" role="toolbar" aria-label="Formatting">
          ${tools.map((t, i) =>
            t === '-'
              ? html`<span key=${'sep' + i} class="cp-toolbar__sep" />`
              : html`<button
                  key=${t.id}
                  type="button"
                  class=${'cp-tool cp-tool--' + t.id}
                  title=${t.label}
                  aria-label=${t.label}
                  disabled=${mode === 'preview'}
                  onMouseDown=${(e) => e.preventDefault()}
                  onClick=${t.run}
                >${t.glyph}</button>`,
          )}
          <span class="cp-toolbar__spacer" />
          ${heads.length
            ? html`<${MenuButton}
                size="s"
                variant="quiet"
                align="end"
                label="Outline"
                items=${() => heads.map((h) => ({ label: '\u2003'.repeat(h.level - 1) + h.text, onClick: () => jumpTo(h.offset) }))}
              >Outline<//>`
            : null}
        </div>
        ${saveState === 'conflict'
          ? html`<div class="cp-banner" role="alert">
              <span>${saveError} Your typing is kept here.</span>
              <${Button} size="s" variant="primary" onClick=${keepMine}>Keep my version<//>
              <${Button} size="s" onClick=${loadTheirs}>Load the other version<//>
            </div>`
          : null}
        <div class=${'cp-panes cp-panes--' + mode}>
          ${mode !== 'preview'
            ? html`<textarea
                ref=${ta}
                class="cp-text"
                aria-label="Note text (Markdown)"
                spellcheck="true"
                value=${text}
                placeholder="Write in Markdown. [[Note name]] links a note, #word tags it."
                onInput=${(e) => changed(e.currentTarget.value)}
                onKeyDown=${onEditorKey}
              />`
            : null}
          ${mode !== 'edit'
            ? html`<div class="cp-preview" aria-label="Preview" onClick=${onPreviewClick} dangerouslySetInnerHTML=${{ __html: previewHtml }} />`
            : null}
        </div>
        <div class=${'cp-backlinks' + (panel === 'graph' ? ' cp-backlinks--graph' : '')}>
          <div class="cp-panel-tabs" role="tablist" aria-label="Links">
            <button type="button" role="tab" aria-selected=${panel === 'backlinks'} class=${'cp-panel-tab' + (panel === 'backlinks' ? ' is-on' : '')} onClick=${() => setPanel('backlinks')}>Linked from</button>
            <button type="button" role="tab" aria-selected=${panel === 'graph'} class=${'cp-panel-tab' + (panel === 'graph' ? ' is-on' : '')} onClick=${() => setPanel('graph')}>Graph</button>
          </div>
          ${panel === 'graph' && graph
            ? graph.nodes.length < 2
              ? html`<p class="cp-hint">This note has no links yet. Link another note with [[its name]].</p>`
              : html`<svg class="cp-graph" viewBox=${`0 0 ${graph.W} ${graph.H}`} role="img" aria-label=${`Links of ${titleOf(openPath)}`}>
                  ${graph.edges.map((e, i) => html`<line key=${'e' + i} class=${'cp-graph__edge cp-graph__edge--' + e.kind} x1=${e.a.x} y1=${e.a.y} x2=${e.b.x} y2=${e.b.y} />`)}
                  ${graph.nodes.map(
                    (n) => html`<g
                      key=${n.key}
                      class=${'cp-graph__node cp-graph__node--' + n.kind}
                      transform=${`translate(${n.x} ${n.y})`}
                      tabindex=${n.kind === 'self' ? undefined : '0'}
                      role=${n.kind === 'self' ? undefined : 'link'}
                      aria-label=${n.label}
                      onClick=${() => (n.kind === 'self' ? null : n.kind === 'missing' ? followLink(n.label) : openNote(n.key))}
                      onKeyDown=${(e) => {
                        if (e.key === 'Enter' && n.kind !== 'self') (n.kind === 'missing' ? followLink(n.label) : openNote(n.key));
                      }}
                    >
                      <circle r=${n.kind === 'self' ? 9 : 6} />
                      <text y=${n.kind === 'self' ? -15 : 19} text-anchor="middle">${n.label.length > 26 ? n.label.slice(0, 25) + '…' : n.label}</text>
                    </g>`,
                  )}
                </svg>`
            : backlinks.length
            ? html`<ul>
                ${backlinks.map(
                  (b) => html`<li key=${b.note.path}>
                    <a href="#" onClick=${(e) => { e.preventDefault(); openNote(b.note.path); }}>${b.note.name}</a>
                    ${b.line ? html`<span class="cp-backlinks__line">${b.line.length > 90 ? b.line.slice(0, 89) + '…' : b.line}</span>` : null}
                  </li>`,
                )}
              </ul>`
            : html`<p class="cp-hint">No other note links here yet. Write [[${titleOf(openPath)}]] in another note.</p>`}
        </div>
        <div class="cp-status" role="status">
          <span>${stats.words} ${stats.words === 1 ? 'word' : 'words'}</span>
          <span>${stats.links} ${stats.links === 1 ? 'link' : 'links'}</span>
          <span>${backlinks.length} ${backlinks.length === 1 ? 'backlink' : 'backlinks'}</span>
          <span class="cp-status__spacer" />
          <span class=${'cp-save cp-save--' + saveState} title=${saveError || ''}>${stateText}</span>
          ${saveState === 'error'
            ? html`<button type="button" class="cp-link" onClick=${() => doc.current && saveDoc(doc.current)}>Retry</button>`
            : null}
        </div>
      </div>`;

  return html`<div class=${'cp' + (win.focused ? ' cp--focused' : '')}>
    <${SplitPane} size=${190} min=${150} max=${320} label="Resize the notebooks pane">
      ${left}
      <${SplitPane} size=${270} min=${200} max=${460} label="Resize the note list">
        ${middle}
        ${editor}
      <//>
    <//>
  </div>`;
}
