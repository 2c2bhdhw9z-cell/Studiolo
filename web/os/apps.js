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

/** Every app whose manifest `fileTypes` match the path (".md", ".abacus"...). */
export function appsFor(path) {
  const lower = String(path || '').toLowerCase();
  return APPS.filter((a) => (a.fileTypes || []).some((ext) => typeof ext === 'string' && ext && lower.endsWith(ext.toLowerCase())));
}

export function appForFile(path) {
  return appsFor(path)[0] || null;
}
