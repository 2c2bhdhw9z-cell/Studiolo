# Card w8-os-tester-1: approve the Horologe, Reckoner and Tavola lines

- Seat **os-tester-1** (tests). Port **18114**. Worktree `/projects/sandbox/wt/os-tester-1`, branch `os-tester-1/w8` (current `main`).
- **Deadline 08:12 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:07 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md` (how judging works), `team/tests/w7-os-tester-2.md` (use the same format), then the **proposed feature lines** in the Report sections of `team/cards/w6-os-frontend-5.md` (Horologe and Reckoner) and `team/cards/w7-os-frontend-3.md` (Tavola).

## Why this matters
After the hard stop a judge tries every line of FEATURES.md by hand, exactly as written; a line that fails counts against us. Nothing goes in unless you reproduced it exactly as written in a real browser. Strict and fair: works-but-misworded gets a corrected line; does-not-work fails.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Tips from the builders: `agent-browser keyboard type` sends no keydown events here, so use `agent-browser press <key>` for shortcuts; `fill` does not fill `<input type=date>`: click the field, then press the digits one by one. Audio cannot be heard here: check `currentTime` advancing. For Reckoner, press calculator keys one at a time with `agent-browser press`.
3. Judge-style checks, recorded: a second account sees nothing of the first account's data in these apps; the same account in a second session sees the same data; typing slowly never loses text or moves the cursor; Escape while editing never loses typed text; later edits after the first autosave are saved too (close and reopen); times are right in the browser's local time zone.
4. Write `team/tests/w8-os-tester-1.md` (tables, then a final paste-ready block in ONE fenced code block for FEATURES.md under `## Horologe`, `## Reckoner` and `## Tavola`). If time runs short, finish whole apps rather than parts of each, and say which app is not done.

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-1, 07:59 UTC)

**Status: done.** All 38 proposed lines tested in a real browser on `main` at 2073f16: **28 PASS, 10 REWORD, 0 FAIL** (Horologe 9 / 4 / 0, Reckoner 8 / 2 / 0, Tavola 11 / 4 / 0). Judge-style checks: 6 PASS, 0 FAIL (second account, second session, slow typing, Escape, later edits, local time).

- Results, tables and the paste-ready block (one fenced block, `## Horologe`, `## Reckoner`, `## Tavola`, 38 lines): `team/tests/w8-os-tester-1.md`.
- Scripts and logs: `/projects/sandbox/ops/os-tester-1/w8/` (`lib.sh`, `h1.sh`–`h4.sh`, `r1.sh`, `r2.sh`, `t1.sh`, `t2.sh`, `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-1/w8/`. Fresh `DATA_DIR` per app, 1440x900, ports 18114 / 18214 / 18314.

### Corrected lines (REWORD), in short
- Horologe: alarm notification click not reproduced (dropped); second ring after Snooze not waited for (dropped); Timer keeps only the "3 min" preset; Timer errors keep only 0 and 0 (my Minus key typed nothing).
- Reckoner: Memory keys without the "M" mark and MC (not confirmed); Converter without the swap (not confirmed).
- Tavola: Shift features (square, Shift-click, keep proportions) cannot be tested here: pointer events carry `shiftKey=false` while Shift is held; Space-drag, wheel and Ctrl+wheel do not reach the board in this harness; the picture "appears on the board" (middle not checked).

### Bugs and requests
- No line failed. Worst finding: the Tavola Shift, Space-drag and wheel features are unverified because of the harness; please try them by hand before listing them.
- Cabinet lists Ideas.tavola with Kind "Text" (no Tavola kind or icon; the builder already asked the icon seat for one).

### Credits
None.
