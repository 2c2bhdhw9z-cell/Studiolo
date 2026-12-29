# Card w2-os-frontend-6: Abacus, the spreadsheet

- Seat **os-frontend-6** (app screens). Port **18111**. Worktree `/projects/sandbox/wt/os-frontend-6`, branch `os-frontend-6/w2`.
- **Deadline 03:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 03:40 stop, commit, report.
- Read `team/TEAM.md` (all of it, including "Building an app"), `PLAN.md`, `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, and the header of `server/routes/fs.js`.

## Goal
Abacus (subtitle "Spreadsheet", id `abacus`, category `work`, order 40, `fileTypes: [".abacus", ".csv"]`) is a spreadsheet people can do their accounts in. It is judged hard: clicking a cell and typing must just work, formulas must be right, and nothing typed may be lost.

## Build in `web/apps/abacus/`
A workbook is a `.abacus` file (JSON: sheets with name, cells keyed like `B3` holding the raw input and a format, column widths, row heights, charts).

P1:
- **Grid** of at least 52 columns and 500 rows that scrolls smoothly (render only what is visible), with column and row headers, and a formula bar that shows the raw content of the active cell.
- **Editing like a spreadsheet:** select a cell and simply type to replace it; Enter, Tab, Shift+Enter, Shift+Tab and the arrow keys move; F2 or double-click edits inside the cell; Escape cancels the edit; Delete clears the selection. Range selection by dragging or Shift+arrows. Undo and redo (Ctrl+Z, Ctrl+Y) for every change.
- **Formula engine** in `web/apps/abacus/engine.js` (your own code, with unit tests in `tests/unit/abacus-engine.test.mjs` run by `node --test`): numbers, text, TRUE/FALSE, `+ - * / ^ &`, comparisons, parentheses, references `A1` and `$A$1`, ranges `A1:B5`, other sheets `Sheet2!A1`; functions SUM, AVERAGE, MIN, MAX, COUNT, COUNTA, IF, IFERROR, AND, OR, NOT, ROUND, ABS, SQRT, POWER, MOD, INT, LEN, UPPER, LOWER, TRIM, LEFT, RIGHT, MID, CONCAT, TODAY, NOW, DATE, SUMIF, COUNTIF, AVERAGEIF, VLOOKUP, INDEX, MATCH. Errors `#DIV/0!`, `#REF!`, `#NAME?`, `#VALUE!`, `#CYCLE!`. Change one cell and every formula that depends on it updates at once.
- **Clipboard and fill:** copy, cut and paste ranges inside Abacus and to or from other programs as tab-separated text; formulas shift their relative references when pasted or filled; Ctrl+D fills down and a fill handle drags a cell's content over a range.
- **Structure:** resize columns and rows by dragging the header edges; insert and delete rows and columns from the header context menu (references adjust); several sheets as tabs (add, rename, delete, switch).
- **Format:** bold, italic, text colour and fill colour (pigment palette), alignment, and number formats (general, number with 2 decimals, currency, percent, date).
- **Sort** the selected range by its first column, ascending or descending.
- **Files:** autosave exactly as TEAM.md says; New workbook asks for a name and saves in `/Documents`; `args.path` opens a file; the window title is the file name. Opening a `.csv` shows it as a sheet; Export CSV downloads the active sheet; Import CSV adds a sheet from a CSV file in the person's files.
- **Charts:** select a range and insert a bar, line or pie chart, drawn as SVG over the sheet, movable and resizable, updating live when the numbers change, saved in the file.

P2: freeze the first row, conditional colour for negative numbers, find and replace.

## Seed
`web/apps/abacus/seed/files/Documents/Household budget.abacus`: a real monthly budget with incomes, expenses by category, totals with formulas and a chart, so the demo account opens a good example.

## Test
In the real browser on your port: click a cell and type 777 then Enter; type `=6*7` in the next cell and see 42; build a column of numbers with `=SUM()` below, change a number, see the sum change; copy a formula down with the fill handle; insert a row above and check the sum still covers the range; make a chart; close and reopen the file and check that everything, including the last edit, is there. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you built, 12 to 15 proposed feature lines under `## Abacus`, known gaps, requests.

## Report
(filled in by os-frontend-6, final 03:30 UTC; branch `os-frontend-6/w2`)

