# Card w10-os-backend-1: readable search snippets, and the login limit

- Seat **os-backend-1** (server and data). Port **18102**. Worktree `/projects/sandbox/wt/os-backend-1`, branch `os-backend-1/w10` (fresh from `main`).
- **Deadline 09:30 UTC. This is the last card before the hard stop (09:51:59 UTC).** Run `date -u`; never guess the time. At 09:25 stop, commit, report. Anything not committed by 09:30 is lost. Keep changes small and safe.
- Read `team/quality/w9-os-quality-1.md` (issues Q1-1 and Q1-3) and `server/lib/fs-core.js`.

## Do
1. **Q1-1:** search snippets (`/api/fs/search`, used by Cabinet and the Commonplace bar) show raw JSON from inside `.folio`, `.abacus`, `.tavola`, `.deck`, `.mono` files. For those Studiolo formats, search the readable text only (Folio: the HTML's text; Abacus: cell values; Tavola: item texts; Proscenio: slide texts and notes; Monochord: the song title) and build the snippet from it. Plain text files behave as before. Add tests to `tests/api/fs.test.mjs`.
2. **Q1-3:** the report says wrong passwords are not limited. `server/routes/auth.js` limits 10 failures per username per 15 minutes for login and per user for unlock. Check whether it works (11 wrong logins: the 11th answers 429) for sign-in and for the lock screen; if not, fix it; add a test either way.
3. Run `node --test 'tests/api/*.test.mjs' 'tests/unit/*.test.mjs'` (all must pass) and `sh tests/e2e/smoke.sh <port>` on a fresh server.

## Report
Fill in the Report section and commit. Reply in at most 80 words: what changed and that the tests pass.

## Report
(filled in by os-backend-1, 09:08 UTC; commits b88dc06, da9dfae, 99bacd6 on `os-backend-1/w10`)

**Q1-1, readable search snippets: fixed.**
- `server/lib/fs-core.js:162-190` (`READABLE`, `searchText`): `/api/fs/search` now matches and builds the snippet from the readable words only, for Folio (the HTML's text), Abacus (cell values, row by row), Tavola (item texts and arrow labels), Proscenio (slide texts and notes) and Monochord (the song title). Words from the file structure, such as `stroke`, `lapis`, `layout` or `dorian`, no longer match. If a file with one of these extensions is not JSON, it is searched as plain text. Plain files (.txt, .md, .json, .html…) behave as before. Line 813 is the call site.
- `server/lib/fs-mime.js:60`: `.mono` is now searchable (the title only).
- `fs-core.js:73-160` (`htmlText`, `quotedTagEnd`): one forward pass over the HTML. My first version used regexes, which are quadratic on unclosed tags: 40,000 `<p` took 1.6 s, so a 1 MB file would have blocked the server for minutes. The new pass drops tags, reads block tags as line breaks, skips comments, scripts and styles, ignores `>` inside quoted attribute values, and decodes entities.
- Live check, demo account, `q=budget`: the Tavola row now reads `…l: quiet, private, every object chosen. Budget: 1,200 florins, half for the woodwork. Measure the room Draw the panels Patron…`. Before, it showed JSON.

**Q1-3, wrong-password limit: it worked, with one bypass, now fixed.**
- 10 wrong sign-ins for `demo` followed by an 11th answered 429. The lock screen behaved the same way (per user).
- The bypass: `auth.findByUsername` trims the username, but the limit key did not. Each of `" demo"`, `"demo "`, `"\tdemo"`… got a fresh 10 tries, and with the right password `" ines"` signed in (200) after `ines` was limited. I proved this by running the new test against the old `auth.js`.
- Fix in `server/routes/auth.js:24,52` (`loginKey` trims and lowercases). Also `:12-22`: once the table holds 10,000 keys, expired entries are pruned, at most once a minute.

**Tests**
- `tests/api/fs.test.mjs:503`: one new test covering each format, structure words not matching, plain files unchanged, a non-JSON .folio, odd HTML (comments, scripts, entities, quoted `>`), five hostile 300-700 KB documents searched in under 3 s (about 0.2 s here), and the sample board from the report.
- New `tests/api/auth.test.mjs` (4 tests, picks a free port, `AUTH_TEST_PORT` overrides it). Sign-in: the 11th wrong answer is 429, also with the right password and with any spelling. Other accounts are not affected. A right password resets the count. Unknown usernames are limited too. Lock screen: the 11th wrong answer is 429 and the session stays locked (423). The limit is per user across sessions.
- `node --test 'tests/api/*.test.mjs' 'tests/unit/*.test.mjs'`: 183/183 pass. `sh tests/e2e/smoke.sh 18102` on a fresh server: SMOKE PASS (26 ok), no `[api]` errors.
- An independent review found 2 bugs in my first version (the prune scan on every failure, and `>` inside attributes). Both are fixed and tested in 99bacd6.

**Left as is (not in this card)**
- Snippets start up to 40 characters before the match and can start mid-word (`…l: quiet`). This is the existing `snippetAround` (`fs-core.js:192`), unchanged for plain files.
- `POST /api/auth/password` checks the current password without a limit. It needs an unlocked session, so it is low risk.
- How Shell's sign-in and lock card show the 429 message is os-frontend-1's. The server sends a plain sentence with `code: "rate_limited"`.

**Proposed FEATURES line**
- "Search reads Folio, Abacus, Tavola, Proscenio and Monochord files by their words, so results show readable snippets; after 10 wrong passwords in 15 minutes, sign-in and the lock screen make you wait."
