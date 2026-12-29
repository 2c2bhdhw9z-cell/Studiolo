// The app contract (PLAN.md section 3). Documented with an example in /os/README.md.
//   export default function App({ win, os, args }) { ... }
import { api, events } from '/os/api.js';
import { appForFile, appsFor, findApp } from '/os/apps.js';
import { registerSearch } from '/os/shell/search.js';
import { beforeClose, desk, focusWindow, getWin, openWindow, patchWin, requestClose, showToast, switchRoom } from '/os/shell/store.js';

// ---- os.settings: cached copy of /api/settings, kept live by `settings.changed`.
let current = {};
const subs = new Set();
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

function applySettings(next) {
  const prev = current;
  current = { ...next };
  for (const sub of [...subs]) {
    try {
      if (sub.key == null) sub.fn(current, prev);
      else if (!same(prev[sub.key], current[sub.key])) sub.fn(current[sub.key], prev[sub.key]);
    } catch (err) {
      console.error('[settings] a listener failed', err);
    }
  }
}

export const settings = {
  /** settings.get('theme') -> value; settings.get() -> copy of every setting. */
  get(key) {
    return key === undefined ? { ...current } : current[key];
  },
  /** settings.set('theme', 'day') or settings.set({ theme: 'day', accent: 'ochre' }). Resolves to all settings. */
  async set(key, value) {
    const changes = key && typeof key === 'object' ? key : { [key]: value };
    const prev = current;
    applySettings({ ...current, ...changes });
    try {
      const res = await api.patch('/api/settings', changes);
      applySettings(res.settings);
      return res.settings;
    } catch (err) {
      applySettings(prev);
      throw err;
    }
  },
  /** settings.on('theme', (value, old) => ...) or settings.on((all, old) => ...). Returns an unsubscribe function. */
  on(key, fn) {
    if (typeof key === 'function') {
      fn = key;
      key = null;
    }
    const sub = { key, fn };
    subs.add(sub);
    return () => subs.delete(sub);
  },
};

/** Forget the cached settings (sign-out, lock) so nothing of one person stays in memory for the next. */
export function resetSettings() {
  applySettings({});
}

export async function loadSettings() {
  const res = await api.get('/api/settings');
  applySettings(res.settings || {});
  return res.settings;
}

events.on('settings.changed', (d) => {
  if (d && d.settings) applySettings(d.settings);
});

// ---- os.notify: POST /api/notifications. Without that API, show a local toast instead.
export async function notify({ title, body = '', app = null, action = null, silent = false } = {}) {
  const t = String(title || '').trim();
  if (!t) throw new Error('A notification needs a title.');
  try {
    return await api.post('/api/notifications', { title: t, body, app, action, silent });
  } catch (err) {
    if (err.status === 404 || err.status === 405) {
      if (!silent) showToast({ title: t, body, app, action });
      return null;
    }
    throw err;
  }
}

// Apps that keep their window args current with win.setArgs: only their windows can be trusted to
// still show the file they were opened on, so only they are reused by openFile.
const tracksArgs = new Set();

// ---- win: one stable handle per window.
const handles = new Map();
export function winHandle(id) {
  let h = handles.get(id);
  if (h) return h;
  h = {
    id,
    setTitle(t) {
      const w = getWin(id);
      if (!w) return;
      const title = String(t ?? '').trim().slice(0, 120) || findApp(w.appId)?.name || 'Window';
      if (w.title !== title) patchWin(id, { title });
    },
    /** Remember what this window shows (e.g. { path }) so a reload reopens the same thing. */
    setArgs(args) {
      const w = getWin(id);
      if (!w || !args || typeof args !== 'object' || Array.isArray(args)) return;
      tracksArgs.add(w.appId);
      const next = JSON.parse(JSON.stringify(args));
      if (JSON.stringify(next) !== JSON.stringify(w.args || {})) patchWin(id, { args: next });
    },
    setDirty(d) {
      const w = getWin(id);
      if (w && !!w.dirty !== !!d) patchWin(id, { dirty: !!d });
    },
    close: () => requestClose(id),
    onBeforeClose(fn) {
      if (!beforeClose.has(id)) beforeClose.set(id, new Set());
      beforeClose.get(id).add(fn);
      return () => beforeClose.get(id)?.delete(fn);
    },
    get focused() {
      return desk.get().focused === id;
    },
  };
  handles.set(id, h);
  return h;
}
desk.subscribe((s) => {
  if (handles.size > s.wins.length) for (const id of handles.keys()) if (!s.wins.some((w) => w.id === id)) handles.delete(id);
});

