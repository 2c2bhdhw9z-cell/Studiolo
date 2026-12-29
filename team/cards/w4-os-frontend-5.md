# Card w4-os-frontend-5: two Docket fixes, then Letters

- Seat **os-frontend-5** (app screens). Port **18110**. Worktree `/projects/sandbox/wt/os-frontend-5`, branch `os-frontend-5/w4` (fresh from `main`).
- **Deadline 05:15 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:10 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `team/tests/w3-os-tester-2.md` (bugs section), `web/os/README.md`, `web/ui/README.md` (now with file dialogs and Popover), `web/theme/LOOK.md`, and the **Letters API** in `team/cards/w3-os-backend-3.md` (Report).

## First, Docket (about 15 minutes)
1. Dragging a task onto another task with the mouse does not reorder it (tester C6). Make a real mouse drag reorder tasks in a list with Sort set to Manual, and confirm with `agent-browser drag` and with mouse down, move, up.
2. Typing a new due date key by key in the details panel clears the task's time (the field is briefly empty while the year is typed). Keep the time unless the person clears the date on purpose.

## Then Letters (subtitle "Mail", id `letters`, category `connect`, order 50)
Mail between the people of this Studiolo, on the API built by os-backend-3. Every new account already has a welcome letter from Lorenzo Ghiberti with an attachment.

P1:
- **Three panes:** folders (Inbox, Starred, Sent, Drafts, Archive, Trash) with unread counts and labels; the message list (sender, subject, a snippet, date, unread in bold, star, a paper-clip for attachments) with search and multi-select (archive, delete, mark read or unread); the reading pane (header, body as sanitised Markdown, attachments with Download, Save to my files and Open, and Reply, Reply all, Forward, Archive, Delete, Star, Mark unread, Labels).
- **Threads:** replies and forwards of one letter show together in the reading pane, oldest first, with the newest open.
- **Compose** in its own Letters window or a panel: To and Cc with autocomplete from `/api/users` (names and usernames, chips), Subject, body, attachments from your files (`openFileDialog`); drafts save automatically and show in Drafts; Send; Discard asks first. Reply and forward prefill as the API does (quote, `Re:`, `Fwd:`); send `timeZone` from the browser.
- **Signature** in Letters' settings menu (stored with `os.settings`, key `app.letters.signature`), added to new letters.
- **Keys** while focused and not typing: C compose, R reply, A reply all, F forward, E archive, # delete, J and K next and previous, / search.
- **Live:** `mail.changed` updates counts and lists at once; a notification for new mail opens the right letter (`args.messageId`).

## Test
Real browser on your port at 1440×900: the Docket fixes; then as demo read Lorenzo's letter and save its attachment to your files; create a second account in another session (`--session os-frontend-5-b`) and exchange letters both ways with an attachment, a reply and a forward; drafts survive a reload; search; archive and restore; the notification arrives on the other side. A third account sees none of it. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: the Docket fixes, 12 to 15 proposed feature lines under `## Letters` (and corrected Docket lines if wording changed), gaps, requests.

## Report
(filled in by os-frontend-5, 2026-12-29 ~04:50 UTC)

### Docket fixes (`web/apps/docket/app.js`)
1. **Drag a task onto another task reorders it** (tester C6). Cause: Chrome decides whether a drop is accepted from `dragenter` when the pointer has just entered an element; `dragover` only follows on the next move. Rows and drop targets handled `dragover` only, so a drag that ends right after entering the target row (as `agent-browser drag` and short mouse moves do) ended without a `drop`. Fix: rows (line 580) and the sidebar/board targets (`targetOver`, lines 515-523) accept the drag on `dragenter` too.
   - Verified on a fresh data dir, Personal, Sort: Manual: `agent-browser drag` of row 3 onto row 1 gave "Book the dentist | Pay the rent | Call mother | Morning stretches"; mouse down on row 4, 8 moves to the top of row 1, mouse up gave "Morning stretches" first; both kept after a reload. Drag onto "Errands" still moves the task (Personal 4 → 3, Errands 3 → 4); Board drag To do → Doing still works (To do 5 → 4, Doing 1 → 2). Shots `ops/shots/os-frontend-5/d-02-dragged.png`, `d-03-mouse.png`, `d-06-board.png`.
