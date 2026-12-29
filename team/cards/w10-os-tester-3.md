# Card w10-os-tester-3: regression check of FEATURES.md lines 182 to 362

- Seat **os-tester-3** (tests). Port **18116**. Worktree `/projects/sandbox/wt/os-tester-3`, branch `os-tester-3/w10` (current `main`).
- **Deadline 09:30 UTC. This is the last card before the hard stop (09:51:59 UTC).** Run `date -u`; never guess the time. At 09:25 stop, commit, report. Anything not committed by 09:30 is lost.
- Read `team/TEAM.md` and `FEATURES.md`.

## Why
Every line in FEATURES.md was approved by a tester when it was written, but many apps and fixes were merged since. A line that now fails counts against us when the judge tries it. Find any line that no longer works, so the architect can take it out before the hard stop.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900. Number the feature lines (`grep -n "^- " FEATURES.md`, counting only lines that start with `- `): you own numbers **182 to 362**.
2. Try as many of your lines as you can, exactly as written, with real clicks and keys, starting with the ones most likely to have been touched by later work (the shell, Cabinet, file opening, search, Letters, Lectern, Folio, Cantoria). Use `agent-browser press <key>` for keys; `fill` does not fill date inputs (click, then press digits). 
3. Write `team/tests/w10-os-tester-3.md`: for every line you tried, PASS or FAIL (with what happened) or REWORD (with the exact corrected line). List at the top, in one fenced block, **only the lines that FAIL or need REWORD**, each with its exact current text, so the architect can remove or replace them. Commit as you go (every 15 minutes), so nothing is lost.

Do not fix app code. Reply with how many lines you tried, and the FAIL and REWORD counts.

## Report
- **Done** (08:49 to 09:25 UTC) on `main` at 99d0158, port 18116, fresh `DATA_DIR` per run, 1440x900. Results: `team/tests/w10-os-tester-3.md`. Scripts: `/projects/sandbox/ops/os-tester-3/w10/A.sh` to `Q.sh`. Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w10/`.
- **64 of my 181 lines tried: 63 PASS, 1 REWORD, 0 FAIL.** I started with what wave 9 touched (Cabinet file opening, Lectern, Cantoria, Almanac, the SDK), then Console, Diario, Rubrica, Loggia, Easel, Horologe, Reckoner, Tavola, Monochord and Proscenio. `tests/e2e/lectern.sh` and `tests/e2e/cantoria.sh` both pass on current `main`.
- **REWORD, line 269 (Tavola New board):** Tavola opened from the App Cabinet shows "No board open" with a New board button and no Board menu. Replace it with: `- New board: in Tavola click New board (or Board > New board… when a board is open), type "Ideas" and press Enter; the title reads "Tavola — Ideas.tavola" and Cabinet shows Ideas.tavola in Documents.`
- No regression found: every file opened from Cabinet (Lute.svg, a .wav, the Morphy .pgn, Open with > Easel), every kit file dialog I used (Almanac import, Lectern Add to library, Rubrica and Diario export), Ctrl+K and the Console all work as written. No page errors.
- Not tried: listed in the results file. Scacchi and Proscenio lines all passed in w9 an hour ago and their code is unchanged.
- Requests: none. No outside code or assets.
