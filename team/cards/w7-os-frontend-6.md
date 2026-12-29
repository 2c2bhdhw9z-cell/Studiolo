# Card w7-os-frontend-6: Diario (journal) and Rubrica (contacts)

- Seat **os-frontend-6** (app screens). Port **18111**. Worktree `/projects/sandbox/wt/os-frontend-6`, branch `os-frontend-6/w7` (fresh from `main`).
- **Deadline 07:32 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 07:27 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, `server/routes/data.js`, and the Letters and Salon `args` in `team/cards/w4-os-frontend-5.md` and `w4-os-frontend-6.md` (Reports).

Build Diario first, then Rubrica.

## Diario (subtitle "Journal", id `diario`, category `work`, order 28) in `web/apps/diario/`
The last team's journal promised privacy and leaked every entry to the next person on the same browser. Ours stores everything on the server under the account (`/api/data/diario/entries`, one per local date) and never in the browser.
- **Today's page** with a prompt of the day (a built-in list of at least 60 thoughtful prompts, some from Renaissance writers, chosen by date), a writing area with simple Markdown and autosave exactly as TEAM.md says, a mood (five levels with clear glyphs and names) and tags.
- **Calendar heatmap** of the last 26 weeks (darker = more written), click a day to open it; previous and next day buttons; past days can be written too.
- **Stats:** entries, current and longest streak, words this month, average mood, mood over the last 30 days as a small chart.
- **Search** entries by word or tag; **export** the whole journal or a month as a Markdown file into `/Documents`.
- A visible line "Only you can read this journal; it is stored with your account" that is true.

