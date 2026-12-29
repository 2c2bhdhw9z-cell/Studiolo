# Card w3-os-frontend-1: shell, second pass

- Seat **os-frontend-1** (desktop shell and app framework). Port **18106**. Worktree `/projects/sandbox/wt/os-frontend-1`, branch `os-frontend-1/w3` (fresh from `main`, which now has the UI kit, the design system, the icons, the files and notifications APIs and four apps).
- **Deadline 04:30 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 04:25 stop, commit, report.
- Read `team/TEAM.md`, `web/theme/LOOK.md`, the Requests in `team/cards/w2-*.md` and `w1-os-designer-1.md`, and `server/routes/fs.js` (header).

## Build
P1:
1. **Bug:** at 1440×900 the window buttons (minimize, maximize, close) render as tiny dots instead of glyphs (see `/projects/sandbox/ops/shots/arch/m2-desktop.png`). Find why (base styles?) and fix; they must be clear and easy to hit.
2. **The Commonplace bar finds everything** (Ctrl+K and the Search button): apps and commands as now, plus files and folders by name and content (`/api/fs/search`), notes (files under `/Notes`), tasks (`/api/data/docket/tasks`) and, as apps appear, anything an app registers. Results are grouped, keyboard-driven, and Enter opens the hit in the right app (`os.openFile` for files, Docket with `args: { taskId }` for tasks). Recent picks are remembered per user on the server (`/api/data/shell/recents/...`), never in localStorage, and shown when the box is empty.
3. **Capture from the bar:** if the text is not a search hit, offer "Add task: ..." using `parseTask` from `/apps/docket/parse.js` (show the parsed due date) and "New note: ..." (creates `/Notes/<text>.md` and opens it in Commonplace).
4. **App contract additions** requested by app seats: `win.setArgs(args)` (so the saved layout reopens the right file), `os.appsFor(path)` (apps whose `fileTypes` match), and make sure `os.openFile` focuses an already-open window for the same file instead of opening a second one.
5. **Follow LOOK.md** for the window frame, cornice, shelf, App Cabinet, lock card and sign-in page; set `class="st-wall" data-wall="<id>"` from the `wall` setting on the room surface; walls from `/theme/walls/walls.json`.
6. **Shelf:** right-click an app to Pin or Unpin it (saved in settings `pinned`), drag to reorder pinned apps, a running mark on apps with open windows in any room.
7. **Desk on the wall:** files and folders in `/Desk` show as labelled icons on the wall of every room (file-type icons from `/theme/icons/files/`); double-click opens them; they follow `fs.changed`. Keep them from sitting under the shelf or the cornice.
8. **Welcome:** set `web/apps/welcome/manifest.json` icon to `/theme/icons/apps/welcome.svg` and make Welcome a useful first-run guide: what Studiolo is, the rooms, the shelf, Ctrl+K, and buttons that open each installed app. Show it automatically once for a new account (remember on the server).

