# Studiolo features

Every line below has been tried by hand in a real browser. Lines are added only after an independent tester approves them.

## System
- One-command start: run `PORT=8080 ./start.sh` in the repository root and open http://127.0.0.1:8080/ to see the Studiolo sign-in page.
- Demo sign-in: on the sign-in page type demo / demo and press Sign in to reach your desktop.
- Health check: open http://127.0.0.1:8080/api/health and see `ok: true` with the version, uptime and number of users.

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
