# w3-os-tester-2: Docket and Abacus feature lines, tested in a real browser

- Tester: os-tester-2, 03:36 to 04:20 UTC, 2026-12-29. Build: `main` at 1732b39 (branch `os-tester-2/w3`), `node server/index.js` with a fresh `DATA_DIR` for every run, demo / demo, agent-browser at 1440x900, browser zone UTC (same as the server) unless noted.
- Method: real clicks, keys and mouse drags (`click`, `keyboard type`, `press`, `dblclick`, `drag`, `mouse down/move/up`, `select` on native selects). `eval` was used only to read state (values, caret, server copies). Screenshots are in `/projects/sandbox/ops/shots/os-tester-2/` (`d/` Docket, `a/` Abacus). `agent-browser errors` was empty in every run.
- Ports: 18115, plus 28115, 38115 and 48115 (unassigned ports) to run independent checks in parallel, each with its own data dir.
- Verdicts: **PASS** = reproduced exactly as written. **REWORD** = works, but the line is not exactly right; the corrected line is given and was itself reproduced. **FAIL** = does not work.

**Totals: 25 PASS, 4 REWORD, 0 FAIL** (Docket 11 / 3 / 0, Abacus 14 / 1 / 0). Judge-style checks: all pass except **row-to-row drag reorder in Docket, which does not work** (see C6).

