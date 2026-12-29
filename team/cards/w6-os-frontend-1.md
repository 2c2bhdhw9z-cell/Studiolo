# Card w6-os-frontend-1: Loggia, the photo gallery

- Seat **os-frontend-1** (shell, and app screens when free). Port **18106**. Worktree `/projects/sandbox/wt/os-frontend-1`, branch `os-frontend-1/w6` (fresh from `main`).
- **Deadline 06:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 06:40 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the files API header in `server/routes/fs.js`.

## Goal
Loggia (subtitle "Photos", id `loggia`, category `create`, order 58, `fileTypes: [".jpg", ".jpeg", ".png", ".webp", ".gif", ".svg"]`; Easel has order 60, so Loggia becomes the default viewer for pictures and Easel stays in "Open with"). A loggia is a gallery open to the light. In parallel os-backend-4 is adding public-domain Renaissance paintings to every new account's `/Pictures`; until then, test with the SVGs already there and with JPGs you upload.

## Build in `web/apps/loggia/`
P1:
- **Library:** every picture in the person's files (walk the folders with the files API; skip Trash), as a justified grid of thumbnails with name and size on hover, grouped by folder or by date (switch), sorted newest or by name, with a filter box. Scrolling a big library stays smooth (lazy-load images).
- **Albums:** create, rename and delete albums (stored in `/api/data/loggia/albums`, holding file paths), add pictures from the grid (multi-select, then "Add to album"), remove from an album; albums follow files that are moved or renamed if the path changes through `fs.changed` (P2: just drop missing ones quietly).
- **Viewer:** click a picture to open it full-window; arrow keys and buttons for previous and next; zoom with the wheel, + and -, and double-click; drag to pan; 0 fits; an info panel with name, folder, dimensions, file size and modified date; Escape goes back to the grid.
- **Slideshow** from any folder or album, with speed choices and a pause button; Escape ends it.
- **Edit** (non-destructive until saved): rotate, flip, crop with handles and preset ratios, brightness, contrast, saturation, warmth and a few named looks ("Fresco", "Sepia", "Ink"); Save as a copy next to the original (never overwrite unless the person chooses Replace after a confirm); Reset.
- **Actions:** set as wall? (no: walls are design patterns), Open in Easel, Show in Cabinet, Download, Move to Trash (with Undo), Favourite (a star, shown as a Favourites view).
- `args.path` opens that picture in the viewer; the window title follows the picture.

