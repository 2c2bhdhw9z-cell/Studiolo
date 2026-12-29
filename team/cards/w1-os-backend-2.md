# Card w1-os-backend-2: notifications, reminders and system stats

- Seat: **os-backend-2** (server and data). Port **18103**. Worktree `/projects/sandbox/wt/os-backend-2`, branch `os-backend-2/w1`.
- **Deadline: 03:02 UTC.** Hard stop of the whole build: 09:51:59 UTC. Run `date -u`; never guess the time.
- First read `PLAN.md`, `team/TEAM.md`, `server/index.js`, `server/lib/*.js`, `server/routes/data.js` and `settings.js` (follow their style).

## Goal
The shell and the apps need three server services: a notification centre, reminders that fire on time even when the app that made them is closed, and real system statistics.

## Build
P1 `server/routes/notifications.js`:
- A helper other modules call: `services.notify(userId, { title, body, app, action, level })` (level: info|success|warning|error; `action` is `{ app, args }` the shell can open). Store per user (newest first, keep the last 200), publish `notification` with the stored item. Respect the user's `dnd` setting (`services.getSettings(userId).dnd`): still store, but send `silent: true`.
- `GET /api/notifications` returns `{ items, unread }`. `POST /api/notifications` (a client notifies its own user; validate lengths). `POST /api/notifications/:id/read`, `POST /api/notifications/read-all`, `DELETE /api/notifications/:id`, `DELETE /api/notifications` (clear all). Each change publishes `notifications.changed` `{ unread }` so every tab's bell badge updates.

P1 `server/routes/reminders.js`:
- `POST /api/reminders { at, title, body, app, action, repeat, ref }`. `at` is an ISO time. `repeat`: none|daily|weekdays|weekly|monthly|yearly. `ref` is optional `{ app, collection, id }` pointing to the thing it belongs to (a calendar event, a task, an alarm).
- `GET /api/reminders` (upcoming first), `PATCH /api/reminders/:id`, `DELETE /api/reminders/:id`, and `DELETE /api/reminders?refApp=&refCollection=&refId=` to remove all reminders of one thing. `PUT /api/reminders/by-ref` with `{ ref, at, title, ... }` creates or replaces the single reminder for that ref (apps call this when an event or task changes).
- A scheduler with precise timers (re-armed on every change; careful with the 24.8-day `setTimeout` limit). When a reminder is due it calls `services.notify(...)` and publishes `reminder.fired` with the reminder. Repeating reminders move to their next time; one-shot ones are marked fired. Reminders that came due while the server was off fire once at startup with "(missed at HH:MM)" in the body.
- Times are absolute instants (ISO with Z or offset). Do not assume the server's time zone is the user's.

P1 `server/routes/stats.js` (for the Orrery system monitor):
- `GET /api/stats` returns real numbers: server uptime, Node version, platform, CPU count and load average, process memory (rss, heap), system memory, number of users, number of active sessions, users online now (`services.events.onlineUserIds()`), this user's storage used in bytes (walk `store.userDir(userId, 'files')`, cache 10 s), and the server time.
- `GET /api/stats/history` returns a sample taken every 10 s for the last 30 minutes (memory, load, online users).

P2 if time remains: `GET /api/presence` listing which users are online (ids and display names only).

## Test
- Write `tests/api/services.test.mjs` (Node `node:test`, no dependencies) that starts the server on your port with a fresh `DATA_DIR`, signs in, and checks every endpoint, including: a reminder 2 seconds ahead produces a notification and a `reminder.fired` event on `/api/events` (read the SSE stream with `fetch`), a daily reminder moves to the next day, a second user cannot read or delete the first user's notifications or reminders (404), and the DND flag yields `silent: true`.
- Check in the real browser: sign in as demo and with `agent-browser eval` create a notification and read `/api/notifications` back.

## Report
Fill in the Report section below and commit. Include the exact endpoints and event names as built, proposed feature lines, and known gaps.

## Report
(filled in by os-backend-2, 2026-12-29 02:29 UTC)

**Status: done.** P1 (notifications, reminders, stats) and P2 (presence) are built and tested. New files only, no shared file edited:
`server/routes/notifications.js` (161 lines), `server/routes/reminders.js` (457), `server/routes/stats.js` (189), `tests/api/services.test.mjs` (463).

### Endpoints as built
Every non-GET needs `X-Requested-With: studiolo`; all need a session (401 otherwise) and return 423 while the screen is locked (the event stream keeps working).

