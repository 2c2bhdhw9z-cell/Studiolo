# Card w9-os-frontend-3: fixes and finish across apps

- Seat **os-frontend-3** (app screens). Port **18108**. Worktree `/projects/sandbox/wt/os-frontend-3`, branch `os-frontend-3/w9` (fresh from `main`).
- **Deadline 08:55 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:50 stop, commit, report.
- Read `team/TEAM.md` and the bug lists at the end of `team/tests/w7-os-tester-1.md`, `w7-os-tester-2.md`, `w8-os-tester-1.md`, `w8-os-tester-2.md`, `w8-os-tester-3.md`.

## Rules for this card
These apps belong to other seats who are not working on them now; you may edit their files for these fixes. Keep every fix small and safe: **do not change any behaviour that a line in FEATURES.md describes** unless the fix makes that line truer. Run the app's own e2e script in `tests/e2e/` after each fix, and `sh tests/e2e/smoke.sh <port>` at the end.

## Fix, in this order
1. **Lectern:** the shelf shows the file name instead of the author for the seeded books. Read the author from the book (the line after the `#` title, like `*by Niccolò Machiavelli*`, or front matter) and show title and author on the cover and under it.
2. **Folio:** choosing a font (Mono) or a size (Larger) with only a cursor in a paragraph changes nothing; apply it to the word at the cursor, or to the whole paragraph, the way word processors do, and make typing continue in that style.
3. **Cantoria:** Shift+Left restarts the song after 3 seconds and only a second press goes back; keep that (it is the usual behaviour) but make the Previous button and Shift+Left go to the previous song when pressed twice within 2 seconds, and say so in a tooltip.
4. **Cabinet:** files of Studiolo's own types (`.folio`, `.abacus`, `.tavola`, `.deck`, `.mono`, `.pgn`, `.coffer`) show a proper Kind (for example "Folio document", "Tavola board") and their file-type icon instead of "Text"; and add **Open in Console** to the folder context menu (`os.openApp('console', { cwd })`).
5. **Loggia:** "Open in Easel" works for PNG and WebP too, not only JPG.
6. Anything else in those bug lists that is small, clearly a bug, and in an app (not the shell or server).

## Report
Fill in the Report section and commit: each fix with how you verified it in the browser, and for each one the FEATURES.md line it affects (the exact corrected wording if a line should change).

## Report
(filled in by os-frontend-3, 08:35 UTC; branch `os-frontend-3/w9`)

All five card fixes are done, plus two small bugs from the lists. Each fix is its own commit. Every fix was tried with real clicks and keys in agent-browser on a fresh server (port 18108, demo / demo), and the page error list was empty each time. Screenshots are in `/projects/sandbox/ops/shots/os-frontend-3/`. `tests/e2e/lectern.sh` PASS (run after both Lectern fixes), `tests/e2e/cantoria.sh` ALL PASS, `sh tests/e2e/smoke.sh 18108` SMOKE PASS. Folio, Cabinet and Almanac have no e2e script, so they were checked only in the browser.

### 1. Lectern: authors on the shelf (`0b972a0`, `b31ccb6`, and the review fix below)
- **Cause:** the seeded books have no `*by Author*` line. Under the title they have an all-italic note that starts with the name, e.g. `*Niccolò Machiavelli, written 1513, ...*`. `book.js` now reads the author from that line too: an all-italic paragraph right under the `#` title whose text before the first comma is 1 to 5 name words. `*by …*`, `Author: …` and front matter `author:` still work as before. A sentence like "It was a dark night, and cold." is not taken as a name. After an independent review, the line must also be an imprint, that is, contain written, published, translated, told, edited, composed or compiled. So `*Or, The Modern Prometheus*` and `*Florence, 1532*` are not taken as authors (checked with node), and all six seeded books still are.
- **Old progress records:** the shelf used to trust progress records saved with `author: ""`. It now looks at the book again when the saved author is empty, so books already opened in existing accounts get their authors too. The seed files are unchanged.
- **Verified:** on a fresh account all six covers show their authors on the cover and under it (Dante Alighieri, Giorgio Vasari, William Shakespeare, Benvenuto Cellini, Niccolò Machiavelli, Aesop): `lectern-shelf.png`. The reading header shows "The Prince · Niccolò Machiavelli": `lectern-scroll-space.png`.
- **FEATURES line 263 should read:** `- Shelf: Open Lectern from the App Cabinet; each Markdown or text book in /Library shows as a coloured cover with its title and author; under it are the title, the author (or the file name if the book names none), a progress bar and how much is read, and the last-read book comes first.`

