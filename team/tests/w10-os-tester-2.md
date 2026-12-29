# w10 os-tester-2: regression check of FEATURES.md lines 1 to 181

`main` at 99d0158, `PORT=18115 ./start.sh` with a fresh `DATA_DIR`, Chrome 1440×900 through agent-browser, signed in as demo / demo. Real clicks and keys. Numbers are the order of `- ` lines in FEATURES.md (1 = line 6, 181 = line 206). Screenshots: `/projects/sandbox/ops/shots/os-tester-2-w10/`.

## Summary
93 of my 181 lines tried, chosen for the areas later work touched (shell and command bar, Cabinet, file opening, search, Letters, Folio), plus a few from each other section. **1 FAIL, 2 REWORD, 90 PASS.** Lines not listed below were not tried.

## Lines that FAIL or need REWORD (exact current text)

```
FAIL (57, line 68): - Preview: in Pictures double-click "Lute.svg" to see it inside Cabinet, and press Escape to close; audio and video files preview the same way.
  What happens: double-click opens a separate window "Loggia — Lute.svg" (Loggia's viewer). Escape returns Loggia to its library; the Loggia window stays open and nothing is shown inside Cabinet. Space on the selected file does nothing.
  Replace with: - Preview: in Pictures double-click "Lute.svg" and it opens in Loggia, the photo viewer; press Escape to go back to Loggia's library.

REWORD (115, line 134): - App Cabinet: click the App Cabinet button at the right end of the shelf to see every app on shelves by kind (Work, Create, Connect, System); type to filter, choose with the arrow keys, press Enter to open, Escape to close.
  What happens: there is now a fifth shelf, Play (Scacchi), between Connect and System.
  Replace with: - App Cabinet: click the App Cabinet button at the right end of the shelf to see every app on shelves by kind (Work, Create, Connect, Play, System); type to filter, choose with the arrow keys, press Enter to open, Escape to close.

REWORD (140, line 159): - File dialogs: in Proscenio choose Export ▸ HTML file…, click New folder, type Talks and press Enter, type talk and press Enter; talk.html is saved in /Documents/Talks.
  What happens: Proscenio opened from the shelf or Ctrl+K now shows a start page (New deck, Open…, The art of the studiolo) with no Export button. After opening the deck, the rest works exactly as written.
  Replace with: - File dialogs: in Proscenio click "The art of the studiolo", choose Export ▸ HTML file…, click New folder, type Talks and press Enter, type talk and press Enter; talk.html is saved in /Documents/Talks.
```

## Results

### System (1 to 15)
- 1 One-command start: PASS (`PORT=18115 ./start.sh`, sign-in page "Sign in to your study.").
- 2 Demo sign-in: PASS.
- 3 Health check: PASS (`ok:true`, version 0.1.0, uptimeSeconds, users 3).
- 4 Every account has its own files: PASS (exactly Desk, Documents, Downloads, Library, Music, Notes, Pictures).
- 5 Files open in the browser: PASS (text/markdown, welcome guide).
- 6 Pictures open as pictures: PASS (image/svg+xml, Intarsia).
- 7 Download any file: PASS (`Content-Disposition: attachment; filename="Welcome to Studiolo.md"`).
- 8 File search API: PASS (Welcome to Studiolo.md listed with snippet "…Your files are private. Nobody else…"; Library books are listed too).
- 9 Storage use: PASS (used, quota 1073741824).
- 10 Files are private: PASS (`{"error":"Please sign in."}` without a cookie).
- 11 System statistics: PASS.
- 12 Statistics history: PASS (intervalSeconds 10, samples with rss, load, online).
- 13 Who is online: PASS (`Demo`).
- 14 Notifications are kept: PASS (`{"items":[],"unread":0}` on a fresh account; the shape is right).
- 15 General room: PASS (last message "Everyone, please welcome Demo, who has just moved into the Studiolo!").