### What I built
All of it is in `web/apps/abacus/`, plus `tests/unit/abacus-engine.test.mjs`.

- `engine.js` (about 1,100 lines, no DOM, my own code) handles parsing with Excel precedence (`-2^2` = 4, `^` left-associative, `%` postfix, `&`, all comparisons). It reads `A1`, `$A$1`, `A1:B5`, `Sheet2!A1` and `'My sheet'!A1`. It has the 36 card functions plus CONCATENATE, and the errors `#DIV/0! #REF! #NAME? #VALUE! #CYCLE! #N/A #NUM! #ERROR!`. Each workbook version is computed lazily with memoisation and cycle detection, so every dependent formula updates at once. The engine also rewrites references for copy/fill (`shiftFormula`), for inserting and deleting rows or columns (ranges grow and shrink, deleted refs become `#REF!`) and for renaming or deleting sheets. Number formats come from `Intl`. It has a CSV/TSV parser and writer. **18 unit tests** cover all of this: `node --test tests/unit/abacus-engine.test.mjs` gives 18 pass, 0 fail.
- `app.js` has the following parts:
  - **Grid:** a virtual grid with at least 52 columns and 500 rows, which grows when data goes past that. Only the visible cells are in the DOM (checked: scrolled to AT494, only rows 485–500 and columns AP–AZ render). It has sticky headers, a name box (type `B3` or `A1:C5` and press Enter to jump) and a formula bar.
  - **Editing:** a hidden "keyboard sink" input sits at the active cell. Typing replaces the cell and no keystroke is lost. Enter, Tab and their Shift versions move. Arrows commit in typing mode. F2 or double-click edits inside the cell, and F2 toggles between the two modes. Escape cancels. Delete or Backspace clears the selection. Ctrl+A, Home, Ctrl+Home and PageUp/PageDown work. Clicking cells while typing a formula inserts references (point mode).
  - **Selection:** drag, Shift+arrows, Shift+click, or click a header to select a whole row or column. The status bar shows the Sum, Average and Count of the selection.
  - **Undo/redo:** Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z, plus toolbar buttons, cover every change (snapshot stack, 300 steps).
  - **Clipboard:** Ctrl+C, Ctrl+X and Ctrl+V use the real copy, cut and paste events with tab-separated text, so other programs work. Inside Abacus, formulas shift their relative references. A single copied cell pasted over a range fills it. The context menu also has Cut, Copy and Paste.
  - **Fill:** the fill handle copies in any direction, and Ctrl+D and Ctrl+R fill down and right, both with formula shifting.
  - **Structure:** drag the header edges to resize columns and rows. The header context menu inserts or deletes one row or column, or several when whole rows or columns are selected. References adjust in every sheet, and so do chart ranges.
  - **Sheets:** sheets are tabs. Click + to add one, double-click or use the context menu to rename one (names are checked), and delete one after a confirmation (refs to it become `#REF!`).
  - **Format:** bold (Ctrl+B), italic (Ctrl+I), text colour and fill colour (the six pigments, theme-aware), alignment, and General, Number 0.00, Currency, Percent and Date. Typing `12%`, `$40` or `2026-12-29` sets the format automatically. Negative numbers show in red (P2).
  - **Sort:** sorts the selection by its first column, either direction.
  - **Charts:** bar, line and pie charts drawn as SVG over the sheet. Drag the title bar to move a chart and the corner to resize it. Each chart has a type switch and a delete button, and the Delete key removes the selected chart. Charts update live and are saved in the file.
  - **P2:** freeze the first row, and find and replace (Ctrl+F: Find next, Replace, Replace all).
  - **Files:**
    - Without `args.path`, Abacus shows a start screen with a "New workbook" button and the workbooks and CSV files in /Documents.
    - "New workbook" asks for a name with the kit's `prompt()` and asks before replacing an existing file. It saves to /Documents and opens the file in its own window, so the path is stored with the layout.
    - The window title is the file name.
    - **Autosave** follows TEAM.md: 700 ms debounce, the whole document on each save, one queued save when another is in flight, and a flush on close or pagehide. A quiet "Saving…"/"Saved" label shows the state. `ifMtime` conflicts show a bar with "Load their version" and "Keep mine". Changes from other tabs reload the file when nothing is pending; own echoes are skipped by `clientId`.
    - A `.csv` file opens as one sheet and saves back as CSV.
    - Workbook → "Import CSV as a new sheet…" takes a path in your files. Workbook → "Export this sheet as CSV" downloads the active sheet.