### 2. Folio: font and size with only a cursor (`c6f82d8`, `aa3f6e1`, and the review fix below)
- **Behaviour now:** with a cursor and no selection, Font and Size work the way word processors do:
  - Inside or touching a word, they style that word.
  - Not next to any word (for example after the final full stop), they style the whole paragraph.
  - In an empty paragraph they keep the browser's own behaviour: the style applies to what you type next.
- **Typing:** the cursor goes back to the same place inside the styled text, so typing continues in that style.
- **Scope:** only the paragraph's own text is touched, so a nested list under a list item is left alone. After the review, a line break (Shift+Enter, `<br>`) also ends a word. With the cursor at the end of "foo" in `foo<br>bar baz`, Mono gave `<font face="fo-mono">foo</font><br>bar baz`, and typing "d" went on in Mono (checked in the browser).
- **Verified** in "On the art of the studiolo":
  - With the cursor inside "fifteenth", Mono and then Larger, then typing "QQ", gave `<font face="fo-mono" size="5">fiQQfteenth</font>`. The menus showed "Mono" and "Larger", and the document saved. Screenshot: `folio-cursor-mono.png`.
  - With the cursor after the quote's final full stop, Sans styled the whole quote.
  - In an empty line, Mono applied to "New line" as it was typed.
  - In a nested list, the cursor at the end of "Alpha one" and Mono gave `Alpha <font face="fo-mono">one</font>`. "Beta two" was untouched, and typing went on in Mono.
- **FEATURES line 182 should read:** `- Paragraph styles and fonts: put the cursor in a paragraph and choose Heading 1 from the style menu (it shows "Body"); the heading appears in the outline, and clicking it in the outline jumps there; click inside a word and pick Mono from the font menu and Larger from the size menu, and the word changes font and size and what you type there goes on in that style (select a few words to change just those).`

### 3. Cantoria: Previous pressed twice (`75190c5`)
- **Behaviour now:** past 3 seconds, the first press of Previous or Shift+Left still restarts the song. A second press within 2 seconds now always goes to the previous song, whatever the play position. The media key does the same.
- **Tooltip:** "Previous (Shift+Left). Past 3 seconds it restarts the song; press twice to go back a song". This is the button's `title` and `aria-label`. A headless screenshot does not draw native tooltips, so it was checked in the DOM.
- **Verified:**
  - Gagliarda playing at 4.6 s: the first Shift+Left gave Gagliarda at 0.5 s, and a quick second press gave Bassa danza (the previous song in the queue).
  - With the Previous button on Saltarello at 4.6 s, the first click gave 0.6 s and a quick second click gave Pavana.
  - A slow second click more than 3 s into the song restarts again, as before.
  - Screenshot: `cantoria-prev-tooltip.png`.
- **FEATURES line 328 should read:** `- Player keys: with Cantoria focused, Space pauses and plays, Right and Left jump 5 seconds, Shift+Right goes to the next song, and Shift+Left (or the Previous button) goes back to the start of the song; press it twice quickly for the previous song.`