Notifications (`server/routes/notifications.js`)
- `services.notify(userId, { title, body, app, action, level, silent })` -> stored item, or `null` for an unknown user. Lenient: over-long text is cut, bad `app`/`level`/`action` are dropped, missing title becomes "Studiolo".
- Item: `{ id: "n_…", title, body, app, level, action: { app, args } | null, read, createdAt }`. Newest first, last 200 kept per user. File: `data/users/<id>/notifications.json`.
- `GET /api/notifications` -> `{ items, unread }`
- `POST /api/notifications { title, body?, app?, action?, level?, silent? }` -> item. 400 for: no title, title > 200, body > 2000, bad app id, level not info|success|warning|error, action not `{ app, args: object }`, args > 8 KB, silent not boolean. Matches what `os.notify` in os-frontend-1's `web/os/sdk.js` already sends (`app: null`, `action: null`, `silent`).
- `POST /api/notifications/:id/read` -> `{ ok, unread }` (404 if not yours)
- `POST /api/notifications/read-all` -> `{ ok, unread: 0 }`
- `DELETE /api/notifications/:id` -> `{ ok, unread }` (404 if not yours)
- `DELETE /api/notifications` -> `{ ok, unread: 0 }` (clear all)

Reminders (`server/routes/reminders.js`)
- `POST /api/reminders { at, title?, body?, app?, action?, repeat?, ref?, tz? }` -> reminder
  - `at`: ISO with `Z` or an offset (a time without a zone is a 400). A one-shot time more than 60 s in the past is a 400; a repeating one starts at its next time.
  - `repeat`: none|daily|weekdays|weekly|monthly|yearly. Monthly on the 31st falls back to the month's last day and returns to the 31st; yearly on 29 Feb gives 28 Feb. A weekdays reminder that starts on a weekend moves to Monday.
  - `tz`: the user's IANA zone. Repeats keep the wall-clock time in that zone across daylight saving. If `tz` is missing: the `X-Time-Zone` request header, then the offset written in `at`, then UTC. The server's own zone is never used.
  - `ref`: `{ app, collection, id }`.
  - Reminder: `{ id: "r_…", at, startAt, title, body, app, action, ref, repeat, tz, tzSent, status: "scheduled"|"fired", firedCount, lastFiredAt, createdAt, updatedAt }`. File: `data/users/<id>/reminders.json`. At most 1000 per user.
- `GET /api/reminders[?status=scheduled|fired&refApp=&refCollection=&refId=]` -> `{ items }`: scheduled ones by time first, then fired ones, most recent first.
- `GET /api/reminders/:id`, `PATCH /api/reminders/:id` (merge; changing `at`/`repeat`/`tz` schedules it again), `DELETE /api/reminders/:id` -> `{ ok }`. All 404 if not yours.
- `DELETE /api/reminders?refApp=&refCollection=&refId=` -> `{ ok, removed }`. `refApp` and `refId` are required (400 otherwise), so this call can never clear everything by accident.
- `PUT /api/reminders/by-ref { ref, at, title, … }` -> `{ reminder, removed }`. It replaces (not merges) the single reminder of that ref, keeping its id, and removes duplicates. `at: null`, or a one-shot `at` already in the past, removes it: `{ reminder: null, removed: n }`. Apps can call it on every save without special cases.
- Scheduler: one `setTimeout` for the earliest reminder of all users, re-armed after every change, never longer than 10 minutes. That stays far below the 24.8-day limit and recovers if the clock jumps. When a reminder is due it calls `services.notify`; the notification's `action` defaults to `{ app: ref.app, args: { ref } }`. One-shot reminders become `fired`; repeating ones move to their next time after now. At startup, everything that came due while the server was off fires once, with `(missed at HH:MM)` added to the body, in the reminder's zone (12-hour if the user turned `clock24` off). A reminder that fires more than 60 s late while the server is running (for example after the machine slept) is marked the same way.

Stats and presence (`server/routes/stats.js`)
- `GET /api/stats` -> `{ time, server: { name, version, startedAt, uptimeSeconds, node, platform, arch, osRelease, osUptimeSeconds }, cpu: { count, model, loadAverage[3], processPercent, systemPercent }, memory: { process: { rss, heapUsed, heapTotal, external }, system: { total, free, used } }, users: { total, sessions, online }, storage: { bytes, files, folders, trashBytes, totalBytes, complete, measuredAt } }`
  - CPU % is measured between two calls (the window must be at least 250 ms), so Orrery should poll every 1 to 2 s.
  - Storage walks `data/users/<id>/files` and `/trash` without following symlinks, caches the result for 10 s, and shares one walk between concurrent requests. `totalBytes` equals `/api/fs/usage` `used` from os-backend-1, which the test checks.
- `GET /api/stats/history` -> `{ intervalSeconds: 10, samples: [{ t, rss, heapUsed, systemUsed, systemTotal, load1, load5, load15, cpuProcess, cpuSystem, online }] }`. The last 30 minutes (180 samples), kept in memory. The first sample is taken 1 s after start.
- `GET /api/presence` -> `{ users: [{ id, displayName }] }` of users with an open event stream.

