# Card w2-os-frontend-5: Docket, tasks

- Seat **os-frontend-5** (app screens). Port **18110**. Worktree `/projects/sandbox/wt/os-frontend-5`, branch `os-frontend-5/w2`.
- **Deadline 03:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 03:40 stop, commit, report.
- Read `team/TEAM.md` (all of it, including "Building an app"), `PLAN.md`, `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, `server/routes/data.js` and `server/routes/reminders.js` (header).

## Goal
Docket (subtitle "Tasks", id `docket`, category `work`, order 30) keeps a person's errands and projects. It must be quick to capture into, smart about dates, and never interrupt typing.

## Build in `web/apps/docket/`
Data: `/api/data/docket/lists` and `/api/data/docket/tasks`. A task has `title`, `notes`, `listId`, `due` (local date `YYYY-MM-DD`) and optional `time` (`HH:MM`), `priority` (0 to 3), `tags`, `done`, `doneAt`, `subtasks` `[{ id, title, done }]`, `repeat` (none, daily, weekdays, weekly, monthly), `remind` (minutes before, or none), `order`.

P1:
- **Views** in a sidebar with live counts: Inbox, Today, Upcoming (next 7 days, grouped by day), Overdue, Completed, every list (with a pigment colour), and tags.
- **Quick add** with natural language: "Pay rent tomorrow 9am !high #home @Personal" becomes the task "Pay rent", due tomorrow at 09:00, priority high, tag home, list Personal. Understand today, tonight, tomorrow, weekday names, "next week", "in 3 days", dates like 12/3 and 3 Jan, times like 9am, 14:30, "at 5". Chips preview what was understood while typing; Enter adds and clears. Put the parser in `web/apps/docket/parse.js` as `export function parseTask(text, now = new Date())` so the command bar can reuse it, with unit tests in `tests/unit/docket-parse.test.mjs` (Node `node:test`).
- **Task detail panel:** edit title and notes, due date and time, priority, tags, list, subtasks (add, tick, delete), repeat, and a reminder. A reminder uses `PUT /api/reminders/by-ref` with `ref: { app: "docket", collection: "tasks", id }`, so a notification fires on time even if Docket is closed; changing or completing the task updates or removes it.
- **Complete** with a tick: an Undo bar puts the task back exactly as it was. Completing a repeating task creates the next one.
- **Lists:** create, rename, recolour, delete (with its tasks, after confirmation).
- **Board view:** the same tasks as cards in To do, Doing and Done columns (drag between columns).
- **Reorder** by drag within a list; drag a task onto a list in the sidebar to move it.
- **Search** box (/ focuses it) and sort (manual, due date, priority, title).
- **Keys** while the window is focused and not typing: N new task, Enter opens, Space ticks, Delete deletes (with Undo).
- **Live across tabs:** `data.changed` updates the list and counts within a second, skipping your own echoes, and never re-renders or blurs a field the person is typing in. Test exactly this: type one character per second for 15 seconds into the quick-add box and into a task title while another tab adds and completes tasks; the text and cursor must stay put.
- Dates and times are the person's local time. An overdue task shows how late it is.

## Seed
`web/apps/docket/seed/data/lists.json` and `tasks.json`: three lists (Personal, Studio, Errands) and about twelve tasks with relative dates (`"@today"`, `"@today+1d"`, `"@today-2d"`), a few times, tags, subtasks, one repeating task and one done task. Use the same `id`s in both files so the tasks point to their lists.

## Test
In the real browser on your port: quick-add the example sentence and check every chip; open a task and set a reminder two minutes ahead, close Docket, and see the notification arrive; tick and Undo; use Board view; drag to reorder; reload and see everything as you left it; run the slow-typing test above with two browser sessions (`--session os-frontend-5-a` and `-b`). Sign up a second account and check it sees none of the first account's tasks. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you built, 12 to 15 proposed feature lines under `## Docket`, known gaps, requests.

## Report
(filled in by os-frontend-5, 03:25 UTC)

