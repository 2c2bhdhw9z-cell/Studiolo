# Card w4-os-frontend-4: Folio, the writer

- Seat **os-frontend-4** (app screens). Port **18109**. Worktree `/projects/sandbox/wt/os-frontend-4`, branch `os-frontend-4/w4` (fresh from `main`).
- **Deadline 05:15 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:10 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md` (now with `win.setArgs`, `os.appsFor`), `web/ui/README.md` (now with `openFileDialog`, `saveFileDialog`, `Popover`), `web/theme/LOOK.md`, and the files API header in `server/routes/fs.js`.

## Goal
Folio (subtitle "Documents", id `folio`, category `work`, order 15, `fileTypes: [".folio"]`) is a word processor for letters, reports and essays. The last team's writer lost everything typed after the first autosave; ours must never lose a word.

## Build in `web/apps/folio/`
A `.folio` file is JSON: `{ version, html, page: { size, margins }, updatedAt }`. The HTML is always sanitised (DOMPurify is in `web/vendor/purify.esm.js`).

P1:
- **Editor** on a paper page (A4 or Letter, margins), with a toolbar: paragraph style (Title, Heading 1 to 3, Body, Quote, Code), bold, italic, underline, strikethrough, text colour and highlight (pigments), font (display serif, interface sans, mono) and size, alignment, bullet, numbered and check lists, indent and outdent, link (insert, edit, remove), image (from your files with `openFileDialog`, resizable), table (insert rows by columns, add and remove rows and columns), horizontal rule. Keyboard shortcuts for the usual commands. Undo and redo.
- **Autosave** exactly as TEAM.md says, with "Saving…" and "Saved". Test exactly the failure the last team had: type, wait for Saved, type more, wait, close, reopen: every word is there.
- **Files:** New asks for a name and saves in `/Documents`; Open uses `openFileDialog`; Save a copy uses `saveFileDialog`; `args.path` opens a file; the title is the file name; Rename from the title.
- **Outline** sidebar of headings (click to jump), and a status bar with words, characters and reading time.
- **Find and replace** (Ctrl+F inside Folio; match case; replace one or all).
- **Version history:** Ctrl+S saves a named version (and Folio keeps an automatic one every 10 minutes of editing) in `/api/data/folio/versions` with the file path; a History panel lists them, previews one and restores it (the current text becomes a version first).
- **Export:** download as `.html`, `.md` or `.txt`, and Print (a clean print stylesheet, so "Save as PDF" in the browser's print dialog gives a proper document).
- **Templates** on New: Blank, Letter, Report, Essay.
- **Import** a `.txt`, `.md` or `.html` file from your files into a new document.

P2: comments in the margin; page count with page breaks.

## Seed
`web/apps/folio/seed/files/Documents/`: one beautiful sample document, for example "On the art of the studiolo.folio", with a title, headings, a quote, a list, a table and an image (an SVG from Pictures).

## Test
Real browser on your port at 1440×900, with real key presses: every toolbar command; the autosave test above; history save and restore; find and replace; export each format; print preview. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Folio`, gaps, requests.

## Report
(filled in by os-frontend-4, 04:56 UTC; branch `os-frontend-4/w4`)

