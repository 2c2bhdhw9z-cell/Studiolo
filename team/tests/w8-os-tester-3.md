# w8-os-tester-3: Loggia and Lectern lines, tested in a real browser

- Tester: os-tester-3, 07:24 to 08:07 UTC, 2026-12-29. Build: `main` at 2073f16 (branch `os-tester-3/w8`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser at 1440x900, browser zone UTC.
- Accounts: demo / demo, demo again in a second session per app, and "otto" (registered in his own session) per app.
- Method: real clicks (mouse move/down/up at element centres, right button for context menus), mouse drags for handles, sliders and text selection, and keys with `press` (one press per character for typed text). `eval` only read state (DOM, files API, pixels) or made test files (a PNG, WebP, GIF, two JPGs and a .txt book).
- Ports: 18116, 18216, 18316, 18416, 18516, 18616, 18716 (one per run).
- Scripts and logs: `/projects/sandbox/ops/os-tester-3/w8/` (`lib.sh`, `L1.sh`, `L2.sh`, `L2b.sh`, `K1.sh`, `K1b.sh`, `K2.sh`, `Q.sh`, matching `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w8/` (`L*`/`M*`/`Q01-03` Loggia, `K*`/`N*`/`Q04` Lectern). `agent-browser errors` printed nothing in any session.
- Runs `L2.sh` (after line 6) and `K1.sh` broke on my own script mistakes; `L2b.sh` and `K1b.sh` redid those parts on fresh servers. Only the redone results are used below.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = could not be done as written.

**Totals: 25 PASS, 5 REWORD, 0 FAIL** (Loggia 13 / 2 / 0, Lectern 12 / 3 / 0). Judge checks: 12 PASS, 0 FAIL (6 per app).

## Loggia (w6-os-frontend-1)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Photo library | PASS | L01-library, M00-hover | App Cabinet > Loggia opened "Loggia — Library". A walk of the files API found 16 pictures (JPG, SVG, plus my PNG in /Documents/Trip, WebP and GIF), and all 16 were shown, grouped "Documents/Trip" and "Pictures". Full rows end at the grid edge (1194 px). A real mouse move over Lute.svg showed "Lute.svg / 729 B" (opacity 1). |
| 2 | Group and sort | PASS | L05-sort-menu, L06-dates-byname, L07-after-reload | Dates gave one group, "December 2026". The "Newest first" menu > By name sorted A to Z. After a reload, Dates was still checked and the button read "By name". |
| 3 | Filter | PASS | L03-filter | Typing "lute" in "Filter pictures" left only Lute.svg. Escape cleared the box and brought back all 16. |
| 4 | Albums | PASS | L08-two-selected … L12-album-after-reload | Round check on Lute.svg, then a click on Astrolabe.svg, gave "2 selected". Add to album > New album… > "Trip" + Enter showed "Trip 2" under Albums. It was saved on the server and was still there after a reload. |
| 5 | Album rename and delete | PASS | L14-album-menu, L15-renamed, L16-delete-confirm, L17-deleted | Right-clicking "Trip" (real right button) > Rename… > "Florence" + Enter renamed it. Delete album > confirm removed it (albums list empty), and the Library still had 16 pictures. |
| 6 | Albums follow renames | PASS | M03-cabinet-rename, M04-album-after-rename | With Loggia open, I renamed Tower.jpg to "Tower of Pisa.jpg" in Cabinet > Pictures (F2, Enter). The album then showed /Pictures/Tower of Pisa.jpg. |
| 7 | Viewer | PASS | L18-viewer, L19-viewer-reload, L20-back-to-grid | The title became "Loggia — Lute.svg" and the viewer filled the window body. Left/Right and the ‹ › buttons stepped through the pictures. After a reload, "Piero della Francesca - Federico da Montefeltro.jpg" was still open. Escape went back to "Loggia — Library". |
| 8 | Zoom and pan | REWORD | L21-dblclick-zoom, L22-panned | + went 49 % → 61 % → 77 %, - went to 61 %, and 0 fit again (49 %). A double-click gave 100 %, and a drag panned (translate 150 px, 80 px). **The wheel could not be tried:** `mouse wheel` and `scroll` never reached the stage (49 % stayed 49 %, 76 % stayed 76 %). My double-click was at the centre, so "at that point" is not shown. The corrected line leaves both out. |
| 9 | Picture info | PASS | L23-info | I showed "Name Raphael - The School of Athens.jpg / Folder /Pictures / Dimensions 1600 × 1242 px / File size 470 KB / Modified Dec 29, 2026, 07:31 / Type image/jpeg". The Info button toggles the panel. |
| 10 | Slideshow | PASS | L24-slideshow, L25-paused, L26-after-show | The toolbar Slideshow went from 1 / 16 to 2 / 16 in about 5.6 s, and each picture fades in (CSS `lg-fade` 700 ms). Space paused it: still 2 / 16 after 6 s. The pause button toggles. With "3 s" it went 2 → 3 in 3.4 s and 3 → 4 in 3.1 s. Escape ended it. |
| 11 | Crop and adjust a copy | PASS | M05-crop, M06-adjusted, M07-copy-saved | E, then Ratio "Square 1:1", gave 800 × 800; dragging the corner handle gave 660 × 660. Brightness went to 54 and Sepia was on. Save a copy wrote /Pictures/Firenze (edited).jpg at 660x660, sepia (corner pixel 166,147,114 where the original is 44,78,142 blue). The original's mtime and size did not change. |
| 12 | Rotate and replace | PASS | M09-rotated, M10-replace-confirm, M11-replaced | R changed the size under the name from "1200 × 800 px" to "800 × 1200 px". Replace original… asked first, and after Replace the file itself was 800x1200. |
| 13 | Favourites and trash | PASS | M12-starred, M13-favourites, M14-context-menu, M15-trash-toast | F set the star (pressed), and the star button worked too; Favourites listed both pictures. Right-click Astrolabe.svg > Move to Trash showed the toast "Moved “Astrolabe.svg” to the Trash. Undo". Undo brought it back (16 tiles, Trash empty). |
| 14 | Show in Cabinet and Easel | REWORD | Q01-more, Q02-cabinet, Q03-easel | More > Show in Cabinet opened "Cabinet — Pictures" with Lute.svg selected. More > Open in Easel on a JPG opened "Easel — Leonardo da Vinci - Lady with an Ermine.jpg". **Open in Easel is disabled for SVG and GIF** (the code lists only JPG, PNG and WebP), so the corrected line says "for a JPG". |
| 15 | Pictures open in Loggia | PASS | M19-lute-in-loggia | Double-clicking Lute.svg in Cabinet > Pictures opened "Loggia — Lute.svg". |

## Lectern (w6-os-frontend-2)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Shelf | REWORD | K01-shelf, K11-shelf-progress, K14-shelf-order | There are 6 coloured covers with the title, a progress bar and "Not started" or "1% read · just now", and the last-read book comes first (Aesop moved ahead of The Prince after I read it). **No seeded book shows an author.** The cover has only the title, and the line under it is the file name ("Dante Alighieri - Inferno.md"). Only my .txt book with "by Anna Field" showed an author. |
| 2 | Add to library | PASS | N01-add-dialog, N02-picked, N03-added | "Add to library" opened in Documents. I clicked Notes in Places, then Ideas.md, then Open. The file arrived as /Library/Ideas.md and the shelf showed "Ideas worth trying". |
| 3 | Turning pages | PASS | K02-opened, K03-turned | In The Prince: Right gave Page 2, Page Down 3, Space 4, Left 3 and Page Up 2, each shown as "Page n of 238". |
| 4 | Contents | PASS | K04-contents-jump | The Contents button, then a click on "Chapter II. Concerning Hereditary Principalities", gave the footer "Chapter II… Page 25 of 238". That item was marked current. |
| 5 | Text settings | PASS | K05-aa-panel, K06-text-bigger, K07-after-reload | Slider drags set 28 px, line spacing 2 and about 86 letters. The text reflowed (Page 27 of 238 became Page 41 of 367) and the same passage stayed at the top. After a reload it was still 28 px, 56 px lines and 1040 px wide, on the same passage. |
| 6 | Reading themes | PASS | K08-theme-Sepia, K08-theme-Night, K08-theme-Paper | Sepia, Night and Paper each changed the page colour (Night: dark page, light ink). The system theme stayed "day" and the cornice did not change. |
| 7 | Scrolling view | REWORD | Q04-scroll, Q05-scroll-space, Q06-scroll-space-after-click | Scroll gives one scrolling column, and Page Down moved it one screen (44 → 587 px, the view is 607 px). **Space right after choosing Scroll does not scroll:** focus is still on the popover (Q04) or on the Aa button, which Space presses (Q05: it reopened the popover and then switched back to Pages). After a click in the text, Space moved one screen each time (587 → 1130 → 1673, Q06). The corrected line adds the click. |
| 8 | Reading place | PASS | K11-shelf-progress, K12-reopened, K13-second-session, N16-shelf-times | After closing with ×, opening Lectern and the same book returned to the same place: block 7, and in the K2 run "Page 5 of 238". A second browser session of demo opened at the same place. The shelf showed "1% read · just now". |
| 9 | Time left | PASS | K1b.log | The footer read "Chapter III… 10% 13 min left in chapter · 3 h 15 min left in book". |
| 10 | Highlights | PASS | N05-selbar, N06-hl-after-reload, N07-markbar | A mouse drag over words brought up the six colour dots and Note. Vermilion stayed after a reload. Clicking the highlight offered the colours, Note and Remove; ochre recoloured it and Remove deleted it. |
| 11 | Notes on highlights | PASS | N08-note-slow, N10-notes-panel, N11-tooltip | Select, Note, type, then Ctrl+Enter: the Notes panel (the highlighter icon, labelled "Notes and bookmarks") lists "Highlight · Office … / is first mission was in 1499 t / slow note text!". The highlight has a dotted underline, and its tooltip (title) is the note. |
| 12 | Bookmarks | PASS | N12-ribbon, N13-bookmark-jump | The bookmark button put a ribbon on Page 5. I turned to Page 8, then clicked the bookmark in the Notes panel, and it went back to Page 5. |
| 13 | Export highlights | PASS | N14-export-toast, N15-commonplace | The toast read "Exported 1 highlight to /Notes/The Prince (highlights).md. Open". Open showed "Commonplace — The Prince (highlights)" with "## Office — Æt. 25-43—1494-1512", the quote and the note. |
| 14 | Find in book | REWORD | K10-find | Ctrl+F put the cursor in the box. "Savonarola" in The Prince has 3 matches. Typing already jumped to the next match after my place ("3 of 3"), then Enter gave "1 of 3", Enter "2 of 3" and Shift+Enter "1 of 3", and the page jumped each time (tinted matches, one current). "2 of 3" depends on the word, so the corrected line gives one. |
| 15 | Plain-text books | PASS | N04-txt-contents | I added /Documents/Short voyage.txt (with "CHAPTER I." lines) through Add to library and opened it as "Lectern — The Short Voyage". It had 19 paragraphs (wrapped lines joined), and Contents listed "Chapter I. THE HARBOUR", "Chapter II. OPEN WATER" and "Chapter III. LANDFALL". |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | Second account sees nothing (Loggia) | PASS | L27-otto | otto saw only his 13 seeded pictures: no Garden.png, Sky.webp or Dot.gif, no albums, and `stat /Documents/Trip/Garden.png` is not found for him. |
| J2 | Same account, second session (Loggia) | PASS | L13-second-session | The second session showed "Trip 2", Dates checked and "By name". |
| J3 | Typing slowly (Loggia filter) | PASS | L04-slow-filter | "certosina st" typed at one key per 0.8 s kept every letter with the caret at 12. Only Certosina star.svg was left. |
| J4 | Escape while editing (Loggia editor) | PASS | M08-escape-asks | Escape asked "Discard your edits?" (Cancel / Discard). Cancel kept the editor open with Contrast still 43. The filter's Escape clears the filter on purpose (line 3). |
| J5 | Later edits saved (Loggia) | PASS | M01-add-to-existing, M02-album-reopened | A third picture added to "Trip" later was still there (3 pictures) after closing Loggia and opening it again. |
| J6 | Local time (Loggia) | PASS | L23-info | "Modified Dec 29, 2026, 07:31" matches the file's mtime (07:31:38 UTC). The browser zone is UTC (I could not change it). The date group is "December 2026". |
| J1k | Second account sees nothing (Lectern) | PASS | K15-otto | otto: every book "Not started", and 0 progress and 0 marks on the server. |
| J2k | Same account, second session (Lectern) | PASS | K13-second-session | It opened at the same place, with font size 28 px. |
| J3k | Typing slowly (Lectern note) | PASS | N08-note-slow | "slow note text" at one key per 0.7 s kept every letter with the caret at 14. |
| J4k | Escape while editing (Lectern note) | PASS | N09-draft-kept | Escape closed the note dialog. Note on the same highlight reopened it with "slow note text" still in it. |
| J5k | Later edits saved (Lectern) | PASS | K2.log | A later edit ("slow note text! later") was still there after closing and reopening, back on Page 5 of 238. |
| J6k | Local time (Lectern) | PASS | N16-shelf-times | The shelf showed "1% read · just now" and "0% read · 1 min ago", and the export header "Exported from Lectern on Dec 29, 2026". Zone UTC. |

## Bugs found (worst first)
1. **Lectern shelf shows no authors for the six seeded books.** The cover has only the title, and the line under it is the file name, e.g. "Dante Alighieri - Inferno.md" (K01). The seed books do not use the `*by Author*` line that Lectern reads (progress stores `author: ""`). The corrected line says title and file name.
2. Lectern Scroll view: Space right after choosing Scroll goes to the focused popover or Aa button, not the book, and can switch the view back to Pages (Q05). It scrolls only after a click in the text (Q06).
3. Lectern find: typing already jumps to the next match after the reading place ("3 of 3"), so the first Enter wraps to "1 of 3" (K10).
4. Loggia: Open in Easel is disabled for SVG and GIF, which are 4 of the 13 seeded pictures. The line now says "for a JPG".
5. Harness limit, not tried: the mouse wheel never reached Loggia's stage, so wheel zoom is left out. Please try it by hand.

## Final lines for FEATURES.md (all reproduced as written)

```
## Loggia
- Photo library: open Loggia from the App Cabinet and every JPG, PNG, WebP, GIF and SVG in your files appears in a justified grid grouped by folder, with name and size when you hover a thumbnail.
- Group and sort: in Loggia click "Dates" to group by month and pick "By name" in the "Newest first" menu; the choice is still there after a reload.
- Filter: in Loggia type "lute" in "Filter pictures" and only Lute.svg stays; press Escape to clear it.
- Albums: hover a thumbnail and click its round check, click a second thumbnail, choose Add to album, then New album…, type "Trip" and press Enter; "Trip" appears under Albums with 2 pictures and is still there after a reload.
- Album rename and delete: right-click "Trip" under Albums and choose Rename… (type a new name, Enter) or Delete album and confirm; the pictures stay in the Library.
- Albums follow renames: with Loggia open, rename a picture that is in an album in Cabinet, then open the album; the picture is still there under its new name.
- Viewer: click a thumbnail to open it across the window (title "Loggia — <name>"), step with the Left and Right arrows or the side buttons, reload the page to find the same picture open, and press Escape to go back to the grid.
- Zoom and pan: in the viewer press + and - to zoom, double-click to zoom in, drag to pan, and press 0 to fit the picture again.
- Picture info: in the viewer press I (or the Info button) to see the name, folder, dimensions in pixels, file size and modified date.
- Slideshow: click Slideshow in the Loggia toolbar; pictures change every 5 s with a fade, Space or the pause button pauses, "3 s" makes it faster, and Escape ends it.
- Crop and adjust a copy: in the viewer press E, choose Ratio "Square 1:1", drag a corner handle, move Brightness, click "Sepia" and then "Save a copy"; a square sepia "<name> (edited).jpg" appears next to the original, which is unchanged.
- Rotate and replace: in the editor press R (the size under the name swaps, e.g. 1200 × 800 to 800 × 1200), click "Replace original…" and confirm with Replace; the picture file itself is now turned.
- Favourites and trash: in the viewer press F (or the star) and the picture appears under Favourites; right-click a thumbnail, choose Move to Trash, and Undo in the toast brings it back.
- Show in Cabinet and Easel: in the viewer open More and choose Show in Cabinet (Cabinet opens the folder with the picture selected) or, for a JPG, Open in Easel (Easel opens the same picture).
- Pictures open in Loggia: in Cabinet open Pictures and double-click Lute.svg; it opens in Loggia's viewer.

## Lectern
- Shelf: Open Lectern from the App Cabinet; each Markdown or text book in /Library shows as a coloured cover with its title; under it are the title, the file name, a progress bar and how much is read, and the last-read book comes first.
- Add to library: In Lectern's shelf click "Add to library", choose a .md or .txt file (for example in /Notes) and press Open; the file is copied into /Library and appears on the shelf.
- Turning pages: Open a book from the shelf and press Right arrow, Page Down or Space to turn a page and Left arrow or Page Up to go back; the footer shows "Page n of m".
- Contents: In an open book click the Contents button (list icon) and click a chapter; the page jumps to that chapter and it is marked in the list.
- Text settings: Click "Aa" and drag Font size, Line spacing or Line length; the text reflows, stays at the same passage, and the setting is still there after a reload.
- Reading themes: Click "Aa" and choose Paper, Sepia or Night; the page changes colour while the rest of Studiolo keeps its own theme.
- Scrolling view: Click "Aa" and choose Scroll; the book becomes one scrolling column, and after a click in the text Page Down or Space moves one screen.
- Reading place: Turn a few pages, close the Lectern window, open Lectern and the same book again (or sign in from another browser); it opens on the same page and the shelf shows the percent read.
- Time left: While reading, the footer shows the percent read and the minutes left in the chapter and in the book.
- Highlights: Select a few words in a book with the mouse and click one of the colour dots; they stay highlighted in that colour after a reload, and clicking the highlight lets you change its colour or remove it.
- Notes on highlights: Select text, click "Note", type a note and press Ctrl+Enter; the note appears under the highlight in the Notes panel (highlighter button) and as a tooltip on the highlight.
- Bookmarks: Click the bookmark button in the reader's toolbar; a red ribbon marks the page, the bookmark is listed in the Notes panel, and clicking it there jumps back to the page.
- Export highlights: In the Notes panel click "Export to Notes", then "Open" in the message; Commonplace opens "<book title> (highlights)" with every highlight and note grouped by chapter.
- Find in book: In a book press Ctrl+F and type a word (in The Prince, "Savonarola" has 3 matches); the bar counts the matches ("1 of 3", "2 of 3"), Enter goes to the next one and Shift+Enter to the previous, and the page jumps to each match.
- Plain-text books: Add a .txt book with lines like "CHAPTER I." to the library and open it; the text has paragraphs and Contents lists each chapter.
```

Left out: nothing is left out. All 30 lines are in the block, 5 of them corrected. Parts I removed from corrected lines because I could not reproduce them: wheel zoom and double-click "at that point" (Loggia), Open in Easel for SVG/GIF (it is disabled), authors on the seeded book covers, Space in Scroll view before a click in the text, and the fixed "2 of 3" count for any word.
