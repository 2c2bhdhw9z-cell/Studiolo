# w10-os-tester-1: Orrery, Vademecum and Coffer lines, tested in a real browser

- Tester: os-tester-1, 08:48 to 09:07 UTC, 2026-12-29. Build: `main` at 99d0158 (branch `os-tester-1/w10`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser at 1440x900, browser zone UTC.
- Ports: 18114 (Orrery, two runs), 18214 (Vademecum), 18314 (Coffer). 18214 and 18314 are not seat ports and were free.
- Accounts: demo / demo, a second demo browser for the session lines, and "otto" made with "Create an account" for the privacy check.
- Method: real clicks (`click @ref` or `mouse move/down/up`), text with `keyboard type`, keys with `press` (Enter, Escape, Ctrl+V, Ctrl+Alt+L, arrow keys). Apps were opened the way the lines say: click App Cabinet, type the name, press Enter. `eval` only read state (DOM text, `/api/stats`, `/api/data/coffer/vault/main`, `/api/fs/list`).
- Scripts and logs: `/projects/sandbox/ops/os-tester-1/w10/` (`lib.sh`, `o1.sh` and `o2.sh` Orrery, `v1.sh` Vademecum, `c1.sh` Coffer, matching `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-1/w10/` (`o*`, `v*`, `c*`).
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line holds only what I reproduced. **FAIL** = could not be done as written.

**Totals: 26 PASS, 3 REWORD, 0 FAIL** (Orrery 8 / 1 / 0, Vademecum 7 / 0 / 0, Coffer 11 / 2 / 0). All three apps are done.

## Orrery results (w9-os-frontend-1)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Live system numbers | PASS | o01-overview, o02-overview-later | App Cabinet, "Orrery", Enter opened "Orrery — Overview": Up for 9 s, Node v24.24.0, linux x64, 8 CPUs, load, server memory 4.2 GB of 31 GB, Accounts 3, Sessions 1 signed in, Online now 1 with "Demo", Used 13 MB of 1 GB. "Updated 08:52:39" then "Updated 08:52:49" 5.5 s later (Up for 9 s, then 19 s). |
| 2 | Paused | PASS | o03-paused, o04-paused-later, o05-unpaused | "Paused. The numbers below are from 08:52:49."; Up for stayed at 19 s for 6.5 s; switching it off showed "Updated 08:52:59" and Up for 29 s at once. |
| 3 | History charts | REWORD | o06-history | Four charts (Server memory, Studiolo process memory, Load average, People online), each with legend and start/end times 08:52 / 08:53. **On a fresh server they cover less than a minute**: the app itself says "4 samples, one every 10 seconds, covering less than a minute (at most the last 30 minutes)". I did not see the moment the first chart appeared, so the corrected line leaves the 20 s claim out. |
| 4 | Every window in every room | PASS | o20-windows-rooms | Docket, Workshop, Reckoner, Study, Orrery, Windows: Docket (Study, Open), Orrery (Study, This window), Welcome (Study), Reckoner (Workshop, Open); "4 windows open in 2 rooms." |
| 5 | Focus from Orrery | PASS | o21-focus-workshop | Focus on the Reckoner row switched the active room to Workshop with Reckoner in front and focused. |
| 6 | Close from Orrery | PASS | o22-docket-closed (also o10 in the first run) | Back in Study, Close on the Docket row: the Docket window closed and its row went; three rows left. |
| 7 | Installed apps | PASS | o11-apps, o12-apps-open-horologe | 26 rows, the same 26 as `/api/apps`, grouped Work, Create, Connect, Play, System with subtitles and file types (e.g. "Loggia Photos Create .jpg .jpeg .png .webp .gif .svg"). Open on the Horologe row opened "Horologe — Clock". |
| 8 | Sign out another session | PASS | o23-confirm, o24-signed-out, o25-second-browser-signin | Second browser signed in as demo; Sessions, Refresh: "2 sessions are signed in". Sign out on the other row asked "Sign out this session?"; Sign out gave the toast "Signed out." and "1 session is signed in". Reloading the second browser showed "Sign in to your study." (My first run, o13 to o16, clicked the row button twice instead of the dialog's button; that was my script, not the app.) |
| 9 | Orrery remembers its tab | PASS | o17-reload-sessions | Sessions tab, reload: "Orrery — Sessions" with the Sessions tab selected. |

## Vademecum results (w9-os-frontend-1)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | A page for every app | PASS | v01-open, v02-docket | App Cabinet, "Vademecum", Enter opened it on Getting started. Docket sits under Work; its page has What it is for, How to start (3 steps), What you can do and a Keyboard table (N, Up/Down, Enter, Space, Delete, Alt+Up/Down, /). |
| 2 | Open an app from its page | PASS | v03-docket-opened | "Open Docket" opened "Docket — Today", focused. |
| 3 | Getting started | PASS | v04-start, v05-themes-section, v06-settings-opened | Sections: Rooms, Windows, The shelf, The App Cabinet, The Desk, The Commonplace bar (Ctrl+K), Notifications, The lock screen, Themes and walls, Help on the way. "Open Settings" in Themes and walls opened "Settings — Appearance". |
| 4 | All shortcuts in one table | PASS | v07-undo, v08-where-link | 104 shortcuts; "undo" left 8 rows, all undo shortcuts (Cabinet, Folio, Docket x2, Abacus, Easel, Tavola, Proscenio), focus stayed in the field. Clicking "Cabinet" in Where opened the Cabinet page. |
| 5 | Search the handbook | PASS | v09-search, v10-search-escaped, v11-search-enter | "lock screen": "2 pages mention “lock screen”. Enter opens the first." with Getting started and Keyboard shortcuts and the words marked; focus stayed in the field (caret 11). Escape emptied the field and the results. Typed again, Enter opened Getting started. |
| 6 | Privacy | PASS | v12-privacy, v13-orrery-sessions | The page lists what is kept on the server, in the browser (only the HttpOnly cookie), who sees what, passwords and sessions. "Open Orrery on Sessions" opened "Orrery — Sessions" with this browser listed. |
| 7 | Reopens on your page | PASS | v14-tavola, v15-reload-tavola | Tavola page, reload: "Vademecum — Tavola" again. |

## Coffer results (w9-os-frontend-6)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Create a vault | PASS | c01-create, c02-weak, c03-strong, c04-empty | "password" twice + Enter: meter "Very weak · about 5 bits" and "This passphrase is too easy to guess. Try four or five unrelated words."; nothing created. `lantern orchid mosaic 7 vapor` twice: "Very strong · about 131 bits"; Enter opened the empty vault. |
| 2 | Add a login | PASS | c05-login-editor, c06-logins | New → Login, Bank / ana@example.com / password / bank.example.com, Enter: "Bank" in the list and under Logins. |
| 3 | Secure notes and cards | PASS | c07-note-editor, c08-card-row | Note and card saved with Save; the card row reads "Travel card ···· 1111", the detail shows "•••• 1111" with Reveal. |
| 4 | Reveal and copy | PASS | c09-dots, c10-revealed, c11-pasted, c12-after-30s | Dots, then Reveal showed "Hunter2-Secret-Pw!"; Copy: "Password copied. The clipboard is cleared in 30 seconds."; Ctrl+V in the search field pasted it. 31 s later, a click and Ctrl+V pasted nothing. |
| 5 | Lock and unlock | PASS | c13-wrong, c14-unlocked | Lock; "wrong horse battery" gave "That passphrase does not open this vault. Nothing was decrypted."; the right one showed the 3 items. |
| 6 | Automatic lock | PASS | c30-screenlock, c31-after-screenlock, c25-reload-locked | Ctrl+Alt+L, then demo + Enter on the lock screen: "Coffer is locked. Enter your master passphrase to open 4 items." A reload also gave "Coffer — Locked". |
| 7 | Password generator | PASS | c15-generator, c16-gen-nosym, c17-gen-words | 20 characters with symbols; unticking Symbols gave only letters and digits; moving Length gave 14 characters; Passphrase: 5 words, the Words slider runs 4 to 6 (4 and 6 words seen); Copy, then Ctrl+V pasted the same 6 words. |
| 8 | Generate while editing | PASS | c18-gen-in-editor, c19-used | New → Login, Generate…, Use password: the password field held the generated 20 characters; saved as "Mail". |
| 9 | Delete with Undo | PASS | c20-deleted, c21-undo | Delete on Travel card: toast "Deleted “Travel card”." with Undo; Undo brought it back. |
| 10 | Favourites, categories and search | PASS | c22-cards, c23-search | Star on Wi-Fi at home moved it to the top and into Favourites; Cards showed only Travel card; "casa" (from the note) found Wi-Fi at home. |
| 11 | Change passphrase | REWORD | c24-change, c25-reload-locked, c26-new-pass | Works: toast "Passphrase changed. All 4 items were encrypted again."; after a reload the old passphrase gave "does not open this vault", the new one opened all 4 items. **The dialog has three fields** (Current, New, Confirm new). Done as written (current and new only, then Enter) it says "The two new passphrases are not the same." and changes nothing (x02-change-no-confirm), so the line must say to type the new one twice. |
| 12 | Encrypted backup | REWORD | c27-export-dialog, c28-import-dialog, c29-imported | Export opens a save dialog on Documents named "Coffer backup 2026-12-29.coffer"; **it saves only after Save (or Enter)**. Then "Encrypted backup saved as /Documents/Coffer backup 2026-12-29.coffer…"; the file holds no plain text. After deleting Travel card, Import backup… and choosing the file: "Imported 1 item; 3 were already here." and Travel card was back. |
| 13 | Private by design | PASS | c32-otto | otto (new account) opened Coffer: "Create your vault"; `/api/data/coffer/vault/main` answers 404 for otto. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | A second account sees none of the first account's vault | PASS | c32-otto | otto sees the create screen; the vault document answers 404 for otto. |
| J2 | Coffer's server data holds no plain secrets | PASS | c1.log ("judge: server copy") | `agent-browser eval` of `/api/data/coffer/vault/main`: keys `createdAt, id, items, iterations, rev, salt, updatedAt, verifier`; items only `{id, iv, ciphertext}`; 310000 iterations. None of the password, username, titles ("Bank", "Travel"), note text, card number, cardholder or passphrase appear. The exported `.coffer` file has no plain text either. |
| J3 | Orrery's numbers are real | PASS | o1.log, o18-overview-judge | Against `/api/stats` read seconds later: started 08:52, version 0.1.0, Node v24.24.0, linux x64, kernel, 8 CPUs and model, accounts 3, sessions 1 then 2, online 1, storage 14137067 bytes = "13 MB", free "1011 MB" (1 GiB quota), 37 files in 9 folders, Trash 0 B, uptime 1 min 44 s vs 106 s two seconds later, resident 93 MB vs 93.7 MiB. Server memory and load move between polls on this shared machine (history samples went from 3.4 to 4.6 GiB in 10 s), so those agree only to the poll moment. |
| J4 | No page errors | PASS | logs | `agent-browser errors` was empty after every run, in both demo and otto sessions. |
| J5 | Orrery's Sessions are per account | PASS | x01-otto-sessions, x1.log | otto's Orrery Sessions lists only otto's browser ("1 session is signed in to your account."). `DELETE /api/auth/sessions/<demo's id>` from otto's browser answers 404 and demo stays signed in (200 on `/api/fs/list`). Orrery's Overview shows server-wide counts (accounts 4, sessions 2, online 2) and the display names of people online, as its line says. |

## Bugs found (worst first)
1. No line failed. The worst wording problem: Orrery's History line says the charts "cover the last 30 minutes", but on a freshly started server they cover only the time since the start (the app says "at most the last 30 minutes"). Reworded.
2. Coffer's Change passphrase and Encrypted backup lines skip a step (the Confirm field, the Save button in the export dialog). Reworded.
3. Vademecum search, minor: for "lock screen" the Getting started snippet highlights "screen" in "half the screen" instead of showing The lock screen section, because the snippet uses the first word that matches.

## Final lines for FEATURES.md (all reproduced as written)

## Orrery
```
- Live system numbers: sign in as demo / demo, open the App Cabinet, type Orrery and press Enter; Overview shows the server's uptime, Node version, platform, CPUs and load, memory, accounts, sessions, who is online (Demo) and your storage used of 1 GB, and "Updated HH:MM:SS" moves on every 5 seconds.
- Paused: in Orrery's Overview switch Paused on; the line reads "Paused. The numbers below are from HH:MM:SS" and "Up for" stops changing; switch it off and the numbers refresh at once.
- History charts: in Orrery click History; four charts (server memory, Studiolo process memory, load average and people online) show one sample every 10 seconds over at most the last 30 minutes, each with its start and end time.
- Every window in every room: open Docket, click Workshop in the top bar and open Reckoner, click Study, open Orrery and click Windows; Docket (Study), Reckoner (Workshop) and Orrery ("This window") are listed.
- Focus from Orrery: in Orrery's Windows tab click Focus on the Reckoner row; the desktop switches to Workshop with Reckoner in front.
- Close from Orrery: open Docket, then in Orrery's Windows tab click Close on the Docket row; the Docket window closes and its row disappears.
- Installed apps: in Orrery click Apps; every app is listed by category with its subtitle and the file types it opens, and Open on a row opens that app.
- Sign out another session: sign in as demo / demo in a second browser, then in the first open Orrery, click Sessions (or Refresh), click Sign out on the other browser's row and confirm; it leaves the list, and reloading the second browser shows the sign-in page.
- Orrery remembers its tab: open Orrery's Sessions tab and reload the page; Orrery comes back on Sessions.
```

## Vademecum
```
- A page for every app: sign in as demo / demo, open the App Cabinet, type Vademecum and press Enter, then click Docket under Work; the page says what Docket is for, how to start and what you can do, and lists its keyboard shortcuts.
- Open an app from its page: on Vademecum's Docket page click "Open Docket"; Docket opens.
- Getting started: in Vademecum click Getting started to read about rooms, windows, the shelf, the App Cabinet, the Desk, the Commonplace bar (Ctrl+K), notifications, the lock screen, and themes and walls; "Open Settings" under Themes and walls opens Settings.
- All shortcuts in one table: in Vademecum click Keyboard shortcuts, type "undo" in "Filter by key, action or app", and only the undo shortcuts of each app stay; click an app name in the Where column to open its page.
- Search the handbook: type "lock screen" in "Search the handbook"; the pages that mention it are listed with the words highlighted, Enter opens Getting started, and Escape clears the search.
- Privacy: in Vademecum click Privacy to read what is kept where, then click "Open Orrery on Sessions" to see every browser signed in to your account.
- Reopens on your page: open Tavola's page in Vademecum and reload the browser; Vademecum is back on Tavola.
```

## Coffer
```
- Create a vault: open Coffer from the App Cabinet, type a passphrase such as `lantern orchid mosaic 7 vapor` twice (the meter shows "Very strong") and press Enter; typing `password` instead is refused as too easy to guess.
- Add a login: press New → Login, type a title, username, password and website, press Enter, and it appears in the list and under Logins.
- Secure notes and cards: press New → Secure note or New → Card, fill it in and save; the card list row shows only the last four digits.
- Reveal and copy: select a login, see the password as dots, press Reveal to see it, press Copy next to it and paste it somewhere; 30 seconds later, click anywhere and paste again, and nothing is pasted.
- Lock and unlock: press Lock, type a wrong passphrase and see "That passphrase does not open this vault. Nothing was decrypted.", then type the right one and see your items.
- Automatic lock: open Coffer, then lock the screen (Ctrl+Alt+L) and sign back in, or reload the page; Coffer asks for its passphrase again.
- Password generator: press Generator, change the length or untick Symbols, switch to Passphrase for 4 to 6 words, press Copy and paste it.
- Generate while editing: in a login's editor press Generate… then Use password, and the password field is filled.
- Delete with Undo: select an item, press Delete, then press Undo in the message, and it is back.
- Favourites, categories and search: press the star on an item to move it to the top and into Favourites; click Cards to see only cards; type part of a note in Search to find it.
- Change passphrase: Vault → Change passphrase…, type the current passphrase and the new one twice, press Enter, reload, and only the new one opens the vault with every item.
- Encrypted backup: Vault → Export encrypted backup… and Save put a `.coffer` file in Documents; delete an item, then Vault → Import backup…, choose the file, and the item comes back.
- Private by design: sign in as another person and open Coffer; they see "Create your vault", not yours.
```
