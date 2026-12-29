# Card w9-os-frontend-1: Orrery (system monitor) and Vademecum (handbook)

- Seat **os-frontend-1** (shell and app screens). Port **18106**. Worktree `/projects/sandbox/wt/os-frontend-1`, branch `os-frontend-1/w9` (fresh from `main`).
- **Deadline 08:55 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:50 stop, commit, report. This is the last building card for these apps: finish them, do not start extras.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the stats and presence API in `team/cards/w1-os-backend-2.md` (Report), and `FEATURES.md`.

## Orrery (subtitle "System", id `orrery`, category `system`, order 810) in `web/apps/orrery/`
An orrery shows the heavens turning; this one shows the system. Real numbers only.
- **Overview:** server uptime, Node version, platform, CPU count and load, server and process memory, users and sessions, people online now, your storage used and free, all from `/api/stats`, `/api/fs/usage` and `/api/presence`, refreshing every 5 seconds with a "Paused" toggle.
- **History:** charts (SVG) of memory, load and online people over the last 30 minutes from `/api/stats/history`.
- **Windows:** every open window of this desktop in every room (app, title, room), with Focus and Close buttons (use the shell's store in `web/os/shell/store.js` through the documented contract, or add a small export there if you must; you own the shell).
- **Apps:** the installed apps from `/api/apps` with their categories and file types.
- **Sessions:** your signed-in sessions (`/api/auth/sessions`) with Sign out for the others.

## Vademecum (subtitle "Handbook", id `vademecum`, category `system`, order 820) in `web/apps/vademecum/`
A pocket handbook that helps a newcomer explore everything.
- **One page per app** (from `/api/apps`), with what it is for, how to start, and its features. Write the text yourself from `FEATURES.md` and the apps (good, short prose, not a dump). A button on each page opens the app.
- **Getting started:** rooms, the shelf, the App Cabinet, the Desk, the Commonplace bar (Ctrl+K), notifications, the lock screen, themes and walls.
- **Keyboard shortcuts:** the shell's and each app's, in one searchable table.
- **Search** across all pages; `args: { page }` opens a page directly (Welcome and Settings may link here; set Settings' About link if it exists).
- **Privacy:** a plain page explaining what is stored where (everything on the server under your account; nothing personal in the browser).

## Test
Real browser on your port at 1440×900: watch Orrery update and pause, close a window from Orrery, sign out another session; open every Vademecum page, search, open an app from its page. Both themes. Screenshot and look. Run `sh tests/e2e/smoke.sh <port>` on your branch. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, about 8 proposed lines under `## Orrery` and 6 under `## Vademecum`, gaps.

## Report
(filled in by os-frontend-1, 08:30 UTC)

**Status: done.** Orrery and Vademecum are built, committed on `os-frontend-1/w9` and checked by hand in a real browser at 1440×900 on port 18106, in both themes. `sh tests/e2e/smoke.sh 18106`: **SMOKE PASS** (run twice, the last time at 08:34 after the final commit) (all 25 apps open, including both new ones). `agent-browser errors` was empty after every run.

### What I built
- `web/os/sdk.js` and `web/os/README.md`: a small documented export, **`os.windows`**:
  - `list()` gives `[{ id, appId, appName, title, room, roomName, minimized, focused, dirty }]` for every window in every room.
  - `on(fn)` calls `fn(list)` only when that list changes and returns an unsubscribe function.
  - `focus(id)` switches to the window's room and brings it forward.
  - `close(id)` closes politely: it runs the hooks, asks "Close without saving?" for a dirty window, and resolves to `true` when the window closed.
  
  Apps no longer need to import `shell/store.js` for this.
- `web/apps/orrery/` (manifest, `app.js` 429 lines, `app.css`). `single`, category `system`, order 810. It has five tabs, and the tab is kept in `win.setArgs({ tab })` so a reload reopens it; `args.tab` also switches the tab while Orrery is open.
  - **Overview**: data from `/api/stats`, `/api/fs/usage` and `/api/presence`, polled every 5 s. It shows:
    - server: uptime, start time, version, Node, platform, kernel
    - processor: CPUs and model, load average for 1, 5 and 15 min, CPU % for the system and for Studiolo
    - memory: server memory used of total with a bar, process resident memory and heap
    - people: accounts, sessions, online now, and the names of the people online
    - your storage: used of the quota with a bar, free space, files and folders, Trash
    
    A **Paused** switch stops refreshing and says from when the numbers are. Error and locked (423) ticks keep the last numbers and say so in one sentence.
  - **History**: four SVG charts from `/api/stats/history`, refreshed every 10 s and also stopped by Paused: server memory against its total, process resident memory and heap, load for 1 and 15 min, and people online. Each has a legend with the latest value, a 0 / half / max scale, local start and end times, and an `aria-label` summary. With fewer than 2 samples it shows an honest empty state.
  - **Windows**: every window in every room via `os.windows`, showing app, title, room and state (This window, Focused, Minimized, Unsaved changes), with **Focus** and **Close** on each row.
  - **Apps**: `/api/apps` sorted by category, then order. It shows icon, name, subtitle, category and file types, with **Open** on each row.
  - **Sessions**: `/api/auth/sessions`. Each row has the browser in plain words ("Chrome on Linux", "curl"), the full user agent, when it signed in and when it was last active. The current one is marked "This browser". **Sign out** asks first with the kit's danger `confirm`, then calls `DELETE /api/auth/sessions/:id`, toasts and reloads the list. With 2 or more other sessions, "Sign out all others" appears.
- `web/apps/vademecum/` (manifest, `app.js` 255 lines, `pages.js` 455 lines of text, `app.css`). `single`, category `system`, order 820.
  - **Layout**: a sidebar with "Search the handbook" on top, then Guide (Getting started, Keyboard shortcuts, Privacy), then every app from `/api/apps` under Work, Create, Connect, Play and System with its icon.
  - **App pages**: one for each of the 25 apps. Each has what it is for, How to start (steps), What you can do, the file types it opens, the app's own shortcuts, and a primary **Open <App>** button. I wrote the text from FEATURES.md (and from the w8 card reports for Scacchi and Proscenio). An app installed later without text gets its name, subtitle and Open button only.
  - **Getting started**: ten short sections: rooms, windows, the shelf, the App Cabinet, the Desk, the Commonplace bar, notifications, the lock screen, themes and walls, and help. Notifications and Themes have an Open Settings button.
  - **Keyboard shortcuts**: one table of 104 rows (keys, what it does, where), with its own filter. The app name in Where links to that app's page.
  - **Privacy**: written from the server code.
    - Your files are in `users/<id>/files` on the server. Settings, layout, app data, mailbox, notifications and reminders are in the same account folder. Salon rooms and letter attachments are in shared folders.
    - The browser keeps only the HttpOnly session cookie. Nothing in `web/` uses localStorage, sessionStorage or IndexedDB (checked with grep).
    - Passwords are stored as salted scrypt hashes. Changing the password signs out the other sessions.
    - It has an "Open Orrery on Sessions" button.
  - **Search** over every page: all the words must match. Results show a snippet with `<mark>`ed words; Enter opens the first and Escape clears. Typing never moves focus.
  - **Remembers the page**: `args: { page }` opens a page (`start`, `shortcuts`, `privacy` or an app id), including while Vademecum is already open. Navigating calls `win.setArgs({ page })`, so a reload reopens the same page. Settings > About already had "Open Vademecum, the guide" (it shows once Vademecum is installed), and it works.

### Verified in the real browser (screenshots in `/projects/sandbox/ops/shots/os-frontend-1/`)
- **Orrery**
  - Overview updates: "Updated 08:18:08" then "08:18:13" (`orrery-1-overview.png`, `orrery-2-overview-later.png`).
  - Paused: the line and the uptime stayed the same for 6 s, and switching it off refreshed at once (`orrery-3-paused.png`).
  - Windows lists Docket and Orrery; Close on Docket closed that window, and its row and its DOM went away (`orrery-4-windows.png`, `orrery-5-windows-closed.png`).
  - Focus on Reckoner, which was open in Workshop, switched the room from Study to Workshop (`orrery-14-windows-two-rooms.png`, `orrery-15-focused-workshop.png`).
  - Apps lists 25 apps (`orrery-6-apps.png`).
  - Sessions: I made a second session with curl, which then showed 2 sessions. I clicked Sign out and confirmed, and it showed 1 session. The curl cookie then got **401** on `/api/fs/list` (200 before) (`orrery-7-sessions.png`, `orrery-8-confirm.png`, `orrery-9-signed-out.png`).
  - Sessions again with two real browsers signed in as demo. Browser A signed out B from Orrery and its list went from 2 to 1. Browser B showed the sign-in form, also after a reload (`orrery-17-other-browser-signed-out.png`).
  - History (`orrery-10/13-history*.png`).
  - Lamplight (`orrery-11-history-lamplight.png`, `orrery-12-overview-lamplight.png`).
  - After signing in again, Orrery came back on the tab it was left on. Privacy's button switched the already-open Orrery to Sessions (`orrery-16-opened-from-privacy.png`).
- **Vademecum**
  - All 28 pages were clicked one by one and each rendered its own heading (my first run only appeared to fail on the lower items because the test did not scroll them into view).
  - Pages: Getting started, Shortcuts, Privacy, Docket and Easel (`vade-1-start.png`, `vade-2/10-shortcuts*.png`, `vade-4/12-privacy*.png`, `vade-5-docket.png`, `vade-11-easel-day.png`).
  - The filter "undo" leaves 8 rows (`vade-3-shortcuts-undo.png`).
  - "Open Docket" opened Docket (`vade-6-opened-docket.png`).
  - Search: "lock screen" gave 2 results with focus kept in the field, and Enter opened Getting started. "ctrl+k" gave 4 results (`vade-7-search.png`, `vade-13-search-ctrlk.png`). A word with no match shows "Nothing in the handbook mentions “…”.", and Escape clears.
  - Reload on Tavola reopened Tavola. Lamplight (`vade-8-tavola-lamplight.png`, `vade-9-shortcuts-lamplight.png`). The Where link "Letters" opened the Letters page. Settings > About > Open Vademecum works.

### Proposed feature lines
## Orrery
- Live system numbers: sign in as demo / demo, open the App Cabinet, type Orrery and press Enter; Overview shows the server's uptime, Node version, platform, CPUs and load, memory, accounts, sessions, who is online (Demo) and your storage used of 1 GB, and "Updated HH:MM:SS" moves on every 5 seconds.
- Paused: in Orrery's Overview switch Paused on; the line reads "Paused. The numbers below are from HH:MM:SS" and "Up for" stops changing; switch it off and the numbers refresh at once.
- History charts: in Orrery click History; charts of server memory, Studiolo process memory, load average and people online cover the last 30 minutes with their start and end times (after a server start the first charts appear within about 20 seconds).
- Every window in every room: open Docket, click Workshop in the top bar and open Reckoner, click Study, open Orrery and click Windows; Docket (Study), Reckoner (Workshop) and Orrery ("This window") are listed.
- Focus from Orrery: in Orrery's Windows tab click Focus on the Reckoner row; the desktop switches to Workshop with Reckoner in front.
- Close from Orrery: open Docket, then in Orrery's Windows tab click Close on the Docket row; the Docket window closes and its row disappears.
- Installed apps: in Orrery click Apps; every app is listed by category with its subtitle and the file types it opens, and Open on a row opens that app.
- Sign out another session: sign in as demo / demo in a second browser, then in the first open Orrery, click Sessions (or Refresh), click Sign out on the other browser's row and confirm; it leaves the list, and reloading the second browser shows the sign-in page.
- Orrery remembers its tab: open Orrery's Sessions tab and reload the page; Orrery comes back on Sessions.

## Vademecum
- A page for every app: sign in as demo / demo, open the App Cabinet, type Vademecum and press Enter, then click Docket under Work; the page says what Docket is for, how to start and what you can do, and lists its keyboard shortcuts.
- Open an app from its page: on Vademecum's Docket page click "Open Docket"; Docket opens.
- Getting started: in Vademecum click Getting started to read about rooms, windows, the shelf, the App Cabinet, the Desk, the Commonplace bar (Ctrl+K), notifications, the lock screen, and themes and walls; "Open Settings" under Themes and walls opens Settings.
- All shortcuts in one table: in Vademecum click Keyboard shortcuts, type "undo" in "Filter by key, action or app", and only the undo shortcuts of each app stay; click an app name in the Where column to open its page.
- Search the handbook: type "lock screen" in "Search the handbook"; the pages that mention it are listed with the words highlighted, Enter opens Getting started, and Escape clears the search.
- Privacy: in Vademecum click Privacy to read what is kept where, then click "Open Orrery on Sessions" to see every browser signed in to your account.
- Reopens on your page: open Tavola's page in Vademecum and reload the browser; Vademecum is back on Tavola.

### Decisions
- I added `os.windows` to the SDK instead of letting Orrery import `shell/store.js`. Any app could use it; only Orrery does.
- Paused covers Overview and History and is not saved: a monitor should be live when it opens.
- Orrery shows only the numbers the server gives. CPU % is measured between two 5-second polls, and the first value is the server's own.
- I wrote the shortcut rows only from FEATURES.md lines (all tried by hand by testers) and from the shell's own list in `web/os/shell/overlays.js`. I checked Diario's Alt+Right in its code.
- I did not edit Settings or Welcome. Settings' About link to Vademecum already exists and works.

### Credits
None. Only Studiolo's own kit, tokens and icons.

### Known gaps
- I did not press every app shortcut in the table in the browser. They come from tested FEATURES lines, except Diario's Alt+Right, which I read in the code.
- The app texts are hand-written. If an app gains or loses a feature, `web/apps/vademecum/pages.js` must be updated by hand.
- Vademecum does not add results to the Commonplace bar (Ctrl+K).
- Orrery's Windows tab shows this desktop's layout, which is shared by every browser of the account. Windows open only in another tab show there after that tab saves its layout.

### Requests
- **Welcome** (its seat): a button "Open the handbook" with `os.openApp('vademecum', { page: 'start' })` would finish the "Welcome may link here" point.
- **Any app**: a Help menu item can open its own page with `os.openApp('vademecum', { page: '<app id>' })`.
- **Testers**: agent-browser `click @ref` does not scroll inside a scrolled list. Scroll the item into view first (I used `eval … scrollIntoView()`).

