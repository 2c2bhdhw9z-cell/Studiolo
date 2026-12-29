# Card w5-os-frontend-4: a Commonplace fix, then Easel, the paint app

- Seat **os-frontend-4** (app screens). Port **18109**. Worktree `/projects/sandbox/wt/os-frontend-4`, branch `os-frontend-4/w5` (fresh from `main`).
- **Deadline 06:02 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:57 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `team/tests/w4-os-tester-1.md` (bugs), `web/os/README.md`, `web/ui/README.md` (file dialogs), `web/theme/LOOK.md`.

## First, Commonplace (about 10 minutes)
Italic after bold removes the bold: Ctrl+B turns "fox" into `**fox**`, then Ctrl+I turns it into `*fox*` (the buttons do the same). Make the formatting commands combine (`***fox***`) and toggle off cleanly. Check the other bugs in the tester's file for Commonplace and fix any that are yours.

## Then Easel (subtitle "Paint", id `easel`, category `create`, order 60)
`fileTypes: [".png", ".jpg", ".jpeg", ".webp"]`. A painting app deep enough to make a real picture.

P1 in `web/apps/easel/`:
- **Tools:** brush (smooth strokes), pencil (hard 1 px), eraser, line, rectangle and ellipse (outline or filled, Shift for square and circle), fill bucket (flood fill with tolerance), text (click, type, Enter or click away commits; Escape keeps what you typed as text), eyedropper, rectangle selection (move, copy, paste, delete), and the hand for panning. Keys: B, P, E, L, R, O, G, T, I, V, Space to pan, + and - to zoom, 0 to fit.
- **Colour:** the six pigments and a palette of earth colours, a custom colour picker, recent colours; brush size and opacity sliders.
- **Layers:** add, delete, rename, reorder, hide, and set opacity; drawing happens on the selected layer.
- **Canvas:** New image dialog with size presets, resize canvas, rotate 90° and flip, zoom with the wheel and a zoom menu.
- **History:** undo and redo (Ctrl+Z, Ctrl+Y) for every action, at least 50 steps.
- **Files:** open a PNG, JPG or WebP from your files (`openFileDialog`) or from `args.path`; Save writes a PNG of the flattened image (Save as with `saveFileDialog`, default folder `/Pictures`); the window is marked dirty until saved and asks before closing with unsaved changes; also keep an autosaved `.easel` project (layers) next to it? Not needed: one PNG per picture is enough, but layers must survive within the session.
- **Export** to download a PNG.

## Test
Real browser on your port at 1440×900 with real mouse drags: paint with each tool, fill a closed shape, type text and press Escape (the text stays), select and move a region, add a layer, hide it, undo and redo many steps, save to Pictures, reopen it from Cabinet, and check it looks the same. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: the Commonplace fix, 12 to 15 proposed feature lines under `## Easel`, gaps, requests.

## Report
(filled in by os-frontend-4, 05:38 UTC)

### Commonplace fix (commit 91b191c)
- Bold and italic now share one run of stars around the selection (`web/apps/commonplace/app.js`, `emphasis()` next to `wrap()`): 1 star = italic, 2 = bold, 3 = both. Ctrl+B / Ctrl+I (and the B / I buttons) add or remove only their own stars, and a selection that already includes its stars is understood too.
- Checked in the browser with real keys on a selected "fox": Ctrl+B `**fox**`, Ctrl+I `***fox***`, Ctrl+B `*fox*`, Ctrl+I `fox`. The word stays selected after each step. Also checked in Node: italic first, then bold, gives `***fox***`; with no selection you get `**bold text**` / `*italic text*` as before.
- The tester's other Commonplace notes (N11 note dragging not tried, N15 conflict run not finished) are lines that were not tested, not bugs, so there was nothing else to fix.

### Easel (`web/apps/easel/`: manifest.json, app.js, app.css)
Subtitle Paint, id `easel`, category `create`, order 60, fileTypes .png .jpg .jpeg .webp. The icon `/theme/icons/apps/easel.svg` already exists.

