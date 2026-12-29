# Card w7-os-frontend-3: Tavola, the whiteboard

- Seat **os-frontend-3** (app screens). Port **18108**. Worktree `/projects/sandbox/wt/os-frontend-3`, branch `os-frontend-3/w7` (fresh from `main`).
- **Deadline 07:32 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 07:27 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the files API header in `server/routes/fs.js`.

## Goal
Tavola (subtitle "Whiteboard", id `tavola`, category `create`, order 62, `fileTypes: [".tavola"]`) is an endless table to think on. The last team's whiteboard lost a sticky note's text when you pressed Escape; ours never loses text.

## Build in `web/apps/tavola/`
A board is a `.tavola` file (JSON: items with id, type, geometry, style, text; connectors with their two ends; the view).

P1:
- **Canvas:** endless, with pan (Space-drag, middle-drag, the hand tool, the wheel) and zoom (Ctrl+wheel, + and -, 0 to fit everything, a zoom menu); an optional dot grid with snapping.
- **Tools** (with keys): select V, hand H, pen P (smooth freehand), rectangle R, ellipse O, diamond D, line L, arrow A, text T, sticky note N (six pigment colours), image I (from your files with `openFileDialog`).
- **Connectors:** arrows and lines drawn from a shape's edge attach to it and stay attached when either shape moves; their label is editable.
- **Editing:** select by click, Shift-click and marquee; move, resize with handles (Shift keeps proportions); delete; duplicate (Ctrl+D); copy and paste; bring forward and send back; double-click a shape or note to edit its text in place; **Enter or a click outside or Escape commits the text** (Escape never discards it).
- **Style panel** for the selection: stroke colour, fill colour, stroke width, dash, font size, text alignment.
- **History:** undo and redo for every action.
- **Files:** autosave exactly as TEAM.md says; New board asks for a name and saves in `/Documents`; `args.path` opens a board; the title is the file name; export the board as PNG or SVG (download).
- A minimap in a corner that shows where you are and can be dragged.

P2: frames that group items and present them one by one; align and distribute.

## Seed
`web/apps/tavola/seed/files/Documents/Plan for a studiolo.tavola`: a real-looking board with sticky notes, shapes, connected arrows and labels.

