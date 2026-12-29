# w9-os-tester-3: Scacchi and Proscenio lines, tested in a real browser

- Tester: os-tester-3, 08:06 to 08:50 UTC, 2026-12-29. Build: `main` at 1700172 (branch `os-tester-3/w9`), `node server/index.js` with a fresh `DATA_DIR` per app run, agent-browser at 1440x900, browser zone UTC.
- Accounts: demo / demo, demo again in a second browser session per app, and "otto" (registered in his own session) per app.
- Method: real mouse clicks at element centres (right button for context menus), mouse drags for pieces, thumbnails, the image and its handle, `agent-browser dblclick` for double-clicks, `agent-browser download` on Cabinet's Download menu item, and keys with `press` (one press per character for typed text). The native `<select>` menus (Scacchi Level; Proscenio Text size, Layout, Theme) were set with `agent-browser select`, the only way to pick from a native list in headless Chrome. `eval` only read state (DOM, files API) and never clicked or typed.
- Runs: `S2.sh` (Scacchi, port 18116), `P1.sh` and `P2.sh` (Proscenio, port 18216, P2 on P1's data after a server restart), `S3.sh`, `P3.sh` and `P4.sh` (follow-ups on the same data). Scripts and logs: `/projects/sandbox/ops/os-tester-3/w9/`. Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w9/` (`T*`/`U*` Scacchi, `P*` Proscenio).
- Discarded: `S1.sh` (my App Cabinet helper used `click @ref`, which closed the App Cabinet without opening Scacchi; a real mouse click on the tile opened it every time, D01-D04), and the end of `P1.sh` after the presenter view (my script stayed in the presenter tab). Those parts were redone in `S2.sh` and `P2.sh`/`P3.sh`.
- `agent-browser errors` printed nothing in any session.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right. **FAIL** = could not be done as written.

**Totals: 31 PASS, 0 REWORD, 0 FAIL** (Scacchi 15 / 0 / 0, Proscenio 15 / 0 / 0, Desktop file-dialog line 1 / 0 / 0). Judge checks: 7 PASS, 0 FAIL.

## Scacchi (w8-os-frontend-5)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Play the computer | PASS | T01-e4 | Opened from the App Cabinet tile ("White to move"). Clicks on e2, then e4: the computer answered after 1.7 s, and the list showed "e4 d5". |
| 2 | Move by drag or by click | PASS | T02-drag, T09-dots | A mouse drag g1 to f3 played Nf3. In a new game, a click on g1 showed 2 dots (f3, h3), and a click on f3 played Nf3. |
| 3 | Illegal moves are refused | PASS | T08-illegal | New game, e2 then e5: the note read "A pawn cannot move there." and the move list stayed empty. |
| 4 | Checkmate | PASS | T10-mate | New game > A friend here > Start, f3 e5 g4 Qh4: "Checkmate — Black wins", the list "f3 e5 g4 Qh4#", and a red ring on the white king. |
| 5 | Castling | PASS | T11-castled | After e4 e5 Nf3 Nc6 Bc4 Bc5, clicks on e1 and g1: king on g1, rook on f1, and "O-O" in the list. |
| 6 | Promotion with a choice | PASS | T12-promo | After h4 g5 hxg5 a6 g6 a5 gxh7 a4, h7 to g8 opened "Promote to" (with Cancel). Knight gave "hxg8=N". |
| 7 | Undo | PASS | T07-undo | Against the computer: e4, reply e5, Undo, and the list was empty ("White to move"). |
| 8 | Review the game | PASS | T05-review, T06-back | A click on move 1 showed "Reviewing move 1 of 6. Back to the game". → went to 2 and 3, ← back to 2. "Back to the game" returned to the live game with all 6 moves. |
| 9 | Levels and colours | PASS | T16-newgame-dialog, T17-black-master | The computer, Black, Level Master, Start: the board turned (h1 at top left) and the computer played d4 after 1.3 s. |
| 10 | Draw offer and resigning | PASS | T18-draw, T19-resigned | Offer a draw: "Scacchi declines the draw: it is not behind." Resign, then Resign in the confirm: "Black resigned — White wins". |
| 11 | Saved per person | PASS | T03-after-reload | After e4 and Nf3 against the computer, a page reload brought the Scacchi window back with "e4 d5 Nf3 dxe4". d2-d4 then played on (the computer answered exf3). |
| 12 | Finished games | PASS | T20-games, U04-game-replay-step | Games listed "1–0 · resigned · 1 move" and "0–1 · checkmate · 2 moves" with dates. A click on the checkmate game opened "Demo – Friend · 0–1, Replaying a saved game", and Home → → showed the position after 1.f3 e5. The list also shows unfinished games as "Not finished". |
| 13 | Export as PGN | PASS | T13-export-dialog, T14-cabinet-docs | Export PGN suggested "Demo vs Friend 2026-12-29.pgn". After Save, Cabinet > Documents listed it ("just now, 170 B"). |
| 14 | Open a PGN from Cabinet | PASS | U01-opera, U03-opera-3 | Double-clicking "Opera game (Morphy, 1858).pgn" opened "Scacchi — Opera game (Morphy, 1858).pgn" with 33 moves ("Paul Morphy – Duke Karl of Brunswick and Count Isouard · 1–0"). Home then → three times marked Nf3, and ← went back to e5. |
| 15 | Puzzles | PASS | T22-puzzle, T23-puzzle-solved | Puzzles listed 12 mates in two. Philidor's smothered mate: Qd5-g8 got "Qg8+ Rxg8 / Good. Now mate in one.", and Nh6-f7 got "Checkmate — White wins". |

## Proscenio (w8-os-frontend-2)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Sample deck | PASS | P01-start, P02-sample-slide3 | App Cabinet > Proscenio listed "The art of the studiolo". It opened with 7 thumbnails, and slide 3 showed the Gubbio studiolo picture. Clicking each of the 7 slides showed its own speaker notes. |
| 2 | New deck | PASS | P03-new-deck | New deck opened the name prompt with "Untitled deck" selected. Typing "Talk" and Enter gave the title "Proscenio — Talk.deck", and /Documents/Talk.deck exists. |
| 3 | Text in place | PASS | P04-bold | Click on the subtitle, "A talk about ", Ctrl+B, "rooms", Ctrl+B: the file has `A talk about <b>rooms</b>`, and the toolbar went from "Saving…" to "Saved" within 0.5 s. |
| 4 | Bullets | PASS | P06-bullets | Add slide ▸ Title and text, a click in the text box, Bullets, "First point", Enter, "Second point": `<ul><li>First point</li><li>Second point</li></ul>`. |
| 5 | Text sizes | PASS | P05-heading | After a click on the title, Heading in the Text size menu changed it from 76 px to 50 px (Intarsia heading); saved as size "l". |
| 6 | Layouts | PASS | P07-two-columns-empty, P08-section-empty, P34-layout-changed | Each new slide had its own boxes with grey hints: "Slide title / Left column / Right column", "Caption", "“ / — Who said it", "Section title / What this part is about". Title and text under Layout on the Two columns slide kept "Left and right" and moved "Urbino" into the body. |
| 7 | Images | PASS | P10-image-dialog, P11-image-moved, P35-image-selected, P36-image-removed | Image opened "Insert image" in Pictures. A double-click on the Gubbio picture placed it. A drag moved it (x 0.247 → 0.358), and the corner handle made it smaller (w 0.506 → 0.423). Remove image took it off (0 images). |
| 8 | Speaker notes | PASS | P12-notes-after-reload | "Thank the audience." typed in Speaker notes was still there after a reload, with Talk.deck open again. |
| 9 | Reorder slides | PASS | P15-dragged | Dragging thumbnail 2 down past two others moved it to place 4. After a click on that thumbnail, Alt+Up moved it to place 3. |
| 10 | Duplicate and delete | PASS | P16-undo-delete | Duplicate slide put a copy of slide 1 right after it (7 slides). Delete slide removed it (6), and Ctrl+Z brought it back (7). |
| 11 | Themes | PASS | P17-lapis, P18-parchment, P19-fresco | Lapis Night under "Theme (whole deck)" changed all 7 thumbnails and the canvas at once. Parchment and Fresco were saved too. |
| 12 | Undo and redo | PASS | P17-lapis | With focus still on the theme menu, Ctrl+Z brought back Intarsia and Ctrl+Shift+Z brought back Lapis Night (both saved). |
| 13 | Present | PASS | P20-present, P21-present-notes, P45-present-notes-sample | With slide 3 selected, Present started at "1 / 7", in full screen (`document.fullscreenElement` set), 1440×900. ArrowRight gave 2, Space 3, a click 4, ArrowLeft 3. N showed the "Notes" panel and N again hid it. In the sample deck, N on slide 1 showed its notes ("Welcome everyone. In the next ten minutes…"). Escape left the show. |
| 14 | Presenter view | PASS | P31-presenter, P33-main-follows | A second window "Presenter view — Talk" showed "Slide 6 of 7", Now, Next, Notes and a timer (00:02, then 00:04). Next and ← there moved the main window's show 6/7 → 7/7 → 6/7, and slide 7's notes appeared. The main window was not in full screen (as the author says); the line does not claim it. |
| 15 | Export HTML | PASS | P37-export-dialog, P42-export-sample, P40-context-menu, P43-downloaded-slide3 | Export ▸ HTML file… opened in Documents with the deck's name, and Save wrote it there. For the sample deck the file has 7 slides and both pictures as JPEG data URLs (1.2 MB, no server links). Cabinet > right-click ▸ Download saved the file, and opened from disk it went 1 / 7 → 2 / 7 → 3 / 7 with ArrowRight (pictures shown). |

## Desktop (corrected File dialogs line, w8-os-frontend-2)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | File dialogs | PASS | P38-after-new-folder, P39-after-save | Export ▸ HTML file…, New folder: the prompt had "New folder" selected. "Talks" + Enter entered Documents › Talks with focus in the name field and "Talk" selected. "talk" + Enter saved /Documents/Talks/talk.html (8,001 bytes, 7 slides). The w6 failure (focus left on New folder) is fixed. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1s | Second account sees nothing (Scacchi) | PASS | T24-otto | otto: empty board, "White to move", no moves, Games "No finished games yet", and `/api/data/chess/games` returned no items. |
| J2s | Same account, second session (Scacchi) | PASS | T04-second-session | A second demo session showed "e4 d5 Nf3 dxe4 d4 exf3" on the same game. |
| J1p | Second account sees nothing (Proscenio) | PASS | P30-otto | otto's start screen listed only his own "The art of the studiolo", and `stat /Documents/Talk.deck` is not found for him. |
| J2p | Same account, second session (Proscenio) | PASS | P29-second-session | The second session listed "Talk" and opened it with the same 7 slides and text. |
| J3p | Escape while editing slide text | PASS | P14-escape | In the title "The end", End, " now", Escape: the box still read "The end now" and the file had it 1.8 s later. |
| J4p | Later edits saved (Proscenio) | PASS | P13-later-edit | After "Thank the audience." was saved, " Questions?" was typed and the window closed 0.3 s later. Reopened, the notes read "Thank the audience. Questions?" in the window and the file. |
| J5s | Later moves saved (Scacchi) | PASS | T03-after-reload, T04-second-session | Every move after the first save was there after the reload and in the second session. |

## Bugs and notes (worst first)
1. Proscenio: switching a Two columns slide to Title and text hides the right column's text. "Gubbio" is no longer on the slide (P34), but the file keeps it under `blocks.right`, and switching back to Two columns shows it again (P44). Nothing is lost. The line only claims the title and left text, so it passes.
2. Proscenio presenter view: in the headless browser the second window was 800 × 509 px, and the Next slide was cut off at the right edge with a horizontal scrollbar (P31). It is still readable, and the line passes.
3. Scacchi: the "Finished games" list also shows unfinished games as "Not finished" (T20). This is by design per the author, but the heading says "Finished games".
4. Harness, not the app: `agent-browser click @ref` on the Scacchi tile (low in the App Cabinet) closed the App Cabinet without opening Scacchi (D01, D02). A real mouse click on the tile centre opened it every time (D03, T01, U04), and so did Ctrl+K.
5. Not tried: Print or save as PDF (no lines). Fullscreen did engage for Present in the headless browser; the presenter view's main window was not full screen, as documented.

## Final lines for FEATURES.md (all reproduced as written)

```
## Scacchi
- Play the computer: open Scacchi, click the e2 pawn and then e4, and within about two seconds the computer answers and both moves appear in the move list.
- Move by drag or by click: drag the g1 knight to f3 (or click it, see the dots on its legal squares, then click f3) and the move is played.
- Illegal moves are refused: in a new game click e2 and then e5; the pawn stays and a note says "A pawn cannot move there."
- Checkmate: click New game, choose "A friend here", Start, and play f2-f3, e7-e5, g2-g4, d8-h4; the status says "Checkmate — Black wins" and the white king is ringed in red.
- Castling: in a friend game play e4 e5 Nf3 Nc6 Bc4 Bc5, then click e1 and g1; the rook moves to f1 and the move list shows O-O.
- Promotion with a choice: in a friend game play h4 g5 hxg5 a6 g6 a5 gxh7 a4, then move the h7 pawn to g8, pick the knight under "Promote to", and the list shows hxg8=N.
- Undo: against the computer play e2-e4, wait for its reply and click Undo; your move and the reply are both taken back.
- Review the game: click any earlier move in the list (or press ← and →) to see that position, then click "Back to the game".
- Levels and colours: click New game, choose The computer, You play Black, Level Master, Start; the board turns so Black is at the bottom and the computer makes the first move within about two seconds.
- Draw offer and resigning: at the start of a computer game click Offer a draw (Scacchi declines because it is not behind), then click Resign and confirm; the status says you resigned and who wins.
- Saved per person: play two moves against the computer and reload the page; Scacchi reopens the same game and you can go on playing.
- Finished games: click Games to see every finished game with its result and how it ended, and click one to replay it move by move.
- Export as PGN: click Export PGN and Save; the .pgn file appears in /Documents in Cabinet.
- Open a PGN from Cabinet: in Cabinet open Documents and double-click "Opera game (Morphy, 1858).pgn"; Scacchi shows Morphy's game as a replay you can step through with the arrows.
- Puzzles: click Puzzles, choose "Philidor's smothered mate", move the queen from d5 to g8, and after Rxg8 move the knight from h6 to f7; the status says checkmate.

## Proscenio
- Sample deck: open Proscenio from the App Cabinet and click "The art of the studiolo"; its 7 slides show in the sorter, slide 3 with the Gubbio studiolo picture, and every slide has speaker notes.
- New deck: in Proscenio press New deck, type Talk and press Enter; the title bar shows "Proscenio — Talk.deck" and the deck is in Documents.
- Text in place: click the subtitle on the slide and type, press Ctrl+B, type a word and press Ctrl+B again; the word is bold and the toolbar shows "Saved" a second later.
- Bullets: Add slide ▸ Title and text, click the text box, press the Bullets button and type two lines with Enter between them; they show as a bulleted list.
- Text sizes: click a slide's title and choose Heading in the Text size menu; the title changes to the theme's heading size.
- Layouts: press Add slide and pick each of Title and text, Two columns, Image with caption, Quote and Section; each new slide has its own boxes with grey hints. On a Two columns slide, choosing Title and text under Layout keeps the title and puts the left column's text in the body.
- Images: on a slide press Image, double-click a picture in Pictures; it appears on the slide, dragging it moves it, dragging its round corner handle resizes it, and Remove image in the right panel takes it off.
- Speaker notes: type in Speaker notes on the right, reload the page; the deck opens again with the notes still there.
- Reorder slides: drag a slide thumbnail down past two others and drop it; it moves there. Alt+Up moves the selected slide up one place.
- Duplicate and delete: select a slide and press Duplicate slide; a copy appears right after it. Press Delete slide and it goes, and Ctrl+Z brings it back.
- Themes: choose Lapis Night, Parchment or Fresco under "Theme (whole deck)"; every slide changes at once.
- Undo and redo: change the theme, press Ctrl+Z and the old theme comes back, Ctrl+Shift+Z brings the new one back.
- Present: press Present; the deck fills the screen from slide 1 with a "1 / 6"-style counter; ArrowRight, Space and a click go on, ArrowLeft goes back, N shows the notes over the slide and Escape leaves.
- Presenter view: press Presenter view; a second window shows the current and next slide, the notes and a running timer, and its Next button or arrow keys move the show in the main window too.
- Export HTML: choose Export ▸ HTML file… and press Save; the .html file appears in Documents with every slide and its pictures inside it. Downloaded from Cabinet (right-click ▸ Download) and opened, it steps through the slides with the arrow keys.

## Desktop
- File dialogs: in Proscenio choose Export ▸ HTML file…, click New folder, type Talks and press Enter, type talk and press Enter; talk.html is saved in /Documents/Talks.
```

Left out: nothing. All 31 lines are in the block unchanged. The Desktop line is the corrected form of the w6 "File dialogs" line, which failed then and is not in FEATURES.md yet. "Replace check" and "Open several files" (w6) are still untested and are not in the block.
