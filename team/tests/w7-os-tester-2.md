# w7-os-tester-2: Console and Easel lines, tested in a real browser

- Tester: os-tester-2, 06:40 to 07:25 UTC, 2026-12-29. Build: `main` at 456d178 (branch `os-tester-2/w7`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser at 1440x900, browser zone UTC.
- Accounts: demo / demo in two sessions per app (`ost2c` + `ost2c2`, `ost2g` + `ost2g2`), plus "otto" made with "Create an account" in each app's run.
- Method: real clicks, pointer drags (`mouse move/down/up`) and keys (`press`, one press per character for every typed command; `keydown Shift`/`Space` to hold keys). `eval` only read state (DOM text, input value and caret, canvas pixels with `getImageData`, window titles), and scrolled the Welcome window to its "Console Terminal" button before the real click (a ref click there landed on Docket while the window scrolled).
- Ports: 18115 (Console), and 18215 / 18315 / 18415 for Easel runs that ran at the same time (not seat ports, all free).
- Scripts and logs: `/projects/sandbox/ops/os-tester-2/w7/` (`lib.sh`, `c1.sh` to `c3.sh`, `e1.sh` to `e7.sh`, matching `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-2/w7/` (`c-*` Console, `e-*` Easel). `agent-browser errors` was empty in every session of every run.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = could not be done as written.

**Totals: 18 PASS, 12 REWORD, 0 FAIL** (Console 13 / 2 / 0, Easel 5 / 10 / 0). Judge checks: 12 PASS, 0 FAIL (6 per app).

## Console (w5-os-frontend-6)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Console opens ready to type | PASS | c-01-opened, c-02-help | Welcome's "Console Terminal" opened "Console — ~"; focus was already in the line (`INPUT.cn-input`), prompt `demo@studiolo:~$`. `help` typed without clicking listed every command (apps … whoami) plus Shell and Keys notes. |
| 2 | List and move around | REWORD | c-03-lsl, c-04-cd-docs, c-05-cd-back, c-36-time | In a fresh home `ls -l` shows only folders, each with "-" as its size (`d  -  Dec 29 06:46  Desk/`); sizes only appear for files (`-   8 B  Dec 29 06:59  a.txt`). `pwd` gave `/Documents`; title "Console — ~/Documents", prompt `demo@studiolo:~/Documents$`; `cd ..` and `cd ~` gave `/`, `cd -` printed `~/Documents` and went back. |
| 3 | Pipes | PASS | c-06-pipes | Printed 4; the file really has 4 lines containing "studiolo" in any case (`grep -ic` on the server copy). |
| 4 | Redirection | PASS | c-07-redir, c-24-cabinet-home | `cat note.txt` gave "hello" and "again". Cabinet — Home listed note.txt, 12 B, Text. |
| 5 | Globs | PASS | c-08-globs | `ls *.txt` gave only "Reading list.txt" (the folder also holds .ics, .abacus, .folio, .md); `ls "*.txt"` said `ls: nothing matches “*.txt”.` |
| 6 | Tab completion | PASS | c-09-tab-file, c-10-tab-c | `cat Wel` + Tab gave `cat Welcome\ to\ Studiolo.md `. `c` + Tab Tab listed cabinet cal calc cat cd clear commonplace console cp. |
| 7 | History kept on the server | PASS | c-11-hist-up, c-12-ctrl-r, c-13-history, c-38-otto | After a reload, a click into Console and Up gave `ls`. Ctrl+R `ban` showed "(history search)" and Enter ran `echo banana`. `history` was numbered 1–5. otto's history held only his own 5 commands. |
| 8 | rm moves to the Trash | PASS | c-14-rm, c-23-cabinet-trash | "Moved “old.txt” to the Trash."; Cabinet — Trash listed old.txt, original location /, 2 B. `rm Notes`: "rm: “Notes” is a folder; use rm -r to move a folder to the Trash." |
| 9 | Open things from Console | PASS | c-25-open-md, c-26-open-pictures, c-27-folio, c-28-click-link | Opened "Commonplace — Welcome to Studiolo", "Cabinet — Pictures", "Folio"; clicking "Household budget.abacus" in `ls Documents` output opened the workbook in Abacus. |
| 10 | Text tools | PASS | c-15-grep, c-16-text-tools | grep printed lines 1, 3, 5, 26 with 4 highlighted matches (`.cn-match`); head gave the first 3 lines; sort -r reversed the lines; `wc -w` gave 93, which matches `wc -w` on the server copy. |
| 11 | find and tree | PASS | c-17-find, c-18-tree | find listed 11 .md files, the same 11 as in the data folder. `tree ~` drew every folder and ended "9 folders, 33 files". |
| 12 | mkdir, cp and mv | PASS | c-19-tree-projects | Projects / 2027 / Old with Reading, Recipes, Ideas.md, Welcome to Commonplace.md; "4 folders, 4 files". |
| 13 | calc and cal | PASS | c-20-calc, c-21-cal | 80; "calc: division by zero has no answer." in red (rgb(240,143,118) = `--st-danger`). `cal` showed December 2026 with 29 highlighted (today); `cal 3 2027` showed March 2027. |
| 14 | System facts | PASS | c-22-system | who: "Demo (you)"; uptime: "Studiolo up 1 minute, 1 person online, load average …"; df: "13 MB  1011 MB  1.0 GB  1.3%"; whoami: demo. |
| 15 | Theme, notifications and keys | REWORD | c-29-theme-day, c-30-bell, c-31-copy, c-32-ctrl-l | `theme day` / `theme lamplight` switched `data-theme` at once; `notify "Tea is ready"` printed "Sent you a notification" and the bell read "Notifications, 1 unread". Ctrl+C turned `echo abandon` into `echo abandon^C` with an empty new line; Ctrl+L left only the prompt. **Copying selected text was not reproduced:** my mouse drag over an output line left no selection and the clipboard could not be read in this sandbox, so the corrected line leaves it out. |

## Easel (w5-os-frontend-4)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Paint | PASS | e-01-cabinet, e-02-easel-open, e-03-paint | App Cabinet > Create > Easel opened "Easel — Untitled". Default colour #2a4d8c (Lapis); stroke pixels 42,77,140. The pencil line is exactly 1 px tall with full-colour pixels (rows 298 and 300 white). |
| 2 | Brush size and opacity | PASS | e-12-size-opacity | My drags landed at 58 px and 39 % (my pointer maths; the slider follows the pointer). At the self-crossing the pixel was 171,185,210, the same as a single pass, so there was no darker blob; that colour is about 40 % Lapis over white. |
| 3 | Eraser | PASS | e-05-eraser, e-09-text-done | The erased band reads 0,0,0,0 and shows the checkerboard through the stroke. |
| 4 | Shapes | PASS | e-06-shapes, e-09-text-done | Rectangle: edge blue, centre white. Ellipse with Filled and Shift held: a 160 x 110 drag gave a 161 x 161 filled circle. Line with Shift: a 150 x 50 drag snapped to horizontal. |
| 5 | Fill bucket | REWORD | e-07-fill, e-09-text-done | Inside became 217,56,30 (#d9381e, Vermilion), the outline stayed blue and the outside stayed white. The Tolerance slider is there (12 %), but I did not test what it changes, so the corrected line leaves it out. |
| 6 | Text | REWORD | e-08-text-typing, e-09-text-done | "Hello Easel" typed key by key and placed with Escape stayed painted in vermilion Garamond 48 px. Options: Font Garamond / Alegreya Sans / Plex Mono, a Text size slider, Bold. I placed text only with Escape, not Enter or a click elsewhere, and did not drag the size to 8 or 240, so the corrected line leaves those out. |
| 7 | Eyedropper | REWORD | e-10-eyedropper | I + click on the vermilion fill made the colour #d9381e (and on white, #ffffff). **Alt+click could not be reproduced:** Easel reads `altKey` on the click, and the held Alt from agent-browser never reached it; the brush painted a dab instead. The corrected line leaves Alt+click out. |
| 8 | Colours | REWORD | e-03-paint, e-09-text-done, e-11-after-reload | There are 6 pigments (Lapis, Vermilion, Verdigris, Ochre, Malachite, Murex) and 10 earths (Lead white … Caput mortuum). Lapis and Vermilion appeared under Recent and were still there after a reload and in a second session. The big square opens the browser's own colour picker, which cannot be driven here, so the corrected line leaves it out. |
| 9 | Selection | PASS | e-13-selected, e-14-moving, e-15-moved, e-16-pasted, e-17-copy-placed, e-18-deleted, e-19-select-all | The dashed box moved its contents and left transparency; Enter placed them. Ctrl+C, Ctrl+V and a drag gave a second copy ("Selection 190 × 150"). Delete cleared the area to 0,0,0,0, and Ctrl+A put the box round the whole canvas. |
| 10 | Layers | REWORD | e-20-layer-hidden, e-21-rename, e-22-more-menu, e-23-layers-end | + made "Layer 2"; the eye hid its stroke (pixel back to white) and showed it again. A double-click opened "Rename layer" and "Sky" + Enter renamed it; the down arrow moved it below Background; the slider set it to 49 %. **More holds only "Merge down"**: duplicating is a separate copy button next to +, which made "Sky copy". Merge down and the bin then left only Background. |
| 11 | Undo and redo | REWORD | e-24-undone, e-25-redone | After 15 changes (strokes, shapes, a move, a paste, a delete, layer changes), 10 Ctrl+Z gave "5 of 15 steps" and 10 Ctrl+Y gave "15 of 15 steps". The pixel checksum was the same before and after. My changes had no fill and no rotation, and I did not try the 100-step limit, so the corrected line names only what I did. |
| 12 | Image menu | REWORD | e-26-image-menu, e-27-new-dialog, e-50-resize-600, e-29-resized, e-30-flipped, e-31-cropped | The menu lists New image…, Resize…, Crop to selection, Rotate 90° right / left and Flip horizontal / vertical. **New image… on an unsaved picture first asks "Discard unsaved changes?"**, so I never saw its sizes and backgrounds. Resize… with 600 typed as the width and Keep proportions on gave 600 × 400. Rotate 90° right turned 1200 × 800 into 800 × 1200; Flip horizontal mirrored a dab on Layer 2. My crop selection missed (the drag selected page text), so crop is left out. |
| 13 | Zoom and pan | REWORD | e-51-zoom-100, e-52-panned, e-53-zoom-menu | + went from 155 % to 200 %, - - to 100 %, 1 to 100 % and 0 back to fit (155 %). H and a drag moved the view by the drag (−292,−111 to −232,−61). The zoom menu lists Zoom in, Zoom out, Fit in window, 25 %, 50 %, 100 %, 200 %, 400 % and 800 %. The mouse wheel does not reach the page in this harness. **Holding Space and dragging did not move the view** (same position before and after), although the same way of holding Shift worked for shapes. |
| 14 | Save and reopen | REWORD | e-37-save-dialog, e-38-saved, e-39-cabinet-pictures, e-40-dblclick-opened, e-41-context-menu, e-42-open-with-easel | Ctrl+S opened the save dialog in Pictures; "Market square" + Enter wrote Market square.png (49,879 B) and gave the title "Easel — Market square.png", with the dot gone and "Saved". **Double-clicking it in Cabinet > Pictures opens Loggia, not Easel.** Right-click > Open with > Easel showed the same pixels (identical checksum). |
| 15 | Open and export | REWORD | e-43-open-dialog, e-44-close-asks, e-47-second-session-pic | File > Open… starts in Pictures and lists the pictures (it shows the .svg files too). A double-click there opened "Piero della Francesca - Federico da Montefeltro.jpg" in Easel. I did not try WebP. "Export PNG (download)" saved Market square.png, a 1200 x 800 RGBA PNG. Closing with changes asked "Close “Easel — Market square.png”?" (Keep editing / Close without saving). |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | A second account sees nothing of the first (Console) | PASS | c-38-otto | otto: `whoami` otto; `ls` showed only his seeded folders; `find / -name "a.txt"` found nothing; `cat note.txt` said there is no such file; `history` held only his 5 commands. |
| J2 | Same account, second session (Console) | PASS | c-37-second-session | Up gave `stat a.txt`, the last command of the first session; `cat a.txt` gave "one" and "two"; `history` listed all 17 earlier commands. |
| J3 | Typing slowly (Console) | PASS | c-33-slow | 15 keys at one per second gave "slow typing ok!" with the caret at 15; one more key landed at the end (16). |
| J4 | Escape while editing (Console) | PASS | c-34-escape | Escape left "slow typing ok!x" in the line. Ctrl+R "echo cop" then Escape put "echo copyme" in the line to edit. |
| J5 | Later edits saved too (Console) | PASS | c-35-reopen | After closing Console and reopening it from the shelf, Up gave the last command (`echo last-cmd`); `cat a.txt` gave both lines. |
| J6 | Local time (Console) | PASS | c-36-time, c-21-cal | Browser zone UTC (could not be changed here). `date` gave "Tue, Dec 29, 2026, 06:59:13 UTC" when `date -u` said 06:59:14. `ls -l` and `stat` showed 06:57 / 06:59 for files just made, and `cal` marked the 29th. |
| J1e | A second account sees nothing of the first (Easel) | PASS | e-48-otto-open | otto's File > Open… had no Market square.png (0 matches), and his Recent said "Colours you paint with appear here." (16 swatches, no recent ones). |
| J2e | Same account, second session (Easel) | PASS | e-46-second-session-open | The second session listed "Market square.png 50 KB Dec 29, 2026" in File > Open… and had the same 2 Recent colours. The identical pixels were checked by reopening in the first session (J5e); in the second session my scripted double-click landed on the neighbouring .jpg. |
| J3e | Typing slowly (Easel text tool) | PASS | e-54-slow-typing, e-55-slow-placed | 15 keys at one per second gave "slow typing ok!" with the caret at 15 and focus kept; one more key landed at the end (16). |
| J4e | Escape while editing (Easel) | PASS | e-08-text-typing, e-09-text-done, e-45-saveas-escape | Escape places the text and keeps it painted. In the Save as dialog, Escape cancels: the dialog closes and the typed name is dropped, which is normal for a cancelled dialog. |
| J5e | Later edits saved too (Easel, no autosave) | PASS | e-38-saved, e-42-open-with-easel | After the first save, a new stroke and a second Ctrl+S saved straight to the file ("Saved", 3 of 3 steps). Reopened after closing, it had identical pixels, including the late stroke. |
| J6e | Times (Easel) | PASS | e-46-second-session-open | The Open dialog dates read "Dec 29, 2026" and "just now"; the zone was UTC. |

## Bugs found (worst first)
1. **Easel: holding Space and dragging does not pan** (e-52-panned). The view stayed at −292,−111 while Space was held through `keydown`, the same way Shift was held, and Shift worked for the circle and the 45° line. Pressing H and dragging pans. This may come from the harness, but a judge will try Space first because the line names it. (Seat: Easel.)
2. **Easel "Save and reopen" as written opens Loggia:** double-clicking Market square.png in Cabinet > Pictures opens "Loggia — Market square.png" (e-40). Easel opens it only through Open with. This is a wording problem now that Loggia is the default viewer.
3. Easel layers: "More" holds only Merge down. Duplicate is the copy button next to +, so the proposed line points to the wrong control (e-22).
4. Easel Image > New image… on an unsaved picture asks "Discard unsaved changes?" before it shows the size dialog (e-27). A judge following the line after painting meets the question first.
5. Easel File > Open… lists .svg pictures, although Easel opens only PNG, JPG and WebP (e-43). I did not try opening one.
6. Console `ls -l` shows "-" for folder sizes, so on a fresh home it shows no sizes at all, though the line promises sizes.
7. Not reproduced in this harness (left out of the lines, not counted as bugs): Alt+click eyedropper, mouse-wheel zoom, the native colour picker, copying selected Console text, and the Fill Tolerance effect.

## Final lines for FEATURES.md (all reproduced as written)

```
## Console
- Console opens ready to type: sign in as demo / demo, click Console (Terminal) in the Welcome window, and see `demo@studiolo:~$` with the cursor in the line; type `help` and press Enter to see every command.
- List and move around: in Console type `ls -l` and press Enter to see your folders with their dates and times (files also show their sizes), then `cd Documents` and `pwd` to see `/Documents`; the prompt and the title show `~/Documents`, and `cd ..`, `cd ~` and `cd -` go up, home and back.
- Pipes: in Console type `cd Documents`, then `cat "Welcome to Studiolo.md" | grep -i studiolo | wc -l` and see 4.
- Redirection: in Console type `echo hello > note.txt`, `echo again >> note.txt` and `cat note.txt` to see both lines; note.txt is also in Cabinet.
- Globs: in Console type `cd Documents` and `ls *.txt` to see only the .txt files; `ls "*.txt"` looks for a file really called *.txt and says nothing matches.
- Tab completion: in Console type `cd Documents`, then `cat Wel` and press Tab to get the full file name; type `c` and press Tab twice to list every command that starts with c.
- History kept on the server: type a few commands in Console, reload the page, click into Console and press Up to get your last command back; press Ctrl+R and type part of an older command to find it; `history` lists them numbered and another account never sees them.
- rm moves to the Trash: in Console type `echo x > old.txt` and `rm old.txt` to see "Moved “old.txt” to the Trash.", then open Cabinet's Trash to find old.txt; `rm Notes` refuses and says to use `rm -r`.
- Open things from Console: type `open Documents/"Welcome to Studiolo.md"` to open it in Commonplace, `open Pictures` to open Cabinet there, `folio` to open Folio, or click a file name in `ls` output to open it.
- Text tools: in Console type `cd Documents`, then `grep -n -i studiolo "Welcome to Studiolo.md"` (matches highlighted), `head -n 3 "Reading list.txt"`, `sort -r "Reading list.txt"` and `wc -w "Reading list.txt"`.
- find and tree: in Console type `find . -name "*.md"` to list every Markdown file in your home, and `tree ~` to draw all folders with a count of folders and files.
- mkdir, cp and mv: in Console type `mkdir -p Projects/2027`, `cp -r Notes Projects/2027`, `mv Projects/2027/Notes Projects/2027/Old` and `tree Projects` to see the result.
- calc and cal: in Console type `calc (2 + 3) * 4 ^ 2` to get 80 and `calc 1/0` to get a plain error in red; `cal` shows this month with today marked and `cal 3 2027` shows March 2027.
- System facts: in Console type `who` to see who is online, `uptime` for how long the server has run, `df` for how much of your 1 GB you use, and `whoami` for your user name.
- Theme, notifications and keys: in Console type `theme day` or `theme lamplight` to switch the theme and `notify "Tea is ready"` to get a notification in the bell; Ctrl+C abandons a typed line and Ctrl+L clears the screen.

## Easel
- Paint: open Easel from the App Cabinet (Create), press B and drag across the white canvas, and a smooth blue brush stroke follows the mouse; press P and drag for a hard 1-pixel pencil line.
- Brush size and opacity: with the brush (B), drag the Brush size slider to 60 px and Opacity to 40 %, paint over an earlier stroke, and the new stroke is wide and see-through with no darker blobs where it overlaps itself.
- Eraser: press E and drag across a stroke, and the stroke is cut through to the transparent checkerboard.
- Shapes: press R and drag for a rectangle outline; press O, choose Filled at the top and hold Shift while dragging, and you get a filled circle; press L and hold Shift for a line in 45° steps.
- Fill bucket: draw a closed rectangle (R), press G, click Vermilion and click inside it, and only the inside turns vermilion.
- Text: press T, click the canvas, type "Hello Easel" and press Escape, and the words stay painted on the picture in the current colour, font and size; the bar at the top offers Garamond, Alegreya Sans or Plex Mono, a Text size slider and Bold.
- Eyedropper: press I and click a painted area, and the current colour (the big square at the top right) becomes that colour.
- Colours: click any of the six pigments or ten earth colours; colours you paint with appear under Recent and are still there after a reload.
- Selection: press V and drag around a shape, then drag inside the dashed box to move it and press Enter to put it down; Ctrl+C then Ctrl+V gives a copy you can drag elsewhere; Delete clears the selected area; Ctrl+A selects everything.
- Layers: click + under Layers, paint on "Layer 2", click its eye to hide it and the strokes vanish, click again to show them; double-click a layer to rename it, use the arrows to move it up or down, the slider to set its opacity, the copy button next to + to duplicate it, More > Merge down to merge it into the layer below, and the bin to delete it.
- Undo and redo: make ten changes (strokes, shapes, a new layer) and press Ctrl+Z ten times to go back step by step, then Ctrl+Y to bring every step back; the bottom right shows "n of m steps".
- Image menu: Image > Rotate 90° right turns a 1200 × 800 picture into 800 × 1200 and Flip horizontal mirrors it; Image > Resize… with Keep proportions on and 600 typed as the width makes a 1200 × 800 picture 600 × 400.
- Zoom and pan: press + and - to zoom, 0 to fit the picture in the window, 1 for 100 %; press H and drag to move around; the zoom menu in the toolbar lists 25 % to 800 %.
- Save and reopen: press Ctrl+S, type "Market square" and press Enter, and the title becomes "Easel — Market square.png" with the dot gone; in Cabinet > Pictures right-click Market square.png and choose Open with > Easel, and Easel shows the same picture.
- Open and export: File > Open… starts in Pictures, and double-clicking a .jpg there opens it in Easel; File > Export PNG (download) downloads the flattened picture as a PNG; closing a window with unsaved changes asks first.
```

Left out: nothing is left out. All 30 lines are in the block, 12 of them corrected. Parts removed from corrected lines because I could not reproduce them here: copying selected Console text, the Fill Tolerance effect, placing text with Enter or a click and the 8–240 px range, a fill or rotation among the undo steps and the 100-step limit, Alt+click eyedropper, the native colour picker, the New image size list (it asks to discard first), Resize "canvas only", Crop to selection, mouse-wheel zoom, Space+drag pan (did not work), and WebP.
