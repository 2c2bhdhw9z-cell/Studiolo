# Card w1-os-frontend-1: the desktop shell and the app contract

- Seat: **os-frontend-1** (desktop shell and app framework). Port **18106**. Worktree `/projects/sandbox/wt/os-frontend-1`, branch `os-frontend-1/w1`.
- **Deadline: 03:02 UTC.** Hard stop of the whole build: 09:51:59 UTC. Run `date -u`; never guess the time.
- First read `PLAN.md` (sections 1 and 3 are your contract), `team/TEAM.md`, and the current `web/os/*.js`, `web/index.html`, `server/routes/auth.js`, `server/routes/settings.js`, `server/routes/data.js`.

## Goal
Turn the first-version desktop into the Studiolo shell that every app runs in. You own `web/os/` and `web/index.html`. Put components in `web/os/shell/`, the app SDK in `web/os/sdk.js`, shell styles in `web/os/shell/shell.css` (tokens only: `var(--st-...)`; link it from index.html). Other seats are building in parallel right now: the UI kit (`/ui/`), the design system (`/theme/`), the files API, and the notifications API. Code against the contracts in PLAN.md; do not wait for them.

## Build
P1, in this order:
1. **Window manager.** Open, focus, z-order, close. Drag by the title bar. Resize from every edge and corner, with minimum sizes; windows stay reachable inside the viewport. Minimize, maximize/restore (also by double-clicking the title). Snap: drag to the left or right edge for halves, to the top for maximized. A per-window error boundary: if an app throws, its window shows a plain error with a Close button and the desktop keeps working. Load each app's optional `css` from its manifest once.
2. **The app contract** (`web/os/sdk.js`) exactly as in PLAN.md section 3: `os.user`, `os.api`, `os.events`, `os.openApp`, `os.openFile` (picks the app by manifest `fileTypes`), `os.notify` (POSTs `/api/notifications`), `os.settings` (`get`, `set`, `on`; backed by `/api/settings` and the `settings.changed` event), and the `win` handle (`setTitle`, `setDirty`, `close`, `onBeforeClose`, `focused`). If `setDirty(true)` is on, closing asks for confirmation. Document the contract with a short example in `web/os/README.md`.
3. **Rooms.** The cornice (top bar) shows the rooms as tabs: Study, Workshop, Library by default. Each window belongs to one room; switching rooms shows only that room's windows. Add, rename and remove rooms (removing moves its windows to the first room). Ctrl+Alt+1..9 switches rooms. A window's title-bar menu (right-click) offers Move to room.
4. **Layout that survives.** Save rooms and open windows (app id, args, position, size, minimized, maximized, room) to the data API (`/api/data/shell/state/layout`, debounced) and restore them after sign-in or reload, in any browser.
5. **The cornice.** Left: the Studiolo mark with a menu (About Studiolo, which opens Welcome; Lock screen; Sign out). Middle: rooms. Right: a search trigger, the notification bell, the clock (local time; 24 h unless `clock24` is false; a click shows the full date), and the user's name.
6. **The shelf.** A slim rail on the left edge with pinned apps (settings `pinned`, or a sensible default) and a mark on apps that have open windows; clicking a minimized app's icon restores it. A button at the bottom opens the **App Cabinet**: an overlay with every app from `/api/apps` arranged on shelves by `category`, a filter box, arrow keys and Enter to open, Escape to close. Do not imitate any other OS's dock or taskbar.
7. **Lock screen that really locks.** Lock from the menu or Ctrl+Alt+L: `POST /api/auth/lock`, then the desktop is removed from the page (not just covered) and a lock card shows the user, a large clock and a password field. Reloading the page while locked shows the lock card again (`/api/auth/me` returns `locked: true`). A wrong password shows an inline message; the right one (`POST /api/auth/unlock`) returns to the same desktop.
8. **Sign out** goes to the sign-in page at once and closes the event stream. The sign-in page keeps "Create an account" and shows inline errors.
9. **Notifications.** Bell with unread badge; a tray listing notifications (newest first) with Mark all read and Clear; clicking one opens its `action` app. New `notification` events also show a short toast (skip when `silent`). API: `GET /api/notifications` -> `{ items, unread }`, `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `DELETE /api/notifications`, event `notifications.changed` `{ unread }`. If the API is not there yet in your worktree, the bell shows an empty tray without errors.
10. **Command bar (Ctrl+K).** For now: find apps by name or subtitle and run commands (Lock screen, Sign out, Switch to room X, New room, Theme: Day / Lamplight / Auto). Arrow keys and Enter; Escape closes. Search of files and data comes in a later card.
11. **Theme.** Apply `theme` (auto = day from 07:00 to 19:00 local, else lamplight), `accent` and `textScale` from settings to `<html data-theme data-accent>` and keep them live on `settings.changed`.
12. Ctrl+/ opens a keyboard-shortcuts card. Never bind browser essentials (Ctrl+W, Ctrl+T, Ctrl+N, Ctrl+Tab).

## Test
In a real browser on your port (see TEAM.md): sign in, open Welcome, drag, resize from a corner, maximize, minimize and restore it, snap it left, make a room and move the window there, reload and see the same rooms and window, lock and reload (still locked), unlock with demo, sign out. Screenshot each state into `/projects/sandbox/ops/shots/os-frontend-1/` and look at them. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit. Include the app contract as built, proposed feature lines under `## Desktop` (one per real feature, written so a stranger can try it), and requests for the design and UI-kit seats.