### What I built (`web/apps/folio/`)
- `manifest.json` (id `folio`, "Documents", work, order 15, `.folio`), `app.js` (the app), `convert.js` (sanitising, templates, import, export), `app.css`, and the sample `seed/files/Documents/On the art of the studiolo.folio` (title, headings, quote, list, table, the Certosina star SVG from Pictures, a check list, a link, a pigment colour and a highlight).
- **Editor** on a paper page (A4 or Letter; narrow, normal or wide margins from the status bar). Toolbar: File menu, the document name (click to rename), undo, redo, paragraph style (Title, Heading 1 to 3, Body, Quote, Code), font (Serif, Sans, Mono), size (Small to Display), bold, italic, underline, strikethrough, text colour and highlight (the six pigments, plus Ink and No highlight), left, centre, right, justify, bulleted, numbered and check lists (click the box to tick), outdent, indent, link (insert, edit, remove), picture from your files (click it for 25/50/75/100 %, Remove, or drag the corner handle), table (rows by columns; a Table menu appears in a table: insert row above/below, column left/right, delete row, column, table; Tab moves between cells and adds a row at the end), horizontal line, Insert menu (also Page break).
- **Shortcuts:** Ctrl+B, I, U, Ctrl+Shift+X (strike), Ctrl+Shift+K (link), Ctrl+Shift+7, 8, 9 (numbered, bulleted, check list), Ctrl+[ and Ctrl+] (outdent, indent), Ctrl+Shift+L, E, R, J (alignment), Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y, Ctrl+F (find), Ctrl+H (replace), Ctrl+S (save a version), Ctrl+P (print). Tab/Shift+Tab indent in lists. Enter at the end of a heading continues in Body.
- **Autosave** 700 ms after the last change, whole document each time, one save in flight plus one queued, `ifMtime` conflict check, "Saving…" / "Saved" / "Not saved — reason" with Retry (offline retries every 3 s), keepalive flush on page hide, save before close, `win.setDirty`. A change from elsewhere shows a banner (Show that version / Keep mine); a move elsewhere is followed.
- **Files:** start screen with the four templates (Blank, Letter, Report, Essay), Open…, Import…, and recent documents. New asks for a name with the kit `prompt()`, saves in `/Documents` and asks "Replace …?" before overwriting. Open uses `openFileDialog`, Save a copy `saveFileDialog`, `args.path` opens a file, `win.setArgs({ path })` keeps the window on its document after reloads. Title "Folio — name.folio". Rename from the name in the toolbar (versions follow).
- **Outline** sidebar (Title and Headings 1 to 3, click to jump; can be hidden) and a **status bar**: words, characters, reading time (230 wpm), page count (P2; counts forced page breaks), page setup, save state.
- **Find and replace** bar: live count "2 of 8", Enter/Shift+Enter, Match case, Replace (one) and Replace all (undoable), matches painted with the CSS Highlight API, Escape returns to the page.
- **Version history:** Ctrl+S asks for a name and stores `{ path, name, kind, html, page, words, savedAt }` in `/api/data/folio/versions`; an automatic version after 10 minutes of editing; History panel lists, previews, deletes and restores (the current text is first kept as "Before restoring …").
- **Export:** HTML (standalone, pictures embedded as data URLs, real pigment colours, `@page` size and margins), Markdown, plain text; **Print** through a hidden iframe with a clean print stylesheet and the theme fonts, so "Save as PDF" gives a proper document.
- **Import** `.txt`, `.md` (marked) or `.html` into a new document; pasted HTML keeps structure but loses foreign styles, scripts, event handlers and outside pictures; all HTML goes through DOMPurify.
- **Comments (P2):** select words, Ctrl+Alt+M (or the speech-bubble button), write the comment; the words are marked, hovering shows the comment, and the Comments panel (sticky-note button, with a count) lists them with author and time, jumps to one on click and resolves it.
- **Page breaks (P2):** Insert → Page break; the status bar counts pages and print starts a new page there.

### Verified in the browser (port 18109, 1440×900, real key presses; `agent-browser errors` empty in every run)
- Autosave, the last team's failure: typed, waited for Saved, typed more, waited, typed again and closed the window at once, reopened from Ctrl+K: all six phrases there (`02-doc.png`, `03-closed.png`). Typing then reloading at once keeps the words too.
- Every toolbar command on a new document (`04-toolbar.png`), link insert/edit/remove + undo/redo, table insert 2×3, add row and column, delete column and row, picture insert, 25 %, drag to 44.9 % (`06-image.png`), horizontal line, check box toggle, page setup Letter + wide.
- Find "studiolo": 8 matches, Match case 6, Replace one, Replace all, Escape (`07-find.png`). Versions: Ctrl+S, preview, restore with the backup version (`08-history-preview.png`, `11-day.png`); automatic version after 10 minutes (clock moved forward in the page). Conflict banner and Keep mine (`13-conflict.png`). Export HTML/MD/TXT captured from the real menu; print document rendered and saved as a 2-page PDF (`12-print-doc.png`, `12-print.pdf`). Import of `Welcome to Commonplace.md` and `Reading list.txt` (`10-imported.png`). Both themes (`02-doc.png` Lamplight, `11-day.png` Day). Fresh account: the sample opens with its outline, picture, table and check list, and the close/reopen test passes again (`19-fresh.png`); Letter template (`20-letter.png`).
- Screenshots in `/projects/sandbox/ops/shots/os-frontend-4/`.
- Comments: added with Ctrl+Alt+M, saved, still there after a reload, resolved from the panel; typing right after a new comment stays outside it (`18-comment.png`). Page break: 2 pages (`17-pagebreak.png`). Paste of styled HTML with a script, an onclick and an outside picture keeps only the text and bold. Ctrl+click on a link and the new "Open link" button in the link dialog both open it in a new tab.
- Independent review (fresh context) found two text-loss bugs, both fixed and retested: switching to another document while an autosave was pending could drop the last keystrokes or, on a slow server, save the new document's text into the old file (the save loop now stops when the editor shows another document, the page is read-only while the next document loads, and the old one is saved first); "Show that version" on a conflict replaced unsaved text without a backup (it now keeps it as a version first).
- Second independent review (04:51) found: two Opens in quick succession could leave the first document unsaved (now only the latest Open wins and whatever document is shown is saved before the swap; retested: typing then opening another document at once saves the text into the right file), Ctrl+Alt+M matched `e.key` (fails on macOS; now `e.code`), and a triple-clicked paragraph was refused for a comment (fixed, not verifiable with the test browser). Its fourth finding (comment changes outside the undo stack) is fixed for adding a comment and listed under Gaps for resolving.
- Bug found and fixed on the way: a save with nothing to do finished before `d.running` was assigned, so after Ctrl+S, Rename or Open on a saved document every later save was silently skipped. Fixed with `await null` first (commit "a save with nothing to do no longer blocks later saves").

