// The Commonplace bar (Ctrl+K): apps, commands, files, notes, tasks and app-registered results,
// grouped and keyboard-driven, with recent picks kept on the server and quick capture
// ("Add task: …", "New note: …") when the text is not a hit.
import { html, useEffect, useRef, useState } from '/os/lib.js';
import { api } from '/os/api.js';
import { APPS, findApp } from '/os/apps.js';
import { openFile, settings } from '/os/sdk.js';
import { AppIcon } from '/os/shell/window.js';
import { fileIcon, parentOf } from '/os/shell/fileicon.js';
import { addRoom, desk, openWindow, showToast, switchRoom } from '/os/shell/store.js';
import { providers } from '/os/shell/search.js';

const RECENTS = '/api/data/shell/recents';
const MAX_RECENTS = 24;

function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

let parser = null;
function loadParser() {
  if (!parser) parser = import('/apps/docket/parse.js').then((m) => m.parseTask || m.default).catch(() => null);
  return parser;
}

function commandList(actions) {
  const s = desk.get();
  const theme = (t, label) => ({ label: `Theme: ${label}`, keywords: 'appearance colour color look', run: () => settings.set('theme', t).catch((err) => showToast({ title: 'The theme was not changed', body: err.message })) });
  return [
    { label: 'Lock screen', hint: 'Ctrl+Alt+L', keywords: 'lock away', run: actions.lock },
    { label: 'Sign out', keywords: 'log out logout exit leave', run: actions.signOut },
    ...s.rooms.map((r, i) => ({ label: `Switch to room: ${r.name}`, hint: i < 9 ? `Ctrl+Alt+${i + 1}` : '', keywords: 'room go', run: () => switchRoom(r.id) })),
    { label: 'New room', keywords: 'add create room', run: () => switchRoom(addRoom()) },
    theme('day', 'Day'),
    theme('lamplight', 'Lamplight'),
    theme('auto', 'Auto'),
    { label: 'Open App Cabinet', keywords: 'all apps', run: actions.cabinet },
    { label: 'Keyboard shortcuts', hint: 'Ctrl+/', keywords: 'keys help', run: actions.shortcuts },
  ];
}

const score = (label, hay, query) => (label.toLowerCase().startsWith(query) ? 0 : hay.split(/[\s:/.,_-]+/).some((w) => w.startsWith(query)) ? 1 : hay.includes(query) ? 2 : -1);
function rank(list, query, hayOf, labelOf = (x) => x.label) {
  return list.map((it) => ({ it, sc: score(labelOf(it), hayOf(it).toLowerCase(), query) })).filter((x) => x.sc >= 0).sort((a, b) => a.sc - b.sc).map((x) => x.it);
}

function dueText(due, time) {
  if (!due) return '';
  const key = /^\d{4}-\d{2}-\d{2}$/.test(String(due)) ? String(due) : null;
  let date;
  if (key) {
    const [yy, mm, dd] = key.split('-').map(Number);
    date = new Date(yy, mm - 1, dd);
  } else {
    date = new Date(due);
    if (Number.isNaN(date.getTime())) return '';
    date.setHours(0, 0, 0, 0);
  }
  const y = date.getFullYear();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Math.round((date - today) / 86400000);
  const day = days === 0 ? 'today' : days === 1 ? 'tomorrow' : days === -1 ? 'yesterday' : date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(y !== today.getFullYear() ? { year: 'numeric' } : {}) });
  return time ? `${day} at ${time}` : day;
}

function noteName(text) {
  return String(text).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim();
}

