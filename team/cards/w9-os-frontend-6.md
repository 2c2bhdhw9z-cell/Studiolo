# Card w9-os-frontend-6: Coffer, the password vault

- Seat **os-frontend-6** (app screens). Port **18111**. Worktree `/projects/sandbox/wt/os-frontend-6`, branch `os-frontend-6/w9` (fresh from `main`).
- **Deadline 08:55 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:50 stop, commit, report. This is the last building card for this app: finish it, do not start extras.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, `server/routes/data.js`.

## Goal
Coffer (subtitle "Vault", id `coffer`, category `system`, order 830) keeps passwords and secret notes. It is encrypted in the browser with a master passphrase the server never sees: the server stores only ciphertext.

## Build in `web/apps/coffer/`
Crypto in `web/apps/coffer/crypto.js` with unit tests in `tests/unit/coffer-crypto.test.mjs` (Node has WebCrypto as `globalThis.crypto.subtle`).
- **Create the vault:** choose a master passphrase (with a strength meter and a confirm field); derive a key with PBKDF2-SHA-256 (at least 310,000 iterations, random salt) and encrypt every item with AES-GCM (random 96-bit IV per item). Store only `{ salt, iterations, verifier, items: [{ id, iv, ciphertext }] }` through `/api/data/coffer/...`. Explain in one sentence that a forgotten passphrase cannot be recovered.
- **Unlock and lock:** unlock with the passphrase (wrong passphrase: a clear message, nothing decrypted); lock by button, after 5 minutes idle, when the screen locks, and when the window closes. The key lives only in memory.
- **Items:** logins (title, username, password, website, notes), secure notes and cards; create, edit, delete with Undo; search and categories; favourites.
- **Password generator:** length, character sets, words mode ("passphrase" of 4 to 6 words from a built-in list), copy to clipboard with a toast, and the clipboard cleared after 30 seconds if it still holds the password.
- **Reveal and copy:** passwords hidden until you press Reveal; copy username or password.
- **Change the passphrase** (re-encrypts every item).
- **Export** an encrypted backup file into `/Documents` (still encrypted, `.coffer`), and import it back.

## Test
Unit tests: round trip, wrong key fails, tampered ciphertext fails. Real browser on your port at 1440×900: create a vault, add items, lock and unlock, wrong passphrase, generator and copy, change passphrase, reload (locked, items there after unlock); check with `agent-browser eval` that `/api/data/coffer/...` holds no plain passwords; a second account sees no vault. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, about 10 proposed lines under `## Coffer`, gaps.

## Report
(filled in by os-frontend-6, 08:41 UTC)

### What I built
- `web/apps/coffer/` (manifest: Coffer, "Vault", id `coffer`, category `system`, order 830, single window).
- `crypto.js`: PBKDF2-SHA-256 with 310,000 iterations and a random 16-byte salt gives a non-extractable AES-GCM 256 key. Every item is sealed on its own with a fresh random 96-bit IV, and its id is bound in as additional data, so a ciphertext cannot be moved onto another item. A verifier (a known text sealed with the key) tells a wrong passphrase apart before anything is decrypted. Stored vaults and backups are checked before use: iteration counts below 310,000 or above 5,000,000 are refused, so a tampered backup cannot weaken the key or hang the tab. The module also has the strength meter, the password generator (unbiased `getRandomValues`, at least one character of each chosen set) and the words mode (4 to 6 words from a built-in list of 655 words, `words.js`, written for Studiolo).
- `app.js`, `app.css`:
  - Create screen: passphrase with a strength meter, a confirm field and Show passphrase, plus the sentence "A forgotten passphrase cannot be recovered by anyone, so keep it somewhere safe." Passphrases under 8 characters or rated "Very weak" are refused. Restore a backup… is also on this screen.
  - Unlock screen. A wrong passphrase says "That passphrase does not open this vault. Nothing was decrypted."
  - Lock: Lock button; after 5 minutes without activity anywhere in Studiolo; screen lock and window close (the shell unmounts the window, the key goes with it); reload.
  - Items: logins, secure notes and cards with New, Edit, Delete + Undo (10 s), Favourite (star), categories (All, Favourites, Logins, Secure notes, Cards) and search (title, username, website, notes, cardholder; never passwords).
  - Reveal and Copy for passwords, card numbers and security codes; Copy for usernames.
  - Generator dialog, also offered from the password field ("Generate…" then "Use password").
  - Change passphrase: new salt and key, every item sealed again, written in one PUT, so it is all or nothing.
  - Export: an encrypted `.coffer` file into `/Documents` through the save dialog. Import merges a backup into the vault. A backup made with another passphrase asks for that passphrase; an identical item is skipped, and a changed one is added as "(imported)".
  - Live updates from other tabs. A passphrase changed elsewhere locks this tab with a message. A save conflict reloads the newer version and says so.
