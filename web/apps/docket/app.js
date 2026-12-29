// Docket: tasks with quick add in plain words, lists, tags, a board, reminders and live updates across tabs.
import { html, useEffect, useMemo, useRef, useState, useCallback } from '/os/lib.js';
import { clientId, timeZone } from '/os/api.js';
import {
  Button, IconButton, SearchField, Select, Segmented, DateField, TimeField, TagInput, EmptyState,
  MenuButton, showContextMenu, confirm, prompt, toast, PIGMENTS, formatTime, formatRelative, cx,
} from '/ui/index.js';
import { parseTask } from './parse.js';
import {
  toDateKey, dueKey, lateness, isOverdue, dueLabel, dayHeading, inView, inBoard, matches, SORTS, SORT_LABELS,
  PRIORITY_LABELS, REPEAT_LABELS, REMIND_OPTIONS, reminderAt, nextOccurrence, addDaysKey,
} from './model.js';

const BASE = '/api/data/docket';
const VIEW_NAMES = { inbox: 'Inbox', today: 'Today', upcoming: 'Upcoming', overdue: 'Overdue', completed: 'Completed' };
const SHORT_REPEAT = { daily: 'Daily', weekdays: 'Weekdays', weekly: 'Weekly', monthly: 'Monthly' };
const PIGMENT_NAMES = { lapis: 'Lapis', vermilion: 'Vermilion', verdigris: 'Verdigris', ochre: 'Ochre', malachite: 'Malachite', murex: 'Murex' };
const STRIP = (t) => {
  const { createdAt, updatedAt, rev, ...rest } = t;
  return rest;
};
const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const newId = () => (crypto.randomUUID?.() || String(Math.random()).slice(2) + Date.now()).replace(/-/g, '').slice(0, 16);

function viewKey(v) {
  return v.kind === 'list' || v.kind === 'tag' ? `${v.kind}:${v.id}` : v.kind;
}
function parseViewKey(s) {
  if (!s || typeof s !== 'string') return { kind: 'today' };
  const [kind, ...rest] = s.split(':');
  if (kind === 'list' || kind === 'tag') return { kind, id: rest.join(':') };
  return VIEW_NAMES[kind] ? { kind } : { kind: 'today' };
}

