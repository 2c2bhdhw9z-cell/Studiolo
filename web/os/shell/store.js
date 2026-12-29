// Desktop state (rooms and windows), the actions on it, and layout persistence.
// One module-level store shared by every shell part and by the app SDK (/os/sdk.js).
import { useEffect, useState } from '/os/lib.js';
import { api } from '/os/api.js';
import { findApp } from '/os/apps.js';

export const DEFAULT_ROOMS = [
  { id: 'study', name: 'Study' },
  { id: 'workshop', name: 'Workshop' },
  { id: 'library', name: 'Library' },
];
const LAYOUT_URL = '/api/data/shell/state/layout';
export const MIN_W = 280;
export const MIN_H = 180;

export function createStore(initial) {
  let value = initial;
  const subs = new Set();
  return {
    get: () => value,
    set(next) {
      value = typeof next === 'function' ? next(value) : next;
      for (const fn of [...subs]) fn(value);
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function useStore(store) {
  const [, force] = useState(0);
  useEffect(() => store.subscribe(() => force((n) => n + 1)), [store]);
  return store.get();
}

const fresh = () => ({
  rooms: DEFAULT_ROOMS.map((r) => ({ ...r })),
  room: DEFAULT_ROOMS[0].id,
  wins: [],
  focused: null,
  z: 10,
  preview: null,
  loaded: false,
});

export const desk = createStore(fresh());
desk.subscribe((s) => {
  if (s.loaded) scheduleSave();
});

/** Size of the desk area in px, measured by the Desktop. */
export const deskSize = { w: 1200, h: 760 };

/** Functions registered with win.onBeforeClose, per window id. */
export const beforeClose = new Map();

export function getWin(id) {
  return desk.get().wins.find((w) => w.id === id) || null;
}

export function patchWin(id, fields) {
  desk.set((s) => ({ ...s, wins: s.wins.map((w) => (w.id === id ? { ...w, ...fields } : w)) }));
}

function topIn(s, room = s.room, except = null) {
  let best = null;
  for (const w of s.wins) if (w.room === room && !w.min && w.id !== except && (!best || w.z > best.z)) best = w;
  return best;
}

export function focusWindow(id) {
  const s = desk.get();
  const w = s.wins.find((x) => x.id === id);
  if (!w) return;
  if (s.focused === id && w.z === s.z && !w.min) return;
  const z = s.z + 1;
  desk.set({ ...s, z, focused: id, wins: s.wins.map((x) => (x.id === id ? { ...x, z, min: false } : x)) });
}

let seq = 0;
const uid = (p) => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

const cssLoaded = new Set();
export function loadAppCss(app) {
  if (!app?.css || cssLoaded.has(app.css)) return;
  cssLoaded.add(app.css);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = app.css;
  link.dataset.app = app.id;
  document.head.appendChild(link);
}

export function openWindow(appId, args) {
  const app = findApp(appId);
  if (!app) return null;
  loadAppCss(app);
  const s = desk.get();
  const hasArgs = !!args && typeof args === 'object' && Object.keys(args).length > 0;
  if (app.single) {
    const ex = s.wins.find((w) => w.appId === appId);
    if (ex) {
      const z = s.z + 1;
      desk.set({ ...s, z, focused: ex.id, wins: s.wins.map((w) => (w.id === ex.id ? { ...w, room: s.room, min: false, z, args: hasArgs ? args : w.args } : w)) });
      return ex.id;
    }
  }
  const id = uid('w');
  const W = Math.max(MIN_W, Math.min(app.size?.w || 640, deskSize.w - 16));
  const H = Math.max(MIN_H, Math.min(app.size?.h || 460, deskSize.h - 16));
  const here = s.wins.filter((w) => w.room === s.room && !w.min).length;
  const off = (here % 8) * 28;
  const x = Math.max(8, Math.min(Math.round((deskSize.w - W) / 2) - 60 + off, deskSize.w - W - 8));
  const y = Math.max(8, Math.min(Math.round((deskSize.h - H) / 3) - 10 + off, deskSize.h - H - 8));
  const z = s.z + 1;
  const win = { id, appId, args: hasArgs ? args : {}, title: app.name, x, y, w: W, h: H, min: false, max: false, snap: null, room: s.room, z, dirty: false };
  desk.set({ ...s, z, focused: id, wins: [...s.wins, win] });
  return id;
}

export function closeNow(id) {
  desk.set((s) => {
    const next = { ...s, wins: s.wins.filter((w) => w.id !== id) };
    if (s.focused === id) next.focused = topIn(next)?.id ?? null;
    return next;
  });
  beforeClose.delete(id);
}

/** Close politely: onBeforeClose hooks may cancel; a dirty window asks first. */
export async function requestClose(id) {
  if (!getWin(id)) return true;
  for (const fn of [...(beforeClose.get(id) || [])]) {
    try {
      if ((await fn()) === false) return false;
    } catch (err) {
      console.error('[shell] onBeforeClose failed', err);
    }
  }
  const w = getWin(id);
  if (!w) return true;
  if (w.dirty) {
    focusWindow(id);
    patchWin(id, { confirmClose: true });
    return false;
  }
  closeNow(id);
  return true;
}

export function minimizeWindow(id) {
  desk.set((s) => {
    const next = { ...s, wins: s.wins.map((w) => (w.id === id ? { ...w, min: true } : w)) };
    if (s.focused === id) next.focused = topIn(next)?.id ?? null;
    return next;
  });
}

export function toggleMaximize(id) {
  const w = getWin(id);
  if (w) patchWin(id, { max: !(w.max || w.snap), snap: null });
}

// Rooms
export function switchRoom(id) {
  const s = desk.get();
  if (s.room === id || !s.rooms.some((r) => r.id === id)) return;
  desk.set({ ...s, room: id, focused: topIn(s, id)?.id ?? null });
}

export function addRoom(name) {
  const s = desk.get();
  let n = s.rooms.length + 1;
  let clean = String(name || '').trim().slice(0, 32);
  if (!clean) {
    while (s.rooms.some((r) => r.name === `Room ${n}`)) n++;
    clean = `Room ${n}`;
  }
  const id = uid('r');
  desk.set({ ...s, rooms: [...s.rooms, { id, name: clean }] });
  return id;
}

export function renameRoom(id, name) {
  const clean = String(name || '').trim().slice(0, 32);
  if (!clean) return;
  desk.set((s) => ({ ...s, rooms: s.rooms.map((r) => (r.id === id ? { ...r, name: clean } : r)) }));
}

/** Remove a room; its windows move to the first remaining room. */
export function removeRoom(id) {
  const s = desk.get();
  if (s.rooms.length <= 1 || !s.rooms.some((r) => r.id === id)) return null;
  const rooms = s.rooms.filter((r) => r.id !== id);
  const first = rooms[0];
  const next = { ...s, rooms, wins: s.wins.map((w) => (w.room === id ? { ...w, room: first.id } : w)), room: s.room === id ? first.id : s.room };
  next.focused = topIn(next)?.id ?? null;
  desk.set(next);
  return first;
}

export function moveToRoom(winId, roomId) {
  desk.set((s) => {
    const next = { ...s, wins: s.wins.map((w) => (w.id === winId ? { ...w, room: roomId } : w)) };
    if (s.focused === winId && roomId !== s.room) next.focused = topIn(next)?.id ?? null;
    return next;
  });
}

// Layout persistence: /api/data/shell/state/layout, debounced.
let saveTimer = null;
let lastSaved = '';
let chain = Promise.resolve();
let inFlight = 0;
const num = (v, d) => (Number.isFinite(v) ? v : d);

function snapshot(s) {
  return {
    v: 1,
    room: s.room,
    rooms: s.rooms.map((r) => ({ id: r.id, name: r.name })),
    wins: [...s.wins]
      .sort((a, b) => a.z - b.z)
      .map((w) => ({ id: w.id, appId: w.appId, args: w.args || {}, title: w.title, x: Math.round(w.x), y: Math.round(w.y), w: Math.round(w.w), h: Math.round(w.h), min: !!w.min, max: !!w.max, snap: w.snap || null, room: w.room })),
  };
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveLayout, 600);
}

/** Save now if anything changed. Returns a promise that settles when the save is done. */
export function saveLayout() {
  clearTimeout(saveTimer);
  saveTimer = null;
  const s = desk.get();
  if (!s.loaded) return chain;
  const body = JSON.stringify(snapshot(s));
  if (body === lastSaved) return chain;
  lastSaved = body;
  inFlight++;
  chain = chain
    .then(() => api.put(LAYOUT_URL, JSON.parse(body)))
    .catch((err) => {
      if (lastSaved === body) lastSaved = '';
      console.warn('[shell] the layout was not saved:', err.message);
    })
    .finally(() => {
      inFlight--;
    });
  return chain;
}

/** Last-chance save when the tab goes away (keepalive survives the unload). */
export function saveLayoutOnExit() {
  const s = desk.get();
  if (!s.loaded) return;
  const body = JSON.stringify(snapshot(s));
  if (body === lastSaved) return;
  lastSaved = body;
  try {
    fetch(LAYOUT_URL, { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'studiolo' }, body });
  } catch {
    /* the tab is closing */
  }
}

async function fetchSaved() {
  const { items } = await api.get('/api/data/shell/state');
  return (items || []).find((i) => i.id === 'layout') || null;
}

/** Turn a saved layout into desk state (unknown apps dropped, values checked). */
function fromSaved(saved) {
  const s = fresh();
  if (saved && Array.isArray(saved.rooms)) {
    const rooms = saved.rooms.filter((r) => r && typeof r.id === 'string' && typeof r.name === 'string' && r.name.trim()).map((r) => ({ id: r.id, name: r.name.slice(0, 32) }));
    if (rooms.length) s.rooms = rooms;
    s.room = s.rooms.some((r) => r.id === saved.room) ? saved.room : s.rooms[0].id;
    let z = 10;
    const seenSingle = new Set();
    s.wins = (Array.isArray(saved.wins) ? saved.wins : [])
      .filter((w) => {
        const app = w && typeof w.id === 'string' && findApp(w.appId);
        if (!app) return false;
        if (app.single) {
          if (seenSingle.has(app.id)) return false;
          seenSingle.add(app.id);
        }
        return true;
      })
      .map((w) => ({
        id: w.id,
        appId: w.appId,
        args: w.args && typeof w.args === 'object' ? w.args : {},
        title: typeof w.title === 'string' && w.title ? w.title : findApp(w.appId).name,
        x: num(w.x, 40),
        y: num(w.y, 40),
        w: Math.max(MIN_W, num(w.w, 640)),
        h: Math.max(MIN_H, num(w.h, 460)),
        min: !!w.min,
        max: !!w.max,
        snap: w.snap === 'left' || w.snap === 'right' ? w.snap : null,
        room: s.rooms.some((r) => r.id === w.room) ? w.room : s.rooms[0].id,
        z: ++z,
        dirty: false,
      }));
    s.z = z;
  }
  s.focused = topIn(s)?.id ?? null;
  s.loaded = true;
  return s;
}

export async function loadLayout() {
  let saved = null;
  try {
    saved = await fetchSaved();
  } catch (err) {
    console.warn('[shell] could not load the saved layout:', err.message);
  }
  const s = fromSaved(saved);
  lastSaved = JSON.stringify(snapshot(s));
  for (const w of s.wins) loadAppCss(findApp(w.appId));
  desk.set(s);
}

/**
 * Another tab or browser may have saved a newer layout: adopt it, but only when this tab has
 * nothing of its own waiting (no pending or running save, no unsaved window, no change meanwhile).
 */
export async function adoptNewerLayout() {
  const before = desk.get();
  if (!before.loaded || saveTimer || inFlight || before.wins.some((w) => w.dirty)) return false;
  let saved = null;
  try {
    saved = await fetchSaved();
  } catch {
    return false;
  }
  if (!saved || desk.get() !== before || saveTimer || inFlight) return false;
  const next = fromSaved(saved);
  const body = JSON.stringify(snapshot(next));
  if (body === lastSaved) return false;
  lastSaved = body;
  for (const w of next.wins) loadAppCss(findApp(w.appId));
  desk.set(next);
  return true;
}

export function resetDesk() {
  clearTimeout(saveTimer);
  saveTimer = null;
  lastSaved = '';
  beforeClose.clear();
  desk.set(fresh());
}

// Small shell-wide stores: toasts and the context menu.
export const toasts = createStore([]);
let toastSeq = 0;
export function showToast(t) {
  const id = ++toastSeq;
  const item = typeof t === 'string' ? { id, title: t } : { ...t, id };
  toasts.set((list) => [...list.slice(-3), item]);
  setTimeout(() => dismissToast(id), item.timeout || 5000);
  return id;
}
export function dismissToast(id) {
  toasts.set((list) => list.filter((t) => t.id !== id));
}

export const menu = createStore(null); // { x, y, items: [{ label, run, hint, disabled, separator, heading }] }
export function showMenu(x, y, items) {
  menu.set({ x, y, items, key: Date.now() });
}
export function closeMenu() {
  if (menu.get()) menu.set(null);
}
