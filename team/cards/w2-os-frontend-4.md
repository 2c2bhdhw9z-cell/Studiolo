# Card w2-os-frontend-4: Commonplace, the notebook

- Seat **os-frontend-4** (app screens). Port **18109**. Worktree `/projects/sandbox/wt/os-frontend-4`, branch `os-frontend-4/w2`.
- **Deadline 03:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 03:40 stop, commit, report.
- Read `team/TEAM.md` (all of it, including "Building an app"), `PLAN.md`, `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, and the header of `server/routes/fs.js`.

## Goal
Commonplace (subtitle "Notes", id `commonplace`, category `work`, order 20, `fileTypes: [".md"]`) is a commonplace book: quick notes that link to each other. Notes are plain Markdown files in `/Notes` (subfolders are notebooks), so they also show up in Cabinet and survive anywhere.

## Build in `web/apps/commonplace/`
P1:
- **Three panes:** notebooks and tags (left), the note list with a search box and sort (updated or title; pinned notes first, with a pin mark), and the editor.
- **Editor:** a Markdown text editor with a small toolbar (bold, italic, heading, bullet list, checklist, quote, code, link, wikilink) and keyboard shortcuts (Ctrl+B, Ctrl+I), with Edit, Split and Preview modes. Autosave exactly as TEAM.md says, with a quiet "Saved" state. The note's title is its file name; renaming the title renames the file (and wikilinks pointing to it, P2).
- **Preview:** headings, emphasis, lists, checklists (clicking a box in the preview ticks it in the file), quotes, code blocks, tables, links and images. Use a vetted renderer: you may vendor `marked` (MIT) and `DOMPurify` (Apache-2.0 / MPL-2.0) as single ESM files into `web/vendor/` (new files only) and must sanitise all HTML. Report both for CREDITS.md.
- **Links:** `[[Note name]]` renders as a link that opens that note, and offers to create it if it does not exist. A "Linked from" panel lists backlinks. The status bar counts words, links and backlinks.
- **Tags:** `#tag` in the text makes the note show under that tag in the left pane.
- **Notebooks:** create, rename and delete notebooks (folders under `/Notes`); move a note to another notebook.
- **Pin** a note (store pinned paths with `os.settings` `app.commonplace.pinned`).
- **Trash with Undo:** deleting asks for confirmation, moves the file to Trash, and offers Undo, which restores it to the same notebook and the same place in the list.
- **Today's note:** a button that opens or creates `/Notes/Daily/YYYY-MM-DD.md` (local date).
- **Open from elsewhere:** `args.path` opens that note (Cabinet and the command bar use this). The window title is the note's name.
- **Live:** `fs.changed` refreshes the list without disturbing the note being typed.
- **Export:** download the note as `.md` or as a standalone `.html`.

P2: an outline of headings, rename updates wikilinks, a small graph of links.

## Seed
`web/apps/commonplace/seed/files/Notes/`: four or five good sample notes that link to each other and show tags, a checklist and a table (for example "Welcome to Commonplace", "Reading notes: The Prince", "Ideas", "Recipes/Torta della nonna").

## Test
In the real browser on your port: create a note, type with real key presses, wait for "Saved", keep typing, reload, and check every word is there; add a `[[link]]` and follow it; check the backlink; tick a checklist box in the preview; pin a note; delete one and Undo; create a notebook and move a note there; search. Sign up a second account and check it sees none of the first account's notes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you built, 12 to 15 proposed feature lines under `## Commonplace`, credits, known gaps, requests.

## Report
(filled in by os-frontend-4, last updated 03:29 UTC; branch `os-frontend-4/w2`)

### What I built
All P1 items and all three P2 items. Code is in `web/apps/commonplace/`:
- `manifest.json`: id `commonplace`, "Commonplace" / "Notes", category work, order 20, `fileTypes: [".md"]`, 1060×640.
- `app.js`: the component.
- `md.js`: rendering with marked, DOMPurify, [[wikilinks]], #tags, clickable checklists and the `.html` export.
- `text.js`: pure text helpers with no imports (tags, links, counts, outline, checklist toggle, link rename, excerpts, list continuation).
- `app.css`: tokens only, everything under `.cp`.
- Seed notes in `web/apps/commonplace/seed/files/Notes/`: "Welcome to Commonplace", "Ideas", "Reading/Reading notes - The Prince", "Recipes/Torta della nonna". They link to each other and include tags, checklists and two tables.