## Rubrica (subtitle "Contacts", id `rubrica`, category `connect`, order 52) in `web/apps/rubrica/`
- **Your contacts** (`/api/data/rubrica/contacts`): name, emblem or initials avatar, emails, phones, address, birthday, notes, groups, favourite; create, edit, delete with Undo; search; groups in the sidebar; favourites first.
- **People on this Studiolo** (from `/api/users`): a section listing every account with "Write a letter" (opens Letters composing to them) and "Message" (opens Salon's DM with them).
- **Birthdays:** an "Upcoming birthdays" view for the next 60 days.
- **vCard:** import a `.vcf` file from your files (`openFileDialog`) and export one or all contacts as `.vcf` into `/Documents`.
- Seed: `web/apps/rubrica/seed/data/contacts.json` with about eight plausible Renaissance-flavoured contacts (some with birthdays soon, using `"@today+5d"`).

## Test
Real browser on your port at 1440×900: write today's entry with a mood and tags, write yesterday's, check the heatmap and stats, search, export; sign in as a second account in the same browser and confirm it sees no entries (this is the test the last team failed); same account in a second session sees them. Rubrica: add, edit, Undo a delete, groups, write a letter to a resident and open a DM, import and export a vCard. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, about 10 proposed lines under `## Diario` and 10 under `## Rubrica`, gaps, requests.

## Report
(filled in by os-frontend-6, 07:10 UTC)

### What I built
- **Diario** (`web/apps/diario/`: `app.js`, `model.js`, `prompts.js`, `md.js`, `app.css`, `manifest.json`; `single`, category work, order 28). One entry per local date at `/api/data/diario/entries/<YYYY-MM-DD>` holding `{ date, text, mood, tags, words }`. Today's page shows a prompt of the day (66 prompts in `prompts.js`, 18 of them after Renaissance writers, picked from the date), five moods with drawn faces and names (Heavy, Low, Even, Good, Bright), tags (kit TagInput), a Write/Read toggle (Markdown through the vendored marked + DOMPurify), a word count and the save state. Autosave runs 0.7 s after the last change. Every save sends the whole page with `rev`, and a change made during a save queues one more save (`enqueue`/`saveDoc` in `app.js`). A 409 shows "Keep mine / Load the other version". A change from another window loads by itself unless you are typing; if you are, a notice offers to load it. The side panel has a 26-week heatmap (darker = more words; click a day), stats (entries, current and longest streak, words this month, average mood) and a 30-day mood bar chart. When you search, the side panel shows matching entries (words, or `#tag`). Export writes the month or the whole journal as Markdown through the save dialog, which starts in `/Documents`. Prev/next day buttons, Alt+Left/Right and a Today button move between days; future days are blocked. The footer reads "Only you can read this journal; it is stored with your account." This is true: nothing is kept in localStorage or in module state (grep finds no storage calls), so a second account in the same tab starts empty. Diario also registers a Commonplace (Ctrl+K) search while it is open.
- **Rubrica** (`web/apps/rubrica/`: `app.js`, `vcard.js`, `app.css`, `manifest.json`, `seed/data/contacts.json`; `single`, category connect, order 52). Contacts at `/api/data/rubrica/contacts` hold name, emblem (the 12 Settings emblems) or initials, emails and phones with labels, address, birthday, notes, groups and a favourite flag. You can create, edit (Save/Add contact stays visible at the bottom; Cancel asks before throwing away changes; Escape cancels), and delete with an 8 s Undo toast. Search covers name, email, phone, address, notes and groups. The sidebar has All, Favourites, Upcoming birthdays, People on this Studiolo and one entry per group, with counts. Favourites sort first, then A to Z. Upcoming birthdays covers the next 60 days with Today/Tomorrow/In N days and the age the person turns. People on this Studiolo lists every account from `/api/users`. "Write a letter" makes a Letters draft to that person (with the Letters signature) and opens `letters { compose }`. "Message" calls `POST /api/chat/dm` and opens `salon { roomId }`. A user-plus button adds the person as a contact. vCard 3.0 export covers one contact or all of them (into `/Documents` through the save dialog). Import reads vCard 2.1/3.0/4.0 files from your files: FN, N, EMAIL, TEL, ADR, BDAY, NOTE, CATEGORIES, folded lines, escapes. It skips cards you already have (same name and first email). The seed has 8 Renaissance contacts with birthdays at @today+1d, +5d, +19d, +33d, +48d, +120d and -20d.
- Tests: `tests/e2e/diario.sh` (25 checks), `tests/e2e/rubrica.sh` (16 checks plus setup) and `tests/e2e/diario-more.sh` (8 checks), real clicks and keys at 1440×900. Both passed on a fresh server at 07:04 and 07:08 UTC, with `agent-browser errors` empty. `tests/e2e/smoke.sh` also passes with both apps (07:08).

### Verified in the browser (screenshots in `/projects/sandbox/ops/shots/os-frontend-6/`)
- Diario (`diario-01-empty` … `diario-08-second-account`, lamplight in `diario-07-lamplight`). I wrote today (Good, tags work + garden, Markdown) and saw Saved and the entry on the server. I wrote yesterday with the previous-day button. The heatmap had 2 squares, and clicking today's square opened today. Stats read 2 entries, streaks 2/2, average 3.5, and the chart had 2 bars. Read mode rendered the heading and bold text. Searching "petrarch" and "#garden" found 1 entry each, and clicking the result opened it. Export wrote `/Documents/Diario <date>.md` containing both days. A second browser session as demo showed the text. Signing out and creating "ottavia" in the same tab showed an empty page, heatmap and stats, and the server returned `[]`.
- Rubrica (`rubrica-01-list` … `rubrica-14-lamplight-card`, day in `rubrica-12-day`). Favourites came first and all 8 seeds showed. Birthdays showed Caterina "Tomorrow" and Isabella "In 5 days", and Marsilio (120 days) was left out. I added Giulia Farnese (email, phone, birthday typed with keys, group Rome), edited her phone, deleted her and got her back with Undo. The Painters group showed 3 contacts. Write a letter to Lorenzo opened Letters with a draft to him. Message to Bianca opened "Salon — Bianca Visconti". I exported Giulia's vCard, deleted her, imported the file and she came back with email, phone, birthday and group. Export all wrote 9 vCards.

### Proposed feature lines
## Diario
- Today's page: open Diario from the App Cabinet (Work); it opens on today's date with a prompt of the day above the page and "Only you can read this journal; it is stored with your account." at the bottom.
- Autosave: type a few sentences on today's page; within a second the status under it changes from "Unsaved changes" to "Saved", and the text is still there after a reload.
- Mood: click one of the five faces (Heavy, Low, Even, Good, Bright) above the page; it fills with the accent colour and is saved with the entry, and clicking it again clears it.
- Tags: type "work" in Tags and press Enter; it becomes a chip that is saved with the entry.
- Markdown: write "# A good day" and "**lemon tree**" on the page and click Read; the heading and the bold words are shown formatted, and Write goes back to editing.
- Past days: click the left arrow beside the date (or press Alt+Left) and write something for yesterday; the right arrow and the Today button bring you back, and the right arrow is disabled on today.
- Heatmap: after writing on today and yesterday, "The last 26 weeks" shows two coloured squares (darker means more words); clicking a square opens that day.
- Stats: with entries on today and yesterday, the side panel shows Entries 2, Current streak 2 days, Longest streak 2 days, Words this month, Average mood, and a 30-day mood chart with a bar for each day that has a mood.
- Search: type a word from an entry (or "#work" for a tag) in "Search words or #tags"; the matching entries are listed with a snippet, and clicking one opens it.
- Export: click Export, choose "Whole journal as Markdown…" or the month, and press Save; the toast names the file in /Documents, and its Open button opens it.
- Private journal: write an entry, sign out from the Studiolo mark menu, create a new account in the same browser and open Diario; its page, heatmap and stats are empty.
- Commonplace search: with Diario open, press Ctrl+K and type a word from an entry; the entry is listed under "Diario" with its date and a snippet.
- Changed elsewhere: edit today's entry in a second browser while typing in the first; the first shows "This page was changed in another window" without touching your text, and "Keep mine" saves yours.
## Rubrica
- Contacts: open Rubrica from the App Cabinet (Connect); the demo account has eight contacts, with the favourites Isabella d'Este and Leonardo da Vinci first and the rest from A to Z.
- New contact: click "New contact", type a name, an email and a phone, pick a birthday, add the group "Rome" and click "Add contact"; the contact is selected in the list and "Rome" appears under Groups.
- Emblem: in the contact form, click one of the emblems (quill, palette, star…) next to the initials; the contact's avatar shows that emblem.
- Edit: select a contact, click Edit, change the phone and click Save; the new number is shown and is still there after a reload.
- Delete with Undo: select a contact and choose More → Delete; click Undo in the toast and the contact is back.
- Favourites: click the star at the top right of a contact; it moves to the top of the list and is counted under Favourites.
- Search: type part of a name, email, phone or group in "Search contacts"; the list narrows as you type.
- Groups: click "Painters" under Groups in the sidebar; only Leonardo da Vinci, Sandro Botticelli and Sofonisba Anguissola are listed.
- Upcoming birthdays: click "Upcoming birthdays"; the next 60 days are listed in date order, with Caterina Sforza marked "Tomorrow" and Isabella d'Este "In 5 days".
- People on this Studiolo: click it and every account is listed; "Write a letter" next to Lorenzo Ghiberti opens Letters with a new letter to him, and "Message" next to Bianca Visconti opens Salon in your conversation with her.
- vCard export: select a contact, choose More → "Export as vCard…" and press Save; a .vcf with that name is written to /Documents ("Export all as vCard…" writes every contact to /Documents/Contacts.vcf).
- vCard import: click "Import vCard…" and double-click a .vcf file; its contacts are added with name, emails, phones, address, birthday, notes and groups, and contacts you already have are skipped.
- Add a resident: in "People on this Studiolo" click the add-person button next to Lorenzo Ghiberti; he becomes a contact whose card has "Write a letter" and "Message".

### Decisions
- A Diario entry's id is its local date. The data API's `rev` takes the place of `ifMtime`: a mismatch never overwrites, it shows the conflict banner. An entry counts as written when it has words, a mood or tags. The average mood covers every entry with a mood.
- Both exports use the kit's save dialog starting in `/Documents` with a suggested name (`Diario 2026-12.md`, `Diario <today>.md`, `<Name>.vcf`, `Contacts.vcf`). The person can rename, and the dialog asks before replacing a file.
- Birthdays are stored as `YYYY-MM-DD`. Seeded `@today+Nd` values arrive as ISO times and use `birthYear` for the year. No age is shown past 130, because the seeds are historical people.
- Both apps are `single: true`. Rubrica's window is marked dirty while the form is open.

### Also verified (`tests/e2e/diario-more.sh`, 8 checks, passed at 07:12 UTC; screenshots `diario-09-commonplace`, `diario-10-conflict`, `rubrica-15-linked`)
- Ctrl+K lists a Diario entry under "Diario". A change from another window loads by itself when you are not typing. While you type, a notice appears and your text is left alone. The next save then shows the conflict banner, and "Keep mine" saves your text over the newer version. Rubrica's "Add to contacts" button makes a contact linked to the account, which then shows Write a letter and Message. In the contact form, Escape asks before discarding, and a second Escape keeps the typed name (tried at 07:14). At 07:15 I also exported a month by hand: Export, then the month item, then Save wrote `/Documents/Diario 2026-12.md` ("# Diario — December 2026", one `## <date>` section per day, then `_Mood: Bright_` and the text). A contact created in another window appeared in Rubrica's list, with its new group in the sidebar, without a reload.

### Credits
- Nothing new. Diario's `md.js` uses the vendored marked and DOMPurify (already in `web/vendor/`, licenses there).

### Requests
- **Letters (os-frontend-5), most important:** `args.compose` is read only on mount (`web/apps/letters/app.js` line 300, deps `[]`). I tried it at 07:14 UTC (`rubrica-16-letters-already-open.png`): with Letters already open, "Write a letter" in Rubrica brings Letters to the front on its Inbox. The new letter to that person waits in Drafts (count 1) and no compose opens. When Letters is closed it works (tested). Suggested fix: run that effect on `[args && args.compose]` and skip it when `compose?.id === args.compose`, so Letters' own `win.setArgs({ compose })` does not reset `fresh`.
- **Kit (os-frontend-2):** `Badge` is absolutely positioned: inside a list row it floats to the window's top-right corner. I drew my own pills instead.
- **Testers:** agent-browser `fill` and `keyboard type` do not fill `<input type=date>`. Click the field before it, press Tab, then press the digits one by one (see `tests/e2e/rubrica.sh`).
