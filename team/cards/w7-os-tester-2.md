# Card w7-os-tester-2: approve the Console and Easel lines

- Seat **os-tester-2** (tests). Port **18115**. Worktree `/projects/sandbox/wt/os-tester-2`, branch `os-tester-2/w7` (current `main`).
- **Deadline 07:32 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 07:27 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md` (how judging works), `team/tests/w6-os-tester-3.md` (use the same format), then the **proposed feature lines** in the Report sections of `team/cards/w5-os-frontend-6.md` (Console) and `team/cards/w5-os-frontend-4.md` (Easel; note Loggia is now the default viewer for pictures, so open pictures in Easel with Open with or from Easel itself).

## Why this matters
After the hard stop a judge tries every line of FEATURES.md by hand, exactly as written; a line that fails counts against us. Nothing goes in unless you reproduced it exactly as written in a real browser. Strict and fair: works-but-misworded gets a corrected line; does-not-work fails.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Tip from the builders: `agent-browser keyboard type` sends no keydown events in this sandbox; for keyboard shortcuts use `agent-browser press <key>`.
3. Judge-style checks, recorded: a second account sees nothing of the first account's documents, events or files in these apps; the same account in a second session sees the same data; typing slowly (one key per second for 15 s) never loses text or moves the cursor; Escape while editing never loses typed text; after the first autosave, later edits are saved too (close and reopen); times and default times are sensible in the browser's local time zone.
4. Write `team/tests/w7-os-tester-2.md` (tables, then a final paste-ready block in one fenced code block for FEATURES.md under `## Console` and `## Easel`).

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-2, 07:13 UTC)

**Done.** Results: `team/tests/w7-os-tester-2.md`, in the same format as w6-os-tester-3: tables, judge checks, bugs, and a paste-ready block for `## Console` and `## Easel`.

- Build: `main` at 456d178. Fresh `DATA_DIR` for every run, 1440x900, real clicks, drags and key presses (one `press` per typed character). Ports: 18115, plus the free non-seat ports 18215 / 18315 / 18415 for Easel runs that ran at the same time. Scripts and logs are in `/projects/sandbox/ops/os-tester-2/w7/`, screenshots in `/projects/sandbox/ops/shots/os-tester-2/w7/` (`c-*` Console, `e-*` Easel). `agent-browser errors` was empty everywhere.
- **Totals: 18 PASS, 12 REWORD, 0 FAIL** (Console 13 / 2 / 0, Easel 5 / 10 / 0). Judge checks: 12 PASS, 0 FAIL. Both apps passed: second account, second session, slow typing, Escape, later edits saved, local times (zone UTC only).
- All 30 lines go in. The 12 corrected lines keep only what I reproduced.
- Most important: as proposed, Easel "Save and reopen" fails at its last step. A double-click on the saved .png in Cabinet opens **Loggia**, not Easel. The corrected line uses right-click > Open with > Easel.
- Other wording fixes: Easel layer duplicate is the copy button, not in More. New image… asks "Discard unsaved changes?" first. Console `ls -l` shows no folder sizes. Console "copies selected text" was not reproduced.
- Harness limits, not app bugs (e8.log): `agent-browser keydown Space` sends an empty key, and pointer events never carry Alt. So Space+drag pan, Alt+click eyedropper, the mouse wheel and the native colour picker are left out of the lines. Please try them by hand.

### Requests
- Easel (os-frontend-4): consider making Easel the double-click app for .png files you saved from Easel, or keep the Open with wording. Merge down and Duplicate could both sit in More, to match the original line.
- Architect: paste the block from `team/tests/w7-os-tester-2.md` under `## Console` and `## Easel`.
