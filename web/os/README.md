# The Studiolo shell and the app contract

The shell lives in `web/os/`: `main.js` (sign-in, lock card, desktop), `sdk.js` (the app contract), `shell/` (window manager, cornice, shelf, App Cabinet, command bar, notifications, theme) and `shell/shell.css` (design tokens only).

## Writing an app

An app is a folder `web/apps/<id>/` with `manifest.json`, `app.js` and an optional `app.css`. The shell lists apps from `GET /api/apps`, loads `css` once (the first time a window of the app opens) and imports `entry` when a window opens.

```json
{ "id": "docket", "name": "Docket", "subtitle": "Tasks", "icon": "/theme/icons/apps/docket.svg",
  "entry": "/apps/docket/app.js", "css": "/apps/docket/app.css", "fileTypes": [],
  "size": { "w": 760, "h": 520 }, "minSize": { "w": 360, "h": 240 },
  "single": false, "category": "work", "order": 30 }
```

`app.js` exports one Preact component. Import Preact only through `/os/lib.js`.

```js
import { html, useEffect, useState } from '/os/lib.js';

export default function Docket({ win, os, args }) {
  const [text, setText] = useState('');

  // Keep the title current and protect unsaved work.
  useEffect(() => win.setTitle(args.path ? args.path.split('/').pop() : 'Docket'), [args.path]);
  useEffect(() => win.setDirty(text !== ''), [text]);
  useEffect(() => win.onBeforeClose(async () => {
    // return false to keep the window open
  }), []);

  // Live settings: the listener gets (value, oldValue). Unsubscribe on unmount.
  const [h24, setH24] = useState(os.settings.get('clock24'));
  useEffect(() => os.settings.on('clock24', setH24), []);

  // Live data from the server.
  useEffect(() => os.events.on('data.changed', (e) => { if (e.app === 'docket') { /* reload */ } }), []);

  async function save() {
    await os.api.post('/api/data/docket/tasks', { title: text });
    setText('');
    os.notify({ title: 'Task added', body: text, app: 'docket', action: { app: 'docket', args: {} } });
  }

  return html`<div>
    <p>Hello ${os.user.displayName}${win.focused ? '' : ' (window not focused)'}</p>
    <input value=${text} onInput=${(e) => setText(e.target.value)} />
    <button onClick=${save}>Add</button>
    <button onClick=${() => os.openFile('/Notes/plan.md')}>Open plan</button>
    <button onClick=${() => win.close()}>Close</button>
  </div>`;
}
```

## `os` (one object shared by every app)

| Member | What it does |
|---|---|
| `os.user` | `{ id, username, displayName, ... }` of the signed-in person. Kept current on `profile.changed`. |
| `os.api` | `get/post/put/patch/del(url, body)` from `/os/api.js`. Adds `X-Requested-With: studiolo`, parses JSON, throws `ApiError { status, message, code }`. |
| `os.events` | `os.events.on(type, fn)` returns an unsubscribe function. Server-sent events of this user (`data.changed`, `settings.changed`, `fs.changed`, `notification`, ...). |
| `os.openApp(id, args)` | Opens a window of app `id` in the current room and returns its window id. A `single` app is brought to the current room and focused instead; non-empty `args` replace its args. |
| `os.openFile(path, { app })` | Picks the app whose manifest `fileTypes` matches the end of `path` (or the app `app`) and opens it with `{ path }`. If a window of that app already shows `path`, that window is focused instead (the shell switches to its room). The shell trusts a window to still show `path` when its app keeps args current with `win.setArgs` (an app that switches documents inside one window should call it), or when the window title ("App — what") still names the file. If no app matches, the shell shows a short message and returns `null`. |
| `os.appsFor(path)` | The manifests of every app whose `fileTypes` match `path` (for an "Open with" menu); the first one is what `openFile` uses. |
| `os.registerSearch({ id, label, search })` | Adds results to the Commonplace bar (Ctrl+K). `search(query)` returns (or resolves to) up to 6 items `{ label, sub, icon, run }`; they show under the heading `label`. Returns an unregister function; register while your app is open, unregister on unmount. |
| `os.windows` | Every open window of this desktop in every room. `list()` gives `[{ id, appId, appName, title, room, roomName, minimized, focused, dirty }]`; `on(fn)` calls `fn(list)` whenever that list changes and returns an unsubscribe function; `focus(id)` switches to the window's room and brings it forward; `close(id)` closes it politely (hooks, then the unsaved-changes question) and resolves to `true` when it closed. |
| `os.notify({ title, body, app, action, silent })` | `POST /api/notifications`. `action` is `{ app, args }` (or an app id); clicking the notification opens it. Without the notifications API it shows a toast instead. |
| `os.settings.get(key)` | The current value (sync). `get()` returns a copy of all settings. |
| `os.settings.set(key, value)` | `PATCH /api/settings`. Also `set({ a: 1, b: 2 })`. Resolves to all settings; rejects with the server's message. App-specific keys must look like `app.<id>.<name>`. |
| `os.settings.on(key, fn)` | `fn(value, oldValue)` whenever `key` changes in any tab; `on(fn)` gets `(all, old)`. Returns an unsubscribe function. |

## `win` (one stable handle per window)

| Member | What it does |
|---|---|
| `win.id` | Window id (stable across reloads; the layout is saved on the server). |
| `win.setTitle(text)` | Title bar text. Empty text falls back to the app name. |
| `win.setArgs(args)` | Replaces this window's args (a plain JSON object, e.g. `{ path }`). They are saved with the layout, so a reload or another browser reopens the window on the same thing. The app gets the new `args` prop. |
| `win.setDirty(bool)` | While `true`, the title bar shows a small accent dot before the title and closing asks "Close without saving?" first. |
| `win.close()` | Closes politely: runs `onBeforeClose` hooks, then asks if dirty. Resolves to `true` when the window closed. |
| `win.onBeforeClose(fn)` | `fn()` may return (or resolve to) `false` to keep the window open. Returns an unsubscribe function. Runs before the dirty check, so an app can save and `setDirty(false)` here. |
| `win.focused` | `true` while this window is the focused one. The component re-renders when it changes. Bind app shortcuts only while it is `true`. |

## Rules the shell keeps for you

- **Error boundary.** If your component throws while rendering, only your window shows "<App> stopped working" with Close and Try again. If `app.js` fails to import, the window says "<App> could not start".
- **Windows stay mounted** while minimized or in another room, so app state is kept. They unmount on close, lock and sign-out.
- **Args are saved.** `args` are stored with the layout and given back after a reload, so keep them small and JSON-only (`{ path }`, `{ id }`).
- **Shortcuts.** The shell uses Ctrl+K, Ctrl+/, Ctrl+Alt+1..9 and Ctrl+Alt+L. If your app handles one of these itself, call `e.preventDefault()` and the shell leaves it alone. Never bind Ctrl+W, Ctrl+T, Ctrl+N or Ctrl+Tab.
- **Styles.** Use the design tokens (`var(--st-...)`) and scope your CSS under a class of your own; `app.css` is global once loaded. Text sizes may be multiplied by `var(--st-text-scale)` (the Text size setting).
