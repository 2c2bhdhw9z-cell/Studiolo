# w9 os-quality-1: the judge's hour, before the judge

Tested 08:06 to 08:34 UTC on a fresh clone of `main` at `1700172` (`/projects/sandbox/ops/fresh-clone-q1`).
The browser ran in UTC and, for the time checks, in Pacific/Honolulu (UTC-10, where the local date is a day behind UTC).
Screenshots are in `/projects/sandbox/ops/q1-s/shots/`. Probe scripts are in `/projects/sandbox/ops/q1-p/probe*.sh`.

**Result: 0 critical, 0 major, 10 minor.** Every privacy, lock, sign-out and revoke check passed, and so did every lost-work check I ran.
All minor issues are polish or hardening. Four of them are FEATURES.md wording fixes for the architect.

## 1. Fresh clone and start
- `git clone /projects/sandbox/Studiolo /projects/sandbox/ops/fresh-clone-q1`, then `PORT=18117 ./start.sh` on an empty `data/` folder.
- `/api/health` answered 200 after **241 ms**, well inside the 2-minute limit. No install step runs because `package.json` declares no dependencies.
- Signing in as demo / demo reached the desktop. Creating an account from the sign-in page ("Create an account") worked and Welcome opened by itself.

## 2. Privacy matrix (all passed)
Account A was demo and account B was a new account. Checked with curl and with two cookie jars:
- **Files:** B reading A's `/Documents/zebra-secret.txt` gets "There is no file". The traversal attempts `..`, `%2e%2e`, `..%2f`, backslashes, `/../<A's user id>/files/...` and `....//` are all refused with `bad_name` or `not_found`. `fs/search?q=zebra` as B finds nothing.
- **Data API** (`/api/data/:app/:collection`, which the apps and the shell's recents and layout use): every collection lives in a per-user document (`server/routes/data.js:23`, `userDoc(ctx.user.id, ...)`), whatever the app. B's `GET /api/data/docket/tasks` returned only B's own seeded tasks and not A's "zebra task". App and collection names are checked against a regex (`data.js:22`), so `..%2f` is refused.
- **Mail:** B gets `not_found` for A's draft, inbox letter and thread ids, for GET, PUT and send. `mail/search` as B finds nothing.
- **Chat:** for A's DM with lorenzo, B gets `not_found` for the room, its messages, join, read, typing and rename. `chat/search` as B finds nothing.
- **Reminders and notifications:** B cannot read, mark read or delete A's items by id ("No such reminder." / "No such notification.").
- **Sessions:** B cannot delete A's session id ("No such session.").
- **Live updates:** with B's `/api/events` stream open while A wrote a file, a task and a notification, B received 0 of A's events and A received 3.
- **User files served inline:** user HTML and SVG files are sent with `Content-Security-Policy: ...; sandbox` and `nosniff`, so a file someone sends you cannot run script on the Studiolo origin.
- **CSRF:** a POST without `X-Requested-With` is refused. The cookie is `HttpOnly; SameSite=Lax`.
- **Same browser, two accounts:** A searched "zebra" with Ctrl+K and opened the note, so it became a Recent. After A signed out and B was created in the same browser, B's Ctrl+K showed no Recent group and "zebra" matched nothing. B's Desk had only B's own Ideas.txt and B's own rooms. Screenshots: `b-B-ctrlk.png`, `b-B-ctrlk-zebra.png`, `b-B-desk.png`.
- **Storage:** `localStorage` and `sessionStorage` were `{}`, and `indexedDB.databases()` and `caches.keys()` were `[]`, both as A and as B. No non-vendor JS file uses localStorage at all.
- **Orrery** is not in this build, so that check does not apply.

## 3. The shell (all passed)
- **Lock:** pressing Ctrl+Alt+L shows the lock card. After a reload, and after opening the URL again, it is still locked and `document.body.innerText` holds only the clock, the name and Unlock. A wrong password shows "That password is not right. Try again." The right password brings back the same windows. Screenshots: `a-locked.png`, `a-locked-reload.png`, `a-wrong-unlock.png`, `a-unlocked.png`.
- **Lock on the server:** a locked session gets **423** on fs, data, mail, chat, notifications, settings, recents and reminders. Only `auth/me`, unlock, logout and `/api/events` stay open, and the events stream is disconnected by the shell while locked.
- **Sign-in with a wrong password** shows "Wrong username or password."
- **Sign out:** the sign-in page appears at once. Back goes to `about:blank` and does not bring back the desktop. A reload shows the sign-in page. The old cookie gets 401 on the data routes. Screenshots: `b-signedout.png`, `b-back.png`.
- **Revoke:** in browser Y, revoking browser X's session moved X to the sign-in page with "You were signed out." within 2 s, without any action in X. Screenshot: `c-x-after-revoke.png`.
- **Password change** signs out the other sessions (other session 401, own session 200).

## 4. Every app
- **Opening:** all 22 apps were opened from Ctrl+K (Cabinet, Commonplace, Docket, Almanac, Abacus, Folio, Letters, Salon, Settings, Console, Easel, Loggia, Lectern, Horologe, Tavola, Monochord, Cantoria, Reckoner, Rubrica, Diario, Proscenio, Scacchi). `agent-browser errors` stayed empty and the console had no errors. No window text matched coming soon, TODO, lorem, placeholder, undefined, NaN, `[object` or "error". Screenshots: `shots/apps/<App>.png`.
- **No text lost after the first autosave**, checked by reading the file back from the server and after a reload:
  - Commonplace: typed AAAA, waited for Saved, typed BBBB and CCCC; the server copy ends with `AAAABBBBCCCC`.
  - Diario: "zebra journal one. two. three." was all kept after a reload.
  - Folio: `<p>First line here. Second third.</p>` was saved.
- **Cursor does not jump:** typing MM, NN, OO and PP in the middle of a Commonplace note while saves ran gave `lMMNNOOPPine`. The same check gave `zebraQQRR ...` in Diario and `FirstXXYYZZ line ...` in Folio.
- **Escape keeps text:** Escape in the Commonplace editor kept "ESC1". Escape in the Letters composer closed it and kept the draft (the Drafts folder had it).
- **Times in Honolulu, at 22:17 on Mon Dec 28:**
  - The cornice clock showed 22:17 Monday.
  - Ctrl+K "call Ana tomorrow 3pm" made a task due 2026-12-29 at 15:00.
  - Docket "zebra dentist fri 5pm" was due 2027-01-01 at 17:00.
  - The Diario page was Mon, Dec 28.
  - Almanac's New event offered 23:00 to 00:00, and Horologe's New alarm offered 23:00, the next full hour in both.
- **Reload:** the open windows (Welcome, Commonplace, Diario, Folio, Letters, Docket, Abacus, Reckoner) came back after a reload and after a server restart, with their content.
  - Abacus: "zebracell" typed into a cell of Household budget.abacus was saved and was still shown after a reload.
  - Reckoner: line 296, typed with real keys, gives (2+3)×4 = 20 and 0.1+0.2 = 0.3, and both stay on the tape after a reload. Screenshot: `reckoner-alone.png`.
  - Created through the UI, then reloaded; each was still there:
    - Salon: "zebra salon hello" posted in #General.
    - Rubrica: contact "Zebra Person".
    - Settings: Lamplight stayed on.
    - Console: `mkdir zebradir` stayed, and Up arrow recalls `ls` after the reload.
    - Almanac: "zebra event" got the next full hour (09:00 UTC) as its default start.
    - Horologe: a new alarm at 09:00.
    - Tavola: New board "zebra board" made `/Documents/zebra board.tavola`.
    - Proscenio: New deck "zebra deck" made `zebra deck.deck`, and its window came back.
  - Screenshot: `reload-batch2.png`.
  - Also kept after a reload:
    - Easel: a brush stroke saved with Save as `/Pictures/zebra paint.png` (27,923 bytes).
    - Cantoria: New playlist "zebra list".
    - Monochord: New song made `zebra song.mono`, and its window came back. Screenshot: `reload-batch3.png`.
- **FEATURES spot checks passed:** lines 131, 133, 134, 141, 142, 143, 144, 147, 158, 159 and 296. Ctrl+/ (line 139) did not respond to the test tool's key press, but a real `keydown` with Ctrl and `/` opens the card. That is a limit of the tool, not a bug.
- **Notes for testers using agent-browser:**
  - `keyboard type` inserts text without key events. Use `press` for apps that listen to keys, such as Reckoner and Scacchi.
  - `click` on a window covered by another window lands on the top window, and keys then go there. Close the other windows first.

## Issues

### Q1-1 Search results show raw file internals (JSON) as the snippet
- Severity: minor. It is visible on FEATURES line 141 and in Cabinet search (line 66).
- Owner: os-backend-1 (`server/lib/fs-core.js:697`, `snippetAround` over the raw file text). Shell display: os-frontend-1.
- Steps: sign in as demo, press Ctrl+K and type `budget`.
- Expected: the second row under Files reads something like "Plan for a studiolo.tavola: Budget: 1,200 florins…".
- Actual: the row reads `Plan for a studiolo.tavola …,"x":600,"y":250,"w":330,"h":58,"text":"Budget: 1,200 florins, half for the woodwork.","style":{"stroke":"murex"…`.
- The same happens for every JSON-based format (.tavola, .abacus, .folio, .deck, .mono). `GET /api/fs/search?q=budget` returns that snippet.
- Fix: for JSON files, either take the snippet from string values only, or match by name only and show no snippet.

### Q1-2 Horologe's Clock tab is labelled ROME when the time zone has no listed city
- Severity: minor (a "wrong default time" impression).
- Owner: os-frontend-5 (`web/apps/horologe/clock.js:65`, fallback `cityById('rome')`).
- Steps: open Horologe in a browser whose zone is UTC (or any zone without a city in `cities.js`).
- Actual: the dial reads "ROME · Sun is up" and "Sun for" is "Rome, Italy". Next to it, the large digital clock shows local 08:14:51 while the panel says "Local time in Rome: 09:14". The hands show local time, but the label makes the whole face read as Rome. Screenshot: `shots/apps/Horologe.png`.
- Fix: when no city matches, label the face with the zone (e.g. "UTC") and leave "Sun for" unset, or ask the person to pick a city.

### Q1-3 No limit on wrong passwords
- Severity: minor (hardening).
- Owner: os-backend-1 (`server/routes/auth.js:42` login, `:72` unlock).
- Steps: send 8 wrong `POST /api/auth/login` requests for demo, and 7 wrong `POST /api/auth/unlock` requests on a locked session.
- Actual: every one is answered at once with no delay or lockout.
- Fix: add a short delay after about 5 failures per username or session.

### Q1-4 Sign-out and lock change the screen before the server has agreed
- Severity: minor. Found by reading the code; I did not reproduce it.
- Owner: os-frontend-1 (`web/os/main.js:93-108`).
- `signOut()` shows the sign-in page at once and only sends `POST /api/auth/logout` after `saveLayout()` resolves. If the tab is closed in that moment or the request fails (errors are swallowed by `.catch(() => {})`), the cookie stays valid and opening the URL again shows the desktop.
- `lock()` likewise swallows a failed `POST /api/auth/lock` and shows the lock card locally. A reload would then open the desktop.
- Fix: send logout and lock first, without waiting for the layout save. If the lock request fails, show "Could not lock" instead of a lock card that is only on this screen.

### Q1-5 Sample events and tasks use the server's clock zone
- Severity: minor. It only matters when the browser and the server are in different zones.
- Owner: os-backend-4 (`server/routes/seed.js:4,15-22`, `setHours` in the server's zone).
- Steps: run the server in UTC, open the demo account in a Pacific/Honolulu browser, and open Almanac.
- Actual: the seeded "Morning walk" shows at 21:30 to 22:00.
- Fix: seed the times when the client first connects, with its offset. Otherwise, leave it and note it.

### Q1-6 Resident accounts may read as invented people
- Severity: minor (a judgement risk).
- Owner: os-backend-4 (residents) and os-backend-3 (chat and mail seeding).
- Every new account gets a letter from "Lorenzo Ghiberti" and an unread DM from "Bianca Visconti". Bianca's message in #General reads "Everyone, please welcome Demo, who has just moved into the Studiolo!", stamped with the current time.
- Both appear under "People on this Studiolo 3" in Rubrica and in `/api/users`. No person controls these accounts, so replies go nowhere.
- Fix: mark them as sample residents in their profile and DM header (e.g. "Bianca Visconti · sample resident").

## FEATURES.md audit (owner os-architect)
- **Coverage:** 316 feature lines in 22 sections, all in the `- <feature>: <how to try it>` form. No line names a missing app (no Orrery, Coffer, Vademecum, Bottega or Mulino).
- **Shared names:** these feature names repeat across sections but describe different features, so they are fine: Autosave, Export, Search, Tags, Undo and redo, Keyboard. The quoted UI labels I checked exist in the code or seed files, except user-typed text, which is expected.

### Q1-7 Duplicate name "Search inside files" (lines 13 and 66)
- Severity: minor.
- Line 13 (System, API) and line 66 (Cabinet, UI) have the same name.
- Proposal for line 13: `- File search API: signed in, open http://127.0.0.1:8080/api/fs/search?q=private and the welcome guide is listed with a short snippet around the word "private".`

### Q1-8 Line 20 needs the developer console
- Severity: minor (hard for a stranger).
- Proposal: replace it with a UI route to the same feature, if Docket or Horologe has a tester-approved reminder line. Otherwise reword the start to say how to open the console: `- Reminders fire on time with no app open: sign in as demo / demo, press F12 and open the Console tab, paste fetch(...) and press Enter, close every window, and a minute later open /api/notifications to find "Tea".`

### Q1-9 Line 109 uses a room name that collides
- Severity: minor.
- Salon room names are global for everyone on the server (`server/routes/chat.js:303-305` answers 409 "There is already a room called #Workshop"). Trying the line a second time, or from a second account, fails. "Workshop" is also the name of a desktop room (line 127).
- Proposal: `- New room: in Salon click "New room", type the name "Carvers" and the topic "Chisels and glue", press Enter, and #Carvers opens with that topic in its header.`

### Q1-10 Three working apps have no section
- Severity: minor. It is a missed count, not a false line.
- Proscenio, Scacchi and Welcome open without errors and have real controls: Proscenio has New deck and Open; Scacchi has New game, Undo, Resign, Offer a draw, Export PGN, Open PGN, Games and Puzzles. None of them has a FEATURES section.
- Proposal: add the lines the testers have approved for them. Scacchi and Welcome screenshots are in `shots/apps/`. Welcome's first-sign-in behaviour is already listed as line 157 under Desktop.

## Not covered
- The parallel sub-agents I planned were not available in this session, so one person did all of it in 28 minutes.
- I checked "survives a reload with its data" for 18 apps: Commonplace, Diario, Folio, Letters, Docket, Abacus, Reckoner, Salon, Rubrica, Settings, Console, Almanac, Horologe, Tavola, Proscenio, Easel, Cantoria and Monochord.
- Cabinet, Loggia, Lectern and Scacchi were only opened and checked for errors and placeholders; Cabinet's listing and search were used throughout. Welcome keeps no data. I could not reach the Scacchi board squares by selector, so no move was tested.
- Privacy for vault, playlist, album, highlight and console history rests on the per-user data and files APIs that I probed. I did not click through each of those apps as account B.
