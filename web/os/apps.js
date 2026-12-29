// The app registry. Every app is a folder web/apps/<id>/ whose app.js exports
//   export default function App({ win, os, args }) { return html`...`; }
// and is listed here. `fileTypes` lets the shell open files in the right app.
export const APPS = [
  {
    id: 'welcome',
    name: 'Welcome',
    subtitle: 'About this studiolo',
    icon: '/theme/icons/studiolo.svg',
    load: () => import('/apps/welcome/app.js'),
    size: { w: 560, h: 420 },
    single: true,
  },
];

export function findApp(id) {
  return APPS.find((a) => a.id === id) || null;
}

export function appForFile(path) {
  const lower = String(path).toLowerCase();
  return APPS.find((a) => (a.fileTypes || []).some((ext) => lower.endsWith(ext))) || null;
}