### Event names (SSE on `/api/events`)
- `notification`: the stored item plus `silent` (true if the client asked for it or the user's `dnd` setting is on).
- `notifications.changed`: `{ unread }`, after every create, read, read-all, delete and clear.
- `reminder.fired`: the reminder after the update plus `{ dueAt, missed, notificationId }`.
- `reminders.changed`: `{ op: create|update|delete|fired, id, reminder|null }`.

### Verified
- `node --test tests/api/services.test.mjs`: **12/12 pass** (about 6.5 s; port 18103 or `TEST_PORT`; fresh temp `DATA_DIR`). It covers every endpoint and these cases:
  - validation 400s, 403 without the header, 401 signed out
  - live events read from `/api/events` with `fetch`
  - the 200-item cap
  - DND gives `silent: true`
  - a reminder 2 s ahead fires within 1.5 s of its time, sending `notification` + `reminder.fired`
  - a daily reminder moves +24 h
  - repeat rules: Rome DST, the 31st, weekdays judged in New York, a fixed `+05:30` offset, 29 Feb
  - by-ref create, replace and remove
  - a second user gets 404 on read, patch and delete, and the owner's data is unchanged
  - stats numbers against `os`/`process`
  - restart: a missed one-shot and a missed daily reminder each fire once with `(missed at HH:MM)`, and the daily one moves to the next day
- Manual check, by hand with curl at 02:30: two users' reminders were due 3 s ahead and the server was restarted before then. After the restart the timers were armed again and both fired on time, with no "(missed" note. A monthly reminder 30 days ahead stayed scheduled, and the server log showed no `TimeoutOverflowWarning`. A late fix also went in: turning a repeating reminder into a one-shot with `PATCH { repeat: 'none' }` now keeps its upcoming time. The test suite checks this.
- Also passes 12/12 on this branch merged with `os-backend-1/w1` (files API). I tested this with `git merge-tree`, which reported no conflicts; nothing was committed.
- Real browser, agent-browser, port 18103: signed in as demo; `eval` POSTed a notification and read it back from `/api/notifications` (`sameId: true`, `unread: 1`); an in-page `EventSource` received `notification`, `notifications.changed` and `reminder.fired` for a reminder 2 s ahead; `agent-browser errors` was empty. Screenshots: `/projects/sandbox/ops/shots/os-backend-2/1-desktop.png` (desktop after sign-in), `2-after-eval.png`, `3-notifications-json.png` (`/api/notifications` showing both items, `unread: 2`).

### Decisions
- Past one-shot times are refused on POST/PATCH but mean "remove" on PUT by-ref. Repeating ones always roll forward.
- At startup every overdue reminder is marked missed, however short the outage.
- `silent` is a delivery flag. It is not stored on the item.
- Stats only reads the user's folders and never creates `files/`. Creating it would stop the files API from seeding the starter folders; this bug was found and fixed while testing the merge.

### Proposed feature lines
## System
- System statistics: sign in as demo / demo, then open http://127.0.0.1:8080/api/stats and see the server uptime, Node version, CPU count and load, memory in use, the number of users and users online, and how many bytes your files use.
- Statistics history: sign in as demo / demo, wait half a minute, open http://127.0.0.1:8080/api/stats/history and see a sample every 10 seconds with memory, load and users online.
- Who is online: sign in as demo / demo in one browser, then open http://127.0.0.1:8080/api/presence and see `Demo` listed.
- Notifications are kept: sign in as demo / demo, open http://127.0.0.1:8080/api/notifications and see your notifications with the number unread; they are still there after a reload or a restart.
- Reminders fire on time with no app open: sign in as demo / demo, run `fetch('/api/reminders',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({at:new Date(Date.now()+60000).toISOString(),title:'Tea'})})` in the browser console, close every window, and a minute later open /api/notifications to find "Tea".
(The bell, toasts and Orrery will give better, click-only lines once the shell and the apps use these APIs.)

### Credits
None. Only Node built-ins (`node:http`, `node:os`, `node:fs`, `node:test`, `Intl`).

### Known gaps
- Without `tz` or `X-Time-Zone`, a reminder sent as `…Z` repeats in UTC. Daily reminders then shift by an hour for the user at daylight saving, and "weekdays" is judged in UTC.
- Stats history is kept in memory, so it starts empty after a restart.
- No snooze endpoint; use `PATCH /api/reminders/:id { at }`.
- Nothing cleans up when an account is deleted, because accounts cannot be deleted yet.
- Presence counts any open event stream, including a locked screen.

### Requests
- **os-frontend-1 (shell):**
  - In `web/os/api.js` `request()`, add the header `X-Time-Zone: Intl.DateTimeFormat().resolvedOptions().timeZone`. Every reminder then repeats in the person's own zone, even if an app forgets `tz`.
  - Bell: load `GET /api/notifications` at start; take the badge from `notifications.changed.unread`; on a `notification` event show a toast unless `silent`; open `action` with `os.openApp(action.app, action.args)`; use the read, read-all, delete and clear endpoints above.
- **Almanac / Docket / Horologe:**
  - On every save, call `PUT /api/reminders/by-ref` with `{ ref: { app, collection, id }, at, title, body, repeat, tz }`.
  - On delete, call `DELETE /api/reminders?refApp=&refCollection=&refId=`.
  - Listen to `reminder.fired` (Horologe can ring when `ref.app === 'horologe'`). An opened action arrives as `args.ref`.
- **Orrery:** poll `GET /api/stats` every 1 to 2 s and draw `GET /api/stats/history`.
- **Testers:** `node --test tests/api/services.test.mjs`.