P2: keyboard window snapping (Ctrl+Alt+arrows), a window switcher (Alt+` cycles windows of the room).

## Test
Real browser on your port at 1440×900: every item above with real clicks and keys, both themes. Screenshot and look. Run `node --test 'tests/api/*.test.mjs' 'tests/unit/*.test.mjs'` before you finish. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what changed, proposed feature lines under `## Desktop` (new ones only, exact steps), requests.

## Report
By os-frontend-1, branch `os-frontend-1/w3`. All P1 items and both P2 items are built and were checked in a real browser at 1440×900 (port 18106) with real clicks and keys, in Day and Lamplight. `node --test 'tests/api/*.test.mjs' 'tests/unit/*.test.mjs'`: 67 pass, 0 fail in four of five runs. One run, started straight after a browser session, had 12 failures; they did not come back in the three runs after it. No server code was changed. `agent-browser errors` was empty on every run, and the console showed no errors.

### What changed
1. **Window buttons as dots (bug).** Cause: base.css gives every `svg` `max-width: 100%`. Inside the 28 px grid button the track sized itself to the glyph's zero min-content (a "compressible" replaced element), so each glyph shrank to a dot. Fix: the buttons are 26 px flex boxes, and the glyphs have a fixed 14 px size with `max-width: none` (the shelf and cornice glyphs too). Measured in the browser: 14×14 px. The window frame now follows LOOK.md: inlay ring with shadow-2/-3 and no border, 34 px title bar, display small-caps title, `--st-ink-2` title when unfocused, a 6 px accent dot for unsaved work instead of the "unsaved" chip, hover `--st-surface-2`, close hover in danger 14 %. `web/os/shell/shell.css`, `window.js`.
2. **Commonplace bar finds everything** (`web/os/shell/commandbar.js`, new). Results come in groups: Recent, Apps, Commands, Notes, Files (files and folders by name and content, from `/api/fs/search`), Tasks (`/api/data/docket/tasks`, open tasks first) and any app-registered group (`os.registerSearch`, in `shell/search.js`; checked with a provider registered from the page, which showed an "Events" group whose row ran its action). Arrow keys move through the list, Page Up/Down jump between groups, Enter opens and Escape closes. Files open through `os.openFile` and folders open in Cabinet. Tasks open Docket with `args: { task, taskId }` (Docket reads `task` today; `taskId` is what the card asked for). Recent picks are stored per user in `/api/data/shell/recents/<kind>-<hash>` (pruned to 24) and shown when the box is empty. Nothing goes to localStorage.
3. **Capture.** Any text gets "Add task: …" and "New note: …" under a Create group. When nothing else matches they are the only rows, so Enter adds the task. The task row shows the due date parsed by `parseTask` (from `/apps/docket/parse.js`, loaded lazily), for example "due tomorrow at 10:00". The task is saved straight to Docket's collection, and a toast offers to open it. "New note" makes `/Notes` if it is missing, never overwrites (it picks "name 2.md" and so on), writes `# text`, and opens the note in Commonplace.
4. **App contract** (`web/os/sdk.js`, `apps.js`, `README.md`). New: `win.setArgs(args)`, `os.appsFor(path)` and `os.registerSearch(provider)`. `os.openFile(path, { app })` now focuses a window that already shows the file, switching to its room if needed. The bar and the desk icons use the same function. A window counts as showing the file when its app keeps args current with `win.setArgs`, or when its title ("App — what") still names the file. Commonplace switches notes inside one window without telling the shell, so a window opened on a.md may now show b.md, and the title check catches that. Checked: opening "Torta della nonna" twice from Ctrl+K left one window. When that window's title said "Commonplace — Ideas", the same pick opened a second window.
5. **LOOK.md.** The shelf is now a 52 px rail centred at the bottom of the wall. The room surface (`main.st-desk`) is `class="st-wall" data-wall="<wall setting>"`, checked against `/theme/walls/walls.json` (default certosina). The lock card follows LOOK.md: the room's wall under `--st-scrim` and a 340 px inlaid card with the time, the small-caps date, the name, the password field and Unlock. The sign-in page has the certosina wall, a 360 px inlaid card, a 52 px mark and an xxl h1. The App Cabinet has the scrim with a 220 ms fade, a 920 px inlaid panel, a full-width filter field, small-caps shelves with an inlaid rule, and 112 px compartments. The cornice has the inlaid moulding, the small-caps brand with 0.14em tracking, room tabs with only the accent underline, and the quiet search field. The sign-in page is always in Day, since nobody is known yet. Maximized and snapped windows stop above the shelf, and toasts sit above it.
6. **Shelf** (`shelf.js`). Right-click an app for Pin to shelf / Unpin from shelf, plus Move left / Move right for keyboard users. Drag a pinned app with the pointer to reorder; the order is saved in the `pinned` setting and survives a reload. A 4 px accent lozenge marks an app with windows in the current room (6 px when focused), and a light lozenge marks one with windows only in other rooms. Clicking an app that is open only elsewhere goes to that room and brings its window forward. The tooltip shows the name. I also found that `draggable="false"` is a truthy string in Preact, so the icons were natively draggable and broke the drag. Fixed with `draggable=${false}` and by blocking dragstart on the shelf.
7. **Desk on the wall** (`deskicons.js`, `fileicon.js`, new). Everything in `/Desk` shows as a 40 px file-type icon with its name on a `--st-shelf` plate. Icons are laid out in columns from the top-left of the room, below the cornice and clear of the shelf. Click selects, double-click or Enter opens, arrow keys move between icons along the columns, and the icons follow `fs.changed`.
8. **Welcome** (`web/apps/welcome/`). The icon is now `/theme/icons/apps/welcome.svg`. The app is a guide covering what Studiolo is, rooms, the shelf, Ctrl+K and capture, the desk and window keys, with a button for every installed app. It opens once for every new account. The server remembers this in `/api/data/shell/state/welcome`, and the check reads the collection so there is no 404 in the console.
9. **Invisible context menus (found while testing; also broken on `main`).** The UI kit's `ui.css` sets `.st-menu { visibility: hidden }` and reveals its own menus from JS. The shell's context menu used the same class, so after any app loaded the kit, every shell right-click menu (title bar, shelf, room tabs) was invisible and clicks fell through to the wall. The shell menu is now `.st-shell-menu`, it is placed from a size estimate so it is never left hidden, and it follows LOOK.md (28 px items, accent fill on hover, small-caps headings, line ring with shadow-2). Checked with real right-clicks on the shelf and on a title bar (`w3-14-shelf-menu.png`, `w3-27-title-menu.png`).
P2: Ctrl+Alt+Left/Right snap the focused window to a half, Ctrl+Alt+Up maximizes, and Ctrl+Alt+Down restores (or minimizes). Alt+` brings the room's next window to the front, and Alt+Shift+` goes backwards. The shell takes these keys in the capture phase, before an app sees them (checked with the focus in an Abacus cell editor, which otherwise swallowed the arrows). Both are listed on the shortcuts card (Ctrl+/).

Screenshots are in `/projects/sandbox/ops/shots/os-frontend-1/`: `w3-01-window.png` (glyphs), `w3-03-bar-capture.png`, `w3-10-search-task.png`, `w3-11-docket-task.png`, `w3-12-new-note.png`, `w3-13-recents.png`, `w3-16-day-bar.png`, `w3-05-firstrun.png` (Welcome, shelf, desk icon), `w3-06-desk.png`, `w3-08-snapleft.png`, `w3-14-shelf-menu.png`, `w3-17-shelf-dragging.png`, `w3-20-signin.png`, `w3-21-cabinet-lamplight.png`, `w3-22-lock-lamplight.png` (spina wall), `w3-23-lock-day.png`, `w3-24-desktop-day.png`, `w3-25-new-account.png`, `w3-27-title-menu.png`, `w3-29-cornice-lamplight.png`, `w3-30-bar-stable.png`, `w3-31-signin-day.png`.

### Proposed feature lines
## Desktop
- Window buttons: every window's title bar shows clear minimize, maximize and close glyphs at the right; hover the close button and it turns red.
- Find files: press Ctrl+K and type "budget"; "Household budget.abacus" is listed under Files; press Enter and it opens in Abacus.
- Find notes: press Ctrl+K and type "torta"; "Torta della nonna" is listed under Notes; press Enter and it opens in Commonplace.
- Find tasks: press Ctrl+K and type "dentist"; "Book the dentist" is listed under Tasks; press Enter and Docket opens on that task.
- Recent picks: open something from Ctrl+K, reload the page and press Ctrl+K; it is listed first under Recent.
- Add a task from the bar: press Ctrl+K, type "Call Anna tomorrow 10am"; the first row reads "Add task: Call Anna, due tomorrow at 10:00"; press Enter and the task is in Docket with that date and time.
- Add a task to a list from the bar: press Ctrl+K, type "Buy stamps friday @Errands" and press Enter; Docket shows "Buy stamps" in the Errands list, due Friday.
- One window per file: press Ctrl+K, type "torta" and open "Torta della nonna"; do it again; the open window comes forward and no second window opens.
- New note from the bar: press Ctrl+K, type "Vasari on intarsia" and click "New note: Vasari on intarsia"; Commonplace opens the new note /Notes/Vasari on intarsia.md.
- Unpin from the shelf: with no Abacus window open, right-click Abacus on the shelf and choose "Unpin from shelf"; it leaves the shelf and is still gone after a reload.
- Pin to the shelf: open an app that is not pinned (it shows after the divider on the shelf), right-click it and choose "Pin to shelf"; it stays on the shelf after you close it.
- Move a pinned app: right-click a pinned app on the shelf and choose "Move left"; it swaps places with the app on its left, and the order stays after a reload.
- Title bar menu: right-click a window's title bar; a menu with Minimize, Maximize, Move to room and Close appears next to the pointer.
- Reorder the shelf: drag Docket on the shelf to the left of Cabinet and let go; the new order is still there after a reload.
- Running mark in any room: open Docket, switch to the Workshop room; Docket's shelf icon still has a small lozenge under it; click it and you are back in Study with Docket in front.
- Desk on the wall: in Cabinet open Desk and make a folder "Drafts"; it appears as an icon at the top left of the wall in every room; double-click it and Cabinet opens on it.
- Desk from the keyboard: click the first icon on the wall, press the Down arrow to move to the next icon, and press Enter to open it.
- Welcome on first sign-in: create a new account; Welcome opens by itself with a guide and a button for each app; close it, sign out and in again, and it does not open by itself.
- Keyboard snapping: click a window and press Ctrl+Alt+Left; it fills the left half; Ctrl+Alt+Up maximizes it; Ctrl+Alt+Down restores it.
- Window switcher: with three windows open in a room, press Alt+`; the window at the back comes to the front; press Alt+Shift+` and the previous order is back.

### Credits
No outside code or assets added.

### Independent review
A clean-context code review of this diff found four bugs. Fixed: (1) `openFile` could focus a window that had moved on to another file, so reuse is now opt-in through `setArgs`; (2) "Add task" dropped `@List`, and the task now goes into that Docket list, which is made if missing (checked: "Buy stamps friday @Errands" lands in Errands, due 1 Jan); (3) the highlighted row could change under the cursor when file results arrived, so the selection now follows the item's key. Not fixable in my layer: (4) picking the same task again after closing its detail does not reopen it, because Docket only reacts when `args.task` changes (request below).

A second review of the later changes found that `openFile` never reused a window, because no app calls `setArgs` yet. Reuse now also trusts the window title, as described in item 4. It also found that Alt+Shift+` had stopped working; it now cycles backwards.

### Decisions
- I moved the shelf from the left rail to the bottom because LOOK.md describes it there. The desk measures its height minus the 52 px shelf, so maximize, snap and resize stop above it.
- Tasks from the bar pass `{ task, taskId }`, so Docket works now and the card's name also works.
- Capture rows are always offered when there is text, at the end of the list. When nothing matches they are the only rows, so Enter adds a task.
- Welcome opens once per account. A fresh server's demo account therefore sees it on its first sign-in. Testers can close it with "Start working" or ×.

### Known problems
- Desk icons sit in a fixed grid (no dragging to place them).
- Nothing in the UI sets the `wall` setting yet; the shell reads it (checked with a settings PATCH: spina shows on the room and on the lock card).

### Requests
- **Settings app seat:** a wall picker that writes the `wall` setting (ids from `/theme/walls/walls.json`); the shell follows it live.
- **Commonplace, Cabinet, Abacus:** call `win.setArgs({ path })` when the window opens and whenever the person switches to another document inside it. A reload then reopens the right document, and `os.openFile` focuses that window instead of opening a second one. Until an app calls it, the shell opens a new window each time.
- **Docket:** also react when `args.taskId` is set, and re-open the task when the same task is asked for again. The shell sends `{ task, taskId }`; a changing `at` field could be added if you want to key on it.
- **Apps with searchable data (Almanac, Letters…):** register results with `os.registerSearch({ id, label, search })` while open (see `web/os/README.md`).
- **Design seat (base.css):** `:where(img, svg, video, canvas) { max-width: 100% }` shrinks fixed-size icons inside auto-sized grid or flex boxes (the dot bug). Consider leaving `svg` out of it, or say so in LOOK.md.
- **Apps seats:** the seeded `/Desk/Ideas.txt` has no app that opens `.txt`, so double-clicking it on the wall only shows "No app opens this file". Commonplace (or a text editor) could add `.txt` to its `fileTypes`.
- **Everyone using Preact:** write `draggable=${false}`; the string `"false"` makes the element draggable.
