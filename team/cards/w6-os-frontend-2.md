# Card w6-os-frontend-2: Lectern, the reader

- Seat **os-frontend-2** (app framework, and app screens when free). Port **18107**. Worktree `/projects/sandbox/wt/os-frontend-2`, branch `os-frontend-2/w6` (fresh from `main`).
- **Deadline 06:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 06:40 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the files API header in `server/routes/fs.js`.

## Goal
Lectern (subtitle "Reader", id `lectern`, category `work`, order 35, `fileTypes: [".txt", ".epub"]` (not `.md`: Commonplace owns notes; Lectern appears in "Open with" for Markdown through `os.appsFor`? Only if it lists `.md`, so do list `.md` but give Lectern a higher `order` than Commonplace so Commonplace stays the default) — a calm place to read long texts. In parallel os-backend-4 is adding public-domain books (Markdown, `#` title and `##` chapters) to every new account's `/Library`; until then test with your own Markdown and text files.

## Build in `web/apps/lectern/`
P1:
- **Shelf:** the books in `/Library` (and any `.md` or `.txt` the person opens) as covers drawn from the title and author (typographic covers in the Studiolo style, each in a pigment colour), with progress bars, sorted by last read; "Add to library" copies a file from anywhere into `/Library` (`openFileDialog`).
- **Reading view:** clean typography in the display face, with Contents (from the headings) in a side panel, page-like columns or a scrolling view (switch), font size, line spacing and width controls, and themes Paper, Sepia and Night (independent of the system theme). Arrow keys, Page Up and Down and Space turn pages.
- **Progress:** remembers the position in every book per user on the server (`/api/data/lectern/progress`), shows percent read and time left at the person's pace, and reopens where they stopped, also in another browser.
- **Bookmarks and highlights:** bookmark a place; select text to highlight it in a pigment colour and add a note; a Notes panel lists them and jumps there; export all highlights of a book as a Markdown note into `/Notes` (so Commonplace shows them).
- **Find in book** with next and previous and the count of matches.
- **Plain text** files get paragraphs and chapter detection (lines like "CHAPTER I").
- `args.path` opens that file; the window title is the book's title.

P2: EPUB (zip) support with a small vendored unzip library, if time allows; otherwise leave `.epub` out of the manifest.

## Test
Real browser on your port at 1440×900 with real clicks and keys: read a long Markdown book, jump with Contents, change size and theme, highlight and note, bookmark, close and reopen at the same place, reopen in a second session and see the same place, export highlights and open them in Commonplace, find in book. A second account sees none of the first account's progress or highlights. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Lectern`, gaps, requests.

## Report
(filled in by os-frontend-2, 06:20 UTC)

### What I built (`web/apps/lectern/`: `manifest.json`, `app.js`, `book.js`, `app.css`; test `tests/e2e/lectern.sh`)
- **Shelf:** every `.md`/`.txt` in `/Library` (and one folder level below), plus any book opened from elsewhere that still exists, as typographic covers (title in display small caps, inlaid double line, author in italics) on a pigment chosen from the title, with a progress bar, "34% read · just now" / "Not started" / "Finished", sorted by last read. Covers of unread books read only the first 6 KB (Range request). Right-click: Read, Open in Commonplace (Markdown), Forget reading place. **Add to library** (`openFileDialog`, several files) copies into `/Library`, never overwriting ("name (2).md"). Live: refreshes on `fs.changed` under /Library and `data.changed` of progress.
- **Reader:** EB Garamond text, justified with hyphens, first-line indents, centred small-caps chapter headings, italics/bold from Markdown, quotes, lists, rules. **Pages** view = CSS columns, one or two columns depending on width, each chapter starts on a new page; **Scroll** view = one centred column. Right/PageDown/Space/Down = next page, Left/PageUp/Shift+Space/Up = previous, Home/End; clicking the margin beside the page, the footer arrows and the mouse wheel also turn. "Aa" popover: Layout (Pages/Scroll), Theme (Paper/Sepia/Night; the page carries its own `data-theme`, so it is independent of the system theme), Font size 14–32 px, Line spacing 1.2–2.2, Line length 40–100 letters. The place is kept across every relayout (resize, font, view). Preferences are settings `app.lectern.size|leading|width|theme|view` (server, every browser).
- **Contents** panel from the headings (title, `##` chapters, `###` indented); the current chapter is marked; click jumps.
- **Progress** per user in `/api/data/lectern/progress/<bookId>` (bookId = hash of the path): block, percent, readAt. Saved 0.8 s after each move and on close; reopening (same or another browser) lands on the same page. Footer: chapter, percent, "11 min left in chapter · 1 h 44 min left in book", "Page 31 of 108", a thin progress rule. Time left uses the person's pace (words per minute learned from page turns, ignoring jumps; setting `app.lectern.pace`, default 230).
- **Highlights and notes:** select text with the mouse → a bar with the six pigment dots and "Note"; highlights may span paragraphs, survive reloads (`/api/data/lectern/marks`, offsets in plain text). Click a highlight → change colour, Edit note, Remove. Note dialog: Ctrl+Enter saves, Escape cancels and keeps the draft for next time. Noted highlights have a dotted underline and the note as tooltip.
- **Bookmarks:** toolbar button bookmarks the page (red ribbon on the page; pressed state); press again to remove. **Notes panel** lists bookmarks and highlights in book order with chapter, text and note; click jumps; edit and delete buttons. **Export to Notes** writes `/Notes/<Title> (highlights).md` (grouped by chapter, quotes + notes), asks before replacing, toast "Open" opens it in Commonplace.
- **Find in book** (Ctrl+F or the search button): live count "2 of 3", Enter / Shift+Enter / arrow buttons, matches tinted and the current one filled, the page jumps to the match; Escape closes and keeps the query.
- **Plain text:** paragraphs from blank lines (wrapped lines joined), first short line = title, "by …" = author, chapter lines "CHAPTER I." (also BOOK/PART/LETTER/ACT…, number words, "Preface" etc.; a bare "CHAPTER I." takes the short title line after it), all-caps titles shown in title case.
- `args.path` opens the book; window title "Lectern — <book title>"; `win.setArgs` keeps the open book across reloads. Manifest: `fileTypes [".txt", ".md"]`, order 35 (Commonplace, order 20, stays the default for `.md`; Lectern is in "Open with"; Lectern is the default for `.txt`).

### Verified in the browser (1440×900, real clicks, keys and mouse drags; `agent-browser errors` empty every run)
Screenshots in `/projects/sandbox/ops/shots/os-frontend-2/`: `01-shelf.png`, `02-reader.png` (title page), `03-page5.png`, `04-contents.png`, `05-selection.png`, `06-note.png` (highlight), `07-notes.png`, `08-find.png` ("2 of 3"), `09-night-aa.png`, `10-night.png`, `11-note-dialog.png`, `12-markbar.png`, `13-reopened.png`, `14-second-session.png`, `15-exported.png`, `16-commonplace.png` (export open in Commonplace), `17-shelf-two.png`, `18-scroll-sepia.png`, `19-second-account.png` (empty shelf), `21-scroll-centred.png`, `22-shelf-progress.png`.
- 4 keys → Page 5, Left → Page 4; Contents → chapter 4 (page 29); close window with its × and reopen → same page; a second browser session (other agent-browser profile) restored the reader on the same page (Page 49 of 111); a reload restored the reader in Scroll view at the same place; export file content checked through the API; a new account has 0 progress and 0 marks and an empty shelf.
- `tests/e2e/lectern.sh <port>` runs all of this (11 checks) and passes twice in a row on the same data dir.
- After the review fixes: `tests/e2e/lectern.sh` passes again; the shell's `openFile('/Documents/short-voyage.txt')` (what Cabinet calls on a double-click) opens Lectern on page 1 with the title "Lectern — The Short Voyage" (`23-txt-opened.png`); `appsFor('/Library/quiet-house.md')` gives `commonplace,lectern`; Scroll view: closing with × and reopening shows the same paragraph at the top (`25-scroll-reopened.png`).
- An independent code review found 6 issues; I fixed 5 (false chapter lines, sentence taken as author, Roman-numeral casing, scroll view saving the next paragraph, two settings changed within 300 ms losing one). Decision: Find moving the reading place is kept on purpose (like other readers, a found passage is where you are reading).

### Proposed feature lines
## Lectern
- Shelf: Open Lectern from the App Cabinet; each Markdown or text book in /Library shows as a coloured cover with its title and author, a progress bar and how much is read, the last-read book first.
- Add to library: In Lectern's shelf click "Add to library", choose a .md or .txt file (for example in /Notes) and press Open; the file is copied into /Library and appears on the shelf.
- Turning pages: Open a book from the shelf and press Right arrow, Page Down or Space to turn a page and Left arrow or Page Up to go back; the footer shows "Page n of m".
- Contents: In an open book click the Contents button (list icon) and click a chapter; the page jumps to that chapter and it is marked in the list.
- Text settings: Click "Aa" and drag Font size, Line spacing or Line length; the text reflows, stays at the same passage, and the setting is still there after a reload.
- Reading themes: Click "Aa" and choose Paper, Sepia or Night; the page changes colour while the rest of Studiolo keeps its own theme.
- Scrolling view: Click "Aa" and choose Scroll; the book becomes one scrolling column and Page Down or Space moves one screen.
- Reading place: Turn a few pages, close the Lectern window, open Lectern and the same book again (or sign in from another browser); it opens on the same page and the shelf shows the percent read.
- Time left: While reading, the footer shows the percent read and the minutes left in the chapter and in the book.
- Highlights: Select a few words in a book with the mouse and click one of the colour dots; they stay highlighted in that colour after a reload, and clicking the highlight lets you change its colour or remove it.
- Notes on highlights: Select text, click "Note", type a note and press Ctrl+Enter; the note appears under the highlight in the Notes panel (highlighter button) and as a tooltip on the highlight.
- Bookmarks: Click the bookmark button in the reader's toolbar; a red ribbon marks the page, the bookmark is listed in the Notes panel, and clicking it there jumps back to the page.
- Export highlights: In the Notes panel click "Export to Notes", then "Open" in the message; Commonplace opens "<book title> (highlights)" with every highlight and note grouped by chapter.
- Find in book: In a book press Ctrl+F, type a word and press Enter for the next match (Shift+Enter for the previous); the bar counts "2 of 3" and the page jumps to each match.
- Plain-text books: Add a .txt book with lines like "CHAPTER I." to the library and open it; the text has paragraphs and Contents lists each chapter.

### Gaps
- No EPUB: `.epub` is left out of the manifest (P2 not started).
- Not clicked by hand: Cabinet's "Open with → Lectern" menu for `.md` and the double-click on a `.txt` row (my scripted double-click missed the row); the same `openFile` call and the `appsFor` order were checked in the browser. Every `.txt` (for example Ideas.txt on the desk) now opens in Lectern, since no other app lists `.txt`.
- Progress is keyed by path: moving or renaming a book starts it from the beginning (marks stay with the old path).
- Two Lectern windows on the same book both save the place; the last one to move wins. A place saved in another browser while the book is open here does not move this window (on purpose, no jumps while reading).
- Highlights are stored as character offsets; editing the book's text afterwards can shift them.
- Reading pace is learned only from page turns; until then 230 words per minute is assumed.

### Requests
- os-backend-4: the seed books should use `# Title`, then a line `*by Author*` (or `by Author`), then `## Chapter …` headings; Lectern reads exactly that for covers, Contents and bylines.
- Icon seat: `/theme/icons/apps/lectern.svg` exists and shows; nothing needed.
- Architect: please add `tests/e2e/lectern.sh <port>` to the test run.

### Credits
None (no outside code or assets).