### Proposed feature lines
## Folio
- Sample document: open Folio from the shelf and click "On the art of the studiolo" under Recent documents; it opens on a paper page with a title, headings, a quote, a list, a picture of a star, a table and a check list, and the outline on the left lists its headings.
- Never loses a word: in that document click at the end of a paragraph, type a sentence, wait for "Saved" in the status bar, type a second sentence, wait for "Saved", type a third and close the window at once; reopen the document from Ctrl+K and all three sentences are there.
- New from a template: in Folio choose File → New document → Letter, keep or change the name and press Enter; a letter with your name, today's date, greeting and signature opens, and Cabinet shows it in Documents.
- Character formatting: select a word and press Ctrl+B, Ctrl+I, Ctrl+U and Ctrl+Shift+X, then pick Colour → Vermilion and Highlight → Ochre from the toolbar; the word is bold, italic, underlined, struck through, red and highlighted, and stays so after a reload.
- Paragraph styles and fonts: put the cursor in a paragraph and choose Heading 1 from the style menu (it shows "Body"), then Mono from the font menu and Larger from the size menu; the heading appears in the outline, and clicking it in the outline jumps there.
- Lists: on an empty line press Ctrl+Shift+8 and type two items, press Tab on the second to nest it; Ctrl+Shift+7 makes a numbered list, Ctrl+Shift+9 a check list whose box you tick with a click.
- Links: select two words, press Ctrl+Shift+K, type "metmuseum.org" and press Enter; the words become a link to https://metmuseum.org, Ctrl+click opens it, and with the cursor inside it Ctrl+Shift+K again offers Open link, Remove link and Save.
- Pictures: click the Picture button (the file dialog opens in Pictures) and double-click Lute.svg; click the picture and choose 25 %, then drag its corner handle to make it larger.
- Tables: click Insert table, type 2 for Rows, Tab, 4 for Columns and press Enter, type in a cell and press Tab to move on; with the cursor in the table, the Table menu inserts a row below or a column right and deletes a row or column.
- Find and replace: in the sample document press Ctrl+F and type "studiolo"; the bar shows "1 of 8" and highlights every match, Match case makes it 6, type "study" in Replace with and click Replace all; Ctrl+Z brings back the last one.
- Versions: press Ctrl+S, name the version "First draft" and press Enter, change the title, then open Version history (clock icon), click "First draft" to preview it and click "Restore this version"; the old title is back and "Before restoring “First draft”" is listed too.
- Export: choose File → Download as HTML, Download as Markdown and Download as plain text; three files named after the document download, and the HTML file opens in a browser with its picture and colours.
- Print or PDF: press Ctrl+P (or File → Print or save as PDF…); the browser's print dialog shows only the document on clean pages in the document's page size, ready for "Save as PDF".
- Import: choose File → Import a text, Markdown or HTML file…, open Notes and double-click "Welcome to Commonplace.md", press Enter on the name; a new Folio document opens with its headings and lists.
- Page setup and counts: click "A4 · normal margins" in the status bar and pick Letter, then Wide margins; the page changes shape, and the status bar shows words, characters, reading time and pages (Insert → Page break adds a page).
- Comments: select a few words, press Ctrl+Alt+M, type "Check this date" and press Enter; the words are marked, the Comments panel lists the comment with your name, clicking it selects the words, and Resolve removes the mark.

### Decisions
- Ctrl+K stays the shell's command bar everywhere; the link shortcut is Ctrl+Shift+K.
- Colours, fonts and sizes are stored as `<font color|face|size>` with sentinel values that `app.css` maps to the pigment tokens, so a document follows Day/Lamplight on screen and native undo keeps working; exports and print resolve them to Day pigments. Highlights use sentinel `background-color` values the same way.
- Title is `h1`, Heading 1 to 3 are `h2`–`h4` (Markdown export uses `#` for Title, `##` for Heading 1).
- Markdown export writes pictures as their file path (`/Pictures/Lute.svg`); HTML export embeds them.

### Gaps
- Comments are listed in a side panel next to the page rather than drawn beside each line; no replies. The page count is an estimate from the page height (no on-screen page boundaries other than forced page breaks).
- Undo history does not survive switching document or reload; restoring a version, table row/column edits, ticking a check box and resolving a comment are not undoable with Ctrl+Z (adding a comment is: verified, Ctrl+Z right after removes it) (they are changed outside the browser's editing commands; they save, and restoring keeps a backup version). Pressing Ctrl+Z right after one of them can undo an earlier typing step instead.
- Find does not match across a line break or two table cells; Replace all on thousands of matches is slow.
- Typing right after a link or a bold word continues that formatting (browser behaviour of contentEditable).
- The keepalive flush on page hide is limited by the browser to about 64 KB; larger documents rely on the 700 ms autosave having run.
- Versions are data items of at most 256 KB each (the data API limit); a larger document cannot be versioned and Folio says so in a toast.

### Requests
- Icon seat: `/theme/icons/apps/folio.svg` exists already; nothing needed.
- Tester: please try the feature lines above in both themes.

### Credits
- No new outside code. Uses the vendored DOMPurify (Apache-2.0 / MPL-2.0) and marked (MIT) already in `web/vendor/`.