## Report
(filled in by os-frontend-1; last full browser regression of all 7 scripts at 02:43 UTC on commit 32053c1, every run with `agent-browser errors` empty)

### What I built (all 12 P1 items)
- `web/os/main.js`: sign-in (keeps "Create an account", inline errors), lock card, desktop; sign-out disconnects the event stream first and shows sign-in at once; a tab rechecks `/api/auth/me` when it regains focus, so a lock, unlock or sign-out in another tab shows up there too.
- `web/os/sdk.js`: the app contract (below). `web/os/README.md`: the contract with a full example app.
- `web/os/shell/store.js`: desk state (rooms, windows, z-order, focus), window actions, room actions, layout save/restore, shell toasts and context-menu stores.
- `web/os/shell/window.js`: window frame, title-bar drag, resize from 8 edges/corners (min 280x180 or manifest `minSize`), minimize, maximize/restore (button or double-click), snap left/right/top with an outline preview, title bars kept reachable (also after a viewport resize), title-bar menu (Minimize, Maximize, Move to room, Close), "Close without saving?" sheet for dirty windows, per-window error boundary (Close / Try again), app `css` loaded once.
- `web/os/shell/cornice.js`: Studiolo mark menu (About Studiolo -> Welcome, Keyboard shortcuts, Lock screen, Sign out), room tabs (click, double-click to rename, right-click Rename/Remove/New, + button, window counts), search trigger, bell + tray, clock (24 h unless `clock24` false; click shows full date, seconds, time zone), user name.
- `web/os/shell/shelf.js`: shelf (settings `pinned` or default; open-but-unpinned apps appear under a separator; accent mark = open in this room, short mark = minimized; click restores/focuses/cycles; right-click: Open a new window, Keep on shelf / Remove from shelf, saved to settings) and the App Cabinet (shelves by category, filter, arrows by row/column, Enter, Escape, click outside).
- `web/os/shell/overlays.js`: command bar (Ctrl+K: apps by name/subtitle; Lock screen, Sign out, Switch to room: X, New room, Theme: Day/Lamplight/Auto, Open App Cabinet, Keyboard shortcuts), shortcuts card (Ctrl+/), context menu (arrow keys, Escape), toasts.
- `web/os/shell/notes.js`: bell/tray/toasts against the notifications API in PLAN; without the API the tray says "No notifications." and nothing throws.
- `web/os/shell/lock.js`, `web/os/shell/theme.js` (theme auto = day 07:00-19:00 local, accent, `--st-text-scale`, `data-reduce-motion`; rechecked every minute and on `settings.changed`), `web/os/shell/glyphs.js`, `web/os/shell/shell.css` (tokens only), `web/os/lib.js` now also exports `Component`, `web/index.html` links `shell.css`.

