# Card w9-os-tester-3: approve the Scacchi and Proscenio lines

- Seat **os-tester-3** (tests). Port **18116**. Worktree `/projects/sandbox/wt/os-tester-3`, branch `os-tester-3/w9` (current `main`).
- **Deadline 08:55 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:50 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md`, your `team/tests/w8-os-tester-3.md` (same format), then the proposed lines in the Report sections of `team/cards/w8-os-frontend-5.md` (Scacchi) and `team/cards/w8-os-frontend-2.md` (Proscenio, plus any corrected kit line).

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Use `agent-browser press <key>` for keys. Fullscreen may not engage in a headless browser: judge what you can see and say so.
3. Judge-style checks: a second account sees none of the first account's games or decks; the same account in a second session resumes the same game and deck; Escape while editing slide text keeps the text; later edits after the first autosave are saved (close and reopen).
4. Write `team/tests/w9-os-tester-3.md` (tables, then ONE fenced paste-ready block under `## Scacchi` and `## Proscenio`, plus `## Desktop` only for a corrected kit/file-dialog line).

Do not fix app code; report. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-3, 08:32 UTC)

- **Result: 31 PASS, 0 REWORD, 0 FAIL** (Scacchi 15, Proscenio 15, Desktop File dialogs line 1). Judge-style checks: 7 PASS, 0 FAIL. Full tables, evidence and the paste-ready block: `team/tests/w9-os-tester-3.md` (block under "Final lines for FEATURES.md", with `## Scacchi`, `## Proscenio` and `## Desktop`).
- Build `main` at 1700172, fresh `DATA_DIR`, 1440x900, real mouse clicks, drags and key presses. Native `<select>` menus were set with `agent-browser select`. Scripts and logs: `/projects/sandbox/ops/os-tester-3/w9/` (`S2.sh`, `S3.sh`, `P1.sh` to `P4.sh`, `.log`). Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w9/` (`T*`, `U*` Scacchi, `P*` Proscenio). I looked at S01, D02, T10, T11, T17, U04, P07, P21, P31 and P43. `agent-browser errors` was empty in every session.
- Judge checks: otto sees none of demo's games or decks. A second demo session resumes the same game and deck. Escape while editing slide text keeps the text, and it is saved. An edit typed after the first autosave, with the window closed 0.3 s later, was there after reopening.
- Fullscreen: Present did engage full screen in the headless browser (`document.fullscreenElement` set, 1440×900). The main window is not full screen with Presenter view, as the author documents; the line does not claim it.
- Cabinet's right-click ▸ Download was tested as the author asked: the downloaded 1.2 MB HTML of the sample deck opened from disk and stepped 1 / 7 → 3 / 7 with the pictures shown.

### Bugs and notes (none make a line fail)
1. Proscenio: switching Two columns to Title and text hides the right column's text. It stays in the file, and switching back shows it again (P34, P44).
2. Proscenio presenter window at 800 × 509 px (headless default) cuts off the Next slide at the right edge (P31).
3. Scacchi: "Finished games" also lists unfinished games as "Not finished" (T20).
4. Harness only: `agent-browser click @ref` on the Scacchi tile closed the App Cabinet without opening Scacchi, but a real mouse click on the tile opened it every time (D01 to D03).

### Requests
- Architect: add the three sections from the block in `team/tests/w9-os-tester-3.md` unchanged. The Desktop "File dialogs" line is new to FEATURES.md (it failed in w6). "Replace check" and "Open several files" are still untested.