export default function Docket({ win, os, args }) {
  const [lists, setLists] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState(() => parseViewKey(os.settings.get('app.docket.view')));
  const [mode, setMode] = useState(() => (os.settings.get('app.docket.mode') === 'board' ? 'board' : 'list'));
  const [sort, setSort] = useState(() => (SORTS[os.settings.get('app.docket.sort')] ? os.settings.get('app.docket.sort') : 'manual'));
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [openId, setOpenId] = useState(args?.task || null);
  const [now, setNow] = useState(() => new Date());
  const [h24, setH24] = useState(os.settings.get('clock24'));
  const quickRef = useRef();
  const searchRef = useRef();
  const rootRef = useRef();
  const state = useRef({});
  state.current = { tasks, lists, view, selectedId, openId, sort, mode, query };

  useEffect(() => os.settings.on('clock24', setH24), []);
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  // ---- Loading and live updates
  const load = useCallback(async () => {
    try {
      const [l, t] = await Promise.all([os.api.get(`${BASE}/lists`), os.api.get(`${BASE}/tasks`)]);
      setLists(l.items);
      setTasks(t.items);
      setLoadError('');
    } catch (err) {
      setLoadError(err.message || 'Could not load your tasks.');
    } finally {
      setLoaded(true);
    }
  }, []);
  useEffect(() => { load(); }, []);

  const upsert = (setter) => (item) => setter((xs) => {
    const i = xs.findIndex((x) => x.id === item.id);
    if (i < 0) return [...xs, item];
    if ((xs[i].rev || 0) > (item.rev || 0)) return xs; // an older answer arriving late
    const next = xs.slice();
    next[i] = item;
    return next;
  });
  const upsertTask = useMemo(() => upsert(setTasks), []);
  const upsertList = useMemo(() => upsert(setLists), []);
  const dropTask = (id) => setTasks((xs) => xs.filter((x) => x.id !== id));
  const dropList = (id) => setLists((xs) => xs.filter((x) => x.id !== id));

  useEffect(() => os.events.on('data.changed', (e) => {
    if (e.app !== 'docket' || e.origin === clientId) return;
    if (e.collection === 'tasks') e.op === 'delete' ? dropTask(e.id) : e.item && upsertTask(e.item);
    if (e.collection === 'lists') e.op === 'delete' ? dropList(e.id) : e.item && upsertList(e.item);
  }), []);

  // A notification click opens Docket with { task }.
  useEffect(() => {
    if (args?.task) {
      setOpenId(args.task);
      setSelectedId(args.task);
    }
  }, [args?.task]);

  // ---- Remembered view, mode and sort (settings, not local storage)
  const remember = (key, value) => os.settings.set(`app.docket.${key}`, value).catch(() => {});
  const goView = (v) => {
    setView(v);
    setQuery('');
    remember('view', viewKey(v));
  };
  const goMode = (m) => { setMode(m); remember('mode', m); };
  const goSort = (s) => { setSort(s); remember('sort', s); };

  // ---- Server writes
  async function syncReminder(t) {
    const ref = { app: 'docket', collection: 'tasks', id: t.id };
    const at = reminderAt(t);
    try {
      if (!at || at.getTime() < Date.now() - 60_000) {
        await os.api.put('/api/reminders/by-ref', { ref, at: null });
        return;
      }
      await os.api.put('/api/reminders/by-ref', {
        ref,
        at: at.toISOString(),
        tz: timeZone,
        title: t.title,
        body: `Due ${(() => { const l = dueLabel(dueKey(t), new Date()); return /^(Today|Tomorrow|Yesterday)$/.test(l) ? l.toLowerCase() : 'on ' + l; })()}${t.time ? ' at ' + formatTime(new Date(`${dueKey(t)}T${t.time}`), { hour24: h24 }) : ''}`,
        app: 'docket',
        action: { app: 'docket', args: { task: t.id } },
        repeat: 'none',
      });
    } catch (err) {
      toast(`The reminder could not be saved: ${err.message}`, { kind: 'error' });
    }
  }
  const REMINDER_FIELDS = ['title', 'due', 'time', 'remind', 'done'];

  async function patchTask(id, fields) {
    const prev = state.current.tasks.find((t) => t.id === id);
    if (!prev) return null;
    const optimistic = { ...prev, ...fields };
    setTasks((xs) => xs.map((x) => (x.id === id ? optimistic : x)));
    try {
      const item = await os.api.patch(`${BASE}/tasks/${id}`, fields);
      upsertTask(item);
      const has = (x) => x.remind !== undefined && x.remind !== null && x.remind !== 'none'; // 0 = at the due time
      if (REMINDER_FIELDS.some((k) => k in fields) && (has(item) || has(prev))) syncReminder(item);
      return item;
    } catch (err) {
      toast(`Could not save the task: ${err.message}`, { kind: 'error', action: { label: 'Reload', onClick: load } });
      setTasks((xs) => xs.map((x) => (x.id === id ? prev : x)));
      return null;
    }
  }

  async function createTask(fields) {
    const order = Math.max(0, ...state.current.tasks.map((t) => t.order || 0)) + 1000;
    const body = { title: '', notes: '', listId: null, due: null, time: null, priority: 0, tags: [], done: false, doneAt: null, subtasks: [], repeat: 'none', remind: null, order, ...fields };
    try {
      const item = await os.api.post(`${BASE}/tasks`, body);
      upsertTask(item);
      if (item.remind !== null && item.remind !== undefined && item.remind !== 'none') syncReminder(item);
      return item;
    } catch (err) {
      toast(`Could not add the task: ${err.message}`, { kind: 'error' });
      return null;
    }
  }

  async function restoreTask(snapshot) {
    try {
      const exists = state.current.tasks.some((t) => t.id === snapshot.id);
      const item = exists
        ? await os.api.put(`${BASE}/tasks/${snapshot.id}`, STRIP(snapshot))
        : await os.api.post(`${BASE}/tasks`, STRIP(snapshot));
      upsertTask(item);
      syncReminder(item);
      return item;
    } catch (err) {
      toast(`Could not undo: ${err.message}`, { kind: 'error' });
      return null;
    }
  }

  async function deleteTaskOnServer(t) {
    dropTask(t.id);
    try {
      await os.api.del(`${BASE}/tasks/${t.id}`);
    } catch (err) {
      if (err.status !== 404) {
        toast(`Could not delete the task: ${err.message}`, { kind: 'error' });
        load();
        return false;
      }
    }
    if (t.remind !== null && t.remind !== undefined && t.remind !== 'none') os.api.put('/api/reminders/by-ref', { ref: { app: 'docket', collection: 'tasks', id: t.id }, at: null }).catch(() => {});
    return true;
  }

  // ---- Actions with Undo
  async function toggleDone(t) {
    if (t.done) {
      await patchTask(t.id, { done: false, doneAt: null, doing: false });
      return;
    }
    const snapshot = { ...t };
    const done = await patchTask(t.id, { done: true, doneAt: new Date().toISOString(), doing: false });
    if (!done) return;
    let next = null;
    if (t.repeat && t.repeat !== 'none') next = await createTask(nextOccurrence(t, new Date()));
    toast(next ? `Done. Next one: ${dueLabel(dueKey(next), new Date())}.` : `Done: ${t.title}`, {
      kind: 'success',
      action: {
        label: 'Undo',
        onClick: async () => {
          if (next) await deleteTaskOnServer(next);
          await restoreTask(snapshot);
        },
      },
    });
  }

  async function deleteTask(t) {
    const snapshot = { ...t };
    if (state.current.openId === t.id) setOpenId(null);
    if (!(await deleteTaskOnServer(t))) return;
    toast(`Deleted: ${t.title}`, { action: { label: 'Undo', onClick: () => restoreTask(snapshot) } });
  }

  async function setStatus(t, column) {
    if (column === 'done') {
      if (!t.done) await toggleDone(t);
      return;
    }
    const fields = { doing: column === 'doing' };
    if (t.done) Object.assign(fields, { done: false, doneAt: null });
    await patchTask(t.id, fields);
  }

  // ---- Lists
  async function addList() {
    const name = await prompt({ title: 'New list', label: 'Name', value: '', validate: (s) => (!s.trim() ? 'A list needs a name.' : state.current.lists.some((l) => l.name.toLowerCase() === s.trim().toLowerCase()) ? 'There is already a list with that name.' : null) });
    if (!name) return;
    const l = await createList(name.trim());
    if (l) goView({ kind: 'list', id: l.id });
  }
  async function createList(name) {
    const used = new Set(state.current.lists.map((l) => l.color));
    const color = PIGMENTS.find((p) => !used.has(p)) || PIGMENTS[state.current.lists.length % PIGMENTS.length];
    const order = Math.max(0, ...state.current.lists.map((l) => l.order || 0)) + 1;
    try {
      const item = await os.api.post(`${BASE}/lists`, { name, color, order });
      upsertList(item);
      return item;
    } catch (err) {
      toast(`Could not create the list: ${err.message}`, { kind: 'error' });
      return null;
    }
  }
  async function patchList(l, fields) {
    upsertList({ ...l, ...fields });
    try {
      upsertList(await os.api.patch(`${BASE}/lists/${l.id}`, fields));
    } catch (err) {
      toast(`Could not change the list: ${err.message}`, { kind: 'error' });
      load();
    }
  }
  async function renameList(l) {
    const name = await prompt({ title: 'Rename list', label: 'Name', value: l.name, validate: (s) => (!s.trim() ? 'A list needs a name.' : state.current.lists.some((x) => x.id !== l.id && x.name.toLowerCase() === s.trim().toLowerCase()) ? 'There is already a list with that name.' : null) });
    if (name && name.trim() !== l.name) patchList(l, { name: name.trim() });
  }
  async function deleteList(l) {
    const own = state.current.tasks.filter((t) => t.listId === l.id);
    const ok = await confirm({
      title: `Delete “${l.name}”?`,
      message: own.length ? `Its ${own.length} ${own.length === 1 ? 'task is' : 'tasks are'} deleted too. This cannot be undone.` : 'The list is empty. This cannot be undone.',
      confirmLabel: 'Delete list',
      danger: true,
    });
    if (!ok) return;
    for (const t of own) await deleteTaskOnServer(t);
    dropList(l.id);
    try {
      await os.api.del(`${BASE}/lists/${l.id}`);
    } catch (err) {
      if (err.status !== 404) toast(`Could not delete the list: ${err.message}`, { kind: 'error' });
    }
    if (state.current.view.kind === 'list' && state.current.view.id === l.id) goView({ kind: 'inbox' });
    toast(`Deleted the list “${l.name}”.`);
  }
  const listMenu = (l) => [
    { label: 'Rename…', onClick: () => renameList(l) },
    { label: 'Colour', items: PIGMENTS.map((p) => ({ label: PIGMENT_NAMES[p], checked: l.color === p, onClick: () => patchList(l, { color: p }) })) },
    '-',
    { label: 'Delete list…', danger: true, onClick: () => deleteList(l) },
  ];

  // ---- Derived data
  const sortedLists = useMemo(() => lists.slice().sort((a, b) => (a.order || 0) - (b.order || 0) || a.name.localeCompare(b.name)), [lists]);
  const listById = useMemo(() => Object.fromEntries(lists.map((l) => [l.id, l])), [lists]);
  const tags = useMemo(() => {
    const m = new Map();
    for (const t of tasks) for (const tag of t.tags || []) if (!t.done) m.set(tag, (m.get(tag) || 0) + 1);
    for (const t of tasks) for (const tag of t.tags || []) if (!m.has(tag)) m.set(tag, 0);
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [tasks]);
  const counts = useMemo(() => {
    const c = { inbox: 0, today: 0, upcoming: 0, overdue: 0, completed: 0, list: {} };
    for (const t of tasks) {
      for (const k of ['inbox', 'today', 'upcoming', 'overdue', 'completed']) if (inView(t, { kind: k }, now)) c[k]++;
      if (!t.done && t.listId) c.list[t.listId] = (c.list[t.listId] || 0) + 1;
    }
    return c;
  }, [tasks, now]);

  const searching = query.trim() !== '';
  const visible = useMemo(() => {
    let xs = searching ? tasks.filter((t) => matches(t, query)) : tasks.filter((t) => inView(t, view, now));
    if (view.kind === 'completed' && !searching) return xs.sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || '')));
    xs = xs.sort(SORTS[sort]);
    if (searching) xs.sort((a, b) => Number(!!a.done) - Number(!!b.done));
    return xs;
  }, [tasks, view, sort, query, now]);
  const boardTasks = useMemo(() => tasks.filter((t) => (searching ? matches(t, query) : inBoard(t, view, now))).sort(SORTS[sort]), [tasks, view, sort, query, now]);

  // Groups: Today = overdue + today; Upcoming = one group per day; others one group.
  const groups = useMemo(() => {
    const today = toDateKey(now);
    if (searching) return [{ key: 'search', title: null, items: visible }];
    if (view.kind === 'today') {
      const late = visible.filter((t) => dueKey(t) < today);
      const rest = visible.filter((t) => dueKey(t) >= today);
      return [late.length && { key: 'late', title: 'Overdue', items: late }, { key: 'today', title: late.length ? 'Today' : null, items: rest }].filter(Boolean);
    }
    if (view.kind === 'upcoming') {
      const out = [];
      for (let i = 0; i < 7; i++) {
        const k = addDaysKey(today, i);
        const items = visible.filter((t) => dueKey(t) === k);
        if (items.length) out.push({ key: k, title: dayHeading(k, now), items });
      }
      return out;
    }
    return [{ key: 'all', title: null, items: visible }];
  }, [visible, view, now, searching]);
  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  const viewTitle = searching ? 'Search' : view.kind === 'list' ? listById[view.id]?.name || 'List' : view.kind === 'tag' ? `#${view.id}` : VIEW_NAMES[view.kind];
  useEffect(() => win.setTitle(`Docket — ${viewTitle}`), [viewTitle]);

  // A list or tag that disappeared (deleted in another tab) falls back to the Inbox.
  useEffect(() => {
    if (loaded && view.kind === 'list' && !listById[view.id]) setView({ kind: 'inbox' });
  }, [loaded, lists]);

  const openTask = tasks.find((t) => t.id === openId) || null;

  // ---- Quick add
  const [quick, setQuick] = useState('');
  const [quickHint, setQuickHint] = useState('');
  const parsed = useMemo(() => (quick.trim() ? parseTask(quick, now) : null), [quick, now]);
  async function submitQuick() {
    const p = parseTask(quick, new Date());
    if (!p.title) {
      setQuickHint(quick.trim() ? 'Add a few words saying what needs doing.' : 'Type a task, for example “Pay rent tomorrow 9am !high #home @Personal”.');
      return;
    }
    const fields = { title: p.title, priority: p.priority, tags: p.tags, repeat: p.repeat, due: p.due, time: p.time };
    const v = state.current.view;
    if (v.kind === 'list') fields.listId = v.id;
    if (v.kind === 'tag' && !fields.tags.includes(v.id)) fields.tags = [...fields.tags, v.id];
    if (!fields.due && (v.kind === 'today' || v.kind === 'overdue')) fields.due = toDateKey(new Date());
    if (!fields.due && v.kind === 'upcoming') fields.due = addDaysKey(toDateKey(new Date()), 1);
    if (p.list) {
      const name = p.list.toLowerCase();
      let l = state.current.lists.find((x) => x.name.toLowerCase() === name) || state.current.lists.find((x) => x.name.toLowerCase().startsWith(name));
      if (!l) l = await createList(p.list);
      if (l) fields.listId = l.id;
    }
    setQuick('');
    setQuickHint('');
    const item = await createTask(fields);
    if (item) setSelectedId(item.id);
  }

  // ---- Keys (window focused, not typing)
  useEffect(() => {
    if (!win.focused) return undefined;
    function onKey(e) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;
      const target = e.target;
      if (isTyping(target)) return;
      const root = rootRef.current;
      if (root && target !== document.body && !root.contains(target) && !(target.contains && target.contains(root))) return;
      const s = state.current;
      const list = flatRef.current;
      const sel = list.find((t) => t.id === s.selectedId) || null;
      const key = e.key;
      if ((key === ' ' || key === 'Enter') && target.closest?.('button, a, [role="button"], [role="checkbox"], [role="radio"], [role="tab"], [role="menuitem"]')) return;
      if (/^Arrow/.test(key) && target.closest?.('[role="radiogroup"], [role="tablist"], [role="menu"], [role="listbox"]:not(.dk-list)')) return;
      if ((key === 'n' || key === 'N') && !e.altKey) {
        e.preventDefault();
        quickRef.current?.focus();
      } else if (key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'j' || key === 'k') {
        if (!list.length) return;
        e.preventDefault();
        const down = key === 'ArrowDown' || key === 'j';
        if (e.altKey && sel && s.sort === 'manual') {
          moveBy(sel, down ? 1 : -1);
          return;
        }
        const i = list.findIndex((t) => t.id === s.selectedId);
        const nextI = i < 0 ? (down ? 0 : list.length - 1) : Math.max(0, Math.min(list.length - 1, i + (down ? 1 : -1)));
        setSelectedId(list[nextI].id);
        if (s.openId) setOpenId(list[nextI].id);
      } else if (key === 'Enter' && sel) {
        e.preventDefault();
        setOpenId(sel.id);
        requestAnimationFrame(() => rootRef.current?.querySelector('.dk-detail__title')?.focus());
      } else if (key === ' ' && sel) {
        e.preventDefault();
        // The ticked task leaves the list (unless it is on a board), so the next one is selected.
        if (!sel.done && s.mode !== 'board') {
          const i = list.findIndex((t) => t.id === sel.id);
          const after = list[i + 1] || list[i - 1];
          setSelectedId(after ? after.id : null);
          if (s.openId === sel.id) setOpenId(null);
        }
        toggleDone(sel);
      } else if ((key === 'Delete' || key === 'Backspace') && sel) {
        e.preventDefault();
        const i = list.findIndex((t) => t.id === sel.id);
        const after = list[i + 1] || list[i - 1];
        setSelectedId(after ? after.id : null);
        deleteTask(sel);
      } else if (key === 'Escape' && s.openId) {
        e.preventDefault();
        setOpenId(null);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [win.focused]);
  const flatRef = useRef([]);
  flatRef.current = mode === 'board' ? boardTasks : flat;

  // ---- Reordering
  function orderBetween(list, index) {
    const before = list[index - 1];
    const after = list[index];
    const a = before ? before.order ?? 0 : (after ? (after.order ?? 0) - 2000 : 0);
    const b = after ? after.order ?? 0 : a + 2000;
    return b - a > 0.001 ? (a + b) / 2 : null;
  }
  async function placeAt(t, list, index) {
    const rest = list.filter((x) => x.id !== t.id);
    const at = Math.max(0, Math.min(rest.length, index));
    const order = orderBetween(rest, at);
    if (order !== null) {
      await patchTask(t.id, { order });
      return;
    }
    // Equal neighbours: renumber the whole visible list.
    rest.splice(at, 0, t);
    for (let i = 0; i < rest.length; i++) if (rest[i].order !== (i + 1) * 1000) await patchTask(rest[i].id, { order: (i + 1) * 1000 });
  }
  function moveBy(t, delta) {
    const list = flatRef.current;
    const i = list.findIndex((x) => x.id === t.id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    placeAt(t, list, j);
  }

  const [drag, setDragState] = useState(null); // { id }
  const dragRef = useRef(null); // set synchronously: dragover can arrive before the re-render
  const setDrag = (d) => { dragRef.current = d; setDragState(d); };
  const [dropHint, setDropHint] = useState(null); // { id, after } | { target }
  const draggedTask = () => state.current.tasks.find((t) => t.id === dragRef.current?.id);
  const dragProps = (t) => ({
    draggable: true,
    onDragStart: (e) => {
      e.dataTransfer.setData('text/plain', t.title);
      e.dataTransfer.effectAllowed = 'move';
      setDrag({ id: t.id });
    },
    onDragEnd: () => { setDrag(null); setDropHint(null); },
  });
  function rowDragOver(e, t) {
    const d = dragRef.current;
    if (!d || d.id === t.id || sort !== 'manual' || searching || view.kind === 'completed') return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    if (dropHint?.id !== t.id || dropHint?.after !== after) setDropHint({ id: t.id, after });
  }
  function rowDrop(e, t) {
    const d = draggedTask();
    if (!d || d.id === t.id || sort !== 'manual') return;
    e.preventDefault();
    const list = flat.filter((x) => x.id !== d.id);
    const i = list.findIndex((x) => x.id === t.id);
    const r = e.currentTarget.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    setDrag(null);
    setDropHint(null);
    placeAt(d, list, i + (after ? 1 : 0));
  }
  // Chrome decides whether a drop is accepted from dragenter when the pointer has just entered the
  // element (dragover only follows on the next move), so both events must accept the drag.
  const targetOver = (e, target) => {
    if (!dragRef.current) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropHint?.target !== target) setDropHint({ target });
  };
  const targetProps = (target, apply) => ({
    onDragEnter: (e) => targetOver(e, target),
    onDragOver: (e) => targetOver(e, target),
    onDragLeave: () => dropHint?.target === target && setDropHint(null),
    onDrop: (e) => {
      const d = draggedTask();
      if (!d) return;
      e.preventDefault();
      setDrag(null);
      setDropHint(null);
      apply(d);
    },
    'data-drop': dropHint?.target === target ? 'over' : undefined,
  });

  // ---- Rendering
  const taskMenu = (t) => [
    { label: 'Open', shortcut: 'Enter', onClick: () => { setSelectedId(t.id); setOpenId(t.id); } },
    { label: t.done ? 'Mark as not done' : 'Mark as done', shortcut: 'Space', onClick: () => toggleDone(t) },
    { label: 'Due', items: [
      { label: 'Today', onClick: () => patchTask(t.id, { due: toDateKey(new Date()) }) },
      { label: 'Tomorrow', onClick: () => patchTask(t.id, { due: addDaysKey(toDateKey(new Date()), 1) }) },
      { label: 'Next week', onClick: () => patchTask(t.id, { due: parseTask('next week').due }) },
      { label: 'No date', onClick: () => patchTask(t.id, { due: null, time: null }) },
    ] },
    { label: 'Priority', items: [3, 2, 1, 0].map((p) => ({ label: PRIORITY_LABELS[p], checked: (t.priority || 0) === p, onClick: () => patchTask(t.id, { priority: p }) })) },
    { label: 'Move to', items: [{ label: 'Inbox', checked: !t.listId, onClick: () => patchTask(t.id, { listId: null }) }, ...sortedLists.map((l) => ({ label: l.name, checked: t.listId === l.id, onClick: () => patchTask(t.id, { listId: l.id }) }))] },
    '-',
    { label: 'Delete', shortcut: 'Del', danger: true, onClick: () => deleteTask(t) },
  ];

  function meta(t) {
    const key = dueKey(t);
    const late = lateness(t, now);
    const list = t.listId && listById[t.listId];
    const subs = t.subtasks || [];
    return html`<span class="dk-meta">
      ${key && html`<span class=${cx('dk-due', late && 'is-late', !late && key === toDateKey(now) && 'is-today')}>
        ${dueLabel(key, now)}${t.time ? ' ' + formatTime(new Date(`${key}T${t.time}`), { hour24: h24 }) : ''}${late ? ` · ${late}` : ''}
      </span>`}
      ${t.repeat && t.repeat !== 'none' && html`<span class="dk-tagline" title=${REPEAT_LABELS[t.repeat]}>${SHORT_REPEAT[t.repeat]}</span>`}
      ${t.remind !== null && t.remind !== undefined && t.remind !== 'none' && !t.done && html`<span class="dk-tagline" title="A reminder is set">Reminder</span>`}
      ${subs.length > 0 && html`<span class="dk-tagline" title="Subtasks done">${subs.filter((s) => s.done).length}/${subs.length} subtasks</span>`}
      ${(t.tags || []).map((tag) => html`<span class="dk-tag" key=${tag}>#${tag}</span>`)}
      ${list && view.kind !== 'list' && html`<span class="dk-listname"><span class="dk-dot" data-accent=${list.color} />${list.name}</span>`}
      ${t.done && t.doneAt && html`<span class="dk-tagline">Done ${formatRelative(t.doneAt, now.getTime())}</span>`}
    </span>`;
  }

  function row(t) {
    const selected = t.id === selectedId;
    const hint = dropHint && dropHint.id === t.id ? (dropHint.after ? 'after' : 'before') : null;
    return html`<li key=${t.id}
      class=${cx('dk-row', selected && 'is-selected', t.done && 'is-done', openId === t.id && 'is-open', drag?.id === t.id && 'is-dragging', hint && `drop-${hint}`, t.priority ? `dk-p${t.priority}` : '')}
      role="option"
      aria-selected=${String(selected)}
      data-id=${t.id}
      onClick=${() => { setSelectedId(t.id); setOpenId(t.id); }}
      onContextMenu=${(e) => { setSelectedId(t.id); showContextMenu(e, taskMenu(t)); }}
      onDragEnter=${(e) => rowDragOver(e, t)}
      onDragOver=${(e) => rowDragOver(e, t)}
      onDrop=${(e) => rowDrop(e, t)}
      ...${dragProps(t)}
    >
      <button type="button" class=${cx('dk-tick', t.done && 'is-done')} role="checkbox" aria-checked=${String(!!t.done)}
        aria-label=${t.done ? `Mark “${t.title}” as not done` : `Complete “${t.title}”`}
        onClick=${(e) => { e.stopPropagation(); toggleDone(t); }}></button>
      <span class="dk-row__main">
        <span class="dk-row__title">${t.priority ? html`<span class="dk-flag" aria-label=${`${PRIORITY_LABELS[t.priority]} priority`}>${'!'.repeat(t.priority)}</span>` : null}${t.title}</span>
        ${meta(t)}
      </span>
    </li>`;
  }

  function card(t) {
    return html`<div key=${t.id} class=${cx('dk-card', t.done && 'is-done', t.id === selectedId && 'is-selected', drag?.id === t.id && 'is-dragging')}
      data-id=${t.id}
      onClick=${() => { setSelectedId(t.id); setOpenId(t.id); }}
      onContextMenu=${(e) => { setSelectedId(t.id); showContextMenu(e, taskMenu(t)); }}
      ...${dragProps(t)}>
      <div class="dk-card__top">
        <button type="button" class=${cx('dk-tick', t.done && 'is-done')} role="checkbox" aria-checked=${String(!!t.done)}
          aria-label=${t.done ? `Mark “${t.title}” as not done` : `Complete “${t.title}”`}
          onClick=${(e) => { e.stopPropagation(); toggleDone(t); }}></button>
        <span class="dk-row__title">${t.priority ? html`<span class="dk-flag">${'!'.repeat(t.priority)}</span>` : null}${t.title}</span>
      </div>
      ${meta(t)}
    </div>`;
  }

  const columns = [
    { id: 'todo', title: 'To do', items: boardTasks.filter((t) => !t.done && !t.doing) },
    { id: 'doing', title: 'Doing', items: boardTasks.filter((t) => !t.done && t.doing) },
    { id: 'done', title: 'Done', items: boardTasks.filter((t) => t.done).sort((a, b) => String(b.doneAt || '').localeCompare(String(a.doneAt || ''))).slice(0, 50) },
  ];

  const emptyText = {
    inbox: ['Your inbox is clear.', 'Tasks without a list land here.'],
    today: ['Nothing due today.', 'Add a task with “today” in it, or enjoy the free day.'],
    upcoming: ['Nothing in the next seven days.', 'Tasks due this week show here, one day at a time.'],
    overdue: ['Nothing is overdue.', 'Tasks past their due date show here.'],
    completed: ['No completed tasks yet.', 'Tick a task and it moves here.'],
    list: ['This list is empty.', 'Type a task above and press Enter.'],
    tag: ['No open tasks with this tag.', 'Add #tag to a task to see it here.'],
  }[view.kind];

  const chipLabel = (part) => {
    switch (part.kind) {
      case 'date': {
        const full = new Date(part.value + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
        const rel = dueLabel(part.value, now);
        return { icon: 'Due', text: /^(Today|Tomorrow|Yesterday|[A-Z][a-z]+day)$/.test(rel) ? `${rel}, ${full}` : full };
      }
      case 'time': return { icon: 'At', text: formatTime(new Date(`2000-01-01T${part.value}`), { hour24: h24 }) };
      case 'priority': return { icon: 'Priority', text: PRIORITY_LABELS[part.value] };
      case 'tag': return { icon: 'Tag', text: '#' + part.value };
      case 'list': {
        const name = part.value.toLowerCase();
        const l = lists.find((x) => x.name.toLowerCase() === name) || lists.find((x) => x.name.toLowerCase().startsWith(name));
        return { icon: l ? 'List' : 'New list', text: l ? l.name : part.value, color: l?.color };
      }
      case 'repeat': return { icon: 'Repeat', text: REPEAT_LABELS[part.value].replace('Every ', 'every ') };
      default: return { icon: '', text: part.text };
    }
  };

  const sidebar = html`<nav class="dk-side" aria-label="Views and lists">
    ${['inbox', 'today', 'upcoming', 'overdue', 'completed'].map((k) => html`<button type="button" key=${k}
      class=${cx('dk-side__item', !searching && view.kind === k && 'is-active', k === 'overdue' && counts.overdue && 'has-late')}
      aria-current=${!searching && view.kind === k ? 'true' : undefined}
      onClick=${() => goView({ kind: k })}
      ...${k === 'inbox' ? targetProps('inbox', (t) => patchTask(t.id, { listId: null })) : k === 'today' ? targetProps('today', (t) => patchTask(t.id, { due: toDateKey(new Date()) })) : {}}>
      <span class="dk-side__label">${VIEW_NAMES[k]}</span>
      ${counts[k] ? html`<span class="dk-count">${counts[k]}</span>` : null}
    </button>`)}
    <div class="dk-side__heading"><span>Lists</span><button type="button" class="dk-side__new" onClick=${addList} aria-label="New list">+ New</button></div>
    ${sortedLists.map((l) => html`<button type="button" key=${l.id}
      class=${cx('dk-side__item', !searching && view.kind === 'list' && view.id === l.id && 'is-active')}
      aria-current=${!searching && view.kind === 'list' && view.id === l.id ? 'true' : undefined}
      onClick=${() => goView({ kind: 'list', id: l.id })}
      onContextMenu=${(e) => showContextMenu(e, listMenu(l))}
      ...${targetProps(`list:${l.id}`, (t) => patchTask(t.id, { listId: l.id }))}>
      <span class="dk-dot" data-accent=${l.color} />
      <span class="dk-side__label">${l.name}</span>
      ${counts.list[l.id] ? html`<span class="dk-count">${counts.list[l.id]}</span>` : null}
    </button>`)}
    ${!sortedLists.length && html`<p class="dk-side__empty">No lists yet.</p>`}
    ${tags.length > 0 && html`<div class="dk-side__heading"><span>Tags</span></div>`}
    ${tags.map(([tag, n]) => html`<button type="button" key=${'tag-' + tag}
      class=${cx('dk-side__item', !searching && view.kind === 'tag' && view.id === tag && 'is-active')}
      aria-current=${!searching && view.kind === 'tag' && view.id === tag ? 'true' : undefined}
      onClick=${() => goView({ kind: 'tag', id: tag })}
      ...${targetProps(`tag:${tag}`, (t) => !(t.tags || []).includes(tag) && patchTask(t.id, { tags: [...(t.tags || []), tag] }))}>
      <span class="dk-side__hash">#</span><span class="dk-side__label">${tag}</span>
      ${n ? html`<span class="dk-count">${n}</span>` : null}
    </button>`)}
  </nav>`;

  const currentList = view.kind === 'list' ? listById[view.id] : null;

  return html`<div class="docket" ref=${rootRef}>
    ${sidebar}
    <section class="dk-main" aria-label=${viewTitle}>
      <header class="dk-head">
        <h2 class="dk-head__title">${currentList && html`<span class="dk-dot dk-dot--l" data-accent=${currentList.color} />`}${viewTitle}</h2>
        ${currentList && html`<${MenuButton} label="List actions" items=${() => listMenu(currentList)} variant="quiet" size="s" align="start">⋯<//>`}
        <span class="dk-head__spacer" />
        <${SearchField} value=${query} onChange=${setQuery} placeholder="Search tasks  /" label="Search tasks" inputRef=${searchRef} class="dk-search" />
        <${MenuButton} label=${`Sort: ${SORT_LABELS[sort]}`} variant="quiet" size="s" align="end"
          items=${() => Object.keys(SORTS).map((k) => ({ label: SORT_LABELS[k], checked: sort === k, onClick: () => goSort(k) }))}>Sort: ${SORT_LABELS[sort]}<//>
        <${Segmented} label="Layout" size="s" value=${mode} onChange=${goMode} options=${[{ value: 'list', label: 'List' }, { value: 'board', label: 'Board' }]} />
      </header>
      <div class="dk-quick">
        <input ref=${quickRef} class="dk-quick__input" type="text" value=${quick} aria-label="Add a task"
          placeholder="Add a task: Pay rent tomorrow 9am !high #home @Personal"
          onInput=${(e) => { setQuick(e.currentTarget.value); setQuickHint(''); }}
          onKeyDown=${(e) => {
            if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); submitQuick(); }
            else if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur(); }
          }} />
        <div class="dk-chips" aria-live="polite">
          ${parsed && parsed.title && html`<span class="dk-chip dk-chip--title" title="Title">${parsed.title}</span>`}
          ${parsed && parsed.parts.map((p, i) => {
            const c = chipLabel(p);
            return html`<span key=${i} class=${cx('dk-chip', `dk-chip--${p.kind}`)} data-kind=${p.kind}>
              <span class="dk-chip__icon">${c.icon}</span>${c.color ? html`<span class="dk-dot" data-accent=${c.color} />` : null}${c.text}
            </span>`;
          })}
          ${quickHint && html`<span class="dk-quick__hint">${quickHint}</span>`}
          ${!parsed && !quickHint && html`<span class="dk-quick__hint is-quiet">Enter adds. Try “tomorrow”, “fri 5pm”, “in 3 days”, “12/3”, “!high”, “#tag”, “@List”, “every week”.</span>`}
        </div>
      </div>
      ${loadError && html`<div class="dk-error" role="alert">${loadError} <${Button} size="s" onClick=${load}>Try again<//></div>`}
      ${mode === 'list'
        ? html`<div class="dk-scroll">
            ${loaded && !flat.length && !loadError && (searching
              ? html`<${EmptyState} icon="search" title="No tasks match." text=${`Nothing contains “${query}”.`} />`
              : html`<${EmptyState} icon="check" title=${emptyText[0]} text=${emptyText[1]} action=${{ label: 'Add a task', onClick: () => quickRef.current?.focus() }} />`)}
            ${groups.map((g) => html`<div class="dk-group" key=${g.key}>
              ${g.title && html`<h3 class=${cx('dk-group__title', g.key === 'late' && 'is-late')}>${g.title}<span class="dk-group__count">${g.items.length}</span></h3>`}
              <ul class="dk-list" role="listbox" aria-label=${g.title || viewTitle}>
                ${g.items.map((t) => row(t))}
              </ul>
            </div>`)}
          </div>`
        : html`<div class="dk-board">
            ${columns.map((c) => html`<div class="dk-col" key=${c.id} aria-label=${c.title} ...${targetProps(`col:${c.id}`, (t) => setStatus(t, c.id))}>
              <h3 class="dk-col__title">${c.title}<span class="dk-group__count">${c.items.length}</span></h3>
              <div class="dk-col__cards">
                ${c.items.map((t) => card(t))}
                ${!c.items.length && html`<p class="dk-col__empty">${c.id === 'doing' ? 'Drag a card here when you start it.' : c.id === 'done' ? 'Finished tasks land here.' : 'Nothing to do here.'}</p>`}
              </div>
            </div>`)}
          </div>`}
    </section>
    ${openTask && html`<${Detail} key=${openTask.id} task=${openTask} lists=${sortedLists} h24=${h24} now=${now}
      onPatch=${(fields) => patchTask(openTask.id, fields)}
      onToggle=${() => toggleDone(openTask)}
      onDelete=${() => deleteTask(openTask)}
      onClose=${() => setOpenId(null)} />`}
  </div>`;
}

// ---- The task detail panel. Title and notes are drafts: live updates never overwrite a field being edited.
function Detail({ task, lists, now, onPatch, onToggle, onDelete, onClose }) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes || '');
  const [sub, setSub] = useState('');
  const editing = useRef({ title: false, notes: false });
  const dateInput = useRef(null);
  // A native date field reads '' while one of its parts is incomplete (validity.badInput), and a year
  // being typed key by key passes through 0002, 0020, 0202 (and past 9999 to six digits). Save only complete dates, so typing a
  // new date keeps the time; emptying the whole field on purpose still clears the date and time.
  function changeDue(v) {
    if (!v) {
      if (dateInput.current?.validity?.badInput) return;
      onPatch({ due: null, time: null });
      return;
    }
    const m = /^(\d{4})-\d{2}-\d{2}$/.exec(v);
    if (!m || +m[1] < 1900 || +m[1] > 2999) return;
    onPatch({ due: v });
  }
  // Emptying the last part reads '' -> '' and fires no input event, so a cleared field is applied on
  // leaving it; a half-typed date goes back to the saved one.
  function leaveDue(e) {
    const el = e.currentTarget;
    if (el.validity.badInput) el.value = dueKey(task) || '';
    else if (!el.value && dueKey(task)) onPatch({ due: null, time: null });
  }
  const timers = useRef({});
  const latest = useRef({});
  latest.current = { title, notes, onPatch, task };

  useEffect(() => { if (!editing.current.title) setTitle(task.title); }, [task.title]);
  useEffect(() => { if (!editing.current.notes) setNotes(task.notes || ''); }, [task.notes]);

  const flush = (field) => {
    clearTimeout(timers.current[field]);
    timers.current[field] = null;
    const value = latest.current[field];
    if (field === 'title' && !value.trim()) return;
    if (value !== (latest.current.task[field] || '')) latest.current.onPatch({ [field]: field === 'title' ? value.trim() : value });
  };
  const schedule = (field) => {
    clearTimeout(timers.current[field]);
    timers.current[field] = setTimeout(() => flush(field), 600);
  };
  useEffect(() => () => {
    if (timers.current.title) flush('title');
    if (timers.current.notes) flush('notes');
  }, []);

  const subtasks = task.subtasks || [];
  const setSubs = (next) => onPatch({ subtasks: next });
  const key = dueKey(task);
  const late = lateness(task, now);
  const remind = task.remind === null || task.remind === undefined ? 'none' : String(task.remind);

  return html`<aside class="dk-detail" aria-label="Task details" onKeyDown=${(e) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !e.target.closest('.st-menu')) {
      if (e.target.classList.contains('dk-detail__title') || e.target.classList.contains('dk-detail__notes')) { e.target.blur(); return; }
      onClose();
    }
  }}>
    <div class="dk-detail__bar">
      <button type="button" class=${cx('dk-tick', task.done && 'is-done')} role="checkbox" aria-checked=${String(!!task.done)}
        aria-label=${task.done ? 'Mark as not done' : 'Complete'} onClick=${onToggle}></button>
      <span class="dk-detail__state">${task.done ? `Done ${formatRelative(task.doneAt || Date.now(), now.getTime())}` : late ? html`<span class="dk-due is-late">${late}</span>` : 'Open'}</span>
      <span class="dk-head__spacer" />
      <${Button} size="s" variant="quiet" onClick=${onDelete}>Delete<//>
      <${Button} size="s" variant="quiet" aria-label="Close details" title="Close details (Escape)" onClick=${onClose}>Close<//>
    </div>
    <div class="dk-detail__body">
      <input class="dk-detail__title" aria-label="Title" value=${title}
        onFocus=${() => { editing.current.title = true; }}
        onBlur=${() => { editing.current.title = false; flush('title'); if (!latest.current.title.trim()) setTitle(task.title); }}
        onInput=${(e) => { setTitle(e.currentTarget.value); schedule('title'); }}
        onKeyDown=${(e) => { if (e.key === 'Enter') { e.preventDefault(); flush('title'); } }} />
      <textarea class="dk-detail__notes" aria-label="Notes" placeholder="Notes" rows="3" value=${notes}
        onFocus=${() => { editing.current.notes = true; }}
        onBlur=${() => { editing.current.notes = false; flush('notes'); }}
        onInput=${(e) => { setNotes(e.currentTarget.value); schedule('notes'); }}></textarea>

      <div class="dk-detail__row">
        <${DateField} label="Due date" value=${key || ''} inputRef=${dateInput} onChange=${changeDue} onBlur=${leaveDue} />
        <${TimeField} label="Time" value=${task.time || ''} onChange=${(v) => onPatch(v && !key ? { time: v, due: toDateKey(new Date()) } : { time: v || null })} />
      </div>
      ${(key || task.time) && html`<div class="dk-detail__quick">
        <${Button} size="s" variant="quiet" onClick=${() => onPatch({ due: toDateKey(new Date()) })}>Today<//>
        <${Button} size="s" variant="quiet" onClick=${() => onPatch({ due: addDaysKey(toDateKey(new Date()), 1) })}>Tomorrow<//>
        <${Button} size="s" variant="quiet" onClick=${() => onPatch({ due: null, time: null, remind: null })}>No date<//>
      </div>`}
      <${Segmented} label="Priority" size="s" value=${String(task.priority || 0)} onChange=${(v) => onPatch({ priority: Number(v) })}
        options=${[0, 1, 2, 3].map((p) => ({ value: String(p), label: PRIORITY_LABELS[p] }))} />
      <${Select} label="List" name="list" value=${task.listId || ''} onChange=${(v) => onPatch({ listId: v || null })}
        options=${[{ value: '', label: 'Inbox' }, ...lists.map((l) => ({ value: l.id, label: l.name }))]} />
      <${TagInput} label="Tags" value=${task.tags || []} onChange=${(v) => onPatch({ tags: [...new Set(v.map((x) => x.replace(/^#/, '').trim().toLowerCase()).filter(Boolean))] })} />
      <div class="dk-detail__row">
        <${Select} label="Repeat" name="repeat" value=${task.repeat || 'none'} onChange=${(v) => onPatch(v !== 'none' && !key ? { repeat: v, due: toDateKey(new Date()) } : { repeat: v })}
          options=${Object.entries(REPEAT_LABELS).map(([value, label]) => ({ value, label }))} />
        <${Select} label="Reminder" name="remind" value=${remind} onChange=${(v) => onPatch(v === 'none' ? { remind: null } : key ? { remind: Number(v) } : { remind: Number(v), due: toDateKey(new Date()) })}
          options=${REMIND_OPTIONS} />
      </div>
      ${remind !== 'none' && html`<p class="dk-detail__note">${(() => {
        const at = reminderAt(task);
        if (!at) return task.done ? 'No reminder for a completed task.' : 'Set a due date for the reminder.';
        if (at.getTime() < Date.now() - 60_000) return 'The reminder time has passed.';
        return `Reminds you ${dueLabel(toDateKey(at), now).toLowerCase() === 'today' ? 'today' : dueLabel(toDateKey(at), now)} at ${formatTime(at)}${task.time ? '' : ' (no time set, so 09:00)'}, even with Docket closed.`;
      })()}</p>`}

      <div class="dk-subs">
        <h3 class="dk-subs__title">Subtasks${subtasks.length ? html` <span class="dk-group__count">${subtasks.filter((s) => s.done).length}/${subtasks.length}</span>` : ''}</h3>
        <ul class="dk-subs__list">
          ${subtasks.map((s) => html`<li key=${s.id} class=${cx('dk-sub', s.done && 'is-done')}>
            <label class="dk-sub__label">
              <input type="checkbox" checked=${!!s.done} onChange=${(e) => setSubs(subtasks.map((x) => (x.id === s.id ? { ...x, done: e.currentTarget.checked } : x)))} />
              <span>${s.title}</span>
            </label>
            <button type="button" class="dk-sub__del" aria-label=${`Delete subtask “${s.title}”`} title="Delete subtask" onClick=${() => setSubs(subtasks.filter((x) => x.id !== s.id))}>×</button>
          </li>`)}
        </ul>
        <input class="dk-subs__add" type="text" aria-label="Add a subtask" placeholder="Add a subtask and press Enter" value=${sub}
          onInput=${(e) => setSub(e.currentTarget.value)}
          onKeyDown=${(e) => {
            if (e.key === 'Enter' && sub.trim()) {
              e.preventDefault();
              setSubs([...subtasks, { id: newId(), title: sub.trim(), done: false }]);
              setSub('');
            }
          }} />
      </div>
      <p class="dk-detail__stamp">Created ${task.createdAt ? formatRelative(task.createdAt, now.getTime()) : 'just now'}</p>
    </div>
  </aside>`;
}
