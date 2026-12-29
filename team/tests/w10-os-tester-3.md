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
| 346 | Open a PGN from Cabinet | PASS | Double-click "Opera game (Morphy, 1858).pgn": "Scacchi — Opera game (Morphy, 1858).pgn", replay of 1. e4 e5 2. Nf3 d6 ...; two Right presses marked e5 (B03). |
| 230-244 | Lectern e2e (`tests/e2e/lectern.sh`) | PASS | Pages, Contents, highlight + note, bookmark, find, reopen on the same page, export to /Notes, second account sees nothing. |
| 283-292 | Cantoria e2e (`tests/e2e/cantoria.sh`) | PASS | Library of four, play/seek, Space/Left/Right/Shift+Right/Shift+Left, shuffle, repeat cycle, queue, drag, playlist survives a reload. |