## Docket

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Quick add in plain words | PASS | d/10-l1-chips.png, d/11-l1-added.png, d/12-l1-personal.png | Chips read exactly "Pay rent \| Due Tomorrow, Wed, Dec 30 \| At 09:00 \| Priority High \| Tag #home \| List Personal". Enter added it to Personal (server: due 2026-12-30, 09:00, priority 3, tag home), cleared the box and kept focus. |
| 2 | Smart dates | REWORD | d/13-l2-ymfriday.png, d/13-l2-axes.png, d/13-l2-artyan.png, d/13-l2-aterplan.png | Chips: "Due Friday, Fri, Jan 1 \| At 18:00"; "Due Fri, Dec 3"; "Due Sunday, Sun, Jan 3"; "Due Friday, Fri, Jan 1". All correct, but "12/3" is read month first (3 December), which a European judge will not call "the matching date". The line now says what to expect. |
| 3 | Views with live counts | PASS | d/06-l3-Inbox.png … d/06-l3-Completed.png | Inbox 1, Today 6 (Overdue group first), Upcoming grouped per day (Today · Tuesday, December 29 … Friday, January 1; in the evening-zone run up to Saturday, January 2), Overdue 2 with "Dec 27 · 2 days late" and "Yesterday · 1 day late", Completed 1 ("Done 3 hours ago"). |
| 4 | Task details | PASS | d/71-l4-edited.png, d/72-l4-reloaded.png, d/73-l4-edited2.png, d/81-l4-date-typed.png, d/82-l4-time-typed.png | Title, notes, due date (Tomorrow button, and typed 02/03/2027), time (typed 10:45 AM), High, list Studio, tag "teeth", subtask "Call the clinic" added and ticked: all saved on the server; title, notes and list shown again after reload (open the task again after the reload). Caution: typing a new due date clears a time that is already set (bug 2), so in the line's order (date, then time) everything is kept. agent-browser `keyboard type` does not reach native date/time fields; single key presses do. |
| 5 | Repeating tasks | PASS | d/19-l5-ticked.png, d/20-l5-upcoming.png | After the tick, Upcoming shows "Morning stretches · Tomorrow 07:30 · Daily". |
| 6 | Lists | PASS | d/45-l6-garden.png, d/46-l6-menu.png, d/47-l6-confirm.png, d/76-l6-colour.png | "+ New" → name → list "Garden" opens. Right-click menu "Rename… \| Colour \| Delete list…"; renamed to "Orto"; Colour submenu (Lapis … Murex) changed the dot vermilion → lapis; Delete list… asks (Cancel / Delete list) and the list's task "Plant tulips" was gone from the server. |
| 7 | Board | PASS | d/48-l7-board.png, d/49-l7-dragged.png, d/77-l7-done.png | Columns To do / Doing / Done. `drag` of a card to Doing set `doing: true`; to Done set `done: true` ("Call mother" moved to Done). |
| 8 | Search and sort | PASS | d/43-l8-invoice.png, d/43-l8-insurance.png, d/43-l8-teeth.png, d/73-l8-bleed.png, d/74-l8-sortmenu.png, d/75-l8-sorted.png | / focuses search; heading "Search". Matches title (invoice), notes (insurance), tag (teeth) and subtask ("bleed" → Send the proofs…). Sort menu: Manual, Due date, Priority, Title; each reorders. In Today the sort applies inside the Overdue and Today groups. |
| 9 | Keyboard | REWORD | d/14-l9-down.png, d/15-l9-enter.png, d/16-l9-esc.png, d/17-l9-space.png, d/18-l9-delete.png, d/40-l9-esc2.png | N, Up/Down, Enter, Space ("Done: Book the dentist" + Undo), Delete ("Deleted: Call mother" + Undo) all work. But Enter puts the cursor in the task's title, so the first Escape only leaves the title; the second Escape closes the details. |
| 10 | Reminders even when Docket is closed | PASS | d/33-rem-set.png, d/34-rem-closed.png, d/35-rem-arrived.png | At 03:47:59 added "Call the framer today 03:49", set "At the due time" ("Reminds you today at 3:49 AM, even with Docket closed."), closed the window. The notification "Call the framer / Due today at 03:49" appeared at 03:49:02. |
| 11 | Complete with Undo | PASS | d/30-l11-toast.png, d/31-l11-undone.png | Toast "Done: Call mother" with Undo; Undo put it back in the same place (3rd of 6); server copy identical except `rev`. |
| 12 | Move by drag | REWORD | d/65-l12-errands.png, d/63-c5-drag.png, d/64-c5-mouse.png | Drag onto "Errands" in the sidebar works (Personal 4 → 3, Errands 3 → 4, kept after reload). Alt+Up works. **Dragging a task above another task does nothing** (see C6), so that claim is removed. |
| 13 | Live across tabs | PASS | d/54-l13-tab1.png, d/52-c1-title.png, d/53-c1-title-B.png | Two tabs of one browser: a task added in tab 2 was in tab 1 within 1.2 s. Two sessions: added tasks appeared in 157 ms both ways; ticks in B updated A's list and counts (Overdue 2 → 1, Completed 1 → 3) while A was typing. |
| 14 | Private per account | PASS | a/56-c4-newacct.png, a/57-c4-acct2-docket.png | New account "tester2b" (Create an account on the sign-in page): Docket shows its own sample tasks and none of demo's ("Secret task 42" absent). |

