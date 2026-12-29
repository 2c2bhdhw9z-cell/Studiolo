# Card w2-os-frontend-3: Cabinet, the file manager

- Seat **os-frontend-3** (app screens). Port **18108**. Worktree `/projects/sandbox/wt/os-frontend-3`, branch `os-frontend-3/w2`.
- **Deadline 03:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 03:40 stop, commit, report.
- Read `team/TEAM.md` (all of it, including "Building an app"), `PLAN.md`, `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, and the header of `server/routes/fs.js`.

## Goal
Cabinet (subtitle "Files", id `cabinet`, category `work`, order 10) is where a person keeps everything. It must feel like a real file manager, fast and complete, with nothing that does not work.

## Build in `web/apps/cabinet/`
P1:
- **Layout:** sidebar (places: Home, Desk, Documents, Pictures, Music, Notes, Library, Downloads; Starred; Recent; Trash with a count; a storage meter from `/api/fs/usage`), toolbar (back, forward, up, a clickable breadcrumb, New folder, Upload, list/grid switch, sort menu by name, date, size or kind, ascending or descending, and a search box), the file area, and a status bar (item count, size of the selection).
- **Selection and keys:** click, Ctrl-click, Shift-click, Ctrl+A; arrow keys, Enter opens, Backspace goes up, Delete moves to Trash (with an Undo toast that really restores), F2 renames inline (Enter keeps, Escape cancels), Ctrl+C / Ctrl+X / Ctrl+V copy, cut and paste between folders and windows, Ctrl+Shift+N new folder. Keys work only while the window is focused and not while typing in a field.
- **Open:** double-click or Enter opens folders in place and files with `os.openFile(path)`. Files no app claims open in Cabinet's own preview (text, Markdown as text, images, SVG, audio, video). The context menu has Open with, listing every app whose manifest `fileTypes` match, plus Preview.
- **Context menus:** on items: Open, Open with, Rename, Duplicate, Star / Unstar, Tags (six pigment tags plus a custom one), Download, Move to Trash, Properties (a dialog with name, location, size, kind, created, modified, tags). On empty space: New folder, New text file, Upload, Paste, Sort by, View.
- **Drag and drop:** drag items onto a folder (in the file area or the sidebar) to move them; hold Ctrl to copy. Drop files from the computer onto the window to upload them into the current folder, with progress.
- **Search:** typing in the search box searches the current folder and below (`/api/fs/search`), shows the matching lines as snippets, and Enter or double-click opens a hit.
- **Trash view:** original location and deletion time; Restore, Delete forever (confirm), Empty Trash (confirm). Restoring tells you where it went.
- **Live:** refresh on `fs.changed` without losing the selection, the scroll position, or an inline rename in progress.
- **Remember:** each window can be opened at a folder with `args.path`; the last folder, the view and the sort are remembered per user through `os.settings` (`app.cabinet.*`).
- Grid view shows thumbnails for images (`/api/fs/thumb` or `/api/fs/read`) and type icons from `/theme/icons/files/<kind>.svg` (the icon seat is drawing them now: folder, file, text, markdown, folio, abacus, csv, image, audio, video, pdf, code, archive, json; fall back to a neutral glyph if missing).

P2 if time remains: a preview pane toggle, rubber-band selection in grid view, type-to-select, tag filter in the sidebar.

## Seed
Put a few realistic sample files in `web/apps/cabinet/seed/files/` (for example `Documents/Reading list.txt`, `Desk/Ideas.txt`, two or three small SVG pictures in `Pictures/`) so the demo account looks lived-in.

## Test
In the real browser on your port: create a folder, upload a file by drop (use `agent-browser upload` or the Upload button), rename it with F2, copy and paste it into another folder, drag it onto a sidebar folder, star it, search for a word inside a text file, delete it and Undo, delete it and restore from Trash, empty Trash, reload and see everything as you left it. Sign up a second account and check it sees none of the first account's files. Screenshot each step and look at the pictures. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you built, 12 to 15 proposed feature lines under `## Cabinet`, known gaps, requests for other layers.

## Report
(filled in by os-frontend-3, 2026-12-29)

