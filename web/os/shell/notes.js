// Notifications for the bell, the tray and toasts. API from the notifications seat:
// GET /api/notifications -> { items, unread }; POST /:id/read; POST /read-all; DELETE; events `notification`, `notifications.changed`.
import { api, events } from '/os/api.js';
import { findApp } from '/os/apps.js';
import { settings } from '/os/sdk.js';
import { createStore, openWindow, showToast } from '/os/shell/store.js';

export const notes = createStore({ items: [], unread: 0, available: false });
const when = (n) => Date.parse(n.createdAt || n.at || n.time || 0) || 0;

export async function refreshNotes() {
  try {
    const r = await api.get('/api/notifications');
    const items = [...(Array.isArray(r.items) ? r.items : [])].filter((n) => n && n.title).sort((a, b) => when(b) - when(a));
    notes.set({ items, unread: typeof r.unread === 'number' ? r.unread : items.filter((n) => !n.read).length, available: true });
  } catch {
    notes.set({ items: [], unread: 0, available: false });
  }
}

export function runAction(n) {
  const a = n.action;
  if (a && typeof a === 'object' && a.app && findApp(a.app)) return openWindow(a.app, a.args || {});
  if (typeof a === 'string' && findApp(a)) return openWindow(a, {});
  if (n.app && findApp(n.app)) return openWindow(n.app, (a && a.args) || {});
  return null;
}

export async function openNote(n) {
  if (!n.read && n.id && notes.get().available) {
    notes.set((s) => ({ ...s, items: s.items.map((x) => (x.id === n.id ? { ...x, read: true } : x)), unread: Math.max(0, s.unread - 1) }));
    api.post(`/api/notifications/${encodeURIComponent(n.id)}/read`).catch(() => {});
  }
  runAction(n);
}

export async function markAllRead() {
  notes.set((s) => ({ ...s, unread: 0, items: s.items.map((x) => ({ ...x, read: true })) }));
  await api.post('/api/notifications/read-all').catch(() => {});
}

export async function clearNotes() {
  notes.set((s) => ({ ...s, unread: 0, items: [] }));
  await api.del('/api/notifications').catch(() => {});
}

let offs = [];
export function startNotes() {
  stopNotes();
  refreshNotes();
  offs = [
    events.on('notification', (data) => {
      const n = data?.notification || data?.item || data;
      if (n && n.title && !n.silent && !settings.get('dnd')) showToast({ title: n.title, body: n.body, note: n });
      refreshNotes();
    }),
    events.on('notifications.changed', (d) => {
      if (d && typeof d.unread === 'number') notes.set((s) => ({ ...s, unread: d.unread }));
      refreshNotes();
    }),
  ];
}
export function stopNotes() {
  for (const off of offs) off();
  offs = [];
  notes.set({ items: [], unread: 0, available: false });
}