export function CommandBar({ onClose, actions }) {
  const [q, setQ] = useState('');
  const [selKey, setSelKey] = useState(null);
  const [recents, setRecents] = useState(null);
  const [tasks, setTasks] = useState(null);
  const [found, setFound] = useState({ q: '', entries: [], error: '' });
  const [extra, setExtra] = useState({ q: '', groups: [] });
  const [parse, setParse] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef();
  const list = useRef();
  const hasDocket = !!findApp('docket');
  const notesApp = findApp('commonplace');

  useEffect(() => {
    input.current?.focus();
    let alive = true;
    api.get(RECENTS).then((r) => alive && setRecents(r.items || [])).catch(() => alive && setRecents([]));
    if (hasDocket) {
      api.get('/api/data/docket/tasks').then((r) => alive && setTasks(r.items || [])).catch(() => alive && setTasks([]));
      loadParser().then((fn) => alive && fn && setParse(() => fn));
    }
    return () => {
      alive = false;
    };
  }, []);

  const query = q.trim().toLowerCase();

  // Files and notes from the server, and app providers: debounced, newest query wins.
  useEffect(() => {
    if (!query) return undefined;
    const ctl = new AbortController();
    const t = setTimeout(() => {
      api.get(`/api/fs/search?q=${encodeURIComponent(q.trim())}&path=%2F&limit=40`, { signal: ctl.signal })
        .then((r) => setFound({ q: query, entries: r.entries || [], error: '' }))
        .catch((err) => err.name !== 'AbortError' && setFound({ q: query, entries: [], error: err.message }));
      if (providers.size) {
        Promise.all([...providers.values()].map((p) => Promise.resolve().then(() => p.search(q.trim())).then((items) => ({ label: p.label, items: Array.isArray(items) ? items.slice(0, 6) : [] })).catch(() => ({ label: p.label, items: [] }))))
          .then((groups) => !ctl.signal.aborted && setExtra({ q: query, groups }));
      }
    }, 140);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [query]);

  // ---- Items
  const appItem = (a) => ({ key: `app:${a.id}`, recent: { kind: 'app', key: a.id, label: a.name }, app: a, label: a.name, sub: a.subtitle, kind: 'App', run: () => openWindow(a.id) });
  const cmds = commandList(actions).map((c) => ({ key: `cmd:${c.label}`, recent: { kind: 'cmd', key: c.label, label: c.label }, label: c.label, hint: c.hint, kind: 'Command', hay: `${c.label} ${c.keywords || ''}`, run: c.run }));
  const fileItem = (e, isNote) => ({
    key: `file:${e.path}`,
    recent: { kind: isNote ? 'note' : 'file', key: e.path, label: isNote ? e.name.replace(/\.md$/i, '') : e.name, path: e.path, type: e.type },
    img: fileIcon(e),
    label: isNote ? e.name.replace(/\.md$/i, '') : e.name,
    sub: e.match === 'content' && e.snippet ? e.snippet : parentOf(e.path),
    kind: isNote ? 'Note' : e.type === 'dir' ? 'Folder' : 'File',
    run: () => (e.type === 'dir' ? openWindow('cabinet', { path: e.path }) : openFile(e.path)),
  });
  const taskItem = (t) => ({
    key: `task:${t.id}`,
    recent: { kind: 'task', key: t.id, label: t.title, task: t.id },
    img: '/theme/icons/apps/docket.svg',
    label: t.title,
    sub: [t.done ? 'done' : '', dueText(t.due, t.time) && `due ${dueText(t.due, t.time)}`].filter(Boolean).join(' · '),
    kind: 'Task',
    run: () => openWindow('docket', { task: t.id, taskId: t.id }),
  });
  function fromRecent(r) {
    if (r.kind === 'app') return findApp(r.key) ? appItem(findApp(r.key)) : null;
    if (r.kind === 'cmd') return cmds.find((c) => c.label === r.key) || null;
    if (r.kind === 'task') return hasDocket ? taskItem({ id: r.task, title: (tasks || []).find((t) => t.id === r.task)?.title || r.label }) : null;
    if (r.kind === 'file' || r.kind === 'note') return fileItem({ path: r.path, name: r.path.split('/').pop(), type: r.type || 'file', match: 'name' }, r.kind === 'note');
    return null;
  }

  const groups = [];
  if (!query) {
    const rec = (recents || []).slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map(fromRecent).filter(Boolean).slice(0, 8);
    if (rec.length) groups.push({ label: 'Recent', items: rec.map((it) => ({ ...it, key: `recent:${it.key}` })) });
    groups.push({ label: 'Apps', items: APPS.map(appItem) });
    groups.push({ label: 'Commands', items: cmds });
  } else {
    const apps = rank(APPS.map(appItem), query, (it) => `${it.label} ${it.sub || ''} ${it.app.id}`).slice(0, 6);
    const cm = rank(cmds, query, (it) => it.hay).slice(0, 6);
    const entries = found.q === query ? found.entries : [];
    const isNote = (e) => e.type === 'file' && /^\/Notes\//.test(e.path) && /\.md$/i.test(e.name);
    const notes = entries.filter(isNote).slice(0, 6).map((e) => fileItem(e, true));
    const files = entries.filter((e) => !isNote(e)).slice(0, 8).map((e) => fileItem(e, false));
    const tk = rank((tasks || []).filter((t) => t && t.title), query, (t) => `${t.title} ${t.notes || ''} ${(t.tags || []).join(' ')}`, (t) => t.title)
      .sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0)).slice(0, 6).map(taskItem);
    if (apps.length) groups.push({ label: 'Apps', items: apps });
    if (cm.length) groups.push({ label: 'Commands', items: cm });
    if (notes.length) groups.push({ label: 'Notes', items: notes });
    if (files.length) groups.push({ label: 'Files', items: files });
    if (tk.length) groups.push({ label: 'Tasks', items: tk });
    for (const g of extra.q === query ? extra.groups : []) {
      const items = g.items.filter((x) => x && x.label && typeof x.run === 'function').map((x, i) => ({ key: `ext:${g.label}:${i}`, label: String(x.label), sub: x.sub ? String(x.sub) : '', img: x.icon || null, kind: g.label, run: x.run }));
      if (items.length) groups.push({ label: g.label, items });
    }
    // Capture: the text as a new task or note.
    const capture = [];
    const text = q.trim();
    if (hasDocket) {
      const p = parse ? parse(text, new Date()) : null;
      const title = p ? p.title : text;
      if (title) {
        capture.push({
          key: 'new:task', img: '/theme/icons/apps/docket.svg', label: `Add task: ${title}`, kind: 'Create',
          sub: p && p.due ? `due ${dueText(p.due, p.time)}` : 'no due date',
          run: () => addTask(p ? { title: p.title, priority: p.priority, tags: p.tags, repeat: p.repeat, due: p.due, time: p.time } : { title: text }, p && p.list),
        });
      }
    }
    const name = noteName(text);
    if (notesApp && name) capture.push({ key: 'new:note', img: fileIcon({ name: 'x.md' }), label: `New note: ${name}`, sub: `/Notes/${name}.md`, kind: 'Create', run: () => newNote(name, text) });
    if (capture.length) groups.push({ label: 'Create', items: capture });
  }
  const flat = groups.flatMap((g) => g.items);
  // With no hit at all, the capture items are what Enter does.
  // The selection follows the item, not its position, so results arriving later never move it.
  const cur = Math.max(0, selKey ? flat.findIndex((it) => it.key === selKey) : 0);
  const setSel = (i) => setSelKey(flat[i]?.key ?? null);
  useEffect(() => list.current?.querySelector(`[data-idx="${cur}"]`)?.scrollIntoView({ block: 'nearest' }), [cur, flat.length]);

  function remember(r) {
    if (!r) return;
    const id = `${r.kind}-${hash(`${r.kind}:${r.key}`)}`;
    const item = { ...r, at: Date.now() };
    api.put(`${RECENTS}/${id}`, item).catch(() => {});
    const all = [...(recents || []).filter((x) => x.id !== id), { ...item, id }].sort((a, b) => (b.at || 0) - (a.at || 0));
    for (const old of all.slice(MAX_RECENTS)) api.del(`${RECENTS}/${encodeURIComponent(old.id)}`).catch(() => {});
  }

  // "@Groceries" files the task in that Docket list (found by name, else made), like Docket's own quick add.
  async function listIdFor(name) {
    const want = String(name).toLowerCase();
    const { items } = await api.get('/api/data/docket/lists');
    const lists = items || [];
    const found = lists.find((l) => String(l.name || '').toLowerCase() === want) || lists.find((l) => String(l.name || '').toLowerCase().startsWith(want));
    if (found) return found.id;
    const used = new Set(lists.map((l) => l.color));
    const { PIGMENTS = [] } = await import('/ui/index.js').catch(() => ({}));
    const color = PIGMENTS.find((c) => !used.has(c)) || PIGMENTS[lists.length % (PIGMENTS.length || 1)] || null;
    const made = await api.post('/api/data/docket/lists', { name, color, order: Math.max(0, ...lists.map((l) => l.order || 0)) + 1 });
    return made.id;
  }

  async function addTask(fields, listName) {
    if (listName) {
      try {
        fields = { ...fields, listId: await listIdFor(listName) };
      } catch {
        /* no list: the task still goes to the Inbox */
      }
    }
    const body = { title: '', notes: '', listId: null, due: null, time: null, priority: 0, tags: [], done: false, doneAt: null, subtasks: [], repeat: 'none', remind: null, order: Date.now(), ...fields };
    try {
      const item = await api.post('/api/data/docket/tasks', body);
      remember({ kind: 'task', key: item.id, label: item.title, task: item.id });
      showToast({ title: `Task added: ${item.title}`, body: item.due ? `Due ${dueText(item.due, item.time)}. Open it in Docket.` : 'Open it in Docket.', app: 'docket', action: { app: 'docket', args: { task: item.id, taskId: item.id } } });
    } catch (err) {
      showToast({ title: 'The task was not added', body: err.message });
    }
  }

  async function newNote(name, text) {
    try {
      const root = await api.get('/api/fs/list?path=%2F');
      if (!(root.entries || []).some((e) => e.name === 'Notes' && e.type === 'dir')) await api.post('/api/fs/mkdir', { path: '/Notes', parents: true });
      const taken = new Set(((await api.get('/api/fs/list?path=%2FNotes')).entries || []).map((e) => e.name.toLowerCase()));
      let path = `/Notes/${name}.md`;
      for (let n = 2; taken.has(path.slice(7).toLowerCase()) && n < 500; n++) path = `/Notes/${name} ${n}.md`;
      await api.put(`/api/fs/write?path=${encodeURIComponent(path)}`, `# ${text}\n\n`, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
      remember({ kind: 'note', key: path, label: path.split('/').pop().replace(/\.md$/i, ''), path, type: 'file' });
      openFile(path);
    } catch (err) {
      showToast({ title: 'The note was not made', body: err.message });
    }
  }

  async function run(it) {
    if (busy) return;
    if (it.recent) remember(it.recent);
    if (it.kind === 'Create') {
      setBusy(true);
      await it.run();
      onClose();
      return;
    }
    onClose();
    it.run();
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel(Math.min(flat.length - 1, cur + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel(Math.max(0, cur - 1));
    } else if (e.key === 'PageDown' || e.key === 'PageUp') {
      // Jump to the first item of the next / previous group.
      e.preventDefault();
      let start = 0;
      const starts = groups.map((g) => { const s0 = start; start += g.items.length; return s0; });
      const gi = starts.findLastIndex((s0) => s0 <= cur);
      const to = e.key === 'PageDown' ? starts[Math.min(starts.length - 1, gi + 1)] : starts[Math.max(0, cur === starts[gi] ? gi - 1 : gi)];
      setSel(to ?? 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (flat[cur]) run(flat[cur]);
    }
  }

  const searching = !!query && found.q !== query;
  let idx = 0;
  return html`<div class="st-overlay is-top" onPointerDown=${(e) => e.target === e.currentTarget && onClose()}>
    <div class="st-command" role="dialog" aria-label="Commonplace bar" onKeyDown=${onKey}>
      <input ref=${input} class="st-command-input" type="text" role="combobox" aria-expanded="true" aria-controls="st-command-list" aria-activedescendant=${flat[cur] ? `st-cmd-${cur}` : ''}
        placeholder="Find apps, files, notes and tasks, or type a new task" aria-label="Find apps, files, notes and tasks, or type a new task" value=${q} onInput=${(e) => { setQ(e.target.value); setSelKey(null); }} />
      <div id="st-command-list" class="st-command-list" role="listbox" ref=${list} aria-busy=${searching ? 'true' : 'false'}>
        ${groups.map((g) => html`<div key=${g.label} class="st-command-group" role="group" aria-label=${g.label}>
          <div class="st-command-head" aria-hidden="true">${g.label}</div>
          ${g.items.map((it) => {
            const i = idx++;
            return html`<div key=${it.key} id=${`st-cmd-${i}`} role="option" data-idx=${i} aria-selected=${i === cur ? 'true' : 'false'} class=${`st-command-item${i === cur ? ' is-selected' : ''}`}
              onPointerMove=${() => i !== cur && setSel(i)} onClick=${() => run(it)}>
              ${it.app ? html`<${AppIcon} app=${it.app} size=${20} />` : it.img ? html`<img class="st-command-img" src=${it.img} width="20" height="20" alt="" />` : html`<span class="st-command-glyph" aria-hidden="true">›</span>`}
              <span class="st-command-label"><span class="st-command-name">${it.label}</span>${it.sub ? html`<span class="st-command-sub">${it.sub}</span>` : null}</span>
              ${it.hint ? html`<kbd>${it.hint}</kbd>` : null}<span class="st-command-kind">${it.kind}</span>
            </div>`;
          })}
        </div>`)}
        ${query && found.q === query && found.error ? html`<p class="st-command-note" role="alert">Files could not be searched: ${found.error}</p>` : null}
        ${searching ? html`<p class="st-command-note">Searching files and notes…</p>` : null}
        ${!flat.length && !searching ? html`<p class="st-empty">Nothing matches “${q.trim()}”.</p>` : null}
      </div>
      <footer class="st-overlay-foot">Arrow keys to choose, Enter to open, Page Down for the next group, Escape to close.</footer>
    </div>
  </div>`;
}
