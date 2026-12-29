// App registry, loaded from GET /api/apps (one manifest.json per folder in web/apps/).
import { api } from '/os/api.js';

export let APPS = [];

export async function loadApps() {
  const { apps } = await api.get('/api/apps');
  APPS = apps.map((m) => ({ ...m, load: () => import(m.entry) }));
  return APPS;
}

export function findApp(id) {
  return APPS.find((a) => a.id === id) || null;
}

export function appForFile(path) {
  const lower = String(path).toLowerCase();
  return APPS.find((a) => (a.fileTypes || []).some((ext) => lower.endsWith(ext))) || null;
}