### Verified in a real browser (port 18106, `agent-browser errors` empty in every run)
Scripts: `/projects/sandbox/ops/osf1-test.sh` ... `osf1-test5.sh`. Screenshots in `/projects/sandbox/ops/shots/os-frontend-1/`:
01 desktop, 02 Welcome open, 03 dragged, 04 resized from the corner (also checked: min size 280x180 holds), 05 maximized (double-click), 06 minimized (shelf label "Welcome, minimized"), 07 restored from the shelf, 08 snap preview, 09 snapped left (also snap right and top in test 4), 10 new room "Atelier", 11 title-bar menu, 12 moved, 13 shown in Atelier via Ctrl+Alt+4, 14 same rooms + snapped window after reload, 15 locked (no `.st-shell`, 0 windows in the DOM), 16 still locked after reload, 17 wrong password message, 18 unlocked to the same desktop, 19 Studiolo menu, 20 signed out (sign-in page with "Create an account"), 21 command bar, 22 dirty-close sheet, 23 error boundary, 24 Theme: Day, 25 App Cabinet, 26 shortcuts card, 27 empty tray, 28 date popover, 29 toast (os.notify fallback), 30-31 room removed (its window moved to Study), 32 a second browser session gets the same layout, 33 small viewport keeps windows reachable, 34 shelf menu. Also checked: os.openFile picks the app by `fileTypes`, os.settings.set + live theme/accent, clock24=false shows "2:31 AM", pin/unpin survives reload. The crash/dirty tests used a throwaway app in `web/apps/zztest/`, deleted afterwards and never committed.

### The app contract as built (details and example in `web/os/README.md`)
`export default function App({ win, os, args })`
- `os.user`, `os.api` (get/post/put/patch/del), `os.events.on(type, fn) -> off`, `os.openApp(id, args) -> winId` (single apps come to the current room), `os.openFile(path)` (by manifest `fileTypes`, opens with `{ path }`; if none, a plain message), `os.notify({ title, body, app, action, silent })` (POST `/api/notifications`; toast if the API is missing), `os.settings.get(key)` (sync), `.set(key, value)` or `.set({...})` (PATCH, resolves to all settings), `.on(key, fn(value, old)) -> off` or `.on(fn(all, old))`.
- `win.id`, `win.setTitle(t)`, `win.setDirty(bool)` (title bar says "unsaved"; closing asks first), `win.close() -> Promise<boolean>`, `win.onBeforeClose(fn) -> off` (return false to keep open; runs before the dirty check), `win.focused` (live; the app re-renders when it changes).
- Windows stay mounted while minimized or in another room; `args` are saved with the layout, so keep them small JSON.
- Shell shortcuts: Ctrl+K, Ctrl+/, Ctrl+Alt+1..9, Ctrl+Alt+L. An app that handles one itself calls `preventDefault()` and the shell leaves it alone. Ctrl+Alt shortcuts are ignored when AltGr is down, so typing @ [ ] { } on European keyboards still works.

### Decisions
- Layout lives in `/api/data/shell/state/layout` (PUT, debounced 600 ms, plus a keepalive PUT on `pagehide`; lock and sign-out save first). It is read through the collection list `GET /api/data/shell/state`, so a new account causes no 404.
- Lock unmounts the desktop and disconnects the event stream; unlock mounts it again from the saved layout. Unsaved state inside apps is therefore lost on lock: apps should save drafts.
- Opening a `single` app that sits in another room brings it to the current room.
- Default shelf: the Tier A apps that exist (cabinet, commonplace, docket, almanac, folio, abacus, letters, salon, console, settings); while none exist, the first 8 apps by `order`.
- Removing the last room is not offered; removing the current room switches to the first remaining room.
- The shell has its own minimal buttons, inputs, menu and toasts (`.st-*`), because `/ui/` was not in my worktree.

### Known problems
- Two tabs of one account: a tab adopts the layout saved elsewhere when it comes back into focus (not when it has an unsaved window or a save of its own pending; checked in `osf1-test7.sh`, shot 36). While both tabs are in use side by side, the last change wins.
- Notifications were only tested without the notifications API (empty tray; os.notify falls back to a toast). In this worktree `GET /api/notifications` returns 404 once per sign-in (network log only, no page error) until that API is merged.
- Other tabs learn about a lock when they regain focus, not instantly.

