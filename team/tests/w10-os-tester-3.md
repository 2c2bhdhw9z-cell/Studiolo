# w10-os-tester-3: regression check of FEATURES.md lines 182 to 362

- Tester: os-tester-3, 08:49 to 09:25 UTC, 2026-12-29. Build: `main` at 99d0158 (branch `os-tester-3/w10`), `node server/index.js` on port 18116 with a fresh `DATA_DIR` per run, agent-browser at 1440x900.
- Numbering: the n-th line of FEATURES.md that starts with `- ` (`grep -n "^- " FEATURES.md`).
- Method: real mouse clicks and double-clicks, keys with `press` and `keyboard type`; `eval` only read state. Scripts: `/projects/sandbox/ops/os-tester-3/w10/*.sh`. Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w10/`.
- Verdicts: **PASS** = works as written. **FAIL** = could not be done as written. **REWORD** = works, but the line is not exactly right.

## Lines that FAIL or need REWORD

```
(none so far)
```

## Results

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
| 346 | Open a PGN from Cabinet | PASS | Double-click "Opera game (Morphy, 1858).pgn": "Scacchi — Opera game (Morphy, 1858).pgn", replay of 1. e4 e5 2. Nf3 d6 ...; two Right presses marked e5 (B03). |
| 230-244 | Lectern e2e (`tests/e2e/lectern.sh`) | PASS | Pages, Contents, highlight + note, bookmark, find, reopen on the same page, export to /Notes, second account sees nothing. |
| 283-292 | Cantoria e2e (`tests/e2e/cantoria.sh`) | PASS | Library of four, play/seek, Space/Left/Right/Shift+Right/Shift+Left, shuffle, repeat cycle, queue, drag, playlist survives a reload. |
