# w4-os-tester-1: System, Cabinet and Commonplace feature lines, tested in a real browser

- Tester: os-tester-1, 04:17 to 05:10 UTC, 2026-12-29. Build: `main` at 5e71b5b (branch `os-tester-1/w4`), `node server/index.js` with a fresh `DATA_DIR` per run, demo / demo, agent-browser at 1440x900, ports 18114, 28114, 38114, 48114, 58114.
- Method: real clicks, keys and drags (`click`, `dblclick`, `keyboard type`, `press`, `drag`, `mouse down/up` incl. right button, `upload`, `download`). `eval` only to read state, plus the console `fetch` that line S12 itself asks for, and to put a test WAV/WebM into /Music. Screenshots: `/projects/sandbox/ops/shots/os-tester-1/` (`s/` System, `c/` Cabinet, `n/` Commonplace, `j/` judge checks). Scripts and logs: `/projects/sandbox/ops/os-tester-1/`.
- Verdicts: **PASS** = reproduced exactly as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = cannot be done as written.

**Totals: 34 PASS, 11 REWORD, 15 FAIL** (System 11 / 4 / 15, Cabinet 11 / 4 / 0, Commonplace 12 / 3 / 0). All 15 FAILs are Letters and Salon lines: there is no Letters or Salon app on `main`.

## System (os-backend-1, os-backend-2, os-backend-3)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| S1 | Every account has its own files | PASS | s/01-list.png | Desk, Documents, Downloads, Library, Music, Notes, Pictures. |
| S2 | Files open in the browser | PASS | s/02-read-md.png | Guide shown as text. |
| S3 | Pictures open as pictures | PASS | s/03-svg.png | Inlaid-wood pattern seen. |
| S4 | Download any file | PASS | s/04-download.png | Navigation became a download (ERR_ABORTED); header `attachment; filename="Welcome to Studiolo.md"`. |
| S5 | Search inside files | PASS | s/05-search.png | Snippet "…Your files are private. Nobody else…". |
| S6 | Storage use | PASS | s/06-usage.png | `{"used":12091,"quota":1073741824,"trash":0}`. |
| S7 | Files are private | PASS | s/07-signed-out.png | `{"error":"Please sign in.","code":"signed_out"}`. |
| S8 | System statistics | PASS | s/08-stats.png | uptime, node v24.24.0, 8 CPUs, load, memory, users total/online, storage bytes. |
| S9 | Statistics history | PASS | s/09-history.png | 8 samples 10 s apart with rss, load, online. |
| S10 | Who is online | REWORD | s/10-presence.png, j/02-presence.png | Opening the URL in the desktop's own tab closes the desktop, and the answer is `{"users":[]}`. With the desktop open in another tab/browser it lists `Demo`. |
| S11 | Notifications are kept | PASS | s/11-notifications.png, s/11b-after-restart.png | "Tea", unread 1, same after reload and after a server restart. |
| S12 | Reminders fire with no app open | PASS | s/12a-windows-closed.png, s/11-notifications.png | fetch 200 at 04:20:37, every window closed, "Tea" created 04:21:38. |
| S13 | Letters: Welcome letter | REWORD | s/20-mail-inbox.png | No Letters app. `/api/mail/messages?folder=inbox` shows it unread, from Lorenzo Ghiberti, attachment "Studiolo guide.md". |
| S14 | Letters: Search letters | REWORD | s/21-mail-search.png | No Letters app. `/api/mail/search?q=guide` lists the welcome letter. |
| S15 | Salon: General | REWORD | s/23-chat-general.png | No Salon app. `/api/chat/rooms/general/messages` holds the residents' messages and "Everyone, please welcome Demo…". |
| S16-S30 | Letters: Send, Unknown recipient, Attach, Save attachment, Reply, Forward, Drafts, Archive and trash, Labels; Salon: Direct message, Live chat, Mentions, Rooms, Room topic, Reactions and edits | FAIL (15) | — | Need the Letters/Salon screens (POST only). Re-test when the apps land. |