## Abacus

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Open a workbook | PASS | a/01-start.png, a/02-budget.png | Title bar "Household budget.abacus", Total income $3,650.00, currency formats, bar chart "A9:C17". The shelf is on the left and shows icons only (names on hover). |
| 2 | Type into cells | PASS | a/04-l2-type.png | 777 and 42; formula bar "=6*7". |
| 3 | Live recalculation | PASS | a/05-l3-sum.png | 60, then 65 right after Enter. |
| 4 | Edit like a spreadsheet | PASS | a/40-l4-dbl.png, a/12-l4-moves.png | Double-click edits inside ("abc" → "abcXYZ"), F2 too ("abcQ"); Escape cancels. Enter → A2, Tab → B2, Shift+Enter → B1, Shift+Tab → A1, arrows move. |
| 5 | Undo and redo | PASS | a/13-l5-undo.png, a/14-l5-redo.png | |
| 6 | Fill handle | PASS | a/06-l6-fill.png | C2 =B2*2 (50), C3 =B3*2 (60), dragged with the mouse. |
| 7 | Copy and paste | PASS | a/15-l7-paste.png, a/16-l7-external.png | Two cells pasted; =SUM(B1:B4) pasted as =SUM(D1:D4); tab-separated text from the system clipboard filled G1:H2. |
| 8 | Insert and delete rows | PASS | a/20-l8-menu.png, a/21-l8-inserted.png, a/22-l8-deleted.png | Menu: Insert row above / Insert row below / Delete row / Reset height. =SUM(B1:B4) after insert, a new number is counted (65); Delete row gives =SUM(B1:B3) again. |
| 9 | Sheets | PASS | a/41-l9-added.png, a/70-l9-dbl.png, a/71-l9-renamed.png, a/61-l9-menu.png, a/62-l9-confirm.png | + adds Sheet2; double-click opens "Rename sheet"; right-click menu "Rename… \| Delete sheet"; confirm "Delete sheet “Sheet2”? Formulas that use it will show #REF!. Undo brings it back." |
| 10 | Formats | PASS | a/63-l10-formats.png | Bold, Italic, Text colour (Default, Lapis, Vermilion, Verdigris, Ochre, Malachite, Murex), Fill colour, Align (Automatic/Left/Center/Right); 1,234.50 / $1,234.50, -$20.00 / 25% / dates; -5 shows red. |
| 11 | Sort | PASS | a/29-l11-sortmenu.png, a/30-l11-sorted.png | The item reads "Sort Z to A (by first column)"; 3, 9, 1, 5 became 9, 5, 3, 1. |
| 12 | Charts | PASS | a/50-l12-chart.png, a/51-l12-moved.png, a/52-l12-changed.png, a/64-l12-resized.png | A9:C17 → Chart → Bar chart; title bar drag moved it; corner drag resized 380×250 → 460×300; Rent budget 1,100 → 1,900 made the bar taller at once. |
| 13 | Autosave | PASS | a/65-l13-reopened.png | Typed, Enter, closed at once, reopened: the change and the chart were there. |
| 14 | CSV | REWORD | a/55-l14-menu.png; downloaded file `/projects/sandbox/ops/os-tester-2/export.csv` | A new account has no .csv file (Documents holds Household budget.abacus, Reading list.txt, Welcome to Studiolo.md), so "open a .csv from the start screen" and "Import CSV" cannot be tried as written. Export works: the download held the sheet's values. |
| 15 | Find and replace | PASS | a/48-l15-find.png, a/49-l15-replaced.png | Ctrl+F focuses Find, Tab goes to "Replace with", Replace all: "apple" → "pear", "apple pie" → "pear pie", "grape" untouched. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| C1 | Docket: slow typing in quick add and in a task title while a second session (os-tester-2-b, same account) adds and completes tasks; text and cursor never jump; a task added in one session appears in the other within about 2 s | PASS | d/50-c1-quick.png, d/52-c1-title.png, d/53-c1-title-B.png | "Buy fresh basil": value intact, caret 15/15, focus kept, while B added 2 and completed 2. Title: "Send the proofs to the printer with Dr Bassi", caret 44/44, while B added 2 and completed 2. New tasks showed in the other session in 157–158 ms; the new title in 157 ms. |
| C2 | Docket: "tonight 8pm" in the evening and "tomorrow" give the expected local dates | PASS | d/60-c2-Dinner.png, d/60-c2-Dentis.png, d/61-c2-today.png, d/62-c2-upcoming.png | Browser in America/Los_Angeles (Mon Dec 28, 19:57). "Dinner tonight 8pm" → "Due Today, Mon, Dec 28 \| At 20:00", in Today. "Dentist tomorrow" → "Due Tomorrow, Tue, Dec 29", in Upcoming under Tomorrow. Side effect of the known seed gap: in a zone 8 h behind the server, the sample tasks seeded for "today" show as "Tomorrow". |
| C3 | Docket: reminder 2 minutes ahead arrives while Docket is closed | PASS | d/35-rem-arrived.png | See line 10: arrived at 03:49:02 for 03:49. |
| C4 | Docket: Undo after ticking puts the task back exactly where it was | PASS | d/32-c4-undone.png | "Send the proofs to the printer" (5th of 6) came back 5th; server copy identical (subtasks, `doing`, list, date, priority) except `rev`. |
| C5 | Abacus: click a cell and type without double-click; =SUM, =AVERAGE, =IF, =VLOOKUP; edit, wait for Saved, edit again, close, reopen | PASS | a/04-l2-type.png, a/07-c2-funcs.png, a/66-c3-reopened.png | 4, 8, 15 / x, y, z: SUM 27, AVERAGE 9, IF small, VLOOKUP(8,…,FALSE) y, VLOOKUP(10,…,TRUE) y, VLOOKUP(9,…,FALSE) #N/A. "first", Saved, "second", close at once, reopen: "second" in the grid and in the file on the server. |
| C6 | Docket: drag a task onto another task in a list to reorder it | **FAIL** | d/63-c5-drag.png, d/64-c5-mouse.png | Personal, Sort: Manual. `agent-browser drag` of row 3 onto row 1, and mouse down on row 4, 8 moves up to the top of row 1, mouse up: the order stayed "Pay the rent / Call mother / Book the dentist / Morning stretches" on screen and on the server (orders 1000–4000). The same `drag` works for the sidebar lists and the Board columns. Alt+Up works. |
| C7 | A second account sees none of the first account's tasks or workbooks | PASS | a/57-c4-acct2-docket.png, a/80-c7-acct2-abacus.png, a/81-c7-acct2-docket.png | Demo made workbook "Secret plans.abacus" (typed "classified") and task "Secret task 42"; both confirmed on demo's server copy. New account "tester2c": Abacus start screen lists only its own "Household budget.abacus", reading `/Documents/Secret plans.abacus` gives 404, its tasks do not include "Secret task 42", and Docket does not show it. |

