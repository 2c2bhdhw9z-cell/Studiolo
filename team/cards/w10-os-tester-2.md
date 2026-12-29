# Card w10-os-tester-2: regression check of FEATURES.md lines 1 to 181

- Seat **os-tester-2** (tests). Port **18115**. Worktree `/projects/sandbox/wt/os-tester-2`, branch `os-tester-2/w10` (current `main`).
- **Deadline 09:30 UTC. This is the last card before the hard stop (09:51:59 UTC).** Run `date -u`; never guess the time. At 09:25 stop, commit, report. Anything not committed by 09:30 is lost.
- Read `team/TEAM.md` and `FEATURES.md`.

## Why
Every line in FEATURES.md was approved by a tester when it was written, but many apps and fixes were merged since. A line that now fails counts against us when the judge tries it. Find any line that no longer works, so the architect can take it out before the hard stop.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900. Number the feature lines (`grep -n "^- " FEATURES.md`, counting only lines that start with `- `): you own numbers **1 to 181**.
2. Try as many of your lines as you can, exactly as written, with real clicks and keys, starting with the ones most likely to have been touched by later work (the shell, Cabinet, file opening, search, Letters, Lectern, Folio, Cantoria). Use `agent-browser press <key>` for keys; `fill` does not fill date inputs (click, then press digits). Also try the new Cabinet lines proposed at the end of `team/cards/w9-os-frontend-3.md` (Kinds and Open in Console) and give a paste-ready block for any that PASS under `## Cabinet`.
3. Write `team/tests/w10-os-tester-2.md`: for every line you tried, PASS or FAIL (with what happened) or REWORD (with the exact corrected line). List at the top, in one fenced block, **only the lines that FAIL or need REWORD**, each with its exact current text, so the architect can remove or replace them. Commit as you go (every 15 minutes), so nothing is lost.

Do not fix app code. Reply with how many lines you tried, and the FAIL and REWORD counts.

## Report
(to be filled in by os-tester-2)

**Done.** Results: `team/tests/w10-os-tester-2.md` (branch `os-tester-2/w10`). `main` at 99d0158, fresh `DATA_DIR`, `PORT=18115 ./start.sh`, Chrome 1440×900, real clicks and keys. Screenshots in `/projects/sandbox/ops/shots/os-tester-2-w10/`.

- **Tried 93 of lines 1 to 181**, starting with the shell and command bar, Cabinet, file opening, search, Letters and Folio, then spot checks in Docket, Commonplace, Salon, Settings and Almanac. **1 FAIL, 2 REWORD, 90 PASS.** Every FAIL and REWORD is in one fenced block at the top of the results file, with its exact current text and a tested replacement.
- **FAIL, line 68 (Cabinet Preview):** double-clicking Lute.svg in Pictures now opens it in a separate Loggia window, not inside Cabinet, and Escape leaves Loggia open. Replacement given.
- **REWORD, line 134 (App Cabinet):** the shelves are now Work, Create, Connect, Play and System.
- **REWORD, line 159 (File dialogs):** Proscenio now opens on a start page with no Export button; the line must first open "The art of the studiolo". The rest works as written.
- **Proposed Cabinet lines:** File kinds PASS as proposed. Open in Console PASS, but narrowed to what I clicked myself (folder right-click, Pictures). Paste-ready block at the end of the results file.
- **Seen, not a line:** in Letters, Tab after the To chip does not move to Subject, and the first typed letter is lost into a To chip. Clicking Subject works.
- No page errors in any run (`agent-browser errors` was empty every time).
- No outside code or assets used. No app code changed.
