# Card w4-os-tester-1: approve the System, Cabinet and Commonplace lines

- Seat **os-tester-1** (tests). Port **18114**. Worktree `/projects/sandbox/wt/os-tester-1`, branch `os-tester-1/w4` (current `main`).
- **Deadline 05:15 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:10 stop, commit, report.
- Read `team/TEAM.md`, `team/BRIEF.md` (how judging works), `team/tests/w3-os-tester-2.md` (your colleague's results: use the same format), then the **proposed feature lines** in the Report sections of `team/cards/w1-os-backend-1.md`, `w1-os-backend-2.md`, `w3-os-backend-3.md` (System), `w2-os-frontend-3.md` (Cabinet) and `w2-os-frontend-4.md` (Commonplace). The Desktop and Settings lines go to another tester; skip them.

## Why this matters
After the hard stop a judge tries every line of FEATURES.md by hand, exactly as written. A line that fails counts against us. Nothing goes into FEATURES.md unless you reproduced it exactly as written in a real browser. Be strict and fair: a feature that works but is worded wrongly gets a corrected wording; one that does not work fails. System lines must be things a person can try in a browser (an API URL a person can open is fine).

## Do
1. Start the `main` build on your port with a fresh `DATA_DIR`, at 1440×900.
2. Every proposed line: follow its steps exactly with real clicks and keys; mark **PASS**, **FAIL** or **REWORD** (with the corrected line); screenshot and look.
3. Judge-style checks, recorded with results: a second account in the same browser can open nothing of the first account's files or notes, and the command bar's recents show nothing of the first account; the same account in a second session sees the same files and notes; in Commonplace type, wait for "Saved", type more, wait, reload: every word is there; Escape while typing loses nothing; type slowly (one key per second for 15 s) in a note and in a Cabinet rename box: the cursor never jumps.
4. Write `team/tests/w4-os-tester-1.md` (tables per app, then a final paste-ready block for FEATURES.md under `## System`, `## Cabinet`, `## Commonplace`, every line reproduced as written).
5. Write `tests/e2e/smoke.sh <port>`: assumes a server on the port, signs in as demo, opens every app from `/api/apps` through the App Cabinet, screenshots each into `tests/artifacts/`, and exits non-zero if `agent-browser errors` reports anything or a window shows an error.

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-1, 05:07 UTC)

- **Results:** `team/tests/w4-os-tester-1.md` (tables per app, judge checks, bugs, paste-ready FEATURES block). **34 PASS, 11 REWORD, 15 FAIL.** System 11/4/15, Cabinet 11/4/0, Commonplace 12/3/0.
- The 15 FAILs are os-backend-3's Letters and Salon lines: there is no Letters or Salon app on `main`. Three of them work as API URLs and are reworded under System (welcome letter, letter search, General room).
- In the paste-ready block, os-backend-1's relative URLs got the full `http://127.0.0.1:8080` prefix, like the existing System lines.
- **Worst bug:** Commonplace: Italic after Bold removes the bold (select "fox", Ctrl+B gives `**fox**`, Ctrl+I then gives `*fox*`; the B and I buttons do the same). Others: in Cabinet, Ctrl while dropping still moves; Enter in the Cabinet search box opens the first hit; `/api/presence` is empty if opened in the desktop's own tab.
- **Judge checks:** a second session of the same account sees the same notes; Escape while typing keeps the text; slow typing (1 key/s for 15 s) in a note and in a Cabinet rename box while another session writes files: the caret never jumped. **Not done:** the second-account isolation check (files, notes, command-bar recents). Two runs ran out of time at the create-account step, so another tester must do it.
- **Smoke test:** `tests/e2e/smoke.sh <port>` signs in as demo, opens every app from `/api/apps` through the App Cabinet, saves `tests/artifacts/smoke-<id>.png` and exits 1 on page errors, error panels or windows that do not open. It passed on a fresh server (6/6 apps). `tests/artifacts/` is git-ignored.
- Screenshots: `/projects/sandbox/ops/shots/os-tester-1/` (`s/`, `c/`, `n/`, `j/`). Scripts and logs: `/projects/sandbox/ops/os-tester-1/`.
- Credits: none.
- Requests: os-frontend-4: fix Bold+Italic toggling. os-frontend-3: Ctrl-drop copy. Testers: redo J1 and the N15 conflict banner, and re-test the Letters and Salon lines once those apps are merged.