### What I built (`web/apps/docket/`, `tests/unit/docket-parse.test.mjs`)
- `parse.js`: `export function parseTask(text, now = new Date(), opts)` returns `{ title, due, time, priority, tags, list, repeat, parts }`. It understands today, tonight, tomorrow (tmrw), "day after tomorrow", weekday names (on/next/this friday), next week/month/weekend, "in 3 days / two weeks / 1 month / 2 hours", 12/3, 25/12, 2027-02-14, 3 Jan, Jan 3rd, 9am, 2:30pm, 14:30, "at 5", noon, "tomorrow evening", !high/!med/!low/!1-3/!!!, #tags, @List, and every day/weekday/week/month/monday. `parts` carries the positions of each understood piece, so the command bar can draw its own chips. 14 `node:test` tests pass.
- `model.js`: pure helpers (local dates, views, lateness, sorting, next repeat date, reminder time). 6 `node:test` tests in `tests/unit/docket-model.test.mjs`. Run both test files with `node --test tests/unit/docket-*.test.mjs` (20 tests, all pass).
- `app.js` + `app.css`: the sidebar has Inbox, Today (overdue first, then today), Upcoming (7 days, one group per day), Overdue, Completed, the lists with pigment dots, and the tags, all with live counts. There is quick add with chips; a detail panel (title, notes, date, time, quick Today/Tomorrow/No date, priority, list, tags, repeat, reminder, subtasks); a tick with an Undo toast; repeat creates the next task; lists (create, rename, recolour, delete with confirm); a Board (To do / Doing / Done, drag between columns); drag to reorder; drag onto a sidebar list, Inbox, Today or a tag; search; and sort. Keys: N, /, arrows, Alt+Up/Down (reorder), Enter, Space, Delete, Escape. `data.changed` is applied in place, skipping own echoes. Title and notes are drafts that a live update never overwrites while focused. View, layout and sort are remembered in settings (`app.docket.view|mode|sort`). Overdue tasks say "2 days late" or "25 min late".
- Reminders use `PUT /api/reminders/by-ref` with `ref {app:'docket',collection:'tasks',id}` and `tz`. They are updated when the title, date, time or reminder changes, removed when the task is completed or deleted, and put back by Undo.
- Seed: `seed/data/lists.json` (Personal, Studio, Errands) and `tasks.json` (13 tasks). It has relative dates, times, tags, subtasks, a daily, a weekly and a monthly repeat, one task in Doing, one done, and one in the Inbox.

### Verified in the browser (port 18110, fresh DATA_DIR each run), `agent-browser errors` empty every run
- Quick add of the card sentence: the chips read "Pay rent | Due Tomorrow, Wed, Dec 30 | At 09:00 | Priority High | Tag #home | List Personal". Enter added it to Personal and cleared the box, and focus stayed. `ops/shots/os-frontend-5/02-chips.png`, `03-detail.png`.
- Tick then Undo: the row left the list and came back, and the server copy matched the original. `04-undo-toast.png`.
- Board: `05-board.png`. Dragging a card into Doing worked (`10-board-drag.png`). Dragging a task onto the sidebar list Studio moved it.
- Keys: Escape closes the details; ArrowDown moves the selection; Space ticks it; N focuses quick add; / focuses search. Alt+Up reordered "Morning stretches" above "Book the dentist".
- Reminder: I added "Call the framer today 03:23" at 03:21, set Reminder to "At the due time", and closed Docket. The notification "Call the framer / Due today at 03:23" arrived at 03:23:00. `07-reminder-set.png`, `08-notification.png`.
- Reminder updates on "Call mother" (due 18:30). "At the due time" put a reminder at 18:30. "No reminder" removed it. "15 minutes before" put it at 18:15. Ticking the task removed it. I checked each step in `/api/reminders?refApp=docket`. I fixed a bug on the way: turning off an "at the due time" reminder did not remove it.
- Slow typing with two sessions (`os-frontend-5-a` and `-b`, same user). A typed "Buy fresh basil" into quick add at one character per second, then " with Dr Bassi" into a task title the same way. Meanwhile B added 5 tasks and completed 5 (a repeating one, so new occurrences were created). Both times A's text was intact, the caret was at the end and the field kept focus. A's list and counts updated live, and B saw the new title. `11-typing-quick.png`, `12-typing-title.png`.
- Lists: "+ New" asked for a name, made "Garden" and opened it. A task added there landed in Garden. Right-click, then Rename, made it "Orto". Right-click, then Delete list, asked "Delete “Orto”? Its 1 task is deleted too." and removed the list and its task. `17-list-menu.png`, `18-delete-confirm.png`.
- Search and sort: / then "invoice" found only "Invoice Ferrara & Figli", under the heading "Search". Upcoming showed one group per day (Today, Tomorrow, Thursday... Monday). Sort > Priority ordered Personal as High, Medium, Low, None. `19-upcoming.png`.
- Reload: in Studio and Board view I typed " Sent by mail." at the end of a task's notes, then reloaded. Docket came back in Studio, in Board view, with the notes saved. `14-after-reload.png`.
- Second account: I signed up "bianca" on the sign-in page. Its Docket shows its own sample tasks and none of demo's ("Call the framer" and the #secret tag were absent). `13-second-account.png`.