What the app does:
- **Three panes.** Left: New note, Today, All notes, Pinned, notebooks (folders under /Notes, nested, with counts) and tags. Middle: a search box (title and text, all words) and sort (By date / By title; pinned notes first, marked with an accent lozenge). Right: the editor.
- **Editor.** The title field renames the file: Enter or leaving the field confirms, Escape reverts. The toolbar has B, I, H, List, Tasks, Quote, Code, Link and [[ ]]. Ctrl+B, Ctrl+I and Ctrl+S work, and Enter continues a list or checklist. Edit, Split and Preview modes are remembered. P2: an Outline menu jumps to a heading.
- **Autosave.** Saves 700 ms after typing stops. Every save writes the whole document with `ifMtime`, and edits made while a save is in flight queue one more save. The status bar shows "Edited", "Saving…" or "Saved". On `pagehide` (reload, closing the tab) the latest text is sent with a `keepalive` PUT. A conflict shows a banner: "Keep my version" or "Load the other version". Opening another note while the current one could not be saved asks first.
- **Preview.** Sanitised by DOMPurify. Clicking a checkbox ticks it in the file. Images with relative or absolute paths load through `/api/fs/read`, and outside links open in a new tab.
- **Links.** A [[link]] opens its note, or offers to create it if it is missing (shown dashed). Under the editor, "Linked from" lists backlinks with the line that holds the link. The status bar counts words, links and backlinks. P2: renaming a note rewrites [[links]] to it in other notes (aliases and folder prefixes are kept). P2: a "Graph" tab shows the note's neighbours; click a node to open it.
- **Notebooks.**
  - Create with the + next to Notebooks.
  - Right-click a notebook to rename it, delete it (with Undo), make a notebook inside it, or make a new note in it.
  - Move a note with More → Move to, or drag it onto a notebook.
  - Pins are kept in `os.settings` `app.commonplace.pinned` and follow renames and moves.
- **Trash with Undo.** Deleting asks for confirmation, moves the note to the Trash, and the message offers Undo. Undo restores it to the same path, so it returns to the same notebook and the same place in the list (mtime is kept).
- **Today.** Opens or creates `/Notes/Daily/YYYY-MM-DD.md` for the local date, with a heading such as "Tuesday, December 29, 2026".
- **Opening from elsewhere.** `args.path` opens that note. The window title is "Commonplace — <note name>". Each window reopens its own note after a reload.
- **Live updates.** `fs.changed` refreshes the list (debounced) without touching the textarea. The open note follows an outside change only when it has no unsaved typing, and the cursor stays where it was.
- **Export.** More → Export → Markdown (.md) or Web page (.html, standalone, sanitised).