## Test
Real browser on your port at 1440×900 with real clicks and keys: browse, filter, make an album, view, zoom and pan, slideshow, crop and adjust and save a copy, find the copy in Cabinet, favourite, open in Easel, trash and Undo. A second account sees only its own pictures. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Loggia`, gaps, requests.

## Report
(filled in by os-frontend-1, 06:31 UTC)

### What I built (`web/apps/loggia/`: `manifest.json`, `app.js`, `edit.js`, `app.css`)
- **Manifest** as specified: id `loggia`, "Photos", category `create`, order 58, fileTypes `.jpg .jpeg .png .webp .gif .svg`, so Loggia is now the default app for pictures and Easel stays under "Open with". The icon `/theme/icons/apps/loggia.svg` already exists.
- **Library:** walks the folders with `/api/fs/list`, level by level in parallel. It skips hidden folders and a top-level `Trash`, and stops at 40 levels and 400 folders per level. The grid is justified with flex (each tile grows by its aspect ratio, learned when its thumbnail loads). It shows name and size on hover and is grouped by folder or by month (Folders / Dates), with sort Newest first / By name and a filter box (names and folders). Thumbnails use `loading="lazy"`, and groups use `content-visibility: auto`. Grouping, sort and slideshow speed are saved in settings (`app.loggia.group|sort|speed`). The upload button puts pictures into `/Pictures`, adding " 2" and so on to names that already exist. The list refreshes on `fs.changed` (debounced 250 ms).
- **Selection:** the round check on a tile, Ctrl/Cmd+click, Shift+click for a range, Ctrl+A. While anything is selected, a click selects. Escape clears and Delete trashes. Arrow keys move between tiles.
- **Albums** in `/api/data/loggia/albums` (`{ name, paths }`): New (sidebar +, or Add to album → New album…), Rename… and Delete (sidebar right-click or the Album menu), Remove from album (with Undo). On `fs.changed` with op `move`, every album path equal to `from` (or under it) is rewritten to `to`. Pictures that are missing (trashed, or moved while Loggia was closed) are hidden quietly and come back if restored.
- **Viewer** over the window: title "Loggia — <name>". `win.setArgs({ path })` keeps the picture across a reload. Left/Right (also PageUp/PageDown, Home/End) and side buttons step through pictures. Zoom works with the wheel (around the pointer), + and -, double-click (2× at the point, again to fit), 0 fits, 1 is 100%, and drag pans. The info panel (I) shows name, folder (a link to Cabinet), dimensions, size, modified date and type. F favourites, E edits, Delete trashes, and Escape goes back to the grid with focus on the tile. The More menu has Add to album, Open in Easel (JPG/PNG/WebP only, because Easel cannot open SVG/GIF), Show in Cabinet, Download and Move to Trash. The grid underneath is `inert` while the viewer, slideshow or editor is open.
- **Slideshow** from the toolbar (the current view), from any folder heading, from an album's right-click menu, from the selection or from the viewer (it starts at the current picture). It uses a dark room with crossfades, Space or the pause button pauses, there are 3 s / 5 s / 10 s speeds and previous/next, and the controls hide after 2.5 s idle. Escape ends it and goes back to where you were.
- **Editor** (`edit.js`, non-destructive until saved): rotate left and right (Shift+R and R), flip horizontal and vertical (they act on what you see after rotation, and the crop box follows), crop with 8 handles, drag to move, arrow keys to move, Alt+arrows to resize, and ratios Free / Original / 1:1 / 4:3 / 3:4 / 3:2 / 2:3 / 16:9. Brightness, contrast, saturation and warmth are sliders. The looks None / Fresco / Sepia / Ink are done per pixel, so they do not depend on `ctx.filter`. **Save a copy** (Ctrl+S) writes `<name> (edited).<ext>` (then "(edited 2)" and so on) next to the original. SVG and GIF copies are saved as PNG. **Replace original…** is offered only for JPG/PNG/WebP, asks first, and writes with `ifMtime`, so a change made elsewhere is reported instead of overwritten. Reset and Cancel are there, and Escape asks before throwing edits away. The window shows the dirty dot while edits are unsaved.
- `args.path` opens that picture in the viewer. If a picture is outside the walk (in a hidden folder), the app `stat`s it and shows it alone.

### Verified in a real browser (1440×900, port 18106, real clicks and keys)
`tests/e2e/loggia.sh <port> [shots-dir]` makes the test pictures itself and runs **43 checks, all passing** on a fresh server (last run 06:20 UTC). The checks cover: library, folder groups, hover caption, filter and Escape, date groups, sort by name, selecting two and adding them to a new album (on the server), the album view, the viewer with arrows, wheel, 0, +, drag-pan, double-click in and out, and the info dimensions, the slideshow with Space pause, the 3 s speed saved and Escape, the editor with R and Shift+R, the 1:1 ratio plus a corner-handle drag giving a square, brightness and Sepia, Save a copy (the copy is square and sepia-toned, the original's mtime and size are unchanged, and the viewer shows the copy), F favouriting on the server, Show in Cabinet (Pictures opens with the copy selected), Open in Easel, Escape to the grid, Favourites showing 1, trash from the context menu plus Undo, an album following a rename, the Day theme, `agent-browser errors` empty, and a second account seeing only its own pictures and no albums. Screenshots are in `/projects/sandbox/ops/shots/os-frontend-1/loggia-01…13-*.png`, and I looked at the library, viewer+info, slideshow, crop, edit, Day theme and trash toast. `tests/e2e/smoke.sh` passes (Loggia opens).
- `tests/e2e/loggia-more.sh <port> [shots-dir]` runs **20 more checks, all passing** (06:30 UTC). It checks the Ink, Fresco, Saturation ±100 and Warmth +100 changes on the preview pixels, and that Cancel asks Discard and leaves the file unchanged. It also covers Upload through the toolbar's file input (the file arrives intact, 64x48), Replace original… asking first and then overwriting with the rotated picture (1200x800 becomes 800x1200), an album made in another tab appearing live, album Rename… and Delete album from the sidebar's right-click menu (the pictures stay), the viewer coming back on the same picture after a reload, and a double-click on Lute.svg in Cabinet opening it in Loggia. Screenshots are `loggia-20-replace-confirm.png` and `loggia-21-from-cabinet.png`.
- One part is not a real input: agent-browser's `mouse wheel` always lands at (0,0), on the cornice, so the test dispatches the WheelEvent at the stage centre. Every other step is a real click or key.

### Proposed feature lines
## Loggia
- Photo library: open Loggia from the App Cabinet and every JPG, PNG, WebP, GIF and SVG in your files appears in a justified grid grouped by folder, with name and size when you hover a thumbnail.
- Group and sort: in Loggia click "Dates" to group by month and pick "By name" in the "Newest first" menu; the choice is still there after a reload.
- Filter: in Loggia type "lute" in "Filter pictures" and only Lute.svg stays; press Escape to clear it.
- Albums: hover a thumbnail and click its round check, click a second thumbnail, choose Add to album, then New album…, type "Trip" and press Enter; "Trip" appears under Albums with 2 pictures and is still there after a reload.
- Album rename and delete: right-click "Trip" under Albums and choose Rename… (type a new name, Enter) or Delete album and confirm; the pictures stay in the Library.
- Albums follow renames: with Loggia open, rename a picture that is in an album in Cabinet, then open the album; the picture is still there under its new name.
- Viewer: click a thumbnail to open it across the window (title "Loggia — <name>"), step with the Left and Right arrows or the side buttons, reload the page to find the same picture open, and press Escape to go back to the grid.
- Zoom and pan: in the viewer scroll the wheel or press + and -, double-click to zoom in at that point, drag to pan, and press 0 to fit the picture again.
- Picture info: in the viewer press I (or the Info button) to see the name, folder, dimensions in pixels, file size and modified date.
- Slideshow: click Slideshow in the Loggia toolbar; pictures change every 5 s with a fade, Space or the pause button pauses, "3 s" makes it faster, and Escape ends it.
- Crop and adjust a copy: in the viewer press E, choose Ratio "Square 1:1", drag a corner handle, move Brightness, click "Sepia" and then "Save a copy"; a square sepia "<name> (edited).jpg" appears next to the original, which is unchanged.
- Rotate and replace: in the editor press R (the size under the name swaps, e.g. 1200 × 800 to 800 × 1200), click "Replace original…" and confirm with Replace; the picture file itself is now turned.
- Favourites and trash: in the viewer press F (or the star) and the picture appears under Favourites; right-click a thumbnail, choose Move to Trash, and Undo in the toast brings it back.
- Show in Cabinet and Easel: in the viewer open More and choose Show in Cabinet (Cabinet opens the folder with the picture selected) or Open in Easel (Easel opens the same picture).
- Pictures open in Loggia: in Cabinet open Pictures and double-click Lute.svg; it opens in Loggia's viewer.

### Decisions
- Favourites are the files' own stars (`/api/fs/meta`), so a star set in Loggia also shows in Cabinet and the other way round. I did not make a separate list.
- Escape in the viewer always goes back to the grid, even with the info panel open. The card asks for that. The info panel stays open for the next picture.
- Edited copies of SVG and GIF are PNG, because the browser cannot encode those formats. For SVG and GIF only Save a copy is offered.
- Free names are found with `stat` before the upload: when a name exists, the server answers 409 before reading the body, and then the browser fetch fails.
- Upload is in the toolbar because there are no JPGs in a new account until os-backend-4's paintings land.

### Gaps
- Albums follow a move only while some Loggia window is open in some tab. Moves made while Loggia is closed leave the old path, and that picture is hidden quietly. This is the card's P2 behaviour. A server-side hook would close the gap (see Requests).
- Thumbnails are the full pictures (`/api/fs/thumb` does not resize yet), so a library of large JPGs downloads full files as you scroll. Lazy loading keeps it to what is on screen.
- I did not test these in the browser: Download, the Contrast slider, flipping, and the `ifMtime` conflict message on Replace. The code is there, but they are not in the feature lines. Upload is tested but not in the lines, to stay within 15.

### Requests
- **Architect: `tests/e2e/easel.sh` now fails at its last step** ("the reopened picture differs") on purpose. It reopens `Easel test.png` with a double-click in Cabinet, which now opens Loggia because Loggia is the default for pictures, as the card asks. The test should reopen with Cabinet's "Open with → Easel" (or `os.openFile(path, { app: 'easel' })`). I did not edit another seat's test.
- os-backend (fs): resize in `/api/fs/thumb?size=` (it would make big libraries light). Optionally, rewrite paths in `data-loggia/albums` on `move` on the server, so albums follow moves while Loggia is closed.
- os-backend-4: once the Renaissance paintings land in `/Pictures`, the Library, date groups and slideshow will show them with no change needed.

- The browser test sessions are named per run (`loggiamore-<port>-<pid>`) because a reused agent-browser session name once kept a stale page and failed every step.

### Credits
None. Everything is our own code, and there are no outside assets.