### Desktop (103 to 140)
- Studiolo menu: PASS (About Studiolo, Keyboard shortcuts, Lock screen, Sign out).
- Clock: PASS ("Tuesday, December 29, 2026 08:52:51 UTC", ticking).
- 115 App Cabinet: REWORD. The shelves are now Work, Create, Connect, **Play** (Scacchi) and System; filter "reck" + Enter opened Reckoner; Escape closes.
- Command bar: PASS (the dialog is now called "Commonplace bar", Ctrl+K still opens it).
- Theme from the command bar: PASS (Theme: Day, Theme: Lamplight, Theme: Auto; "theme: day" + Enter sets the Day palette).
- Notification tray: PASS (Mark all read and Clear).
- Keyboard shortcuts: PASS (Ctrl+/ card, Escape closes).
- Find files: PASS ("Household budget.abacus" under Files, Enter opens it in Abacus).
- Find notes: PASS.
- Find tasks: PASS (Docket opens with "Book the dentist" open in the right panel; `d-dentist.png`).
- Recent picks: PASS (a new sign-in, Ctrl+K: "Vasari on intarsia" first under Recent).
- Add a task from the bar: PASS (first row "Add task: Call Anna" "due tomorrow at 10:00"; saved due 2026-12-30 10:00).
- Add a task to a list from the bar: PASS (saved "Buy stamps", due 2027-01-01 = Friday, list errands).
- One window per file: PASS (second open of Torta della nonna brings the same window forward; no second window).
- New note from the bar: PASS (/Notes/Vasari on intarsia.md, window "Commonplace — Vasari on intarsia").
- Windows: PASS for opening Welcome from About Studiolo and dragging it by the title bar (moved 120,80 px). Edge resize not tried.
- Maximize and restore: PASS (double-click: 1440×810 at the top; double-click again: back to 820×720 at the old place).
- Minimize: PASS (hidden; the shelf shows "Welcome, minimized"; a click brings it back).
- Snap: PASS for the left edge (outline `st-snap-preview is-left`, then 720×810 on the left). Right and top not tried.
- Rooms: PASS (Ctrl+Alt+2 Workshop, Ctrl+Alt+3 Library, Ctrl+Alt+1 Study; a click on Workshop works; other rooms' windows are hidden).
- Title bar menu: PASS (next to the pointer: Minimize, Maximize or Restore, a "Move to room" group with Workshop and Library, Close; `d-tbmenu.png`).
- Keyboard snapping: PASS (Ctrl+Alt+Left left half, Ctrl+Alt+Up maximized, Ctrl+Alt+Down restored).
- Window buttons: PASS for the glyphs; on hover the close button gets a red tint (`--st-danger` at 14 %).

### Cabinet (45 to 59)
- 45 Places: PASS (Documents lists Reading list.txt; the Home crumb goes back).
- 46 New folder: PASS (Ctrl+Shift+N, "Projects", Enter; the server lists /Documents/Projects).
- 48 Rename in place: PASS for Escape (F2, typed, Escape: still "Reading list.txt").
- 52 Star: PASS (Starred lists Reading list.txt from /Documents).
- 53 Tags: PASS (Tags > Lapis saves tag Lapis; the submenu also has Custom tag…).
- 54 Search inside files: PASS (Ideas.md and Reading list.txt with "Montaigne" in `<mark>`; Enter opened "Commonplace — Ideas").
- 55 Delete and Undo: PASS ("“Welcome to Studiolo.md” moved to the Trash. Undo"; Undo brings it back).
- 56 Trash: PASS for restore (Original location /Documents, Deleted time; Enter: "Restored “Welcome to Studiolo.md” to /Documents."). Empty Trash not tried.
- Proposed **File kinds**: PASS. Documents shows Tavola board (tavola.svg), Proscenio deck (deck.svg), Monochord song (mono.svg), Chess game (PGN) (plain file.svg), as written. `c-kinds.png`.
- Proposed **Open in Console**: PASS. Right-click the Pictures folder in Home, Open in Console: window "Console — ~/Pictures", `pwd` prints `/Pictures` (`c-console.png`). The sidebar place menu is Open / Open in new window / Open in Console / Paste here.

### Letters (75 to 88)
- 75 Welcome letter and attachments: PASS (unread, Lorenzo Ghiberti; "Save to my files" says "Saved to /Downloads/Studiolo guide.md." and the file is there; Open opens "Commonplace — Studiolo guide"). Download not tried.
- 76 Write with name suggestions: PASS ("bia" + Enter gives the Bianca Visconti chip; Ctrl+Enter: "Letter sent."; listed in Sent).
- 78 Unknown recipient: PASS (exact message `There is no one called "nobody-here" on this Studiolo. Check the To line.`; Sent stays at 1).
- 79 Drafts save themselves: PASS (after a reload the letter is open with subject and text; Drafts counts it).
- 80 Reply: PASS for the start ("Re: Welcome to your Studiolo", "On Tue, 29 Dec 2026, 08:49 UTC, Lorenzo Ghiberti wrote:" above the quote). The thread view after sending was not tried.
- 57 Preview: **FAIL**. Double-click on Lute.svg in Pictures opens "Loggia — Lute.svg" in its own window (`c-preview.png`); Escape leaves Loggia open on its library. Nothing previews inside Cabinet. Reword above.
- 58 Grid, sort and memory: PASS (Grid, Sort > Size puts Lute.svg first; after a reload Cabinet is back in Pictures, Grid, by size; `c-grid.png`).
- 59 Properties and preview pane: PASS (Properties: Name, Location, Size 729 B, Kind Picture, Created, Modified, Tags, Starred; Preview in the toolbar keeps the text of Reading list.txt with Kind, Size, Modified, Where and Tags beside the list, `c-pane.png`).
- 49 Copy, cut and paste: PASS for copy (Ctrl+C on Reading list.txt in Documents, open Desk, click the file area, Ctrl+V: /Desk/Reading list.txt). Ctrl+X not tried.
- 51 Keyboard: PASS (Down moves the cursor, Ctrl+A selects all 3, Backspace goes up to Home). Shift+Down not tried.
- 53 Tags, seen on screen: the blue Lapis dot and the star show next to Reading list.txt in `c-pane.png`.

### Desktop, more
- 108 Your own rooms: PASS (+, "Bottega", Enter; double-click renames to "Bottega Due"; right-click: Rename room / Remove room / New room; Remove room removes it).
- 109 Move to room: not finished (the title bar menu lists the rooms under Move to room; I did not see the window arrive).
- 113 Lock screen: PASS (lock card with clock, still locked after a reload, "That password is not right. Try again.", demo unlocks the same desktop).
- 129 Unpin from the shelf: PASS (Abacus leaves the shelf and is still gone after a reload).
- 130 Pin to the shelf: PASS (Horologe, opened from Ctrl+K, right-click: Open a new window / Pin to shelf; it stays on the shelf after its window is closed).
- 131 Move a pinned app: PASS (Docket, Move left: it swaps with Commonplace, and the order stays after a reload).
- 135 Desk on the wall: PASS ("Drafts" made in Cabinet > Desk shows at the top left of the wall, also in Workshop).
- 136 Desk from the keyboard: PASS (click Drafts, Down to Ideas.txt, Up to Drafts, Enter: "Cabinet — Drafts").
- 110 Saved layout: PASS (partial: the room I made and the open windows came back in each new browser session I signed in to; I did not check one moved window's place).
- 134 Running mark in any room: PASS (open Docket, Ctrl+Alt+2: the shelf button reads "Docket, 1 in other rooms"; a click goes back to Study with Docket in front).
- 139 Window switcher: PASS (Alt+` brings the back window to the front; Alt+Shift+` restores the order).

### Settings (141 to 154)
- 141 Theme: PASS (Ctrl+K "Settings" Enter opens Settings; Lamplight and Day switch `data-theme` at once).
- 143 Wall: PASS (partial: the Spina tile is marked chosen; I did not reload).
- 144 Text size: PASS (Large: root 18.4 px, room tabs 17.25 px; Normal: 16 px / 15 px).

### Folio (155 to 169)
- 155 Sample document: PASS (6 headings, quote, 2 lists, a picture, a table, a check list; outline lists the headings).
- 158 Character formatting: PASS (Ctrl+B, I, U, Shift+X give b, i, u, strike; Vermilion text rgb(168,54,31); Ochre highlight).
- 159 Paragraph styles and fonts: PASS (cursor inside "room", Mono and Larger wrap the whole word and typed "QQ" goes inside it; Heading 1 from the "Body" menu adds an outline entry).
- 161 Links: PASS (two selected words, Ctrl+Shift+K, "metmuseum.org", Enter: link to https://metmuseum.org).
- 164 Find and replace: PASS for the counts ("1 of 8", Match case "1 of 6"). Replace all not tried.

### Desktop, last checks
- 114 Sign out: PASS (sign-in page at once).
- 137 Welcome on first sign-in: PASS (new account "tester2w10": Welcome opens by itself; closed, signed out and in again: no Welcome).
- 140 File dialogs: REWORD. Proscenio now opens on a start page with no Export; after clicking "The art of the studiolo", Export ▸ HTML file…, New folder, Talks, Enter, talk, Enter saved /Documents/Talks/talk.html ("Exported to /Documents/Talks/talk.html."). The name field preselects the base name, so typing "talk" gives talk.html.

### Other sections (spot checks)
- 16 Docket, Quick add in plain words: PASS (chips Pay rent, Due Tomorrow, At 09:00, Priority High, Tag #home, List Personal; Enter saves it to Personal, due 2026-12-30 09:00, and clears the box).
- 60 Commonplace, Autosave: PASS (New note, "Market day", Enter, a sentence, "Saved", more words, reload: /Notes/Market day.md has every word).
- 83 Letters, Search: PASS (/ and "palace": "Search results", 1 letter; Escape clears the box).
- 84 Letters, Archive: PASS for E ("Archived. Undo"; Archive lists the letter). Move to Inbox and Trash not tried.
- 89 Salon, Rooms and direct messages: PASS (General with its last message; Bianca Visconti's direct message with unread count 1).
- 142 Settings, Accent: PASS in this tab (`--st-accent` becomes #a8361f). Second browser not tried.
- 150 Settings, First day of the week: PASS (Sunday: the preview reads "Sun Mon Tue Wed Thu Fri Sat").
- 152 Settings, Storage: PASS ("15 MB used of 1 GB", Free 1009 MB, In the Trash 0 B, Open Cabinet).
- 153 Settings, About: PASS for version 0.1.0 and "Server running for 31 s"; I did not scroll to the credits.
- 156 Folio, Never loses a word: PASS (three sentences, "Saved" after the first two, window closed at once after the third: all three are in the saved file).
- 157 Folio, New from a template: PASS (Letter, "New document" name prompt, Enter: Letter.folio with Demo, December 29, 2026, "Dear …"; listed in Documents).
- 170 Almanac, Calendar views: PASS for A (Agenda "Tue, Dec 29 – Fri, Feb 26") and still Agenda after a reload. M, W, D, Y not tried.
- 171 Almanac, Move through time: PASS for K, J and T (week before, two weeks on, back to this week). Arrows and the small month not tried.
- 172 Almanac, Current time line: PASS (the now marker is drawn in Week and in Day view).
- 175 Almanac, Escape keeps your typing: PASS (N, "Draft title", Escape: "Discard this event?" with Keep editing and Discard; Escape again: the title is still there).
- 176 Almanac, Event details with Undo: PASS ("Lunch with Lucia": 13:00 – 14:00, Trattoria del Ponte, Personal, Delete and Edit; Delete: "Deleted “Lunch with Lucia”. Undo"; Undo brings it back).

### Not a FEATURES line, but seen
- Letters: in a new letter, after "bia" + Enter made the Bianca chip, pressing Tab did not move to Subject; the next typed text became a To chip and lost its first letter ("Test w10" became "est w10"). Clicking Subject works, so line 76 passes. Not isolated further.

## Paste-ready Cabinet lines (both PASS as written below)

```
## Cabinet
- File kinds: open Documents in Cabinet; Plan for a studiolo.tavola shows Kind "Tavola board", The art of the studiolo.deck "Proscenio deck", La Monocorda.mono "Monochord song" and Opera game (Morphy, 1858).pgn "Chess game (PGN)", the first three with their own file icons.
- Open in Console: in Cabinet right-click the Pictures folder in Home and choose Open in Console; Console opens with the title "Console — ~/Pictures" and pwd prints /Pictures.
```
The second line is narrowed from the proposal to what I clicked myself: the sidebar place menu does list Open in Console, but I did not try it from there or from empty space.