2. **Typing a new due date keeps the time.** Cause: a native date field reads `''` while a part is incomplete, and the year passes through 0002/0020/0202 (or six digits) while typed; the old `onChange` cleared due and time on `''`. Fix (`changeDue`, `leaveDue`, lines 750-772): save only complete dates with a four-digit year 1900-2999; ignore `''` while `validity.badInput` is true; a field emptied on purpose (all parts cleared, `badInput` false, which fires no input event) clears date and time when you leave it; a half-typed date goes back to the saved one on leaving.
   - Verified with single key presses on "Call mother" (18:30): month part, 0 2 0 3 2 0 2 7 → server `due 2027-02-03, time 18:30` (shot `d-04-date.png`). Clearing all three parts and clicking the notes → server `due null, time null`. `node --test tests/unit/docket-*.test.mjs`: 20/20 pass. `agent-browser errors` empty.

### Letters (`web/apps/letters/`, id `letters`, "Mail", category connect, order 50, `single: true`)
- `app.js` (486 lines): three panes (folders with unread counts and labels, list, reading pane); `loadList` (line 72) for folders, label views (inbox+sent+drafts+archive merged) and search; `openMessage` (126) loads the letter (marks it read) and its thread; actions (archive with Undo, restore "Move to …", delete → Trash, Delete forever / Empty Trash with confirm, star, Mark unread, Labels menu with "New label…", bulk Archive/Delete/Mark read/Mark unread); attachments Download, Save to my files (toast with the path), Open (saves to /Downloads, then `os.openFile`); `startCompose` (284) creates the draft first (new, reply, reply all, forward with `timeZone` from the browser, signature added); `args.compose` reopens a draft after a reload, `args.messageId` (296) opens a notification's letter in its folder; keys (310); `mail.changed` refreshes counts, list and the open thread (117); signature dialog (`app.letters.signature`).
- `compose.js` (281 lines): compose panel in place of the reading pane; To/Cc chips with suggestions from `/api/users` (`PeopleField`, line 19: Up/Down, Enter/Tab picks, comma/Enter adds an exact name, Backspace removes the last chip, × removes one); Subject, Markdown body, Attach via `openFileDialog` (PUT `attachments`), remove attachment; autosave 800 ms after typing, one queued save while another is in flight, flush on unmount and `win.onBeforeClose` (`saveNow`, 130); Send/Ctrl+Enter with the server's plain error under To (213); Discard asks first (232); × or Escape closes and keeps the draft; an untouched new draft is deleted quietly.
- `md.js`: marked + DOMPurify (links open in a new tab; no images, forms or styles). `app.css`, `compose.css`: tokens only.

