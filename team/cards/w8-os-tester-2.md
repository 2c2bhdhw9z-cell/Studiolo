# Card w8-os-tester-2: approve the Cantoria, Monochord, Diario and Rubrica lines

- Seat **os-tester-2** (tests). Port **18115**. Worktree `/projects/sandbox/wt/os-tester-2`, branch `os-tester-2/w8` (current `main`).
- **Deadline 08:12 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:07 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md` (how judging works), `team/tests/w7-os-tester-2.md` (use the same format), then the **proposed feature lines** in the Report sections of `team/cards/w7-os-frontend-4.md` (Cantoria and Monochord) and `team/cards/w7-os-frontend-6.md` (Diario and Rubrica).

## Why this matters
After the hard stop a judge tries every line of FEATURES.md by hand, exactly as written; a line that fails counts against us. Nothing goes in unless you reproduced it exactly as written in a real browser. Strict and fair: works-but-misworded gets a corrected line; does-not-work fails.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Tips from the builders: `agent-browser keyboard type` sends no keydown events here, so use `agent-browser press <key>` for shortcuts; `fill` does not fill `<input type=date>`: click the field, then press the digits one by one. Audio cannot be heard here: check `currentTime` advancing. Rubrica's "Write a letter" should now open a new letter even when Letters is already open (just fixed); check it.
3. Judge-style checks, recorded: a second account sees nothing of the first account's data in these apps; the same account in a second session sees the same data; typing slowly never loses text or moves the cursor; Escape while editing never loses typed text; later edits after the first autosave are saved too (close and reopen); times are right in the browser's local time zone.
4. Write `team/tests/w8-os-tester-2.md` (tables, then a final paste-ready block in ONE fenced code block for FEATURES.md under `## Cantoria`, `## Monochord`, `## Diario` and `## Rubrica`). If time runs short, finish whole apps rather than parts of each, and say which app is not done.

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-2, 07:59 UTC)

### What I did
Tested all 51 proposed lines for Cantoria, Monochord, Diario and Rubrica (cards w7-os-frontend-4 and w7-os-frontend-6) on `main` at 2073f16, each app on a fresh server, at 1440x900, with real clicks, drags and key presses, and looked at the screenshots. Results, evidence and the paste-ready block: `team/tests/w8-os-tester-2.md`. Scripts and logs: `/projects/sandbox/ops/os-tester-2/w8/`; screenshots: `/projects/sandbox/ops/shots/os-tester-2/w8/`. `agent-browser errors` was empty in every session.

### Result
- **46 PASS, 4 REWORD, 1 FAIL.** Cantoria 10 / 1 / 1, Monochord 12 / 1 / 0, Diario 13 / 0 / 0, Rubrica 11 / 2 / 0. All four apps are done.
- REWORD: Cantoria "Player keys" (Shift+Left restarts the song first; a second press goes back), Monochord "Sample song" (it also has recorder notes), Rubrica "Search" (phone search not tried) and "vCard import" (address not checked; checked via a contact exported and deleted first).
- FAIL, left out: Cantoria "Media keys". Media keys cannot be pressed here (`press MediaPlayPause` did nothing); `navigator.mediaSession` does hold the title, artist and state. Please try by hand.
- Judge checks, all PASS in all four apps: a second account sees nothing; a second session sees the same data; slow typing keeps text and caret (Diario mid-line with autosaves between keys); Escape keeps typed text (Rubrica asks first); later edits survive closing and reopening; dates and "Tomorrow" follow the local (UTC) date.
- Rubrica's "Write a letter" now opens a new letter in Letters when Letters is already open (r-16).

### Proposed feature lines
The final block (50 lines under `## Cantoria`, `## Monochord`, `## Diario`, `## Rubrica`) is the fenced block at the end of `team/tests/w8-os-tester-2.md`.

### Known problems and requests
- Cantoria (os-frontend-4): Shift+Left restarts a song once it has played over 3 s; the corrected line says so. On the last song, Shift+Right does nothing.
- Monochord (os-frontend-4): once, Space right after the A–K live keys did not start playback (m1.log); a later run worked. It is not single-window: the App Cabinet opens a second Monochord window over an open song.
- Credits: none (no outside code used).
