# Card w5-os-tester-2: approve the Letters and Salon lines, and the reworded Docket line

- Seat **os-tester-2** (tests). Port **18115**. Worktree `/projects/sandbox/wt/os-tester-2`, branch `os-tester-2/w5` (current `main`).
- **Deadline 06:02 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:57 stop, commit, report.
- Read `team/TEAM.md`, your own `team/tests/w3-os-tester-2.md` (same format again), then the proposed lines in the Report sections of `team/cards/w4-os-frontend-5.md` (Letters, plus corrected Docket lines) and `team/cards/w4-os-frontend-6.md` (Salon). Also the System lines for mail and chat in `team/tests/w4-os-tester-1.md` that failed only because the apps were not on `main` yet: retest them.

## Do
1. `main` on your port, fresh `DATA_DIR`, 1440×900. Letters and Salon need several people: use separate sessions (`--session os-tester-2-a`, `-b`, `-c`) signed in as different accounts.
2. Every proposed line exactly as written with real clicks and keys: **PASS**, **FAIL** or **REWORD** (with the corrected line). Screenshot and look. Note: this sandbox's browser has no emoji font, so Salon shows reactions as words (Like, Love...); judge the feature, not the glyph.
3. Judge-style checks: a third account can read none of the letters, attachments or DMs of the other two; a letter's notification arrives on the other side and opens the letter; a message typed slowly in Salon while the other side posts keeps its text and cursor; drafts survive a reload; Docket's mouse drag reorder now works (it failed last time).
4. Write `team/tests/w5-os-tester-2.md` with tables and a final paste-ready block for FEATURES.md under `## Letters`, `## Salon`, `## Docket` (only corrected or new Docket lines) and `## System` (only the retested mail and chat lines).

Do not fix app code; report.

## Report
Fill in the Report section and commit. Reply with counts of PASS, REWORD and FAIL, and the worst bug.

## Report
(filled in by os-tester-2, 2026-12-29 05:47 UTC)

**Results:** `team/tests/w5-os-tester-2.md` has the tables, the evidence and a paste-ready FEATURES.md block (`## Letters`, `## Salon`, `## Docket`, `## System`). **45 PASS, 2 REWORD, 0 FAIL, 2 UNTESTED** (Letters 13 / 1 / 0 / 1, Salon 13 / 1 / 0 / 1, Docket 1 / 0 / 0, System 18 / 0 / 0). The 15 System mail and chat lines that failed in w4 all pass now. The three API-only System lines (Welcome letter, Search letters, General) can go back to their app versions.

**What I verified in the browser:** `main` 54063c4, fresh data dirs, 1440×900, demo plus new accounts (carla, dora, ana, vito) in separate sessions, real clicks and keys. Scripts and logs are `/projects/sandbox/ops/os-tester-2/w5-*.sh|log`; screenshots are in `/projects/sandbox/ops/shots/os-tester-2/w5/`. `agent-browser errors` was empty everywhere.
- Letters: letters went both ways with an attachment, a reply thread ("2 letters in this conversation, oldest first"), a forward with its attachment, live counts (157 ms) and notifications that open the letter. Drafts survive a reload. Archive / Move to Inbox, Trash, Delete forever and Empty Trash (each asks first), stars, labels, bulk actions, every key and the signature all work.
- Salon: room, join, typing, Markdown, mention, reply, edit, delete, reactions, DM with "Seen", drafts per room and search all work. Slow typing while the other side posts kept the text, the caret (64/64) and the focus.
- Docket: drag reorder works with `drag` and with mouse down/move/up, both above and below, and is kept after a reload. Typing a new date keeps the time.
- Privacy (API only, from the third account's signed-in page): 404 on every letter, attachment download and save; 403/404 on the others' room and DM; searches empty.

**Rewords:** Letters "Attach your files" drops "or open it" (Open on a .txt says "No app opens "Reading list.txt""). Salon "Browse and join": Leave room asks first.

**Untested (keep out of FEATURES.md until checked):** Letters "Private mail" (my tool could not click in a third account's session; the API shows the mail is private). Salon "History and Jump to latest": the mouse wheel, `scroll up` and PageUp never moved the list. A console diagnostic showed no pull-back and the Jump button appeared, so the cause is probably the tool.

**Requests:** the Letters / os layer should give .txt files an app (Folio or Commonplace) so "Open" works on text attachments and desk files.
