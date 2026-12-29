# w10-os-tester-3: regression check of FEATURES.md lines 182 to 362

- Tester: os-tester-3, 08:49 to 09:25 UTC, 2026-12-29. Build: `main` at 99d0158 (branch `os-tester-3/w10`), `node server/index.js` on port 18116 with a fresh `DATA_DIR` per run, agent-browser at 1440x900.
- Numbering: the n-th line of FEATURES.md that starts with `- ` (`grep -n "^- " FEATURES.md`).
- Method: real mouse clicks and double-clicks, keys with `press` and `keyboard type`; `eval` only read state. Scripts: `/projects/sandbox/ops/os-tester-3/w10/*.sh`. Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w10/`.
- Verdicts: **PASS** = works as written. **FAIL** = could not be done as written. **REWORD** = works, but the line is not exactly right.

## Lines that FAIL or need REWORD

```
- New board: in Tavola choose Board > New board…, type "Ideas" and press Enter; the title reads "Tavola — Ideas.tavola" and Cabinet shows Ideas.tavola in Documents.
  REWORD (no Board menu on Tavola's start screen) to:
- New board: in Tavola click New board (or Board > New board… when a board is open), type "Ideas" and press Enter; the title reads "Tavola — Ideas.tavola" and Cabinet shows Ideas.tavola in Documents.
```

## Results

**Totals: 70 lines tried, 69 PASS, 1 REWORD (269), 0 FAIL.** Lines with "(… part)" were tried only in that part. Not tried: Easel 201-212 and 214, Loggia 215, 218-220, 222-227, Lectern 234-236, 238, 242, 244, Horologe 247, 249-253, 255, 256, Reckoner 265, 266, Tavola 270-282, Cantoria 284, 285, 291, 292, Monochord 296-306, Diario 311-315, 317, 319, Rubrica 321-325, 331, 332, Scacchi 333-345, 347, Proscenio 350-362, Console 194, 195, Almanac 184. Scacchi and Proscenio were all tried and passed in w9 (08:06-08:50) and their code has not changed since; only Cabinet, the SDK, Almanac, Cantoria and Lectern changed in wave 9 inside this range.
- No page errors in any session (`agent-browser errors` printed nothing).
- Method note: `agent-browser keyboard type` inserts text without key events, so Reckoner ignores it; its lines were run with one `press` per character, which works.

| # | Line | Verdict | What happened |
|---|---|---|---|
| 185 | Console opens ready to type | PASS | Welcome window > Console: `demo@studiolo:~$` with the focus in the input; `help` listed every command (A01). |
| 186 | List and move around | PASS | `ls -l` listed the 7 folders with "Dec 29 08:52"; `cd Documents`, `pwd` printed `/Documents`, prompt and title showed `~/Documents`; `cd ..` went up. |
| 187 | Pipes | PASS | Printed 4. |
| 188 | Redirection | PASS | `cat note.txt` printed "hello" and "again". |
| 189 | Globs | PASS | `ls *.txt` printed "Reading list.txt"; `ls "*.txt"` said `ls: nothing matches “*.txt”.` |
| 190 | Tab completion | PASS (first half) | `cat Wel` + Tab became `cat Welcome\ to\ Studiolo.md`. |
| 192 | rm moves to the Trash | PASS | "Moved “old.txt” to the Trash."; `rm Notes` said to use `rm -r`. |
| 193 | Open things from Console | PASS | `open Documents/"Welcome to Studiolo.md"` opened "Commonplace — Welcome to Studiolo", `open Pictures` opened "Cabinet — Pictures", `folio` opened Folio (A03). |
| 197 | calc and cal | PASS (calc half) | `calc (2 + 3) * 4 ^ 2` printed 80, `calc 1/0` printed "calc: division by zero has no answer." |
| 229 | Pictures open in Loggia | PASS | Cabinet > Pictures, double-click Lute.svg: "Loggia — Lute.svg" viewer, 13 of 13 (B01). |
| 230 | Shelf | PASS | Six covers, each with title and author (Dante Alighieri, Giorgio Vasari, William Shakespeare, Benvenuto Cellini, Niccolò Machiavelli, Aesop) and "Not started" (B04). |
| 243 | Find in book | PASS | The Prince, Ctrl+F, "Savonarola": "1 of 3", Enter "2 of 3", Shift+Enter "1 of 3" (B05). |
| 293 | Open a song file | PASS | Cabinet > Music, double-click "02 Gagliarda del Duca.wav": "Cantoria — Gagliarda del Duca", playing (3.2 s after 3 s). |
| 182 | Search (Almanac) | PASS | "oratorio" listed "1 event matches “oratorio”: Wed, Jan 6 20:30 Lute concert, Oratorio di San Filippo"; clicking it opened Wednesday, January 6, 2027 (C01). |
| 200 | Paint (Easel) | PASS (brush half) | B and a mouse drag painted a smooth blue stroke (E01). |
| 213 | Save and reopen (Easel) | PASS | Ctrl+S, "Market square", Enter: title "Easel — Market square.png", "Saved". Cabinet > Pictures, right-click Market square.png > Open with > Easel opened "Easel — Market square.png" (E02). |
| 268 | Sample board (Tavola) | PASS | "Plan for a studiolo" under Boards in Documents opened "Tavola — Plan for a studiolo.tavola" with the frames "1 · The room" and "2 · The order of work" (E03). |
| 307 | Today's page (Diario) | PASS | Opened on Tuesday, December 29, 2026, prompt of the day above, privacy sentence at the bottom. |
| 308 | Autosave (Diario) | PASS | Typed text: "Unsaved changes", then "Saved" within 2 s; text back after a reload. |
| 309 | Mood (Diario) | PASS (no clear) | Good became checked and was still checked after a reload. |
| 318 | Commonplace search (Diario) | PASS | Ctrl+K "lemon": "Tuesday, December 29, 2026 … quiet morning in the studiolo with the lemon tree" under DIARIO (D02). |
| 320 | Contacts (Rubrica) | PASS | Isabella d'Este, Leonardo da Vinci, then Aldo Manuzio … Sofonisba Anguissola (8). |
| 326 | Search (Rubrica) | PASS ("leo") | "leo" left only Leonardo da Vinci. |
| 328 | Upcoming birthdays | PASS | "The next 60 days": Caterina Sforza Tomorrow, Isabella d'Este In 5 days, then Jan 17, Jan 31, Feb 15 (D03). |
| 329 | People on this Studiolo | PASS (letter half) | Bianca Visconti, Demo (you), Lorenzo Ghiberti listed; "Write a letter" next to Lorenzo opened Letters with NEW LETTER To "Lorenzo Ghiberti @lorenzo" (D05). |
| 349 | New deck (Proscenio) | PASS | New deck, "Talk", Enter: "Proscenio — Talk.deck". |
| 216 | Group and sort (Loggia) | PASS (Dates half) | "Dates" grouped the library under "December 2026". |
| 217 | Filter (Loggia) | PASS | "lute" left "Pictures · 1 picture" with only the lute (F04); Escape emptied the field and all 14 thumbnails came back. |
| 245 | Astronomical clock (Horologe) | PASS | Face with I to XXIV ring, "Rome · Sun is up", readout 09:02:44 while the cornice showed 09:02 (G03). |
| 248 | World clocks (Horologe) | PASS ("syd" part) | "syd" + Enter added "Sydney Australia Today 11 h ahead 20:02". |
| 254 | Timer (Horologe) | PASS ("3 min" part) | "3 min": "02:58 Running · ends at 09:05:51", Pause and Reset shown (G04). |
| 258 | Keyboard calculation (Reckoner) | PASS | Opened by real clicks on the App Cabinet and the tile; keys (one press per character) gave (2+3)×4 = 20 and 0.1+0.2 = 0.3. |
| 259 | Precedence, powers and percent | PASS | 2+3×4 = 14, 2^3^2 = 512, 200+10% = 220 on the tape. |
| 264 | Tape (Reckoner) | PASS (reload part) | All five calculations were still on the Tape after a reload. |
| 269 | New board (Tavola) | REWORD | Tavola opened from the App Cabinet shows "No board open" with a **New board** button; there is no Board menu until a board is open. The New board button, "Ideas", Enter gave "Tavola — Ideas.tavola" and Ideas.tavola in /Documents. |
| 348 | Sample deck (Proscenio) | PASS | "The art of the studiolo" opened with the sorter, slide 3 with the Gubbio studiolo picture, notes on slide 1 (F03). |
| 183 | Export and import .ics (Almanac) | PASS (import half) | "Import .ics…", Documents, double-click Concerts.ics: a "Concerts" calendar appeared with Madrigals at the Oratorio (Jan 8), Organ recital (Jan 15) and Early music festival (Jan 22, 2027). Export not tried. |
| 191 | History kept on the server | PASS | After a reload, a click into Console and Up gave "theme lamplight"; Ctrl+R "mkd" found "mkdir -p Projects/2027"; `history` listed 14 numbered commands. Other account not tried. |
| 196 | mkdir, cp and mv | PASS | `tree Projects` drew 2027/Old with Reading, Recipes, Ideas.md and Welcome to Commonplace.md: "4 folders, 4 files" (J01). |
| 198 | System facts | PASS | `who` "Demo (you)", `uptime` "Studiolo up 0 minutes, 1 person online…", `df` "13 MB used, 1011 MB free, 1.0 GB", `whoami` "demo". |
| 199 | Theme, notifications and keys | PASS | `notify "Tea is ready"` made the bell "Notifications, 1 unread"; `theme day` and `theme lamplight` switched the theme; Ctrl+C left "^C"; Ctrl+L cleared the screen. |
| 231 | Add to library (Lectern) | PASS | Add to library, Notes, Welcome to Commonplace.md, Open: "A book of things worth keeping" joined the shelf (L02). |
| 294 | Sample song (Monochord) | PASS | "La Monocorda.mono" under Songs in Documents opened "Monochord — La Monocorda.mono"; Play started it (pattern chip "is-playing", J02). |
| 188 | Redirection, Cabinet part | PASS | note.txt was listed in Cabinet's Home after `echo hello > note.txt` in `~`. |
| 228 | Show in Cabinet and Easel (Loggia) | PASS | Viewer > More > Show in Cabinet opened "Cabinet — Pictures" with the Antonello picture selected (N01); More > Open in Easel opened "Easel — Antonello da Messina - St Jerome in his Study.jpg", 1262 × 1600 px (N02). |
| 287 | Player keys, Previous button (Cantoria) | PASS | 5.3 s into Gagliarda del Duca, one Previous restarted it (0.9 s); two quick presses went to Bassa danza La Gubbiese. |
| 316 | Export (Diario) | PASS | Export > "Whole journal as Markdown…" > Save: toast "Exported 1 entry to /Documents/Diario 2026-12-29.md." and its Open opened "Commonplace — Diario 2026-12-29" (N03). With no entry yet it says "There are no entries in your journal to export yet." |
| 327 | Groups (Rubrica) | PASS | Painters listed Leonardo da Vinci, Sandro Botticelli, Sofonisba Anguissola. |
| 330 | vCard export (Rubrica) | PASS (one contact) | Leonardo > More > Export as vCard… > Save: "Exported 1 contact to /Documents/Leonardo da Vinci.vcf." and the file is in /Documents (M03). |
| 257 | Stopwatch with laps (Horologe) | PASS | Space, L three times, Space: 3 laps with split and total, "Fastest" and "Slowest" marked; after a reload (Horologe reopens on Clock) the Stopwatch tab showed the same 00:02.73 and laps (Q01). |
| 260 | Plain-word errors (Reckoner) | PASS | 1/0 Enter: "Can't divide by zero."; Backspace edited the kept "1/0" (two Backspaces, 2, Enter gave 12 = 12). |
| 295 | New song (Monochord) | PASS | On Monochord's start screen the button reads "New song"; "My tune", Enter: "Monochord — My tune.mono". |
| 310 | Tags (Diario) | PASS | "work" in "Add a tag", Enter: a "work" chip, still there after a reload (P02). |
| 221 | Viewer (Loggia) | PASS (no side buttons) | A click on the first thumbnail opened the viewer; Right went to "Loggia — Antonello da Messina - St Jerome in his Study.jpg"; after a reload the same picture was open; Escape went back to "Loggia — Library". |
| 246 | Sun for a city (Horologe) | PASS (choice part) | "Tokyo, Japan" chosen under "Sun for" showed Tokyo, and Tokyo was still chosen after a reload. Sunrise and sunset values not read. |
| 261 | Scientific functions (Reckoner) | PASS (sin part) | Scientific, sin, 30, Enter: "sin(30) = 0.5". Inv and Deg not tried. |
| 262 | Factorial, roots and logarithms (Reckoner) | PASS (n! part) | Scientific, 5, n!, =: "5! = 120". |
| 263 | Memory keys (Reckoner) | PASS (no MC, no reload) | M+ after 120 showed "M"; C then MR brought back 120. |
| 267 | Programmer mode (Reckoner) | PASS (FF&0F part) | FF&0F Enter: HEX F, DEC 15, OCT 17, BIN 1111; tape "0xFF AND 0xF (32-bit) = 15 (0xF)". |
| 346 | Open a PGN from Cabinet | PASS | Double-click "Opera game (Morphy, 1858).pgn": "Scacchi — Opera game (Morphy, 1858).pgn", replay of 1. e4 e5 2. Nf3 d6 ...; two Right presses marked e5 (B03). |
| 232, 233, 237, 239, 240, 241 | Lectern e2e (`tests/e2e/lectern.sh`) | PASS | Pages, Contents, highlight + note, bookmark, find, reopen on the same page, export to /Notes, second account sees nothing. |
| 283, 286, 288, 289, 290 | Cantoria e2e (`tests/e2e/cantoria.sh`) | PASS | Library of four, play/seek, Space/Left/Right/Shift+Right/Shift+Left, shuffle, repeat cycle, queue, drag, playlist survives a reload. |
