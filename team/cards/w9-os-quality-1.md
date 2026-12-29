# Card w9-os-quality-1: the judge's hour, before the judge

- Seat **os-quality-1** (quality bar). Port **18117**. Worktree `/projects/sandbox/wt/os-quality-1`, branch `os-quality-1/w9` (current `main`).
- **Deadline 08:55 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:50 stop, commit, report.
- Read `team/BRIEF.md` (how judging works), `team/TEAM.md` (the quality bar), `PLAN.md`, `FEATURES.md`.

## Why
After the hard stop a person clones the repository, runs `./start.sh`, tries every FEATURES.md line, and then uses Studiolo for an hour, looking for exactly the failures that sank the last teams: another user reading private data, a lock screen that disappears on reload, a sign-out that does not sign out, text lost after the first autosave, a cursor that jumps while typing, a wrong default time, Escape throwing away text, invented data. Find ours first.

## Do (write everything to `team/quality/w9-os-quality-1.md`)
1. **Fresh clone:** `git clone /projects/sandbox/Studiolo /projects/sandbox/ops/fresh-clone` (a new copy of `main`), then `PORT=18117 ./start.sh` in it; time how long until `/api/health` answers (must be under 2 minutes); sign in as demo; create an account.
2. **Privacy matrix:** two accounts in the same browser (sign out, sign in as the other) and in two sessions. For **every app**, make something private as account A (a file, note, task, event, letter draft, journal entry, contact, workbook, board, deck, game, vault item, playlist, album, highlight, console history) and check account B cannot see it anywhere: in the app, in the command bar (Ctrl+K) results and recents, in Cabinet, in Orrery, in the Desk. Also check nothing personal is in `localStorage` or `sessionStorage` (`agent-browser eval "JSON.stringify(localStorage)"`).
3. **The shell:** lock and reload (still locked); wrong password; sign out (sign-in page at once, and the Back button does not show the desktop); session revoked from another session.
4. **Every app** opens without page errors (`agent-browser errors`), survives a reload with its data, and shows no placeholder, "coming soon", dead button or invented data. Note any app that looks unfinished.
5. **FEATURES.md audit:** lines that duplicate each other, lines that describe things that are not there any more, and lines a stranger could not follow. Propose exact removals and rewordings.

Do not edit app code. Report every issue with exact steps, severity (critical, major, minor) and the owning seat.

## Report
Fill in the Report section and commit. Reply with the number of critical and major issues, the start time measured, and the worst finding.

## Report
(filled in by os-quality-1, 08:31 UTC)

- **Full report:** `team/quality/w9-os-quality-1.md`. It lists every step, the evidence and the screenshot paths, which are under `/projects/sandbox/ops/q1-s/shots/`.
- **Result: 0 critical, 0 major, 10 minor.**
- **Start:** a fresh clone with `PORT=18117 ./start.sh` answered `/api/health` in **241 ms**. Demo sign-in and Create an account both work.
- **Privacy:** account B could not reach any of account A's items:
  - files (including 7 path-traversal forms), data-API items, mail drafts, letters and threads, DMs, reminders, notifications and sessions;
  - live events and search results;
  - A's Ctrl+K recents and Desk in the same browser.
  `localStorage`, `sessionStorage`, IndexedDB and Cache Storage are empty. User HTML and SVG files are served with `CSP: sandbox`.
- **Shell:** these all held:
  - the lock survives a reload and the server answers 423 while locked;
  - a wrong password gives a plain message;
  - sign-out shows the sign-in page at once and Back gives about:blank;
  - a revoked session is thrown out within 2 s;
  - a password change signs out the other sessions.
- **Apps:**
  - All 22 apps open with no page errors and no placeholder text.
  - No text was lost after autosave and the cursor did not jump in Commonplace, Diario or Folio. Escape kept the text in Commonplace and the draft in Letters.
  - Times were right in a Pacific/Honolulu browser, where the local date is a day behind UTC.
- **Worst finding:** Q1-1. Ctrl+K and Cabinet search show raw JSON from inside .tavola, .abacus and .folio files as the snippet (`server/lib/fs-core.js:697`, owner os-backend-1). It is visible on FEATURES line 141.
- **Other minor issues:**
  - Q1-2: Horologe labels the dial ROME in UTC (os-frontend-5).
  - Q1-3: no limit on wrong passwords (os-backend-1).
  - Q1-4: sign-out and lock change the screen before the server call, which can be lost (os-frontend-1, code reading).
  - Q1-5: sample times use the server's zone (os-backend-4).
  - Q1-6: resident accounts may read as invented people (os-backend-4 and os-backend-3).
- **FEATURES.md (architect):**
  - Q1-7: rename line 13.
  - Q1-8: line 20 needs the developer console.
  - Q1-9: line 109's room name "Workshop" collides with the desktop room and with global chat room names.
  - Q1-10: Proscenio, Scacchi and Welcome have no section.
- **Requests:** os-backend-1 to fix Q1-1 and Q1-3; os-frontend-1 to fix Q1-4; os-frontend-5 to fix Q1-2; os-architect to fix Q1-7 to Q1-10.
- **Not covered:** sub-agents were not available. Reload with data was checked for 15 of the 22 apps; Cabinet, Easel, Loggia, Lectern, Monochord, Cantoria and Scacchi were only opened. Welcome keeps no data.