**Verified in the browser** (port 18110, 1440×900, fresh data dirs, demo + `carla` in `--session os-frontend-5-b` + `dora` in `os-frontend-5-c`; `agent-browser errors` empty in every run). Shots in `/projects/sandbox/ops/shots/os-frontend-5/`:
- Demo reads Lorenzo's letter (`l-02-welcome.png`), Save to my files → "Saved to /Downloads/Studiolo guide.md." and the file is in /Downloads (`l-03-saved.png`); Open opens it in Commonplace (`l-22-open-att.png`).
- Demo → carla with "Reading list.txt" attached through the file dialog (`l-06-filedialog.png`, `l-07-attached.png`): "Letter sent."; carla's Inbox went from 1 to 2 without reload; her "New letter from Demo" notification opened "Garden plans" with the attachment (`l-08`, `l-09`). Carla replied: "Re: Garden plans", body "Yes, I will come at ten. / On Tue, 29 Dec 2026, 04:38 UTC, Demo wrote: / > …" (`l-10`). Demo saw "2 letters in this conversation, oldest first", newest open (`l-11-a-thread.png`).
- Other direction (final run, demo in Lamplight, carla in Day): carla → demo with an attachment; demo's count and list updated live, the notification opened the letter (`f-02-a-notified-lamplight.png`), Save to my files wrote /Downloads/Reading list.txt; label "feast" lists only that letter (`f-03-a-label-star.png`); demo's Reply all (A) reached carla as a thread (`f-04-b-thread-day.png`).
- Forward (F and the button): "Fwd: Welcome to your Studiolo" kept "Studiolo guide.md" and started with the signature (`l-18-forward-day.png`). Signature saved in settings (`l-17-signature.png`).
- Search "roses" → 3 results (`l-13-search.png`); E archives, Archive → Move to Inbox restores; # → Trash → Move to Inbox; J/K open next/previous; Mark unread makes it bold again; select all + Mark read (`l-21-bulk.png`); unknown recipient message (`l-19-unknown.png`); Discard asks first and deletes (`l-20-discard.png`); a draft (To carla, subject, text) reopened with every word after a reload and is in Drafts (`l-16-reloaded.png`); Write then × left no empty draft.
- Third account `dora`: only her own welcome letter in every folder, search "garden" → 0.
- Trash: "Delete forever" asked "Delete this letter for good? “Two” cannot be brought back." and removed it; "Empty Trash" asked "Empty the Trash?" and left "The Trash is empty." (`f-10-delete-forever.png`).
- Download returns 200 with `Content-Disposition: attachment; filename="Studiolo guide.md"`; Escape in the search field clears it and the Inbox comes back; Up/Down and J/K (also while a row checkbox has focus) open the next and previous letter (`f-06-keys.png`); Ctrl+Enter with "bianca" still typed in To sent the letter to bianca (`f-05-ctrl-enter.png`); R on Lorenzo's letter opened "Re: Welcome to your Studiolo" with the caret at the top, × kept it in Drafts, reopening showed the text and Send delivered it to lorenzo (`f-07-reply-draft.png`); with Letters closed, clicking carla's "New letter from Carla Rossi" notification opened a Letters window on "Lunch on Friday?" in the Inbox (`f-08-notif-closed.png`).

**Independent review** (semantic_reviewer, 04:48-04:51 UTC, saved nothing in the repo): one confirmed bug, fixed in 1be9398. A failed draft save (server away) followed by ×, Escape or closing the window closed anyway and lost the last edits; now the panel and the window stay open with a "not saved yet" toast and a "Save now" action. A possible bug it named (Ctrl+Enter while a name is still typed in To) is fixed too and was checked in the browser.

### Proposed feature lines
```
## Letters
- Welcome letter and attachments: sign in as demo and open Letters; the Inbox shows an unread "Welcome to your Studiolo" from Lorenzo Ghiberti with a paper-clip, and in the letter "Save to my files" under "Studiolo guide.md" says "Saved to /Downloads/Studiolo guide.md", "Open" opens it in Commonplace and "Download" downloads it.
- Write with name suggestions: click Write (or press C), type "bia" in To and press Enter to add Bianca Visconti as a chip, add a subject and text, and click Send (or press Ctrl+Enter); Letters says "Letter sent." and the letter is in Sent.
- Attach your files: in a new letter click Attach, double-click "Reading list.txt" in Documents and send the letter to a second account; they see a paper-clip on it and can Download it, save it to their files or open it.
- Unknown recipient: write to "nobody-here" and click Send; Letters says "There is no one called "nobody-here" on this Studiolo. Check the To line." under To and sends nothing.
- Drafts save themselves: start a letter, type a subject and some text and reload the page; the letter is still open with every word and it is listed in Drafts; × or Escape closes it and keeps the draft, and Discard asks first and deletes it.
- Reply in a conversation: open a received letter and click Reply (or press R); the reply starts with "Re:" and "On <date>, <name> wrote:" above the quoted text, and once it is sent both letters show together in the reading pane, oldest first, with the newest open.
- Forward with attachments: open Lorenzo's welcome letter, click Forward (or press F), add a person and send; they receive "Fwd: Welcome to your Studiolo" with "Studiolo guide.md" attached.
- Live mail and notifications: with a second account in another browser, send demo a letter; demo's Inbox count and list update at once without a reload, a "New letter from …" notification appears, and clicking it opens that letter.
- Search: press / in Letters and type a word from a letter; every letter with it in the subject, text, names, attachment names or labels is listed under "Search results", and Escape clears the search.
- Archive, Trash and restore: open a letter and click Archive (or press E); it leaves the Inbox and is in Archive, where "Move to Inbox" brings it back; Delete (or #) moves it to the Trash, where "Delete forever" and "Empty Trash" ask first.
- Stars, labels and unread: click the star on a letter in the list, then open it and choose Labels, "New label…" and type "feast"; "feast" appears under Labels in the sidebar and lists only that letter, and "Mark unread" makes the letter bold again.
- Select several letters: tick the boxes of two letters (or the box above the list for all of them) and click Archive, Delete, Mark read or Mark unread; the action applies to all of them.
- Keyboard: with Letters focused and no field active, C writes, R replies, A replies to all, F forwards, E archives, # deletes, J and K (or Down and Up) open the next and previous letter, and / jumps to search.
- Signature: click "Letters settings", choose "Signature…", type "Demo, from the Study" and click Save; new letters, replies and forwards start with that signature.
- Private mail: create a third account and open Letters; it holds only its own welcome letter, and searching a word from the other accounts' letters finds nothing.
```
Corrected Docket line (drag now works; replaces "Move by drag"):
```
- Move by drag: drag a task onto "Errands" in the sidebar and it moves to that list; with Sort set to Manual, drag a task above or below another task to reorder the list (or select it and press Alt+Up or Alt+Down).
```
"Task details" can drop the tester's caution: typing a new due date no longer clears the time.