- Server data: one document `/api/data/coffer/vault/main` = `{ salt, iterations, verifier, items: [{ id, iv, ciphertext }] }` plus the server's own id/createdAt/updatedAt/rev. Titles, types, favourites and dates are all inside the ciphertext.

### Verified
- `node --test tests/unit/coffer-crypto.test.mjs`: 9 tests pass. They cover round trip, a fresh IV and salt each time, a wrong passphrase and a foreign key failing, a flipped bit in the body, tag or IV, a moved id and truncation all failing, rekeying, unsafe vaults refused, the meter, the generator and the word list.
- `tests/e2e/coffer.sh 18111 <shots>`: real clicks and keys at 1440×900, **ALL OK, 43 checks** (output in `/projects/sandbox/ops/shots/os-frontend-6/coffer/run-output.txt`). It covers:
  - Create (weak passphrase refused); add a login, a secure note and a card.
  - Password hidden until Reveal. Copy puts it on the clipboard (checked by pasting with Ctrl+V), and the clipboard is empty 30 s later.
  - Copy username.
  - The server copy has no plain text (password, username, titles, note, card number, both passphrases) and only `{id, iv, ciphertext}` items at 310000 iterations.
  - Lock; a wrong passphrase gives the message and opens nothing; unlock.
  - Generator: 20 characters by default, then 5 words, then Copy.
  - Change passphrase: toast, new salt, old passphrase refused after reload, new one opens all 3 items.
  - Delete + Undo; favourites first; the Favourites and Cards categories; search finds note text.
  - Export to `/Documents/Coffer backup 2026-12-29.coffer` (still encrypted); delete the card, Import brings it back ("Imported 1 item; 2 were already here").
  - Lamplight theme.
  - Idle lock: the page clock jumped 6 minutes.
  - Screen lock (Ctrl+Alt+L, then unlock the screen): Coffer is locked.
  - A second account gets 404 for the vault and sees the create screen.
  - `agent-browser errors` is empty.
- Screenshots in `/projects/sandbox/ops/shots/os-frontend-6/coffer/`:
  - `coffer-01-create.png`, `02-create-filled`, `03-empty`, `05-card`, `06-revealed`
  - `07-wrong`, `08-generator`, `09-generator-words`, `10-change`, `11-search`
  - `12-export-dialog`, `13-lamplight`, `14-lamplight-generator`, `15-lamplight-locked`
  - `16-second-account`, `17-generator-fixed` (after the dialog-width fix)

### Proposed feature lines

## Coffer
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
- Change passphrase: Vault → Change passphrase…, type the current and a new passphrase, reload, and only the new one opens the vault with every item.
- Encrypted backup: Vault → Export encrypted backup… saves a `.coffer` file in Documents; delete an item, then Vault → Import backup…, choose the file, and the item comes back.
- Private by design: sign in as another person and open Coffer; they see "Create your vault", not yours.

### Decisions
- **Single document instead of one data item per entry:** the passphrase change is then atomic (no half re-encrypted vault), and the stored shape is exactly the one on the card. The limit is the data API's 256 KB per item, roughly 300 to 500 entries. A full vault gives a plain message ("The vault is full…").
- **Clipboard clearing:** Coffer never triggers a clipboard-read permission prompt. If the browser already allows reading, it clears only when the clipboard still holds the copied secret. It keeps only a SHA-256 of the secret, never the secret itself. Otherwise it clears unless something else was copied in Studiolo since. If the browser blocks a write without a gesture (headless Chromium does), the clearing happens on the next click or key in Studiolo.
- **Idle:** "5 minutes idle" means no pointer, key or wheel activity anywhere in Studiolo, not only in the Coffer window.
- **No seed vault** for the demo account: a seeded vault would need a published passphrase.

### Gaps and known problems
- The server can see how many items there are and roughly how big each is (unavoidable without padding).
- Import adds items. It does not delete items that are missing from the backup.
- Clipboard clearing cannot reach copies made outside the browser while the page has no focus. It happens on the next interaction.
- "Cards" uses the `password` icon because the icon set has no card icon.

### Credits
- None. The word list, code and tests are original. WebCrypto is built into the browser.

### Requests
- None.