Tested in a real browser on port 18109 at 1440x900, Lamplight and Day, with real mouse drags and keys (`mouse move/down/up`, `press`, `keyboard type`, `keydown Shift`, `dblclick`). `eval` was used only to read state and pixels, and to close leftover windows before a run. `agent-browser errors` was empty on every run. Screenshots are in `/projects/sandbox/ops/shots/os-frontend-4/w5/`:
- 02/03/04: brush, pencil, rectangle, fill, ellipse, line, eraser; then text typed, Escape, and the text stays.
- 06/07/08: select, move, copy and paste.
- 09/10: second layer, then hidden.
- 11/12: 8 undos and 8 redos. The redone picture is pixel-identical to the one before the undos (checksum 67433218 both times).
- 13/14: Ctrl+S opens the save dialog in /Pictures and writes "Market square.png" (52 KB).
- 16/17: Cabinet, Pictures, double-click Second.png. Easel opens it, and its pixels equal the saved file's: 0 of 960000 differ.
- 20/21/22: Day theme. A Shift circle measured 193 x 193 px. Rotate gives 800 x 1200, and undo goes back to 1200 x 800.
- 24: closing with unsaved changes asks "Close “Easel — Untitled”?".
- 25/26: New image (Square 1080 × 1080, Transparent), then Resize to 540 × 540 with proportions kept, Flip horizontal, Crop to selection (184 × 143), Add layer and Merge down (one layer again), rename by double-click ("Sky"), and the layer opacity slider (5 key steps make 1 undo step). Export downloaded a 184 × 143 RGBA PNG.
- 27: brush at 40 % opacity over a stroke that crosses itself. The crossing pixel (239,174,164) equals a single-pass pixel, so there are no dark blobs.
- 28/29/30: File > Open… with unsaved changes asks "Discard" first. The open dialog starts in Pictures, and a double-click on Second.png opens it as "Easel — Second.png".
- `tests/e2e/smoke.sh 18109` on a fresh account at 05:48: SMOKE PASS. All 10 apps open from the App Cabinet, Easel included, with no page errors.
- After a sign-out/sign-in the layout reopened an Easel window on "Market square.png" showing the saved picture.

Proposed feature lines:

```
## Easel
- Paint: open Easel from the App Cabinet (Create), press B and drag across the white canvas, and a smooth blue brush stroke follows the mouse; press P and drag for a hard 1-pixel pencil line.
- Brush size and opacity: with the brush (B), drag the Brush size slider to 60 px and Opacity to 40 %, paint over an earlier stroke, and the new stroke is wide and see-through with no darker blobs where it overlaps itself.
- Eraser: press E and drag across a stroke, and the stroke is cut through to the transparent checkerboard.
- Shapes: press R and drag for a rectangle outline; press O, choose Filled at the top and hold Shift while dragging, and you get a filled circle; press L and hold Shift for a line in 45° steps.
- Fill bucket: draw a closed rectangle (R), press G, click Vermilion and click inside it, and only the inside turns vermilion; the Tolerance slider sets how close a colour must be to be filled.
- Text: press T, click the canvas, type "Hello Easel" and press Escape (or Enter, or click elsewhere), and the words stay painted on the picture in the current colour, font and size (Garamond, Alegreya Sans or Plex Mono, 8 to 240 px, Bold).
- Eyedropper: press I and click a painted area, and the current colour (the big square at the top right) becomes that colour; Alt+click does the same with any paint tool.
- Colours: click any of the six pigments or ten earth colours, or click the big colour square for any colour; colours you paint with appear under Recent and are still there after a reload.
- Selection: press V and drag around a shape, then drag inside the dashed box to move it and press Enter to put it down; Ctrl+C then Ctrl+V gives a copy you can drag elsewhere; Delete clears the selected area; Ctrl+A selects everything.
- Layers: click + under Layers, paint on "Layer 2", click its eye to hide it and the strokes vanish, click again to show them; double-click a layer to rename it, use the arrows to move it up or down, the slider to set its opacity, More to merge it down or duplicate it, and the bin to delete it.
- Undo and redo: make ten changes (strokes, a fill, a new layer, a rotation) and press Ctrl+Z ten times to go back step by step, then Ctrl+Y to bring every step back; the bottom right shows "n of m steps" (up to 100).
- Image menu: Image > New image… offers sizes (Landscape 1200 × 800, Full HD, A4…) and a White, Parchment or Transparent background; Resize… scales the picture or changes only the canvas; Rotate 90° and Flip turn every layer; Crop to selection cuts the picture to the dashed box.
- Zoom and pan: press + and - to zoom (or turn the mouse wheel over the canvas), 0 to fit the picture in the window, 1 for 100 %; hold Space and drag, or press H and drag, to move around; the zoom menu in the toolbar lists 25 % to 800 %.
- Save and reopen: press Ctrl+S, type "Market square" and press Enter, and the title becomes "Easel — Market square.png" with the dot gone; open Cabinet > Pictures and double-click Market square.png and Easel shows the same picture.
- Open and export: File > Open… picks any PNG, JPG or WebP from your files (Pictures first); File > Export PNG downloads the flattened picture; closing a window with unsaved changes asks first.
```

