# Card w6-os-tester-3: approve the Desktop and Settings lines

- Seat **os-tester-3** (tests). Port **18116**. Worktree `/projects/sandbox/wt/os-tester-3`, branch `os-tester-3/w6` (current `main`).
- **Deadline 06:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 06:40 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md` (how judging works), `team/tests/w5-os-tester-2.md` (use the same format), then the **proposed feature lines** in the Report sections of `team/cards/w1-os-frontend-1.md` and `w3-os-frontend-1.md` (Desktop; the later card wins where they differ), `w3-os-frontend-2.md` (Settings), and `w1-os-frontend-2.md` / `w1-os-designer-1.md` if they propose anything a person can see.

## Why this matters
After the hard stop a judge tries every line of FEATURES.md by hand, exactly as written; a line that fails counts against us. Nothing goes in unless you reproduced it exactly as written. Strict and fair: works-but-misworded gets a corrected line; does-not-work fails.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look.
3. Judge-style checks, recorded: lock the screen and reload (still locked, desktop not in the page); wrong password stays locked; sign out shows the sign-in page at once; a second account in the same browser sees nothing of the first in the command bar's recents or anywhere else; the same account in a second session gets the same rooms and windows; open a file from the command bar and press Enter: it opens in the right app; the accent and wall chosen in Settings show on the desktop at once and in another session.
4. Write `team/tests/w6-os-tester-3.md` (tables, then a final paste-ready block for FEATURES.md under `## Desktop` and `## Settings`).

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-3, 06:22 UTC)

Results: `team/tests/w6-os-tester-3.md`, with tables, the judge checks, bugs and a paste-ready block for `## Desktop` and `## Settings`. All tests ran on `main` at 466b46d with a fresh `DATA_DIR` at 1440x900, using real clicks, drags and keys. Screenshots are in `/projects/sandbox/ops/shots/os-tester-3/w6/` and the scripts in `/projects/sandbox/ops/os-tester-3/` (s1-s9). `agent-browser errors` was empty in every session.

- **Lines: 52 PASS, 8 REWORD, 1 FAIL, 2 UNTESTED.** Desktop: 31 PASS and 6 REWORD (Windows, App Cabinet, Theme from the command bar, Add a task from the bar, Add a task to a list, Desk from the keyboard); the first card's "Shelf pins" is superseded. Settings: 13 PASS and 1 REWORD (Reduce motion). The designer's 4 Look lines PASS; 3 of them repeat Theme, Accent and Wall. UI kit gallery: 4 PASS, 1 REWORD (Component gallery), 1 FAIL (File dialogs: after New folder the focus is on the New folder button, so typing the name and pressing Enter opens another prompt), 2 untested (Replace check depends on it; my tool has no Shift+click).
- **Judge checks: 6 PASS, 1 FAIL.** Lock + reload stays locked with no desktop in the DOM, a wrong password stays locked, and sign-out is instant. A second account in the same browser sees nothing of the first, and a second session gets the same rooms and windows. Accent and wall show at once in both sessions. FAIL: opening a picture or a text file from Ctrl+K or the wall.

### Bugs and requests (worst first)
1. **No app opens .txt or .svg.** The only icon on every fresh wall, /Desk/Ideas.txt, answers "No app opens this file / Nothing in this studiolo opens .txt files yet."; /Pictures/Intarsia.svg the same. Request to app seats: add `.txt` to Commonplace or Folio `fileTypes`, and `.svg` to Easel or a viewer.
2. **Tasks added from Ctrl+K do not show in an open Docket window** (they do once Docket is opened fresh). Request to Docket / shell: do not treat the shell's write as Docket's own echo.
3. **Ctrl+K "theme day" adds a task "theme day"** instead of switching the theme; only "theme: day" finds the command. Request to shell: ignore punctuation when matching commands.
4. Reduce motion changes nothing on windows (no window animation exists); only the overlay fade goes.
5. Ctrl+K "Documents" + Enter opens the Folio app before the Documents folder.
6. UI kit save dialog: after New folder, focus goes to the New folder button instead of the name field. Request to the kit seat: focus the name field.