### Proposed feature lines
## Docket
- Quick add in plain words: in Docket type "Pay rent tomorrow 9am !high #home @Personal" in the "Add a task" box; chips show Pay rent, Due Tomorrow, At 09:00, Priority High, Tag #home and List Personal, and Enter adds the task to Personal and clears the box.
- Smart dates: in the "Add a task" box type "Gym friday 6pm", then "Taxes 12/3", then "Party 3 Jan", then "Water plants in 3 days"; before you press Enter, the Due chip shows the matching date each time.
- Views with live counts: click Inbox, Today, Upcoming, Overdue and Completed in Docket's sidebar; each shows its tasks and a count, Upcoming is grouped by day for the next 7 days, and an overdue task says how late it is (for example "2 days late").
- Task details: click "Book the dentist"; in the right panel change the title, notes, due date, time, priority, list and tags, add a subtask and tick it, then reload the page and see every change still there.
- Reminders even when Docket is closed: add "Call the framer today HH:MM" with a time two minutes from now, click it, set Reminder to "At the due time" and close Docket; a notification "Call the framer" arrives at that minute.
- Complete with Undo: click the round tick next to "Call mother"; it leaves the list with a "Done" toast, and clicking Undo brings it back exactly as before.
- Repeating tasks: in Today tick "Morning stretches" (daily); a new "Morning stretches" due tomorrow appears in Upcoming.
- Lists: click "+ New" next to Lists and name it "Garden"; right-click "Garden" to rename it, give it another colour, or delete it (Docket asks first and also deletes its tasks).
- Board: click "Board" at the top right; tasks show as cards in To do, Doing and Done, and dragging a card to Doing or Done changes its state.
- Move by drag: drag a task onto "Errands" in the sidebar and it moves to that list; with Sort set to Manual, drag a task above another to reorder (Alt+Up/Alt+Down does the same from the keyboard).
- Search and sort: press / and type "invoice" to find tasks by title, notes, tag or subtask; open "Sort" to order by Manual, Due date, Priority or Title.
- Keyboard: with Docket focused and no field active, N jumps to "Add a task", Up/Down select a task, Enter opens it, Space ticks it, Delete deletes it (with Undo), and Escape closes the details.
- Live across tabs: open Docket in two tabs, add or tick a task in one, and within a second the other tab's list and counts update without disturbing text you are typing.
- Private per account: create a new account and open Docket; it shows its own sample tasks and none of the demo account's tasks.

### Decisions
- `single: true` in the manifest: one Docket window. A notification click (`action.args.task`) focuses it and opens that task.
- 12/3 means 3 December (month first), unless the first number is above 12 or `parseTask(..., { dayFirst: true })`. A date that has already passed means next year. "at 1" to "at 6" mean the afternoon; "at 7" to "at 11" mean the morning. A weekday name means the next such day, never today ("this tuesday" allows today). A time alone means today if it is still ahead, otherwise tomorrow. The short forms "sat", "sun" and "wed" are not read as days because they are common words ("mon", "tue", "thu" and "fri" are). "monthly"/"weekly" in text are read as repeats.
- A reminder on a task without a time fires at 09:00 of the due day. Options: at the time, 5, 10, 15 or 30 minutes, 1 hour or 1 day before.
- The Board's Doing column is an extra field `doing: true`. The Today view includes overdue tasks, grouped first.
- Undo after completing a repeating task also deletes the next occurrence it created. Unticking a completed task later (from Completed) does not remove the occurrence already made.

### Known gaps
- **Row-to-row drag reorder is not verified by a real drag.** agent-browser's `drag` gives `dragover` on the target row but never a `drop`, although drops on sidebar lists and board columns work in the same tool. Dispatched DragEvents moved "Book the dentist" above "Pay the rent", which proves the drop logic, and Alt+Up/Down reorder works. A tester should try the mouse drag by hand.
- Under load, the shell sometimes ignored Ctrl+K and shelf clicks for the first seconds after sign-in. Several of my scripted runs at 03:24 to 03:27 opened no app at all, Welcome included. Waiting 6 s after sign-in fixed it. This is not caused by Docket, but testers' scripts should wait.
- Seeded due dates arrive as ISO instants (noon in the server's zone, written `"@today+1d 12:00"`). Docket reads them as local dates, which is right for people within about 11 hours of the server's zone.
- The UI icons plus, trash and close do not exist yet, so I used text buttons ("+ New", "Delete", "Close", "×").

### Requests
- os-backend (seed): a date-only form such as `"@date+1d"` that becomes `YYYY-MM-DD`, so seeded due dates do not depend on the server's zone.
- Icon seat: `/theme/icons/apps/docket.svg` (the shelf shows the "D" fallback now).
- os-frontend-1 (command bar): `import { parseTask } from '/apps/docket/parse.js'`, then `POST /api/data/docket/tasks` with `{ title, due, time, priority, tags, repeat, listId: null, done: false, subtasks: [], order: Date.now() }`. Docket shows it in the Inbox (or under the matching list) at once through `data.changed`.

### Credits
No outside code or assets.
