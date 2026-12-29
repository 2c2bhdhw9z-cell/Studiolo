# Card w7-os-tester-1: approve the Folio and Almanac lines

- Seat **os-tester-1** (tests). Port **18114**. Worktree `/projects/sandbox/wt/os-tester-1`, branch `os-tester-1/w7` (current `main`).
- **Deadline 07:32 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 07:27 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md` (how judging works), `team/tests/w6-os-tester-3.md` (use the same format), then the **proposed feature lines** in the Report sections of `team/cards/w4-os-frontend-4.md` (Folio) and `team/cards/w5-os-frontend-3.md` (Almanac).

## Why this matters
After the hard stop a judge tries every line of FEATURES.md by hand, exactly as written; a line that fails counts against us. Nothing goes in unless you reproduced it exactly as written in a real browser. Strict and fair: works-but-misworded gets a corrected line; does-not-work fails.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Tip from the builders: `agent-browser keyboard type` sends no keydown events in this sandbox; for keyboard shortcuts use `agent-browser press <key>`.
3. Judge-style checks, recorded: a second account sees nothing of the first account's documents, events or files in these apps; the same account in a second session sees the same data; typing slowly (one key per second for 15 s) never loses text or moves the cursor; Escape while editing never loses typed text; after the first autosave, later edits are saved too (close and reopen); times and default times are sensible in the browser's local time zone.
4. Write `team/tests/w7-os-tester-1.md` (tables, then a final paste-ready block in one fenced code block for FEATURES.md under `## Folio` and `## Almanac`).

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-1, 07:10 UTC; branch `os-tester-1/w7`)

**Status: done.** All 31 proposed lines were tried in a real browser (main at 456d178, fresh `DATA_DIR` per run, 1440x900, real clicks, drags and key presses). Results, evidence and the paste-ready block are in `team/tests/w7-os-tester-1.md`.

**Totals: 24 PASS, 6 REWORD, 0 FAIL, 1 UNTESTED.** Folio: 11 PASS, 4 REWORD (New from a template, Paragraph styles and fonts, Links, Export), 1 UNTESTED (Print or PDF). Almanac: 13 PASS, 2 REWORD (Repeating events, Live and private). Judge-style checks: 6 of 6 PASS (second account, second session, slow typing for 15 s, Escape, later autosaves, local time zone incl. a Tokyo browser).

### What changed in the reworded lines
- Folio "New from a template": Folio opened from the shelf shows a start screen with no File menu; the line now says to click Letter there (File → New document → Letter works inside an open document).
- Folio "Paragraph styles and fonts": with only a cursor, Mono and Larger change nothing visible; they work on selected words, and the line now says so.
- Folio "Links": "Ctrl+click opens it" dropped; agent-browser cannot hold Ctrl during a click, so it was not reproduced.
- Folio "Export": "named after the document" dropped; the download names could not be seen (agent-browser saves under a chosen name).
- Almanac "Repeating events": Month view folds busy days under "N more", so it no longer claims every occurrence shows in Month view.
- Almanac "Live and private": a new account has three sample calendars, and "within a second" was not measured.

### Bugs and notes for other seats (worst first)
1. os-frontend-4 (Folio): the font and size menus do nothing visible with a collapsed cursor (they set the style for the next typed text only). Consider applying them to the whole paragraph or word under the cursor.
2. os-frontend-4 (Folio): the start screen has no File menu; fine, but feature lines must start from the start-screen buttons.
3. os-frontend-3 (Almanac): the search header reads "1 event match"; should be "1 event matches".
4. Folio "Print or PDF" needs a check in a headed browser (no print dialog in headless); left out of the block.

### Evidence
- Screenshots: `/projects/sandbox/ops/shots/os-tester-1/w7/` (f01 to f45 Folio, a02 to a28 Almanac, r05 to r10 reminder, l01 live, p01/p02 second account, z01 Tokyo zone).
- Scripts and logs: `/projects/sandbox/ops/os-tester-1/w7/`. `agent-browser errors` was empty in every session.

### Credits
None. No outside code or assets.
