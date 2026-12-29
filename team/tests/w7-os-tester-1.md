# w7-os-tester-1: Folio and Almanac lines, tested in a real browser

- Tester: os-tester-1, 06:40 to 07:25 UTC, 2026-12-29. Build: `main` at 456d178 (branch `os-tester-1/w7`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser at 1440x900, browser zone UTC (one run with `TZ=Asia/Tokyo`). The theme was Lamplight before 07:00 and Day after it (Auto).
- Accounts: demo / demo in four sessions (`t1f`, `t1a`, `t1r`, `t1s`, `t1u`), plus "otto", made with "Create an account".
- Method: real clicks, double-clicks, pointer drags (`mouse move/down/up`) and keys (`press`, `keyboard type`). `eval` only read state (DOM, rects, selection, GET requests) or scrolled a scroller so a target row was visible.
- Ports: 18114 (Folio), plus 28114 and 38114 for Almanac runs that ran at the same time (not seat ports, and they were free).
- Scripts and logs: `/projects/sandbox/ops/os-tester-1/w7/` (`lib7.sh`, `f1.sh` to `f9.sh`, `a1.sh` to `a9.sh`, and a `.log` for each). Screenshots: `/projects/sandbox/ops/shots/os-tester-1/w7/`. `agent-browser errors` was empty in every session of every run.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = could not be done as written. **UNTESTED** = could not be tried here.

**Totals: 24 PASS, 6 REWORD, 0 FAIL, 1 UNTESTED** (Folio 11 / 4 / 0 / 1 untested; Almanac 13 / 2 / 0). Judge checks: 6 PASS.

## Folio (w4-os-frontend-4)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Sample document | PASS | f01-start, f02-sample, f06-sample-img, f07-sample-table | Folio is on the shelf; its start screen lists "On the art of the studiolo" under Recent documents. The document has 1 title, headings, a quote, 2 lists, the star picture, a table and a 4-item check list. The outline lists the 6 headings. |
| 2 | Never loses a word | PASS | f03-closed, f04-ctrlk, f05-reopened | Clicked after the last letter of the subtitle, typed, waited for "Saved", typed, waited, typed and clicked Close at once. Ctrl+K "On the art" Enter reopened it with all three sentences, and the server file had all three. |
| 3 | New from a template | REWORD | f01-start, f08-letter-prompt, f09-letter, f42-cabinet | Folio opened from the shelf shows its start screen, which has no File menu (File appears only once a document is open). Clicking "Letter" on the start screen, or File → New document → Letter inside a document, asks for the name ("Letter"); Enter opened "Demo", the address lines, "December 29, 2026", "Dear …," and "Yours sincerely, Demo". Cabinet → Documents listed Letter.folio. |
| 4 | Character formatting | PASS | f10-format, f11-format-reload | "first" was selected with Ctrl+Shift+→. Ctrl+B, I, U, Ctrl+Shift+X gave b, i, u, strike. Colour → Vermilion and Highlight → Ochre. After a reload all six were still there. |
| 5 | Paragraph styles and fonts | REWORD | f12-heading, f17-mono-cursor, f18-mono-selection | The style menu showed "Body"; Heading 1 made the paragraph a heading, it appeared in the outline, and clicking it there (after scrolling to the end) brought it to the top with the cursor in it. With only a cursor in the paragraph, Mono and Larger changed nothing visible (still EB Garamond). With words selected they worked (IBM Plex Mono, 24 px). |
| 6 | Lists | PASS | f13-lists, f24-ticked | Ctrl+Shift+8 started a bulleted list; Tab on the second item nested it. Ctrl+Shift+7 gave a numbered list, Ctrl+Shift+9 a check list. Clicking a box ticked it (`data-checked` false → true). |
| 7 | Links | REWORD | f19-link-dialog | Two selected words, Ctrl+Shift+K, "metmuseum.org", Enter gave a link to https://metmuseum.org. With the cursor inside it, Ctrl+Shift+K opened "Edit link" with Remove link, Open link and Save. Ctrl+click could not be tried: agent-browser cannot hold Ctrl during a click. Opening the link was not verified. |
| 8 | Pictures | PASS | f20-picdialog, f21-picture | The Picture button opened "Insert a picture" in Home › Pictures. Double-clicking Lute.svg inserted it. Clicking it showed 25% / 50% / 75%; 25% gave 150 px, and dragging the corner handle made it 49.9% (300 px). |
| 9 | Tables | PASS | f22-table, f33-table | The dialog opened with Rows 3, Columns 3 and focus in Rows. Typing 2, Tab, 4, Enter gave a 2×4 table. Typing in a cell and Tab moved to the next cell. The Table menu: Insert row below 3×4, Insert column right 3×5, Delete row 2×5, Delete column 2×4. |
| 10 | Find and replace | PASS | f14-find, f23-matchcase, f15-replaced | "1 of 8", Match case "1 of 6", Replace all "Replaced 6 matches." One Ctrl+Z brought back the last one (studiolo 0 → 1). |
| 11 | Versions | PASS | f25-version-preview, f26-restored | Ctrl+S opened "Save a version" with the name filled in ("Version of Dec 29, 2026, 6:58 AM") and selected, so typing "First draft" replaces it (checked again in f9.sh: selection 0-32, value "First draft"). After editing the title: clock icon, "First draft", preview, "Restore this version" gave the old title back, and "Before restoring “First draft”" was listed. |
| 12 | Export | REWORD | f38-export-html | All three menu items downloaded a file (HTML 5.5 KB with the picture as a data URL and the pigment colours, Markdown with `#` headings, plain text). The HTML opened in the browser with the star picture, the table and the highlight. agent-browser saves under a name I choose, so the file names were not checked. |
| 13 | Print or PDF | UNTESTED | | The headless browser shows no print dialog, so this could not be reproduced as written. Leave it out until someone checks it in a headed browser. |
| 14 | Import | PASS | f27-imported | The import dialog opened in Documents. Notes → double-click "Welcome to Commonplace.md" → Enter on the name opened "Folio — Welcome to Commonplace.folio" with 3 headings and 8 list items. |
| 15 | Page setup and counts | PASS | f34-pagesetup, f39-pagebreak | The page went from A4 (794 px wide) to Letter (816 px), and from Normal margins to Wide margins (padding 96 → 144 px). The status bar showed words, characters, reading time and pages. Insert → Page break: 2 → 3 pages. |
| 16 | Comments | PASS | f40-comment, f43-after-add, f45-resolved | Ctrl+Alt+M opened "Add a comment"; "Check this date" + Enter marked "fifteenth century". The Comments panel opened with it ("Demo · just now"). Clicking it selected the words, and Resolve removed the mark. |

## Almanac (w5-os-frontend-3)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Calendar views | PASS | a02-almanac, a03-year, a04-agenda, a05-reload | The radios and the M, W, D, A, Y keys each switched the view. Agenda ran from Tue, Dec 29 to Fri, Feb 26 (60 days), day by day. After a reload the view was still Agenda. |
| 2 | Move through time | PASS | a06-mini-jump, a23-mini | Next / Previous week, J, K, → and ← moved by a week; T and Today came back. Clicking 17 in the small month showed "December 14–20, 2026". |
| 3 | Current time line | PASS | a07-nowline-week, a08-nowline-day | A coral-red line with a dot at 06:46 in Tuesday 29's column, in both Week and Day. |
| 4 | Click or drag to create | PASS | a09-2130, a11-drag-create | In Day view, clicking 21:30 offered 21:30–22:30. In Week view, dragging Thu 31 from 15:00 to the 16:30 row offered 15:00–17:00. |
| 5 | Sensible default times | PASS | a12-hover | At 06:47 UTC, "+" on today and N both offered 07:00–08:00, and "+" on Dec 30 offered 09:00–10:00. With the browser in Tokyo (16:04 local), "+" on today offered 17:00–18:00. |
| 6 | Escape keeps your typing | PASS | a10-discard | "Discard this event?" with Keep editing / Discard. Both Escape and the "Keep editing" button went back to the dialog with the title kept; Enter then saved it. |
| 7 | Event details with Undo | PASS | a13-popover, a14-deleted | The popover showed "Tuesday, December 29, 2026 · 13:00 – 14:00", "Trattoria del Ponte", "Personal", Delete and Edit. Delete gave "Deleted “Lunch with Lucia”. Undo", and Undo brought it back. |
| 8 | Move and resize by drag | PASS | a24-gesso-resized, a15-gesso-week, a16-gesso-reload | Dragging the body one hour down: 08:30–10:00 → 09:30–11:00. Dragging the bottom edge (ns-resize) down: end 11:30. In Month view, dropping it on the next day moved it to Dec 31 at the same time. After a reload the times were the same. |
| 9 | Repeating events | REWORD | a25-month, a17-agenda-renamed | Both show in Week, Day and Agenda (Agenda: 9 classes, 44 walks). In Month view a busy day folds events under "N more": the Dec 30 class sits under "3 more". Edit → "Figure drawing class" renamed all 9. |
| 10 | Reminders with Almanac closed | PASS | r08-time-typed, r09-notification, r10-notif-center | N, title, then I clicked the hour part of Start time and pressed 0 7 0 1: the value was 07:01. Reminder "At the start", Add event, closed Almanac. At 07:01:04 "Tea reminder test / Tue, Dec 29, 07:01–08:01" arrived and stayed in Notifications. |
| 11 | Calendars | PASS | a18-personal-hidden, a19-bottega, a20-delete-cal | Unticking Personal took the week from 15 to 7 items. "…" → Rename… → "Bottega"; Colour → Ochre (the submenu opens on hover). "+" → "Errands". Delete calendar… asked "Delete “Errands”? It has no events." first. |
| 12 | Docket tasks on their days | PASS | a26-docket | The tasks have a dashed border. "Show tasks" off hid all 9 and on brought them back. Clicking "Invoice Ferrara & Figli" opened Docket with that task's detail panel. |
| 13 | Search | PASS | a21-search, a27-search-open | On a fresh account "oratorio" lists 1 event, "Lute concert · Oratorio di San Filippo", with "Wed, Jan 6 20:30". Clicking it opened Day view on Wednesday, January 6, 2027. The header reads "1 event match" (should be "matches"). |
| 14 | Export and import .ics | PASS | a28-imported | Export .ics downloaded a file with 6 VEVENTs and the toast "Exported 6 events from “Studio”.". Import .ics… opened in Documents; double-clicking Concerts.ics gave "Imported 3 events into “Concerts”.": Madrigals at the Oratorio (Jan 8), Organ recital (Jan 15) and Early music festival (Jan 22). |
| 15 | Live and private | REWORD | l01-live, p01-otto-almanac | A dialog in one tab held "Half-typed tit" while another tab added "Live event". The event appeared behind the dialog, and the title, focus and caret (14) stayed; typing "le" went on. otto saw only its own 15 sample events and **three** sample calendars (Personal, Studio, Feast days), not "its own sample calendar". I checked the other tab about 1.5 s after the add, so "within a second" was not measured and is dropped. |

## Judge-style checks

| Check | Verdict | Evidence | Notes |
|---|---|---|---|
| A second account sees nothing of the first | PASS | p01-otto-almanac, p02-otto-folio | demo made "Live event", "Tea reminder test" and the Folio document "Zebra secret plan". otto had 15 events with none of demo's, Folio Recent showed only its own sample, and a file search for "zebra" was empty. |
| Same account, second session, same data | PASS | l01-live | Sessions t1s and t1u (demo) both showed the events made in t1r and in each other. |
| Slow typing (one key per second for 15 s) | PASS | f32-slowtyping | In Folio, 15 `press` keys one second apart, while autosave ran between them, gave "slowtypingabcde" in order with the caret at the end. The server file had it too. In Almanac, a live update during typing kept the caret (check 15). |
| Escape while editing keeps text | PASS | f32-slowtyping, a10-discard | Folio: Escape in the page kept " Escape test" and the focus. Almanac: Escape asks before discarding, and both ways back keep the title. |
| Later edits after the first autosave are saved | PASS | f05-reopened | Folio line 2: three sentences with "Saved" between them, the window closed at once, and all three were there after reopening and in the server file. |
| Times use the local time zone | PASS | z01-tokyo-day | UTC browser: 06:47 → 07:00 default. Tokyo browser: the clock showed 16:04, "+" on today offered 17:00–18:00, and the now line read "Now, 16:04" in today's column. |

## Bugs found (worst first)

1. Folio: Mono, Sans and the size items do nothing visible with only a cursor in a paragraph. They only set the style for text typed next. A person following line 5 sees no change.
2. Folio: when Folio opens from the shelf there is no File menu (start screen only), so "File → New document → Letter" cannot be followed from there.
3. Almanac search header: "1 event match" should be "1 event matches".
4. Not a bug, but worth knowing: the month view folds events under "N more", so a series does not visibly "show on each occurrence" in Month view.

## Final lines for FEATURES.md (all reproduced as written)

```
## Folio
- Sample document: open Folio from the shelf and click "On the art of the studiolo" under Recent documents; it opens on a paper page with a title, headings, a quote, a list, a picture of a star, a table and a check list, and the outline on the left lists its headings.
- Never loses a word: in that document click at the end of a paragraph, type a sentence, wait for "Saved" in the status bar, type a second sentence, wait for "Saved", type a third and close the window at once; reopen the document from Ctrl+K and all three sentences are there.
- New from a template: open Folio from the shelf and click Letter under "Start a document" (in an open document, File → New document → Letter), keep or change the name and press Enter; a letter with your name, today's date, greeting and signature opens, and Cabinet shows it in Documents.
- Character formatting: select a word and press Ctrl+B, Ctrl+I, Ctrl+U and Ctrl+Shift+X, then pick Colour → Vermilion and Highlight → Ochre from the toolbar; the word is bold, italic, underlined, struck through, red and highlighted, and stays so after a reload.
- Paragraph styles and fonts: put the cursor in a paragraph and choose Heading 1 from the style menu (it shows "Body"); the heading appears in the outline, and clicking it in the outline jumps there; select a few words and pick Mono from the font menu and Larger from the size menu to change their font and size.
- Lists: on an empty line press Ctrl+Shift+8 and type two items, press Tab on the second to nest it; Ctrl+Shift+7 makes a numbered list, Ctrl+Shift+9 a check list whose box you tick with a click.
- Links: select two words, press Ctrl+Shift+K, type "metmuseum.org" and press Enter; the words become a link to https://metmuseum.org, and with the cursor inside it Ctrl+Shift+K again offers Open link, Remove link and Save.
- Pictures: click the Picture button (the file dialog opens in Pictures) and double-click Lute.svg; click the picture and choose 25 %, then drag its corner handle to make it larger.
- Tables: click Insert table, type 2 for Rows, Tab, 4 for Columns and press Enter, type in a cell and press Tab to move on; with the cursor in the table, the Table menu inserts a row below or a column right and deletes a row or column.
- Find and replace: in the sample document press Ctrl+F and type "studiolo"; the bar shows "1 of 8" and highlights every match, Match case makes it 6, type "study" in Replace with and click Replace all; Ctrl+Z brings back the last one.
- Versions: press Ctrl+S, name the version "First draft" and press Enter, change the title, then open Version history (clock icon), click "First draft" to preview it and click "Restore this version"; the old title is back and "Before restoring “First draft”" is listed too.
- Export: choose File → Download as HTML, Download as Markdown and Download as plain text; each downloads a file, and the HTML file opens in a browser with its picture and colours.
- Import: choose File → Import a text, Markdown or HTML file…, open Notes and double-click "Welcome to Commonplace.md", press Enter on the name; a new Folio document opens with its headings and lists.
- Page setup and counts: click "A4 · normal margins" in the status bar and pick Letter, then Wide margins; the page changes shape, and the status bar shows words, characters, reading time and pages (Insert → Page break adds a page).
- Comments: select a few words, press Ctrl+Alt+M, type "Check this date" and press Enter; the words are marked, the Comments panel lists the comment with your name, clicking it selects the words, and Resolve removes the mark.

## Almanac
- Calendar views: open Almanac and click Month, Week, Day, Agenda and Year at the top right (or press M, W, D, A, Y while Almanac is focused); Agenda lists the next 60 days day by day, and the chosen view is still there after a reload.
- Move through time: click the arrows beside Today (or press K and J, or the arrow keys) to go back and forward, press T or click Today to return, and click a day in the small month on the left to jump to it.
- Current time line: in Week or Day view a red line with a dot marks the current time in today's column.
- Click or drag to create: in Day view click an empty slot at 21:30 today and the New event dialog offers 21:30–22:30; in Week view press on 15:00 in an empty column, drag down to the 16:30 row and release to get 15:00–17:00.
- Sensible default times: in Month view hover today and click its "+" (or press N); the start offered is the next full hour after now, never a time already past, while "+" on another day offers 09:00–10:00.
- Escape keeps your typing: in the New event dialog type a title and press Escape; Almanac asks "Discard this event?", and "Keep editing" (or Escape) returns to the dialog with the title still there.
- Event details with Undo: click "Lunch with Lucia" today; a popover shows its time, place and calendar with Edit and Delete, and Delete removes it with a toast whose Undo brings it back.
- Move and resize by drag: in Week view drag "Prepare gesso panels" down an hour to move it and drag its bottom edge down to make it longer; in Month view drag it onto the next day; after a reload the new times are kept.
- Repeating events: "Life drawing class" repeats every week and "Morning walk" every weekday, and both show on each occurrence in Week, Day and Agenda (a busy day in Month view folds some under "N more"); Edit on one occurrence and a new title renames every occurrence.
- Reminders with Almanac closed: press N, set the start time to two minutes from now and Reminder to "At the start", click "Add event" and close Almanac; at that minute a notification with the event's title and time arrives.
- Calendars: untick Personal to hide its events, click "…" next to Studio to rename it or pick another colour under Colour, click "+" next to Calendars to add one, and "Delete calendar…" asks before removing it and its events.
- Docket tasks on their days: tasks with a due date show as small dashed items on their day (turn "Show tasks" off to hide them), and clicking one opens Docket on that task.
- Search: type "oratorio" in Search events; the events whose title, place or notes contain it are listed with their next date, and clicking one opens that day.
- Export and import .ics: click "…" next to Studio and choose "Export .ics" to download it; click "Import .ics…", open Documents and double-click Concerts.ics to get a new "Concerts" calendar with its three January 2027 events.
- Live and private: open Almanac in two tabs and add an event in one; it appears in the other without a reload and without disturbing a dialog being typed in, and a new account sees only its own sample calendars and events.
```

Left out: Folio "Print or PDF" (UNTESTED: the headless browser has no print dialog). In the reworded lines, Folio "Links" drops "Ctrl+click opens it" (not reproducible here) and "Export" drops "named after the document" (names not checked).
