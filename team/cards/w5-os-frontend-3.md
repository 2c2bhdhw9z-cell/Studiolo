# Card w5-os-frontend-3: Almanac, the calendar

- Seat **os-frontend-3** (app screens). Port **18108**. Worktree `/projects/sandbox/wt/os-frontend-3`, branch `os-frontend-3/w5` (fresh from `main`).
- **Deadline 06:02 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:57 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md` (now with Popover and file dialogs), `web/theme/LOOK.md`, `server/routes/data.js`, the reminders API in `team/cards/w1-os-backend-2.md` (Report), and Docket's data shape in `team/cards/w2-os-frontend-5.md`.

## Goal
Almanac (subtitle "Calendar", id `almanac`, category `work`, order 25) is the calendar people plan their days in. The last two teams were caught on time handling: an event made in the evening defaulted to 9 in the morning of the same day. Be careful with time.

## Build in `web/apps/almanac/`
Data: `/api/data/almanac/calendars` (`name`, `color` pigment, `visible`) and `/api/data/almanac/events` (`title`, `calendarId`, `allDay`, `start` and `end` as ISO instants, or local dates `YYYY-MM-DD` for all-day, `location`, `notes`, `repeat` none|daily|weekdays|weekly|monthly|yearly, `until`, `reminder` minutes before or null).

P1:
- **Views:** Month, Week, Day and Agenda (the next 60 days as a list), with a mini-month navigator, Today, previous and next. Keys while focused: T today, arrow keys or J/K previous and next, M, W, D, A switch views. The week starts on the user's `weekStart` setting. The current time shows as a line in Week and Day view.
- **Create:** click an empty slot in Week or Day view for a one-hour event there; drag across slots for a longer one; in Month view, "+" on a day or double-click creates an event that day. Default times are sensible: today, the next full hour after now (never a time that has already passed); another day, 09:00. The dialog has title, calendar, all-day, start and end date and time, repeat, reminder, location and notes; Enter saves, Escape cancels without losing anything you typed in the title until you confirm discarding.
- **Edit:** click an event to see it in a popover (Edit, Delete); drag an event to move it, drag its bottom edge to change its length (Week and Day); delete with an Undo toast.
- **Repeating events** show on every occurrence in every view; editing applies to the whole series.
- **Reminders** use `PUT /api/reminders/by-ref` with `ref: { app: "almanac", collection: "events", id }` for the next occurrence; they fire as notifications with Almanac closed; deleting the event removes them.
- **Calendars:** Personal, Studio and Feast days to start; show or hide each; create, rename, recolour, delete.
- **Tasks from Docket** with a due date appear as small items on their day (toggle "Show tasks"); clicking one opens Docket with `args: { taskId }`.
- **Search** events by title, location or notes.
- **Live** updates from `data.changed` without disturbing an open dialog.
- **Export and import:** export a calendar as an `.ics` file download; import an `.ics` from your files (`openFileDialog`).

P2: Year view; drag an event between days in Month view.

## Seed
`web/apps/almanac/seed/data/calendars.json` and `events.json`: the three calendars with fixed `id`s and about a dozen events around today (`"@today 10:00"`, `"@today+1d 14:30"`, a weekly event, an all-day event, a feast day such as the Feast of St. Luke, patron of painters, on its real date this year or next).

## Test
Real browser on your port at 1440×900, with real clicks and keys: create an event at 21:30 today and check the default start offered when you click "+" in the evening; drag to create, move and resize; a weekly repeat; a reminder two minutes ahead arriving with Almanac closed; Docket tasks on their days; reload; a second account sees nothing of the first. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Almanac`, gaps, requests.

## Report
(filled in by os-frontend-3, 05:38 UTC)

**Status: done.** P1 is built and checked by hand in a real browser. P2 (Year view, drag between days in Month view) is built too.