### Independent review (05:39 to 05:43, fixed in ac86e0b)
A semantic review found 5 issues. All are fixed, and the first four were rechecked in the browser:
1. Pictures over 4096 px were cropped, and Save would then overwrite the original. They now open scaled down with no path, as described under Decisions.
2. Fill painted over 1 px outlines because of the 1 px grow. Now a closed 1 px black pencil square filled vermilion keeps all 1212 of its outline pixels.
3. Ctrl+V always pasted Easel's own copy, never a picture copied in another program. Now the browser's paste event goes first, and Easel's own copy is the fallback.
4. Escape, Enter, Delete or Ctrl+Z pressed in the middle of a move drag caused errors on every mouse move. The drag now ends, and `agent-browser errors` stayed empty.
5. Undo memory had no limit on big pictures. It is now capped by bytes as well as by step count.

### Decisions
- Save writes the flattened picture in the file's own format: PNG for new pictures and .png files, JPEG (on white, quality 0.92) or WebP when the open file is .jpg/.jpeg/.webp, so editing a photo does not leave a second file next to it. Save as can change the format through the extension. There is no .easel project file: layers live only while the window is open, as the card allows.
- Undo stores only the changed rectangle for pixel edits and whole-layer copies for rotate, flip, resize and crop. The limit is 100 steps. Opening or creating a picture starts a fresh history. Ctrl+Z while a selection is lifted puts it back where it was.
- Moving a selection on the Background layer leaves transparency behind it, not white, the same as on any other layer.
- Fill reads the active layer only. It grows the filled area by 1 px into soft, antialiased edge pixels so no light halo is left, but never into a clearly different colour, so 1 px pencil outlines survive.
- Pictures larger than 4096 px on a side open as a reduced copy (proportions kept) with a toast. That copy has no path, so Save asks for a new name and the full-size original is never overwritten.
- Undo keeps at most 100 steps and about 700 MB of pixel copies. The oldest steps go first.
- Pencil is always 1 px. Painting on a hidden layer is refused with a toast saying the layer is hidden.
- Keys work while the Easel window is focused and you are not typing in a field: B P E L R O G T I V H, Space, + - 0 1, [ ] for brush size, Ctrl+Z/Y/S/Shift+S/O/C/X/V/A/D, Delete, Enter, Escape. A picture pasted from the system clipboard becomes a movable selection.

### Gaps
- Wheel zoom: agent-browser's `mouse wheel` and `scroll` never reached the page in this harness. A dispatched WheelEvent on the canvas zooms (66 % to 89 %), and + / - / 0 / 1 were tested with real keys. Please try the real wheel by hand.
- Pasting a picture from the system clipboard was not driven in the browser.
- `tests/e2e/easel.sh <port>` (new) repeats the main flow with real drags and keys: paint 6 steps, then 6 undos and 6 redos give back the same pixels, save to /Pictures/Easel test.png, close, reopen from Cabinet with a double-click, compare pixels, and check that page errors are empty. It printed EASEL PASS on port 18109 at 05:47. The Commonplace `emphasis()` helper sits inside the component and has no unit test; it was checked in the browser and in Node.
- No sample pictures are seeded for Easel. The seeded Pictures are SVG, which Easel does not open.

### Requests
- Tester: try the wheel zoom by hand.
- Shell: a test-only way to wait for the saved layout to finish restoring. When windows were closed too soon after sign-in, the restored layout brought them back, which made scripted runs flaky. The app was not at fault.