### What I built (`web/apps/cabinet/`)
- `manifest.json` (id `cabinet`, "Files", work, order 10), `app.js` (the window), `util.js` (paths, kinds, free names, XHR upload with progress, sorting), `preview.js` (in-window preview and the preview pane), `app.css` (tokens only, scoped under `.cab`).
- **Layout:** sidebar with Home, Desk, Documents, Pictures, Music, Notes, Library, Downloads, then Starred, Recent, Trash (with count) and a storage meter from `/api/fs/usage` (also shows bytes in the Trash). Toolbar: back, forward, up, clickable breadcrumb (also a drop target), New folder, Upload, List/Grid, Sort menu (name, date, size, kind; ascending/descending), Preview pane toggle, search box. Clickable column heads sort too. Status bar: item count, selection count and size, clipboard state.
- **Selection and keys** (only while the window is focused and not while typing in a field): click, Ctrl-click, Shift-click, Ctrl+A, arrows (grid-aware), Home/End, Space, Enter opens, Backspace goes up, Alt+Left/Right/Up, Delete moves to Trash with an Undo toast that restores, F2 inline rename (Enter keeps, Escape cancels, extension not preselected), Ctrl+C / Ctrl+X / Ctrl+V across folders and Cabinet windows, Ctrl+Shift+N new folder (created as "New folder" with inline rename), Ctrl+F focuses search, Shift+F10 or the Menu key opens the item menu, type-to-select, Escape clears the selection. Rubber-band selection by dragging on empty space. A rename the server refuses (name taken) shows the reason and stays open with what was typed.
- **Open:** double-click or Enter opens folders in place; files go to `os.openFile` when an app claims them, otherwise Cabinet's own preview (text, Markdown as text, code, JSON, CSV, pictures incl. SVG, audio, video; big text shows the first 512 KB). Context menu "Open with" lists every app whose `fileTypes` match, plus Preview.
- **Context menus:** items: Open, Open with, Show in folder (in Starred/Recent/search), Rename, Duplicate, Copy, Cut, Paste into folder, Star/Unstar, Tags (six pigment tags as coloured dots + any custom tag), Download, Move to Trash, Properties (dialog: name, location, size or item count, kind, created, modified, tags, starred). Empty space: New folder, New text file…, Upload…, Paste, Sort by, View. Sidebar places: Open, Open in new window, Paste here. Multi-selection works for every action that makes sense.
- **Drag and drop:** drag items onto a folder in the list, a sidebar place or a breadcrumb to move; Ctrl copies. Drop files from the computer onto the window to upload into the current folder (or onto a folder to upload there), with a progress bar per file. Name clashes never overwrite: copies in the same folder become "name copy.ext", others "name (2).ext". Dropped folders are uploaded as a whole tree (the top folder gets a free name; hidden files such as .DS_Store are skipped).
- **Search:** typing searches the current folder and below (`/api/fs/search`), shows location and the matching line with the word highlighted; Enter in the box or double-click opens a hit; Down arrow moves into the results.
- **Trash view:** name, original location, deletion time, size; Enter/double-click/menu Restore (toast says where it went, with "Show"), Delete forever (confirm), Empty Trash (confirm).
- **Live:** `fs.changed` refreshes the list, the Trash count, the meter and the search results, keeping selection, scroll position and an inline rename in progress.
- **Remember:** `args.path` opens a new window at a folder (or at a file's folder with the file selected); after a reload each window comes back at the folder it was showing. Settings: `app.cabinet.last`, `app.cabinet.view`, `app.cabinet.sort` ("key:dir"), `app.cabinet.pane`, and `app.cabinet.windows` ({ windowId: folder }, max 24) so each window comes back at its own folder after a reload.
- **Grid view:** thumbnails for pictures via `/api/fs/thumb`; kind icons from `/theme/icons/files/<kind>.svg` (probed once per kind), else a neutral CSS folder/page glyph with the extension.
- **P2 done:** preview pane toggle (remembered), rubber-band selection, type-to-select. Not done: tag filter in the sidebar (needs a server endpoint, see Requests).
- **Seed:** `seed/files/Documents/Reading list.txt`, `seed/files/Desk/Ideas.txt`, `seed/files/Pictures/Astrolabe.svg`, `Lute.svg`, `Certosina star.svg` (drawn for this, walnut/maple/lapis palette).

### Verified in the browser (port 18108; screenshots in `/projects/sandbox/ops/shots/os-frontend-3/`)
01-02 home and Documents · 03 new folder "Projects" via button + inline name · 04 upload via the Upload button · 05 F2 rename to "Letter to Ana.txt" · 06 Ctrl+C, open Projects, Ctrl+V · 07 drag onto sidebar Desk (moved) · 08 context menu · 09 starred view · 10 search "marquetry" with snippets · 11-12 Delete + Undo (file back) · 13-14 Trash view and restore ("Restored … to /Desk") · 15-16 Empty Trash confirm, list empty · 17 grid thumbnails · 18 preview of Lute.svg · 19 Properties · 20 reload: same folder, grid view kept · 21 drop of a file from the computer (DataTransfer drop event) uploaded · 22 custom tag "taxes" · live refresh: a write from another client appeared with the selection kept · 23 second account "bianca" sees only the seed files; stat of demo's file 404, search 0 hits, trash 0 · 24 copy in one Cabinet window, paste in another · 25-26 preview pane, sort by size descending, both kept after reload · 27 search "Montaigne" + Enter opens the preview · 28 Lapis tag dot · 29 rubber band in grid (3 of 4 selected) · 30-33 the whole flow again on a fresh server in the Day theme (new folder by Ctrl+Shift+N, upload, F2, copy/paste, drag to Desk, star, search, Delete+Undo, restore, Empty Trash, reload) · 34 Recent · 35-36 narrow (640 px) and regular windows · 37 the open folder put in the Trash from elsewhere shows "This folder is not here any more." Also checked: Escape cancels a rename, a taken name keeps the rename open, uploading a name that exists gives "Reading list (2).txt", Shift+F10 opens the item menu, dropping a computer file on a folder row uploads into that folder. `agent-browser errors` was empty on every run after the first fix (an icon-probe race, fixed in the second commit).

### Independent review (semantic_reviewer, 03:17) and fixes
Four findings, all fixed and re-checked in the browser: "Open N items" on folders only did nothing (now opens the first folder, same rule as Enter); a rename refused for "/" left focus on the list so the next Enter opened the item (focus stays in the field now); Recent ignored Name ascending (Recent now has its own sort, newest first by default, not saved); the move toast could name a skipped item (names the moved one). Also hidden: List/Grid in the Trash and Sort/List/Grid while showing search results, where they could not act (search keeps its own order, name matches first). Final fresh-server run of the whole card flow at 03:20 (screenshots 38-39): all steps passed, `agent-browser errors` empty. After that: a window opened on a file path (the server answers `not_dir`) now shows the file's folder with the file selected (checked), Undo toasts close once their item is restored or deleted, and a 0.5 s WAV uploaded to Music plays in the preview (screenshot 40).

### Proposed feature lines
## Cabinet
- Places: open Cabinet from the shelf, click Documents in the sidebar and see "Reading list.txt", then click Home in the breadcrumb to go back.
- New folder: in Documents click New folder (or press Ctrl+Shift+N), type "Projects" and press Enter; the folder is there after a reload.
- Upload: in Documents click Upload and choose a file, or drop a file from your computer onto the window; a progress bar shows and the file appears in the list.
- Rename in place: click a file, press F2, type a new name and press Enter; pressing Escape instead keeps the old name.
- Copy, cut and paste: select a file, press Ctrl+C, open another folder (or right-click a sidebar place and choose Open in new window), click the file area and press Ctrl+V; Ctrl+X moves instead of copying.
- Drag to move: drag a file onto Desk in the sidebar or onto a folder in the list and it moves there; hold Ctrl while dropping to copy it.
- Keyboard: click a file, then use the arrow keys, Shift+Down to extend, Ctrl+A to select all, Enter to open and Backspace to go up a folder.
- Star: right-click a file, choose Star, then click Starred in the sidebar to find it there with a star mark.
- Tags: right-click a file, open Tags and choose Lapis to give it a blue dot, or Custom tag… to type your own label.
- Search inside files: in Home type "Montaigne" in the search box; "Reading list.txt" appears with the matching line highlighted, and Enter opens it.
- Delete and Undo: select a file, press Delete, then click Undo in the message; the file is back in its folder.
- Trash: delete a file, click Trash to see where it came from and when, then press Enter to restore it (a message names the folder) or click Empty Trash and confirm to delete everything for good.
- Preview: in Pictures double-click "Lute.svg" to see it inside Cabinet, and press Escape to close; text, audio and video files that no app opens preview the same way.
- Grid, sort and memory: in Pictures click Grid to see thumbnails, choose Sort > Size, reload the page, and Cabinet comes back in the same folder, view and order.
- Properties and preview pane: right-click a file and choose Properties to see its size, kind, dates and tags, or click Preview in the toolbar to keep a preview of the selected file beside the list.

### Credits
No outside code or assets. The three seed pictures were drawn for Cabinet (original SVG).

### Decisions
- Cabinet reads `APPS` from `/os/apps.js` (read only) to build "Open with" and to decide between `os.openFile` and its own preview.
- The clipboard is one module-level object shared by every Cabinet window in the tab; it is not stored anywhere (no user content in localStorage).
- Never overwrite: pastes, drops and uploads pick a free name instead of asking; the toast says so when an upload got a new name.
- Pigment tags are stored as their names ("Lapis", "Vermilion", …) in the file's tags; custom tags as typed (server limits: 8 tags, 32 characters).

### Known gaps
- No sidebar tag filter (no server call lists files by tag).
- Folder drops were checked with a scripted directory entry (Trip/a.txt, Trip/Sub/b.txt, screenshot 41), not with a real folder from a desktop file manager.
- PDF and other binaries have no preview (Download is offered).
- `/theme/icons/files/*.svg` and `/theme/icons/apps/cabinet.svg` do not exist yet: Cabinet shows its neutral glyphs and the shell its letter fallback until the icon seat delivers them (picked up automatically).
- Thumbnails are the full pictures (the server does not resize yet).

### Requests
- Icon seat: the file-kind icons listed in the card and `icons/apps/cabinet.svg`.
- Backend: `GET /api/fs/tagged?tag=` (or a `tag:` filter in search) for the sidebar tag filter; real resizing in `/api/fs/thumb`.
- Shell (os-frontend-1): `win.setArgs(args)` so a window's current folder is saved with the layout (Cabinet uses `app.cabinet.windows` instead), and an `os.appsFor(path)` helper so apps do not import `/os/apps.js`.