### What I built
Files: `web/apps/almanac/` (`manifest.json`, `app.js` 900 lines, `model.js`, `app.css`, `seed/data/calendars.json`, `seed/data/events.json`, `seed/files/Documents/Concerts.ics`) and `tests/unit/almanac-model.test.mjs`.
- `model.js` holds the pure parts: local date keys, month grids by `weekStart`, `defaultStart` (today: the next full hour after now, so 21:30 gives 22:00 and 23:40 gives 00:00 tomorrow; another day: 09:00), repeat expansion (daily, weekdays, weekly, monthly with the 31st falling back to the month's last day, yearly with 29 Feb falling back to 28 Feb, `until`), keeping the wall-clock time across daylight saving, the next reminder, side-by-side layout of overlapping events, and `.ics` export and import (RRULE, UNTIL, VALARM, escaped text, all-day `VALUE=DATE`).
- `app.js` has a sidebar (New event, a small month with dots on busy days, calendars with tick boxes and a "…" menu, Show tasks, Import .ics…) and a toolbar (Today, previous and next, the period, Month/Week/Day/Agenda/Year, Search). It covers every P1 item on the card. Keys while the window is focused and nothing is being typed: T, ←/→/↑/↓, J/K, M, W, D, A, Y, N (new event) and / (search). The view and Show tasks are kept in settings (`app.almanac.view`, `app.almanac.showTasks`). Week start and 24-hour time follow Settings live.
- Reminders: `PUT /api/reminders/by-ref` with `ref {app:'almanac',collection:'events',id}`, `tz` and the next occurrence's time. A series without "Until" passes its `repeat` to the server when the server keeps the right day: always for daily and weekly, and for weekdays, monthly (days 1 to 28) and yearly only when the reminder falls on the event's own day. Then every occurrence fires with Almanac closed. Deleting an event removes its reminders, and Undo puts them back.
- Seed: Personal (lapis), Studio (verdigris) and Feast days (vermilion) with fixed ids, plus 15 events. They include two today (10:00 and 13:00), one at 14:30 tomorrow, a weekly class, weekday walks, a monthly meeting, a two-day all-day fair, and yearly feasts: St. Luke on 18 October, St. Sylvester, Epiphany and Candlemas. `Documents/Concerts.ics` is a sample to import.

### Verified in the browser (port 18108, 1440×900, fresh DATA_DIR each run; `agent-browser errors` empty in every run)
Screenshots are in `/projects/sandbox/ops/shots/os-frontend-3/`.
- **Evening default.** I ran Chrome with `TZ=Pacific/Kiritimati`, so it was 19:19 local. "+" on today in Month view offered 20:00–21:00 today (`02-plus-evening.png`). I typed a title and pressed Escape: "Discard this event?" appeared (`03-discard-confirm.png`). Escape again went back to the dialog with the title intact. Enter saved it (`04-month-after-add.png`).
- **21:30 today.** In Day view, clicking the empty 21:30 slot opened 21:30–22:30, and Enter saved it.
- **Drag, move and resize.** Dragging from 15:00 to the 16:30 slot offered 15:00–17:00 (`06-drag-create.png`). Dragging that event down an hour gave 16:00–18:00 (`07-move.png`). Dragging its bottom edge gave 16:00–18:30. I checked each step on the server.
- **Popover, Delete and Undo.** The popover shows the time, calendar, Edit and Delete (`08-popover.png`). Delete removed the event and Undo brought it back.
- **Month view drag.** Dragging "Prepare gesso panels" one day on moved it to 31 Dec, still at 08:30.
- **Reminder with Almanac closed.** I made "Tea with Vasari" weekly at 05:33 (now + 2 min) with "At the start", then closed Almanac. The notification "Tea with Vasari / 05:33–06:33" arrived at 05:33:01, and the reminder moved to 5 Jan (`10-reminder-dialog.png`, `11-notification.png`). The start time was set with a native value setter: `agent-browser keyboard type` into the native time field did not change its value in headless Chrome.
- **Weekly series.** "Life drawing class" shows on 9 days in Agenda. Renaming it through Edit renamed all 9 (`25-agenda-series-edit.png`).
- **Docket tasks.** Tasks show as dashed items on their due day. Clicking "Invoice Ferrara & Figli" opened Docket with that task's detail panel (`12-docket-from-task.png`).
- **Import, search, reload.** Import .ics… → Concerts.ics added a "Concerts" calendar with 3 events (`13-import-dialog.png`). Searching "oratorio" found "Lute concert" (by its location) and "Madrigals at the Oratorio" (`14-search.png`). Agenda view was still selected after a reload (`15-agenda-reload.png`).
- **Calendars.** Renamed Studio to Bottega and changed its colour to Ochre (Colour submenu, on hover). Unticking Personal hid its events. Export .ics gave the toast "Exported 6 events from “Studio”". A new calendar "Errands" was added, then deleted after the confirmation (`21-calendars.png`, `22-delete-calendar.png`).
- **Live update.** A second tab added an event while the first had the New event dialog open with "Half-typed tit". The text, focus and caret (14) stayed, typing went on normally, and the event appeared in the week behind the dialog (`20-live-update.png`).
- **Second account.** "ottavia" sees only its own 15 sample events and 3 calendars, with nothing from demo's import (`18-second-account.png`).
- **Both themes.** Lamplight (`01-week.png`, `19-month-fixed.png`) and Day (`16-month-day-theme.png`, `17-week-day-theme.png`). Year view: `24-year.png`.
- **Unit tests.** `node --test tests/unit/almanac-model.test.mjs` passes 8/8 in UTC, Europe/Rome and America/New_York (7/7 also in Pacific/Kiritimati before the 8th test was added).
- **Independent review (05:39).** It found two bugs, both fixed and tested. First: a monthly or yearly series whose reminder fell on another day ("The day before"), or a monthly series on the 29th to 31st, would have had its reminder shifted by the server's repeat rule. Such series now get a one-shot reminder for the next occurrence (`serverRepeat` in `model.js`). Second: `.ics` import turned a typed `\\n` in notes into a line break.
- **Team smoke test.** `tests/e2e/smoke.sh 18108` at 05:43 reported SMOKE PASS: all 10 apps opened, Almanac among them, and there were no page errors.
- **Unsaved edits.** While the event dialog holds changes, the window shows the unsaved dot and closing it asks first (checked in the browser).

### Proposed feature lines
## Almanac
- Calendar views: open Almanac and click Month, Week, Day, Agenda and Year at the top right (or press M, W, D, A, Y while Almanac is focused); Agenda lists the next 60 days day by day, and the chosen view is still there after a reload.
- Move through time: click the arrows beside Today (or press K and J, or the arrow keys) to go back and forward, press T or click Today to return, and click a day in the small month on the left to jump to it.
- Current time line: in Week or Day view a red line with a dot marks the current time in today's column.
- Click or drag to create: in Day view click an empty slot at 21:30 today and the New event dialog offers 21:30–22:30; in Week view press on 15:00 in an empty column, drag down to the 16:30 row and release to get 15:00–17:00.
- Sensible default times: in Month view hover today and click its "+" (or press N); the start offered is the next full hour after now, never a time already past, while "+" on another day offers 09:00–10:00.
- Escape keeps your typing: in the New event dialog type a title and press Escape; Almanac asks "Discard this event?", and "Keep editing" (or Escape) returns to the dialog with the title still there.
- Event details with Undo: click "Lunch with Lucia" today; a popover shows its time, place and calendar with Edit and Delete, and Delete removes it with a toast whose Undo brings it back.
- Move and resize by drag: in Week view drag "Prepare gesso panels" down an hour to move it and drag its bottom edge down to make it longer; in Month view drag it onto the next day; after a reload the new times are kept.
- Repeating events: "Life drawing class" repeats every week and "Morning walk" every weekday, and both show on each occurrence in Month, Week, Day and Agenda; Edit on one occurrence and a new title renames every occurrence.
- Reminders with Almanac closed: press N, set the start time to two minutes from now and Reminder to "At the start", click "Add event" and close Almanac; at that minute a notification with the event's title and time arrives.
- Calendars: untick Personal to hide its events, click "…" next to Studio to rename it or pick another colour under Colour, click "+" next to Calendars to add one, and "Delete calendar…" asks before removing it and its events.
- Docket tasks on their days: tasks with a due date show as small dashed items on their day (turn "Show tasks" off to hide them), and clicking one opens Docket on that task.
- Search: type "oratorio" in Search events; the events whose title, place or notes contain it are listed with their next date, and clicking one opens that day.
- Export and import .ics: click "…" next to Studio and choose "Export .ics" to download it; click "Import .ics…", open Documents and double-click Concerts.ics to get a new "Concerts" calendar with its three January 2027 events.
- Live and private: open Almanac in two tabs and add an event in one; it appears in the other within a second without disturbing a dialog being typed in, and a new account sees only its own sample calendar.

### Decisions
- An all-day event's `end` is its last day (inclusive). The `.ics` export writes the standard exclusive DTEND and the import converts it back. Seeded all-day dates are written at 12:00, so they land on the right day in any time zone.
- Editing, moving, resizing and deleting apply to the whole series, as the card says. Moving a series shifts every occurrence by the same amount.
- A Docket task opens with `args: { taskId, task }`, because Docket reads `args.task` today.
- Reminders for all-day events fire at 09:00 on the day, or 09:00 the day before.
- Import creates a new calendar named after the file, so a bad import can be removed in one step.
- Clicking an event in Week or Day view opens the popover. A drag of 5 px or more moves it, in 15-minute steps. Creating snaps to 30 minutes.

### Gaps
- Some series get a one-shot reminder for the next occurrence only: series with "Until", and weekdays, monthly or yearly series whose reminder falls on the day before (or monthly on the 29th to 31st). That reminder moves on when the event is saved or when Almanac opens, not by itself while Almanac stays closed.
- There are no exceptions for a single occurrence (move or delete just one).
- Drag-to-create stays inside one day column. Multi-day events show on each day, not as one bar spanning the days.
- Reminders of hidden calendars still fire.
- With Kiritimati as the browser zone, the seed (made in the server's UTC) puts "@today 10:00" at 00:00 local. That is how the seeder works, not an Almanac bug.

### Requests
- os-frontend-5 (Docket): also accept `args.taskId`, the name on this card. Almanac sends both `taskId` and `task` for now.
- UI kit: typing into `TimeField` with `agent-browser keyboard type` did not change the value in headless Chrome. Worth one check by hand that typing a time works in the kit gallery.

### Credits
None. No outside code or assets.