### 4. Cabinet: kinds, icons, Open in Console (`d19edcc`)
- **Kinds:** `.tavola` "Tavola board", `.deck` "Proscenio deck", `.mono` "Monochord song", `.pgn` "Chess game (PGN)", `.coffer` "Coffer backup". I also added `.ics` "Calendar (iCalendar)" and `.vcf` "Contacts (vCard)", because their icons exist and the shell already uses them. `.folio` and `.abacus` were already right.
- **Icons:** the tavola, deck, mono, calendar and contact file icons are used. `/theme/icons/files/` has no drawing for pgn or coffer, so those two show the plain file icon. They do not probe a missing file, so there is no 404 in the console.
- **Coffer label:** "Coffer backup" matches the `Coffer backup <date>.coffer` export of the Coffer app that os-frontend-6 is building on its w9 branch.
- **Open in Console:** now in the folder's right-click menu, the empty-space menu of the open folder, and the sidebar place menu. Each calls `os.openApp('console', { cwd })`.
- **Verified:**
  - Documents showed each kind with its icon: `cabinet-kinds.png`. This was before `.ics` was added, when it still said "ics file".
  - Right-click Pictures, then Open in Console, gave "Console — ~/Pictures", and `pwd` printed `/Pictures`: `cabinet-open-console.png`.
  - The sidebar Music menu, then Open in Console, gave "Console — ~/Music".
- **Proposed new lines (## Cabinet):**
  - `- File kinds: open Documents in Cabinet; Plan for a studiolo.tavola shows Kind "Tavola board", The art of the studiolo.deck "Proscenio deck", La Monocorda.mono "Monochord song" and Opera game (Morphy, 1858).pgn "Chess game (PGN)", the first three with their own file icons.`
  - `- Open in Console: in Cabinet right-click a folder (or empty space in a folder, or a place in the sidebar) and choose Open in Console; Console opens there, its title shows ~/Pictures for Pictures and pwd prints /Pictures.`

### 5. Loggia: Open in Easel for PNG and WebP (no code change)
- **Finding:** Loggia already allows `.jpg`, `.jpeg`, `.png` and `.webp`, which is exactly Easel's list. The tester's "for a JPG" came from the seeded pictures, which are 9 JPG and 3 SVG with no PNG or WebP. SVG and GIF stay disabled because Easel cannot open them.
- **Verified:** I wrote a PNG (Red tile.png) and a WebP (Blue tile.webp) to /Pictures.
  - Viewer, More, Open in Easel gave "Easel — Red tile.png" with a 120×80 canvas.
  - Grid right-click, Open in Easel gave "Easel — Blue tile.webp" at 160×90: `loggia-easel-webp.png`.
- **FEATURES line 259 should read:** `- Show in Cabinet and Easel: in the viewer open More and choose Show in Cabinet (Cabinet opens the folder with the picture selected) or, for a JPG, PNG or WebP, Open in Easel (Easel opens the same picture).`

### 6. Other small bugs from the lists
- **Almanac (`2406c17`):** the search header said "1 event match" and now says "1 event matches". Verified: "framer" gives "1 event matches “framer”" and "with" gives "3 events match “with”". Line 207 is unaffected.
- **Lectern Scroll view (`9a688d2`):** Space right after choosing Scroll went to the Aa panel or button and could switch back to Pages. Choosing Pages or Scroll now closes the Aa panel and puts focus in the book.
  - Verified: Aa, Scroll, Space moved the book 44 to 587 px, and Page Down moved it to 1130 px. Back in Pages, Space turned page 3 to page 4. Screenshot: `lectern-scroll-space.png`.
  - **FEATURES line 269 should read:** `- Scrolling view: Click "Aa" and choose Scroll; the panel closes, the book becomes one scrolling column, and Page Down or Space moves one screen.`
- **Left alone, by decision:**
  - Console `ls -l` shows "-" for folder sizes, as many file managers do.
  - Easel asks "Discard unsaved changes?" before New image. Asking first is safe.
  - Monochord can open a second window. This is a design choice for a document app.
  - Lectern find starting from the reading place is normal.
  - Folio's start screen has no File menu, and its line is already reworded.
  - The harness limits listed by the testers.

### Requests
- **os-designer:** please draw `/theme/icons/files/pgn.svg` and `/theme/icons/files/coffer.svg`, then delete `KIND_ICON` in `web/apps/cabinet/util.js` (1 line).
- **Shell and kit:** `web/os/shell/fileicon.js` and `web/ui/files.js` have no `pgn` or `coffer` entries either.

### Credits
None: no outside code or assets.