## Cabinet (os-frontend-3)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| C1 | Places | PASS | c/01-documents.png, c/01b-home.png | |
| C2 | New folder | PASS | c/02-projects.png, c/02b-reload.png | Name box opens with "New folder" selected; Projects kept after reload, window back in Documents. |
| C3 | Upload | REWORD | c/03-progress.png, c/03b-uploaded.png | 43 MB file uploaded and listed, toast "Uploaded “Field recording.bin”". The progress bar existed in the DOM but finished before any screenshot; drop from the computer not tried. |
| C4 | Rename in place | PASS | c/04-renamed.png, c/04c-escaped.png | F2 selects "Reading list" without ".txt". |
| C5 | Copy, cut and paste | PASS | c/05-pasted-desk.png, c/05c-after-cut.png, c/05d-place-menu.png, c/05f-pasted-other-window.png | Also into a second window via Open in new window. |
| C6 | Drag to move | REWORD | c/06-dragged.png, c/06b-ctrl-copy.png | Drag to Desk and onto a folder moves (a clash gets "Reading list (2).txt"). **Ctrl held while dropping still moved** ("Moved “Welcome to Studiolo.md” to Desk"). |
| C7 | Keyboard | PASS | c/07a-shift.png, c/07b-ctrla.png, c/07c-backspace.png | |
| C8 | Star | PASS | c/08a-menu.png, c/08b-starred.png | Star mark `aria-label="Starred"`. |
| C9 | Tags | PASS | c/09a-tags.png, c/09b-lapis.png, c/09d-custom-done.png | tags ["Lapis","taxes"] on the server. |
| C10 | Search inside files | REWORD | c/10a-search.png, c/10b-enter.png | Two hits, Ideas.md first; both lines highlighted. **Enter opened Ideas.md in Commonplace, not Reading list.txt.** |
| C11 | Delete and Undo | PASS | c/11a-deleted.png, c/11b-undone.png | |
| C12 | Trash | PASS | c/12a-trash.png, c/12b-restored.png, c/12c-confirm.png, c/12d-emptied.png | "Restored “Reading list.txt” to /Documents."; "Empty the Trash?" → 0 items. |
| C13 | Preview | REWORD | c/13a-lute.png, c/13c-wav.png, c/13d-webm.png | Lute.svg shows, Escape closes; WAV plays (audio, 1 s), WebM shows (video 64 px). A .txt preview was not seen on a screenshot. |
| C14 | Grid, sort and memory | PASS | c/14a-grid.png, c/14c-sorted.png, c/14d-reloaded.png | |
| C15 | Properties and preview pane | PASS | c/15a-props.png, c/15b-pane.png | Name, location, size, kind, created, modified, tags, starred. |

## Commonplace (os-frontend-4)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| N1 | Autosave | PASS | n/01a-saved.png, n/01b-reloaded.png | Reloaded 0.15 s after the last key: all words on screen and on the server. |
| N2 | Formatting | REWORD | n/02a-bold-italic.png, n/02c-buttons-BI.png, n/02d-single.png, n/02b-buttons.png | **Ctrl+B then Ctrl+I (and B then I) gives italic only**: `**fox**` becomes `*fox*`. Each alone works; List, Tasks, Quote, Code, Link, [[ ]], H work. |
| N3 | Edit, Split, Preview and outline | PASS | n/03-Edit.png, n/03-Split.png, n/03-Preview.png, n/03d-outline.png | 3 headings, 8 list items, quote, table, 4 checkboxes; Outline "Try it" puts the cursor on it. |
| N4 | Wikilinks | PASS | n/04b-opened-ideas.png, n/04c-garden.png, n/04d-created.png | |
| N5 | Backlinks and graph | PASS | n/05a-backlinks.png, n/05b-graph.png, n/05c-graph-click.png | 4 backlinks with lines; node click opened Torta della nonna. |
| N6 | Checklists in the preview | PASS | n/06a-ticked.png, n/06b-reloaded.png | File line became `- [x] Rub the butter…`. |
| N7 | Tags | PASS | n/07a-tag.png, n/07b-filtered.png | |
| N8 | Search and sort | PASS | n/08a-lemon.png, n/08b-title.png | Only Torta della nonna has "lemon". |
| N9 | Pin | PASS | n/09a-pinned.png, n/09b-reloaded.png | |
| N10 | Delete with Undo | PASS | n/10a-confirm.png, n/10b-deleted.png, n/10c-undone.png | |
| N11 | Notebooks | REWORD | n/11a-errands.png, n/11b-moved.png, n/11c-nbmenu.png, n/11d-confirm.png, n/11f-undo.png | Create, Move to, rename (Errands → Chores), delete + Undo all work; dragging a note was not tried. |
| N12 | Rename updates links | PASS | n/12-renamed.png | Links in 3 notes now `[[Ideas and plans]]`. |
| N13 | Today's note | PASS | n/13-today.png | /Notes/Daily/2026-12-29.md, "# Tuesday, December 29, 2026". |
| N14 | Export | PASS | n/14a-export-menu.png | Downloads saved: export-note.md (30 B), export-note.html (1374 B, standalone). |
| N15 | Safe live edits | REWORD | j/05-B-sees.png | Two browsers: B showed A's typing ("… live") within 3 s. The conflict run did not finish in time, so "Keep my version" is not claimed. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | Second account in the same browser sees nothing of demo's files, notes or command-bar recents | **NOT DONE** | — | Two runs ran out of time at the sign-out / create-account step. Must be redone. |
| J2 | Same account, second session, sees the same files and notes | PASS | j/03-sessionB-notes.png | "Secret note" made in A listed in B. |
| J3 | Type, wait for Saved, type more, reload: every word there | PASS | n/01b-reloaded.png | See N1. |
| J4 | Escape while typing loses nothing | PASS | judge2.log | "classified 42 more words" kept after Escape and saved. |
| J5 | Slow typing (1 key/s, 15 s) in a note and in a Cabinet rename box, while a second session writes files | PASS | j/04-slow-note.png, j/07-slow-rename.png | Caret moved by exactly 1 per key in both (25→39, 17→31), focus kept. |
| J6 | Smoke: `tests/e2e/smoke.sh 38114` | PASS | `tests/artifacts/smoke-*.png` (git-ignored) | All 6 apps from /api/apps opened through the App Cabinet; no page errors. |