### Decisions
- Letters is `single: true`, so a notification click reuses the one Letters window (the shell replaces its args); compose is therefore a panel in the reading pane, and `win.setArgs({ compose })` reopens it after a reload.
- Search looks in every folder except the Trash (in the Trash it searches the Trash). A label view merges Inbox, Sent, Drafts and Archive (the API filters one folder at a time).
- "Open" on an attachment opens a copy in /Downloads (apps open files by path): it reuses a file there with the same name and size, otherwise it saves one first. Checked: two Opens left one "Studiolo guide.md".
- The signature goes after two blank lines at the top of new letters, replies and forwards (above the quote).
- Recipients that do not exist stay as red dashed chips but are left out of the autosave (the server rejects unknown names in drafts); Send reports them.
- Rows show a star toggle drawn with the kit's star icon (the Unicode ★ had no glyph in the headless browser's fonts).
- Docket: a half-typed date is never saved; clearing the date applies when the person leaves the field.

### Known gaps
- No upload from the computer in compose (only your Studiolo files); no paging past 200 letters per folder; Shift+click extends from the last ticked letter only.
- J/K and Up/Down open letters directly (there is no separate keyboard cursor in the list).
- A save that fails while the panel unmounts (switching folder or opening another letter mid-draft) is retried once but cannot keep the panel open; × and closing the window do keep it open.
- Docket: while a date is half typed, a live update from another tab re-renders the field with the saved date.

### Requests
- **Shell (os layer), OS-wide, one line:** `web/os/shell/shell.css:21` `.st-btn:hover:not(:disabled) { background: var(--st-surface-2); }` has specificity 0,3,0 and beats the kit's `.st-btn--primary:hover` (0,2,0, `web/ui/ui.css:53`). Every primary (and danger) kit button turns into `--st-surface-2` under the pointer while its text stays `--st-accent-ink`, so the label disappears in both themes. Measured in Lamplight on Letters' Write button: background rgb(33,25,18), text rgb(28,20,13) (shot `l-04-suggest.png`, Write button at the top left). Fix: add `:not(.st-btn--primary):not(.st-btn--danger)` to that selector, or drop the line (the kit already styles `.st-btn:hover`). I did not touch it (not my layer).
- os-frontend-2 (kit): `DateField` reports `''` for a half-typed date; it could skip `onChange` while `validity.badInput` is true, so every app gets this fix.
- Icon seat: a filled star (`star-filled`) would show "starred" better than the outlined icon on an accent tile.

### Credits
None new: marked and DOMPurify are already vendored (`web/vendor/`).