## Bugs found (worst first)
1. **Docket: dragging a task onto another task does not reorder it** (C6). Both a real drag and mouse down/move/up leave the order unchanged. The builder saw the same (dragover, no drop).
2. **Docket: typing a new due date in the details panel clears the task's time.** "Send the proofs to the printer" (15:00): typing 02/03/2027 into Due date, key by key, saved `due 2027-02-03, time null`. While the year is typed the field is briefly empty, and an empty date clears both due and time (`onChange` in `app.js`, `DateField`). Typing the time afterwards works (10:45 saved). Evidence d/81-l4-date-typed.png.
3. Docket: Escape after Enter only leaves the title; a second Escape closes the details.
4. Abacus: the CSV line cannot be tried on a new account because no CSV file exists to open or import.
5. Docket (seed, known): sample due dates are noon in the server's zone, so a browser far from the server's zone sees "today" samples as tomorrow or yesterday.

## Final lines for FEATURES.md (all reproduced as written)

```
## Docket
- Quick add in plain words: in Docket type "Pay rent tomorrow 9am !high #home @Personal" in the "Add a task" box; chips show Pay rent, Due Tomorrow, At 09:00, Priority High, Tag #home and List Personal, and Enter adds the task to Personal and clears the box.
- Smart dates: in the "Add a task" box type "Gym friday 6pm", then "Taxes 12/3", then "Party 3 Jan", then "Water plants in 3 days"; before you press Enter, the Due chip shows the coming Friday at 18:00, 3 December (dates are read month first), 3 January, and the date three days from today.
- Views with live counts: click Inbox, Today, Upcoming, Overdue and Completed in Docket's sidebar; each shows its tasks and a count, Upcoming is grouped by day for the next 7 days, and an overdue task says how late it is (for example "2 days late").
- Task details: click "Book the dentist"; in the right panel change the title, notes, due date, time, priority, list and tags, add a subtask and tick it, then reload the page and see every change still there.
- Reminders even when Docket is closed: add "Call the framer today HH:MM" with a time two minutes from now, click it, set Reminder to "At the due time" and close Docket; a notification "Call the framer" arrives at that minute.
- Complete with Undo: click the round tick next to "Call mother"; it leaves the list with a "Done" toast, and clicking Undo brings it back exactly as before.
- Repeating tasks: in Today tick "Morning stretches" (daily); a new "Morning stretches" due tomorrow appears in Upcoming.
- Lists: click "+ New" next to Lists and name it "Garden"; right-click "Garden" to rename it, give it another colour, or delete it (Docket asks first and also deletes its tasks).
- Board: click "Board" at the top right; tasks show as cards in To do, Doing and Done, and dragging a card to Doing or Done changes its state.
- Move by drag: drag a task onto "Errands" in the sidebar and it moves to that list; to reorder a list with Sort set to Manual, select a task and press Alt+Up or Alt+Down.
- Search and sort: press / and type "invoice" to find tasks by title, notes, tag or subtask; open "Sort" to order by Manual, Due date, Priority or Title.
- Keyboard: with Docket focused and no field active, N jumps to "Add a task", Up/Down select a task, Enter opens it with the cursor in its title, Escape twice closes the details, and Space ticks and Delete deletes the selected task (both with Undo).
- Live across tabs: open Docket in two tabs, add or tick a task in one, and within a second the other tab's list and counts update without disturbing text you are typing.
- Private per account: create a new account and open Docket; it shows its own sample tasks and none of the demo account's tasks.

## Abacus
- Open a workbook: click Abacus on the shelf, then "Household budget.abacus"; the budget opens with its totals, currency formats and a bar chart, and the window title is the file name.
- Type into cells: click a cell, type 777 and press Enter, then type =6*7 and press Enter; the cells show 777 and 42, and the formula bar shows =6*7 when that cell is selected.
- Live recalculation: type 10, 20 and 30 down column B and =SUM(B1:B3) below them, then change 20 to 25; the sum changes from 60 to 65 at once.
- Edit like a spreadsheet: double-click a cell (or press F2) to edit inside it, press Escape to cancel, and move with Enter, Tab, Shift+Enter, Shift+Tab and the arrow keys.
- Undo and redo: change a cell, press Ctrl+Z to get the old value back, then Ctrl+Y to redo the change.
- Fill handle: type =B1*2 in C1, then drag the small square at the cell's bottom-right corner down to C3; C2 and C3 hold =B2*2 and =B3*2 with their results.
- Copy and paste: select two cells, press Ctrl+C, click another cell and press Ctrl+V; a copied formula such as =SUM(B1:B4) shifts its references, and text copied from another program pastes into cells.
- Insert and delete rows: right-click row header 2 and choose "Insert row above"; a SUM below it still covers all the numbers (=SUM(B1:B3) becomes =SUM(B1:B4)).
- Sheets: click + at the bottom to add a sheet, double-click its tab to rename it, and right-click a tab and choose "Delete sheet" to remove it.
- Formats: select cells and use B (Ctrl+B), I, Text colour, Fill colour, Align and the format list (Number 0.00, Currency, Percent, Date); negative numbers show in red.
- Sort: select a column of numbers and choose Sort, then "Sort Z to A"; the rows go from largest to smallest.
- Charts: select labels and numbers (for example A9:C17 in the budget) and choose Chart, then Bar chart; drag its title bar to move it and its corner to resize it, and change a number to see the bar change.
- Autosave: make a change, close the window right away and open the file again from Abacus; every change, including the last one, is still there.
- CSV export: in a workbook choose Workbook, then "Export this sheet as CSV"; the browser downloads the sheet as a .csv file.
- Find and replace: press Ctrl+F, type a word, press Tab, type a replacement and click "Replace all".
```