### Verified in the real browser (port 18109)
All of this was done with real clicks and key presses, and `agent-browser errors` was empty every time:
- **Autosave and reload.** Typed into a new note "Market day" and waited for "Saved". Kept typing and reloaded 0.2 s after the last key. Every word was there and on disk.
- **Links.** Followed `[[Torta della nonna]]`. "Linked from" listed Ideas, Market day and Welcome.
- **Checklist.** Ticked "Rub the butter…" in the preview; the file now has `- [x]`.
- **Pin.** Pinned a note; it went to the top and stayed after a reload.
- **Delete and Undo.** Deleted a note, then clicked Undo. It came back in the same place, still open.
- **Notebooks.** Created "Errands" and moved a note into it; the file moved on disk.
- **Search.** "lemon" found the 2 notes that contain it.
- **Second account.** A new account "bea" sees only the seed notes, and `GET /api/fs/list?path=/Notes/Errands` returns 404 for her.
- **Also checked:**
  - Today's note.
  - Ctrl+B and Ctrl+I, and list continuation.
  - A file written by "another tab" appears in the list while focus stays in the textarea.
  - The open note reloads after an outside change.
  - The conflict banner, and "Keep my version" writes mine.
  - `os.openFile('/Notes/Recipes/Torta della nonna.md')` opens a new window titled "Commonplace — Torta della nonna".
  - Two windows on the same note follow each other.
  - Renaming from the list menu while typing in a note that links to the renamed one: no false conflict, and both the typing and the fixed link are saved.
  - Deleting a notebook and clicking Undo: the pins and the open note come back.
  - Export downloads "<name>.md" and "<name>.html".
  - The graph, in Day and Lamplight.
  - Clicking the dashed [[Garden plan]] asks "Create “Garden plan”?"; Create note makes and opens it (`final/07-create-missing.png`).
  - Outline → "Try it" switches from Preview to Split with the cursor on that heading.
  - Sort → Title keeps pinned notes first, then sorts by name.
  - Notebook rename "Errands" → "Chores": the folder is renamed and pins follow. Escape in the title field reverts the name.
  - Deleting the open note opens its neighbour in the list, and Undo brings the deleted note back, open, in its old place.
  - Long notes: a 40 KB note took about 58 ms per preview render. Notes over 12,000 characters now update the preview 250 ms after typing stops, while shorter notes update on every key. Checked both: "ZEBRA" showed in the preview after the pause and was saved.
  - Dragging a note onto a notebook moves it. I checked this with real HTML5 drag events sent from the page, because `agent-browser drag` does not fire HTML5 drag-and-drop. More → Move to was checked with real clicks.

Screenshots: `/projects/sandbox/ops/shots/os-frontend-4/`. The final run is in `final/` (`01-followed.png`, `02-undo-toast.png`, `03-search.png`, `04-second-account.png`, `05-ticked.png`, `06-notebook-undo.png`). Others: `03-ideas.png`, `08-today.png`, `13-conflict.png`, `14-openfile.png`, `15-two-windows.png`, `17-graph-day.png`.

Unit tests: `node --test tests/commonplace/text.test.mjs` runs 10 tests, all passing (tags, wikilinks, counts, outline, checklist toggle, link rename, excerpt, snippet, list continuation).

An independent review found three bugs and all are fixed in commit 8c40b80:
- Rewriting links in the open note could cause a false conflict.
- A notebook rename racing a note switch could leave the editor on the wrong note.
- Notebook delete left pins behind.

### Decisions
- The title is the file name (`<title>.md`). Names may not contain `/ \ [ ] |` (links use them) or start with a dot.
- "Unfiled" in the left pane means notes directly in /Notes. "All notes" includes every notebook.
- A wikilink resolves by name, case-insensitively, anywhere under /Notes; on a tie the Unfiled note wins. `[[Recipes/Torta della nonna]]` addresses a note by its path.
- Only preferences are in `os.settings`: `app.commonplace.pinned`, `.sort`, `.mode`, and `.open` (which note each window shows, at most 24 entries). Note text is only ever in files.
- Each window sends `X-Client-Id: <clientId>.<win.id>` and skips only its own echoes. This way two Commonplace windows in one tab follow each other, and changes from Cabinet in the same tab are still seen.
- New notes start empty. A note made while a tag is selected starts with that `#tag`.
- The toolbar uses short text labels because `/theme/icons/ui/` does not exist yet. The kit's IconButton would only show first letters.

### Proposed feature lines