## Test
Real browser on your port at 1440×900 with real mouse drags and keys: every tool; connect two shapes and move one; write a sticky note and press Escape (the text stays); undo and redo; reload and see everything; export PNG. A second account sees none of it. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Tavola`, gaps, requests.

## Report
(filled in by os-frontend-3, 07:08 UTC)

### What I built
Tavola (`web/apps/tavola/`: `manifest.json`, `app.js` the component, `board.js` model/geometry/drawing/export, `app.css`), id `tavola`, category `create`, order 62, `fileTypes: [".tavola"]`.
- **Canvas**: endless SVG board; pan with Space-drag, middle-drag, the hand tool (H) and the wheel (Shift+wheel sideways); zoom with Ctrl+wheel (at the pointer), `+`/`=`, `-`, `0` (fit everything), `1` (100%) and a zoom menu (in, out, fit, 50/100/200%). Dot grid with 20 px snapping, toggled with G or the grid button (on by default, saved with the board).
- **Tools with keys**: V select, H hand, P pen (smoothed with quadratic curves), R rectangle, O ellipse, D diamond, L line, A arrow, T text, N sticky note (six pigments, chosen in the panel), I image (`openFileDialog` in /Pictures, natural size up to 420 px), F frame. Drag to size, click for a default size, Shift for squares. After a shape the tool returns to Select; the pen stays.
- **Connectors**: lines and arrows started or ended inside a shape attach to it (the target shape is outlined while you drag); the end is drawn where the line from the other end meets the outline (rect, ellipse and diamond geometry), so it follows when either shape moves or is resized. Endpoint handles re-attach or free an end. Double-click an arrow to edit its label.
- **Editing**: click, Shift-click, marquee; move (frames carry what lies inside them); 8 resize handles on the selection (Shift keeps proportions; pictures keep them on corners); arrow keys nudge (Shift 10 px); Delete/Backspace; Ctrl+D; Ctrl+C/X/V (Tavola clipboard, works between Tavola windows); Ctrl+A; Ctrl+] / Ctrl+[ forward/backward, with Shift to front/back; right-click menu with all of these. Double-click a shape, note, text or frame title (or Enter on a selected one) edits text in place; **Enter, a click outside and Escape all commit** (Shift+Enter is a new line). The text is written into the board on every keystroke, so autosave covers text being typed. Double-click on empty board makes a text.
- **Style panel** (top right, for the selection or the current tool's defaults): stroke colour (ink + six pigments), fill (none, paper, six pigments), note colour, width (fine/thin/bold/heavy), dash (solid/dashed/dotted), text size (S/M/L/XL), text alignment, layer buttons, duplicate, delete; with 2+ items: align left/centre/right/top/middle/bottom, with 3+: space across/down.
- **History**: undo/redo (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y, toolbar) for every board change, 200 steps; Escape during a drag puts the board back as before the drag.
- **Files**: autosave as TEAM.md says (600 ms debounce, whole document, queued save while one is in flight, keepalive flush on page hide, save before close, `ifMtime` with a banner "changed somewhere else" offering Load the other version / Keep mine). New board asks for a name with `prompt()` and saves in /Documents, asking before replacing. `args.path` opens a board, `win.setArgs` keeps it, title "Tavola — <file name>". A file that is not a board opens read only and is never overwritten. Live `fs.changed` from elsewhere reloads the board when you have no unsaved edits, follows a rename, and says so when the board goes to the Trash. Start screen: New board, Open a board…, and the boards in Documents.
- **Export** PNG (2x) or SVG of the whole board (Board menu), pictures inlined.
- **Minimap** bottom right: all items, the view rectangle; drag in it to move.
- **P2 done**: frames (F) with titles, moving a frame moves its contents, **Present** shows the frames one by one (Right/Space/PageDown next, Left/PageUp back, Escape ends); align and distribute.
- **Colours** are stored by name (`ink`, `paper`, `none`, the six pigments) and read at runtime from the design tokens of the current theme (`--st-ink`, `--st-surface`, `data-accent` pigments), so a board looks right in Day and Lamplight and the export uses the theme you are in. No hard-coded colours.
- **Seed**: `web/apps/tavola/seed/files/Documents/Plan for a studiolo.tavola` (two titled frames, four sticky notes in four pigments, two texts, a flowchart rectangle -> rectangle -> diamond -> ellipse / dashed rectangle with labelled arrows "two days", "yes", "no", a dotted line, a pen sketch with caption).

### Verified in the browser (port 18108, 1440x900, real mouse drags and keys)
`tests/e2e/tavola.sh 18108 <shots>`: **48 checks pass** (07:19 UTC, fresh server): start screen, New board + title, rectangle/ellipse by drag, diamond by click, arrow attached to two shapes, moving the ellipse moves the arrow end and it stays attached, pen, free line, text + Enter, sticky note + **Escape keeps the text** (on screen and in the saved file), double-click edit + click outside, Ctrl+Z / Ctrl+Shift+Z, Ctrl+D, Ctrl+C/V, Delete, style panel fill + dash, handle resize, marquee + Arrange Left, Escape mid-drag leaves nothing, arrow label, image from Pictures, frame carries the rectangle, Present 1 of 1 + Escape, `=`/`-`/`1`/`0`, hand pan, middle-drag pan, wheel pan, Ctrl+wheel zoom, minimap drag, PNG export (image/png, ~150 KB, "Test board.png"), reload shows everything (same counts, texts drawn), Day and Lamplight, `agent-browser errors` empty, a second account gets 404 for the board and does not see it in Documents; also frame title edit, Ctrl+Shift+[ to the back, G grid toggle, and a write from another tab (other X-Client-Id) appears on the open board without a reload, after which this window keeps saving without a conflict; a write from elsewhere while a note is being typed shows the "changed somewhere else" banner, and Keep mine saves this window's board (the typed note kept). `tests/e2e/smoke.sh` passes with Tavola (07:06).
Screenshots (looked at): `/projects/sandbox/ops/shots/os-frontend-3/s1.png` (seed board, Lamplight), `tavola-03-note-escape.png`, `tavola-04-style.png` (Day, panel), `tavola-05-present.png`, `tavola-07-reloaded.png`, `tavola-08-day.png`, `tavola-09-lamplight.png`.
Note: agent-browser's `mouse wheel` fires at the page corner and it cannot hold a key, so the wheel checks dispatch wheel events on the board and the Space-drag check sends Space down/up to the board around a real mouse drag; everything else is real input.

### Proposed feature lines
## Tavola
- Sample board: open Tavola from the App Cabinet and click "Plan for a studiolo" under Boards in Documents; two titled frames show sticky notes, text, a flowchart of shapes joined by labelled arrows and a pen sketch.
- New board: in Tavola choose Board > New board…, type "Ideas" and press Enter; the title reads "Tavola — Ideas.tavola" and Cabinet shows Ideas.tavola in Documents.
- Shapes and pen: press R and drag for a rectangle, O for an ellipse, D and click for a diamond, P and drag for a smooth freehand line; hold Shift while dragging a shape to make it square.
- Connected arrows: draw two rectangles, press A and drag from inside the first to inside the second, press V and drag the second rectangle away; the arrow stays attached at both ends.
- Arrow labels: double-click an arrow, type "next" and press Enter; the label sits on the middle of the arrow.
- Sticky notes keep their text: press N, click the board, type a sentence and press Escape; the note keeps the text, and it is still there after reloading the page.
- Text in place: double-click a shape, type and click outside (or press Enter); press T and click the board to write free text.
- Select and edit: Shift-click or drag a box around shapes to select them, drag a corner handle to resize (Shift keeps proportions), Ctrl+D duplicates, Ctrl+C then Ctrl+V copies, Delete removes, Ctrl+] brings forward.
- Style panel: select a rectangle and pick Lapis under Fill, Dashed and Bold in the panel at the top right; the rectangle changes at once.
- Undo and redo: draw a shape, press Ctrl+Z and it disappears, press Ctrl+Shift+Z and it is back.
- Pan and zoom: Space-drag, middle-drag, the hand tool (H) or the wheel move the board; Ctrl+wheel, + and - zoom, 0 fits everything, and the zoom menu offers 50%, 100% and 200%.
- Grid and minimap: press G to turn the dot grid and snapping off and on, and drag inside the minimap at the bottom right to move around the board.
- Pictures on the board: press I, pick a picture in Pictures and press Enter; it appears in the middle of the board.
- Export: choose Board > Export as PNG (or Export as SVG); a picture of the whole board downloads.
- Frames and presenting: press F and drag two frames, click Present, press Right for the next frame and Escape to stop; select three shapes and click Left or Space across in the panel to line them up.

### Decisions
- Board file: `{ type: "tavola", version: 1, items: [{ id, type, x, y, w, h, text, style: { stroke, fill, width, dash, size, align }, points/pw/ph (pen), src (image) }], connectors: [{ id, type: "arrow"|"line", a, b, label, style }], view: { x, y, zoom, grid } }`; an end is `{ id, x, y }` when attached, `{ x, y }` when free.
- The view (pan, zoom, grid) is saved in the file but is not part of undo.
- Attached ends float on the outline towards the other end (no fixed anchor points); deleting a shape deletes the arrows attached to it.
- Enter commits text everywhere (Shift+Enter for a new line), as the card asks; an empty free text is removed when committed.

### Gaps
- PNG export draws text in the browser's fallback fonts (web fonts are not embedded in the SVG used to paint it); SVG export names the Studiolo fonts.
- Connectors are straight (no elbows or curves); no rotation; no grouping other than frames.
- Copy and paste use Tavola's own clipboard (between Tavola windows, not other apps).
- Present mode also shows whatever lies in view around the frame.
- No live co-editing: an edit from another tab reloads the board only when this window has no unsaved edits; otherwise the conflict banner asks.

### Credits
None: no outside code or assets.

### Requests
- Icon seat: UI icons `diamond.svg` and `frame.svg` in `/theme/icons/ui/` (Tavola rotates `rect` for the diamond tool and uses `crop` for the frame tool), and a file icon for `.tavola` in `/theme/icons/files/` for Cabinet.
- Architect: `tests/e2e/tavola.sh <port>` is ready for the merged run (fresh server, about 100 s).