- **Seed:** `seed/files/Documents/Household budget.abacus` holds income, eight expense categories with budget, actual and difference, totals and a "Left over" line, plus share spent, biggest expense (INDEX/MATCH), categories over budget (COUNTIF) and a Budget-vs-Actual bar chart. I checked its formulas with the engine (left over 1,020.55; spent 72%; biggest: Rent; 2 over budget).

### Verified in the real browser (port 18111, demo account, real clicks and keys)
- **Card test, every step passed:**
  - A1 `777` then Enter, then `=6*7` gives 42.
  - 10, 20, 30 with `=SUM(B1:B3)` gives 60, and changing 20 to 25 gives 65.
  - Fill handle on `=B1*2` gives 50 and 60.
  - "Insert row above" on row 2 changes the sum to `=SUM(B1:B4)`, and a number typed into the new row is counted (165).
  - A bar chart made from B1:B4 updates live.
  - After typing "last edit" I closed the window at once and reopened the file. Everything was there, including the last edit, the chart and the active sheet.
  - Shots: `/projects/sandbox/ops/shots/os-frontend-6/03-budget.png`, `07-chart.png`, `08-reopened.png`.
- **Other checks that passed:**
  - Copy/paste of values, and of a formula (shifted to `=SUM(A8:A11)`).
  - Undo and redo.
  - Bold, then typing in the same cell.
  - Currency format and sort Z to A.
  - Escape cancels an edit.
  - Double-click and F2 edits.
  - Column resize, and sheet rename to "Numbers".
  - Text and fill colours.
  - Point-mode formula `=A10+A11`.
  - Import of a CSV containing a quoted comma.
  - Opening a `.csv` from the start screen, editing it, and finding the CSV on the server updated.
  - New workbook "Accounts 2027", which appeared in Documents with the right title.
  - Delete row: `=SUM(B2:B3)` becomes `=SUM(B2:B2)`. Insert column moves the formula to `=SUM(C2:C2)`.
  - Delete sheet after the confirmation.
  - Day theme (`13-day.png`).
  - External TSV paste.
  - Find and replace all.
  - Frozen row (`15-far.png`).
  - Chart move and resize, saved after a page reload (`17-after-reload.png`).
  - `#DIV/0!`, `#NAME?` and `#CYCLE!` show in the grid.
  - Cut and paste.
- **Checked after 03:16, all passed:**
  - The fill handle continues number series (1, 2 becomes 3, 4, 5).
  - Ctrl+D fills `=A1+B1` down (22 … 55).
  - Ctrl+arrow jumps to the edge of the data, and Ctrl+Shift+Down selects A1:A5 with the status "Sum 15 · Average 3 · Count 5".
  - The formula bar edits a cell, and Escape there cancels.
  - A copy event puts `1\t10\n2\t20` on the clipboard.
  - **Reloading the page right after Enter, and even in the middle of typing, keeps the text.** Leaving the page commits the cell and saves with `keepalive`.
  - **Server stopped:** the toolbar shows "Not saved", the title bar shows "unsaved", and a toast with Retry appears (`19-offline.png`). After restarting the server, Retry saved, and the text was on the server.
  - **Conflict:** an outside write during an edit shows "This workbook was changed somewhere else" with "Load their version" and "Keep mine" (`20-conflict.png`). Loading theirs clears the bar, and autosave works again.
  - A second browser signed in to the same account sees the edits, and its edit appears live in the first browser.
  - Pie and line charts render (`21-pie.png`, `22-line.png`). Empty rows in a chart range are skipped.
  - The fresh-account budget shows the whole chart (`23-fresh-budget.png`).
- **Independent review at 03:23** (semantic reviewer; review in `/projects/sandbox/ops/review-os-frontend-6/`). I fixed and re-tested these findings in the browser:
  - Cut and paste now moves the references that point at the cut cells. `=A1*2` becomes `=C1*2` after cutting A1 to C1.
  - A cut formula pasted on another sheet keeps its old sheet (`=Sheet2!C1*2`).
  - A cut whose sheet was deleted is forgotten.
  - CSV save and export write numbers at full precision.
  - Leaving the page also sends edits that were waiting behind a running save.
  - Deep fill-down chains: each sheet is now evaluated top to bottom first, with a new 5,000-cell unit test.
