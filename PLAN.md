# Studiolo: the plan

Hard stop: **2026-12-29 09:51:59 UTC** (8 hours from 01:49:23 UTC plus 156 s of model outage added back).

## 1. What Studiolo is

In a Renaissance palace, a *studiolo* was a small private study where one person kept their books, instruments and curiosities. Its walls were inlaid wood (intarsia) that showed half-open cupboards full of objects. Studiolo is that room in the browser: a calm, private place to do real work, where everything you make is still there tomorrow, on any browser you sign in from.

What makes it different from other web desktops:

1. **Rooms.** Your studiolo has rooms (Study, Workshop, Library by default; rename, add, remove). Each room keeps its own windows and its own wall. The whole layout is saved on the server, so a reload or another browser brings back the same rooms and windows.
2. **The intarsia look.** Walls are geometric marquetry patterns in walnut, pear and maple. By day the palette is plaster and parchment ("Day"); at night it is the study by lamplight ("Lamplight"). Accents are Renaissance pigments: Lapis, Vermilion, Verdigris, Ochre, Malachite, Murex. Window frames carry a fine inlaid line. Icons are line drawings of study objects (cabinet, quill, abacus, astrolabe, lute...).
3. **The Commonplace bar** (Ctrl+K): one box to find anything (apps, files, notes, tasks, events, mail, people, settings, commands) and to capture something in plain words ("call Ana tomorrow 3pm" becomes a task with a due time).
4. **Private by design.** Every byte a person makes is stored on the server under their own account. Nothing personal is kept in localStorage. The lock screen survives a reload. Search history and recents are per user.

No AI features (decided by the owner).

## 2. The apps (in build order)

Names are Studiolo's own; the subtitle says plainly what each one is.

| Tier | App id | Name | What it is | Data |
|---|---|---|---|---|
| A | cabinet | Cabinet | Files | files API |
| A | commonplace | Commonplace | Notes (Markdown, wikilinks, backlinks) | `.md` files in /Notes |
| A | docket | Docket | Tasks | data API |
| A | almanac | Almanac | Calendar | data API + reminders |
| A | abacus | Abacus | Spreadsheet | `.abacus` files |
| A | folio | Folio | Documents (rich text) | `.folio` files |
| A | letters | Letters | Mail between people on this Studiolo | mail API |
| A | salon | Salon | Chat rooms and direct messages | chat API |
| A | settings | Settings | Appearance, account, rooms, privacy | settings API |
| A | console | Console | Terminal over your own files | files API |
| B | easel | Easel | Paint | `.png` files |
| B | loggia | Loggia | Photos | image files |
| B | lectern | Lectern | Reader with a public-domain library | files in /Library |
| B | horologe | Horologe | Clocks, alarms, timer, stopwatch | data API + reminders |
| B | tavola | Tavola | Whiteboard | `.tavola` files |
| B | monochord | Monochord | Music studio (sequencer + synth, WAV export) | `.mono` files |
| B | cantoria | Cantoria | Music player | audio files |
| B | reckoner | Reckoner | Calculator | data API (history) |
| B | rubrica | Rubrica | Contacts | data API |
| B | diario | Diario | Private journal | data API |
| B | orrery | Orrery | System monitor | stats API |
| B | vademecum | Vademecum | Handbook for every app and shortcut | static |
| C | proscenio | Proscenio | Slides | `.deck` files |
| C | bottega | Bottega | Code editor with live HTML preview | files API |
| C | chess | Scacchi | Chess against the computer or a friend | data API |
| C | mulino | Mulino | Nine Men's Morris | data API |
| C | coffer | Coffer | Password vault, encrypted in the browser | data API |

Rule from the brief: a finished app beats a half-finished one, and an app that breaks the desktop is worse than no app. We go deep before we go wide.

## 3. Architecture (binding contracts)

- **Run:** `PORT=<n> ./start.sh` runs `node server/index.js` (Node 20+, no build step). Data lives in `DATA_DIR` (default `./data`, git-ignored).
- **Server:** plain Node `http`. Route modules in `server/routes/*.js` export `default (router, services)` and load automatically. Handlers get `ctx` (`user`, `session`, `params`, `query`, `body()`, `raw()`) and return JSON. Throw `services.HttpError(status, message)`. Every non-GET request needs the header `X-Requested-With: studiolo` (`/os/api.js` adds it). Options: `{ auth: false }` for public routes, `{ allowLocked: true }` for routes that must work while the screen is locked.
- **Storage:** `services.store.userDoc(userId, name, fallback)` for per-user JSON; `services.store.userDir(userId, ...)` for per-user directories. **Nothing of one user is ever readable by another user**, except what they send on purpose (mail, chat).
- **Live updates:** `services.events.publish(userId, type, data)` sends a server-sent event to every tab of that user. Clients use `events.on(type, fn)` from `/os/api.js`. Every mutation that another tab could show must publish an event.
- **Seeding:** listen to `services.bus.on('user:created', user => ...)` to seed a new account (folders, welcome files, sample data).
- **Frontend:** Preact + htm from `web/vendor/`, imported only through `/os/lib.js`. No build step.
- **Apps:** `web/apps/<id>/manifest.json` + `web/apps/<id>/app.js` (+ optional `app.css`). The shell lists apps from `GET /api/apps`, which reads every manifest. Adding an app never edits a shared file. Manifest:
  `{ "id", "name", "subtitle", "icon": "/theme/icons/apps/<id>.svg", "entry": "/apps/<id>/app.js", "css": "/apps/<id>/app.css", "fileTypes": [".md"], "size": { "w": 860, "h": 560 }, "single": false, "category": "work|create|connect|play|system", "order": 10 }`
- **App component:** `export default function App({ win, os, args })`.
  - `os.user`, `os.api`, `os.events`, `os.openApp(id, args)`, `os.openFile(path)`, `os.notify({ title, body, app, action })`, `os.settings` (`get`, `set`, `on`).
  - `win.id`, `win.setTitle(t)`, `win.setDirty(bool)`, `win.close()`, `win.onBeforeClose(fn)`, `win.focused`.
  - `args` is what the opener passed, e.g. `{ path: '/Documents/plan.folio' }`.
  - Shortcuts inside an app fire only while its window is focused.
- **UI kit:** `web/ui/` (`import { Button, confirm, toast, showContextMenu, ... } from '/ui/index.js'`). Apps use the kit instead of making their own dialogs, menus and toasts.
- **Design tokens:** CSS custom properties from `web/theme/tokens.css` (names in TEAM.md). Themes switch with `<html data-theme="day|lamplight" data-accent="lapis|vermilion|verdigris|ochre|malachite|murex">`. No hard-coded colours in app CSS.

## 4. Layers and owners

| Layer | Seats | Owns |
|---|---|---|
| Server and data | os-backend-1..4 | `server/`, `start.sh`, `package.json` |
| Desktop shell and app framework | os-frontend-1 (shell), os-frontend-2 (UI kit) | `web/os/`, `web/ui/` |
| App screens | os-frontend-3..6 (and 1..2 when free) | `web/apps/<id>/` |
| Look | os-designer-1..2 | `web/theme/` |
| Tests | os-tester-1..3 | `tests/` |
| Quality bar | os-quality-1..2 | `team/quality/` and fix requests |
| Plan, cards, integration, FEATURES.md, CREDITS.md, REPORT.md | os-architect | `PLAN.md`, `team/`, the three root files |

## 5. How we work

See `team/TEAM.md`. In short: one card per agent at a time, each card has a deadline and a port, every agent tests in a real browser and looks at its screenshots, and nothing goes into FEATURES.md until an independent tester has tried the exact line and approved it.