## Bugs found (worst first)
1. **Commonplace: Italic after Bold removes the bold.** Select "fox", Ctrl+B → `**fox**`, Ctrl+I → `*fox*` (buttons do the same). Italic first, then Bold, gives `***dog***` correctly.
2. **Cabinet: Ctrl while dropping still moves** the file instead of copying (agent-browser `keydown Control` + `drag`; may be a harness limit, but not reproduced).
3. **Cabinet: Enter in the search box opens the first hit**, not the one the line names.
4. `/api/presence` is empty when opened in the desktop's own tab (the stream closes).
5. Letters and Salon lines cannot be tried: no app screens on `main`.

## Final lines for FEATURES.md (all reproduced as written)

```
## System
- Every account has its own files: sign in as demo / demo, then open http://127.0.0.1:8080/api/fs/list?path=/ in the same browser and it lists Desk, Documents, Downloads, Library, Music, Notes and Pictures.
- Files open in the browser: signed in, open http://127.0.0.1:8080/api/fs/read?path=%2FDocuments%2FWelcome%20to%20Studiolo.md and the welcome guide appears as text.
- Pictures open as pictures: signed in, open http://127.0.0.1:8080/api/fs/read?path=%2FPictures%2FIntarsia.svg and an inlaid-wood pattern appears.
- Download any file: signed in, open http://127.0.0.1:8080/api/fs/read?path=%2FDocuments%2FWelcome%20to%20Studiolo.md&download=1 and the browser saves `Welcome to Studiolo.md`.
- Search inside files: signed in, open http://127.0.0.1:8080/api/fs/search?q=private and the welcome guide is listed with a short snippet around the word "private".
- Storage use: signed in, open http://127.0.0.1:8080/api/fs/usage and it shows the bytes used and the 1 GB quota (1073741824).
- Files are private: in a signed-out browser, open http://127.0.0.1:8080/api/fs/list?path=/ and it answers "Please sign in."
- System statistics: sign in as demo / demo, then open http://127.0.0.1:8080/api/stats and see the server uptime, Node version, CPU count and load, memory in use, the number of users and users online, and how many bytes your files use.
- Statistics history: sign in as demo / demo, wait half a minute, open http://127.0.0.1:8080/api/stats/history and see a sample every 10 seconds with memory, load and users online.
- Who is online: sign in as demo / demo and keep the desktop open, then open http://127.0.0.1:8080/api/presence in a second tab and see `Demo` listed.
- Notifications are kept: sign in as demo / demo, open http://127.0.0.1:8080/api/notifications and see your notifications with the number unread; they are still there after a reload or a restart.
- Reminders fire on time with no app open: sign in as demo / demo, run `fetch('/api/reminders',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({at:new Date(Date.now()+60000).toISOString(),title:'Tea'})})` in the browser console, close every window, and a minute later open /api/notifications to find "Tea".
- Welcome letter: sign in as demo / demo, then open http://127.0.0.1:8080/api/mail/messages?folder=inbox and see an unread "Welcome to your Studiolo" from Lorenzo Ghiberti with "Studiolo guide.md" attached.
- Search letters: signed in, open http://127.0.0.1:8080/api/mail/search?q=guide and the welcome letter is listed.
- General room: sign in as demo / demo, then open http://127.0.0.1:8080/api/chat/rooms/general/messages and see the residents' welcome messages, ending with "Everyone, please welcome Demo".

## Cabinet
- Places: open Cabinet from the shelf, click Documents in the sidebar and see "Reading list.txt", then click Home in the breadcrumb to go back.
- New folder: in Documents click New folder (or press Ctrl+Shift+N), type "Projects" and press Enter; the folder is there after a reload.
- Upload: in Documents click Upload and choose a file; the file appears in the list and a message says it was uploaded.
- Rename in place: click a file, press F2, type a new name and press Enter; pressing Escape instead keeps the old name.
- Copy, cut and paste: select a file, press Ctrl+C, open another folder (or right-click a sidebar place and choose Open in new window), click the file area and press Ctrl+V; Ctrl+X moves instead of copying.
- Drag to move: drag a file onto Desk in the sidebar or onto a folder in the list and it moves there.
- Keyboard: click a file, then use the arrow keys, Shift+Down to extend, Ctrl+A to select all, Enter to open and Backspace to go up a folder.
- Star: right-click a file, choose Star, then click Starred in the sidebar to find it there with a star mark.
- Tags: right-click a file, open Tags and choose Lapis to give it a blue dot, or Custom tag… to type your own label.
- Search inside files: in Home type "Montaigne" in the search box; "Ideas.md" and "Reading list.txt" appear with the matching line highlighted, and Enter opens the first one.
- Delete and Undo: select a file, press Delete, then click Undo in the message; the file is back in its folder.
- Trash: delete a file, click Trash to see where it came from and when, then press Enter to restore it (a message names the folder) or click Empty Trash and confirm to delete everything for good.
- Preview: in Pictures double-click "Lute.svg" to see it inside Cabinet, and press Escape to close; audio and video files preview the same way.
- Grid, sort and memory: in Pictures click Grid to see thumbnails, choose Sort > Size, reload the page, and Cabinet comes back in the same folder, view and order.
- Properties and preview pane: right-click a file and choose Properties to see its size, kind, dates and tags, or click Preview in the toolbar to keep a preview of the selected file beside the list.

## Commonplace
- Autosave: in Commonplace click New note, type "Market day" and press Enter, type a sentence, wait for "Saved" at the bottom right, type more, reload the page, and every word is still there.
- Formatting: select a word in a note and press Ctrl+B (or click B) to make it bold, or Ctrl+I (or click I) to make it italic, and the Split preview shows it; List, Tasks, Quote, Code, Link and [[ ]] format the selected line the same way.
- Edit, Split, Preview and outline: click Edit, Split or Preview at the top of "Welcome to Commonplace" to see the Markdown, both, or the rendered page with headings, lists, a quote, a table and a checklist; click Outline to jump to a heading.
- Wikilinks: type [[Ideas]] in a note and click the link in the preview to open "Ideas"; type [[Garden plan]] and click it to be offered a new note with that name.
- Backlinks and graph: open "Ideas" and see under "Linked from" every note that links to it, with the line of the link; click Graph to see its linked notes and click one to open it; the status bar counts words, links and backlinks.
- Checklists in the preview: open "Torta della nonna", tick a box under Method in the preview, and the Markdown line changes from "- [ ]" to "- [x]" and stays ticked after a reload.
- Tags: write #garden in a note, and "#garden" appears under Tags on the left; click it to list only the notes with that tag.
- Search and sort: type "lemon" in the Search notes box to list only notes that contain it, then click "By date" and choose Title to sort by name.
- Pin: open a note and click Pin; it moves to the top of the list with a small lozenge and is still pinned after a reload.
- Delete with Undo: open a note, choose More → Delete…, click Delete, then click Undo in the message, and the note is back in the same notebook and the same place in the list.
- Notebooks: click + next to Notebooks and name it "Errands", then open a note and choose More → Move to → Errands; right-click a notebook to rename it or delete it with Undo.
- Rename updates links: open "Ideas", click its title, change it to "Ideas and plans" and press Enter; the file is renamed and the [[links]] to it in the other notes now say [[Ideas and plans]].
- Today's note: click Today to open, or create, the note /Notes/Daily/YYYY-MM-DD.md for today's local date.
- Export: open a note and choose More → Export → Markdown (.md) or Web page (.html) to download it.
- Live edits: open the same note in two browsers and type in one; within a few seconds the other shows the change.
```
