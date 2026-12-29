# w10 os-tester-2: regression check of FEATURES.md lines 1 to 181

`main` at 99d0158, `PORT=18115 ./start.sh` with a fresh `DATA_DIR`, Chrome 1440×900 through agent-browser, signed in as demo / demo. Real clicks and keys. Numbers are the order of `- ` lines in FEATURES.md (1 = line 6, 181 = line 206). Screenshots: `/projects/sandbox/ops/shots/os-tester-2-w10/`.

## Lines that FAIL or need REWORD (exact current text)

```
(filled in below as found)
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

### Desktop (103 to 141)
- Studiolo menu: PASS (About Studiolo, Keyboard shortcuts, Lock screen, Sign out).
- Clock: PASS ("Tuesday, December 29, 2026 08:52:51 UTC", ticking).
- App Cabinet: REWORD. The shelves are now Work, Create, Connect, **Play** (Scacchi) and System; filter "reck" + Enter opened Reckoner; Escape closes.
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