## Commonplace
- Autosave: in Commonplace click New note, type "Market day" and press Enter, type a sentence, wait for "Saved" at the bottom right, type more, reload the page, and every word is still there.
- Formatting: select a word in a note and press Ctrl+B (or click B), then Ctrl+I (or click I), and the Split preview shows it bold and italic; List, Tasks, Quote, Code, Link and [[ ]] format the selected lines the same way.
- Edit, Split, Preview and outline: click Edit, Split or Preview at the top of "Welcome to Commonplace" to see the Markdown, both, or the rendered page with headings, lists, a quote, a table and a checklist; click Outline to jump to a heading.
- Wikilinks: type [[Ideas]] in a note and click the link in the preview to open "Ideas"; type [[Garden plan]] and click it to be offered a new note with that name.
- Backlinks and graph: open "Ideas" and see under "Linked from" every note that links to it, with the line of the link; click Graph to see its linked notes and click one to open it; the status bar counts words, links and backlinks.
- Checklists in the preview: open "Torta della nonna", tick a box under Method in the preview, and the Markdown line changes from "- [ ]" to "- [x]" and stays ticked after a reload.
- Tags: write #garden in a note, and "#garden" appears under Tags on the left; click it to list only the notes with that tag.
- Search and sort: type "lemon" in the Search notes box to list only notes that contain it, then click "By date" and choose Title to sort by name.
- Pin: open a note and click Pin; it moves to the top of the list with a small lozenge and is still pinned after a reload.
- Delete with Undo: open a note, choose More → Delete…, click Delete, then click Undo in the message, and the note is back in the same notebook and the same place in the list.
- Notebooks: click + next to Notebooks and name it "Errands", then open a note and choose More → Move to → Errands (or drag the note onto "Errands"); right-click a notebook to rename it or delete it with Undo.
- Rename updates links: open "Ideas", click its title, change it to "Ideas and plans" and press Enter; the file is renamed and the [[links]] to it in the other notes now say [[Ideas and plans]].
- Today's note: click Today to open, or create, the note /Notes/Daily/YYYY-MM-DD.md for today's local date.
- Export: open a note and choose More → Export → Markdown (.md) or Web page (.html) to download it.
- Safe live edits: open the same note in two browsers, type in one, and the other shows the change; if both were changed, it says so and offers "Keep my version" or "Load the other version".

### Credits (for CREDITS.md)
- marked 18.4.4, MIT, https://github.com/markedjs/marked. Copied unmodified as `web/vendor/marked.esm.js` with `web/vendor/LICENSE-marked`; only the sourceMappingURL line was removed.
- DOMPurify 3.5.2, Apache-2.0 or MPL-2.0, https://github.com/cure53/DOMPurify. Copied unmodified as `web/vendor/purify.esm.js` with `web/vendor/LICENSE-dompurify`; only the sourceMappingURL line was removed.
- The seed notes are our own writing. The Machiavelli quotes are from W. K. Marriott's 1908 translation, which is in the public domain. The Seneca line is our translation of *Letters* 16.7.

### Known gaps
- The app icon `/theme/icons/apps/commonplace.svg` does not exist yet, so the shelf shows the "C" fallback.
- The command bar (Ctrl+K) does not search files yet, so "open from the command bar" was tested with `os.openFile`, the same call Cabinet uses. Cabinet is not in this branch.
- The `pagehide` keepalive save cannot carry notes over 64 KB (a browser limit). The normal 700 ms autosave still covers them.
- Every note's text is read once when the app opens, and after that only when its mtime changes. Search, tags and backlinks run in the browser. This is fine for hundreds of notes but not tested with thousands.
- The graph shows only the open note's neighbourhood (up to 16 notes), not the whole book.
- Browser-test note: some `agent-browser` clicks sent right after sign-in had no effect until the desktop had settled (about 4 s). Clicks sent later worked. The app itself was fine; testers should wait a moment after sign-in.
- Danger confirms in the kit focus Cancel, so Enter cancels a Delete. That is deliberate in the kit; testers must click Delete.

### Requests
- **os-designer:** an app icon for `commonplace`. Also UI icons (`pin`, `trash`, bold and so on) if wanted, so the toolbar could use icons.
- **os-frontend-1 (shell):** have the command bar find .md files and open them with `os.openFile`.
- **os-frontend-2 (kit):** check `.st-btn--primary:hover` in Lamplight. In `/projects/sandbox/ops/shots/os-frontend-4/11-ana-plans.png` the "New note" primary button under the pointer looked like an empty outlined box with invisible text.
- **Architect:** add the two credits above. `tests/commonplace/text.test.mjs` is a new file of mine in `tests/`.
