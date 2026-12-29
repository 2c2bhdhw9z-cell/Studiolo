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
(to be filled in by os-frontend-6)