/** Open a file in the app whose fileTypes match (or { app }); an open window on the same file is focused instead. */
export function openFile(path, { app: appId } = {}) {
  const app = (appId && findApp(appId)) || appForFile(path);
  if (!app) {
    const ext = (/\.[^./]+$/.exec(String(path)) || [''])[0];
    showToast({ title: 'No app opens this file', body: ext ? `Nothing in this studiolo opens ${ext} files yet.` : 'Nothing in this studiolo opens this kind of file yet.' });
    return null;
  }
  // The same file is already open: bring that window forward (in its room) instead of a second copy.
  // Trust a window opened on this path if its app keeps args current (win.setArgs), or if its title
  // ("App — what", the contract's pattern) still names this file, so a window that moved on to another
  // document is never mistaken for this one.
  const name = String(path).split('/').pop();
  const stem = name.replace(/\.[^.]+$/, '');
  const showsIt = (w) => {
    if (tracksArgs.has(w.appId)) return true;
    const t = String(w.title || '');
    const what = t.includes(' — ') ? t.slice(t.lastIndexOf(' — ') + 3) : t;
    return what === name || what === stem;
  };
  const open = desk.get().wins.find((w) => w.appId === app.id && w.args && w.args.path === path && showsIt(w));
  if (open) {
    if (open.room !== desk.get().room) switchRoom(open.room);
    focusWindow(open.id);
    return open.id;
  }
  return openWindow(app.id, { path });
}

// ---- os.windows: every open window of this desktop, in every room (for Orrery).
function listWindows() {
  const s = desk.get();
  const roomName = (id) => s.rooms.find((r) => r.id === id)?.name || id;
  return s.wins.map((w) => ({
    id: w.id,
    appId: w.appId,
    appName: findApp(w.appId)?.name || w.appId,
    title: w.title || findApp(w.appId)?.name || 'Window',
    room: w.room,
    roomName: roomName(w.room),
    minimized: !!w.min,
    focused: s.focused === w.id,
    dirty: !!w.dirty,
  }));
}
export const windows = {
  list: listWindows,
  /** fn(list) on every change to the windows (open, close, focus, title, room); returns an unsubscribe function. */
  on(fn) {
    let last = JSON.stringify(listWindows());
    return desk.subscribe(() => {
      const next = listWindows();
      const key = JSON.stringify(next);
      if (key === last) return;
      last = key;
      fn(next);
    });
  },
  /** Bring a window forward, switching to its room first. */
  focus(id) {
    const w = getWin(id);
    if (!w) return false;
    if (w.room !== desk.get().room) switchRoom(w.room);
    focusWindow(id);
    return true;
  },
  /** Close politely (onBeforeClose hooks, then "Close without saving?" for a dirty window). Resolves to true when it closed. */
  close: (id) => requestClose(id),
};

// ---- os: one object shared by every app.
export function createOS(user) {
  const me = { ...user };
  const off = events.on('profile.changed', (u) => u && Object.assign(me, u));
  const os = {
    user: me,
    api,
    events,
    settings,
    notify,
    openApp: (id, args = {}) => openWindow(id, args),
    appsFor: (path) => appsFor(path).map(({ load, ...m }) => m),
    openFile,
    registerSearch,
    windows,
  };
  Object.defineProperty(os, 'dispose', { value: off, enumerable: false });
  return os;
}