- `agent-browser errors` was empty after every run, and the console had no errors.

### Proposed feature lines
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
- CSV: open a .csv file from the Abacus start screen to see it as a sheet, or in a workbook choose Workbook, then "Import CSV as a new sheet…" or "Export this sheet as CSV".
- Find and replace: press Ctrl+F, type a word, press Tab, type a replacement and click "Replace all".

Spare lines, all verified: "Freeze first row: choose Workbook, then Freeze first row, and scroll down; row 1 stays in view." "Resize columns: drag the right edge of a column header; the width is kept after reopening." "New workbook: on the Abacus start screen click New workbook, type a name and press Enter; it is saved in Documents and opens." "Fill a series: type 1 in A1 and 2 in A2, select both and drag the fill handle down to A5; A3 to A5 show 3, 4, 5." "Jump with Ctrl+arrow: in a column of numbers press Ctrl+Down; the selection jumps to the last filled cell."

### Credits
None. The engine, charts and grid are my own code, and no outside assets are used.

### Decisions
- **No path:** Abacus without a path shows a start screen instead of an unsaved scratch workbook, so nothing typed can be lost. New and Open use `os.openFile`, so the path survives a reload.
- **CSV files:** a CSV holds values only. Formulas are saved as their results, and formats, charts and extra sheets are not kept. The toolbar says "CSV, values only", and adding sheets or charts there explains why it cannot.
- **Currency:** the symbol comes from the browser's region (en-US gives $, eurozone regions give €, en-GB gives £).
- **Backspace:** clears the selection, as in Google Sheets.
- **Title bar:** it says "unsaved" (`win.setDirty`) only when a save fails or conflicts, so it does not flash on every keystroke. Normal autosave state is the quiet "Saving…"/"Saved" label in the toolbar, and closing always flushes the save first.
- **Errors beyond the card:** `#N/A` for lookup misses and `#NUM!` for SQRT(-1) and overflow, as in Excel.

### Known gaps
- Charts keep their pixel position when columns or rows are resized or inserted. Their data ranges do adjust.
- Fill-down chains of any length now evaluate, because each sheet is calculated top to bottom first (a unit test covers 5,000 cells). A chain of more than about 1,000 formulas that point *downwards* (A1 `=A2+1`, A2 `=A3+1`, …) can still overflow the recursive evaluator and show `#CYCLE!`.
- These are not supported:
  - whole-column references like `A:A`
  - named ranges and array formulas
  - date series in the fill handle (number series work).
- Import CSV asks for a typed path, because the kit has no file picker.
- I could not exercise mouse-wheel scrolling with agent-browser: its wheel events land outside the page element. Scrolling is plain `overflow: auto` with no wheel handlers. Keyboard scrolling and virtual rendering far down the sheet were verified.
- Two Abacus windows on the same file in one tab share a client id, so they do not reload each other live. The second save gets the `ifMtime` conflict bar, so nothing is overwritten silently.

### Requests
- **Tests (os-tester / os-backend-1), needed before merge:** `tests/api/fs.test.mjs:154` requires `/Documents` of a new account to hold exactly `['Welcome to Studiolo.md']`. The card's seed `Household budget.abacus` makes that one test fail; the other 46 tests in `tests/api` and `tests/unit` pass. The check should be "contains Welcome to Studiolo.md", because every app seat adds seeds. I did not edit it because the file belongs to another layer. To run the suite: `node --test tests/api/*.test.mjs tests/unit/*.test.mjs` (`node --test tests/` does not accept a folder on this Node version).
- Shell (os-frontend-1): the command bar (Ctrl+K) does not find files yet ("Household budget" gives nothing), so people open workbooks from Abacus's start screen or from Cabinet.
- UI kit (os-frontend-2): a file-picker dialog (choose a file in your files) would replace the typed path in Import CSV.
- Icons: `/theme/icons/apps/abacus.svg`. The shelf shows the fallback "A" until it exists.