### Proposed feature lines
## Desktop
- Windows: Sign in as demo / demo, click the Welcome icon on the shelf at the left edge, then drag the window by its title bar and resize it from any edge or corner.
- Maximize and restore: Double-click a window's title bar to fill the desk, and double-click it again to get the old size back.
- Minimize: Click the first button at the right of a window's title bar; the window goes away, and clicking its icon on the shelf brings it back.
- Snap: Drag a window by its title bar to the left or right edge of the screen to fill that half, or to the top edge to maximize it; an outline shows where it will land.
- Rooms: Click Workshop or Library in the top bar (or press Ctrl+Alt+2 or Ctrl+Alt+3) and only that room's windows are shown; Ctrl+Alt+1 goes back to Study.
- Your own rooms: Click + next to the room tabs, type a name and press Enter; double-click a tab to rename it, or right-click it and choose Remove room, which moves its windows to the first room.
- Move to room: Right-click a window's title bar and choose another room under Move to room; the window leaves this room and is waiting in the other one.
- Saved layout: Make a room, move a window there, then reload the page or sign in from another browser, and the same rooms and windows are back where you left them.
- Studiolo menu: Click the Studiolo mark at the top left to get About Studiolo (opens Welcome), Keyboard shortcuts, Lock screen and Sign out.
- Clock: The time at the top right is your local time; click it to see the full date with seconds and your time zone.
- Lock screen: Press Ctrl+Alt+L; the desktop is replaced by a lock card with a large clock, it is still locked after a reload, a wrong password shows a message, and the password demo brings back the same desktop.
- Sign out: Choose Sign out in the Studiolo menu and the sign-in page appears at once.
- App Cabinet: Click the cabinet button at the bottom of the shelf to see every app on shelves by kind; type to filter, choose with the arrow keys, press Enter to open, Escape to close.
- Shelf pins: Right-click an app on the shelf and choose Remove from shelf (or Keep on shelf for an open app that is not pinned); the shelf stays that way after a reload.
- Command bar: Press Ctrl+K, type part of an app's name or a command such as "lock" or "library", move with the arrow keys and press Enter.
- Theme from the command bar: Press Ctrl+K, type "theme day" and press Enter, and the whole desktop switches to the light Day palette at once (Theme: Lamplight and Theme: Auto work the same way).
- Notification tray: Click the bell at the top right to open the notification tray, with Mark all read and Clear.
- Keyboard shortcuts: Press Ctrl+/ to see every desktop shortcut; Escape closes the card.

### Credits
No outside code or assets beyond the Preact and htm already in `web/vendor/`.

### Requests
- Design seats: (1) app icons at `/theme/icons/apps/<id>.svg` (the shell shows a letter tile until they exist); (2) walls per room: style `.st-desk[data-room-index="0|1|2..."]` (`.st-lock` and `.st-signin` use the same wall); (3) a scrim token (the shell uses `color-mix(var(--st-cornice) 45%)`), and tokens for the shelf; (4) text scale: the shell multiplies its own sizes by `var(--st-text-scale)`; please build that into the `--st-text-*` tokens so apps get it too; (5) review `web/os/shell/shell.css` (window frame inlay line, cornice, shelf marks) and tell me what to change, or send exact rules.
- UI-kit seat: the shell exports `showMenu(x, y, items)` and `showToast({ title, body })` from `/os/shell/store.js`; please let `/ui/` `showContextMenu` and `toast` use the same stores (or tell me your API and I switch the shell to the kit), so there is one menu and one toast stack. A kit `confirm()` should be able to sit inside a window (like the shell's "Close without saving?" sheet).
- Notifications seat: the shell reads `{ items: [{ id, title, body, app, action, read, createdAt, silent }], unread }` and accepts the `notification` event as the item itself or as `{ notification }` / `{ item }`.
- Server seats: a `session.locked` / `session.unlocked` event to every tab of the session would let other tabs lock at once instead of on focus.
- Architect: `team/cards/` was untracked in my worktree; I committed only my own card.

