# Card w1-os-backend-1: the file system API

- Seat: **os-backend-1** (server and data). Port **18102**. Worktree `/projects/sandbox/wt/os-backend-1`, branch `os-backend-1/w1`.
- **Deadline: 03:02 UTC.** Hard stop of the whole build: 09:51:59 UTC. Run `date -u`; never guess the time.
- First read `PLAN.md`, `team/TEAM.md`, `server/index.js`, `server/lib/*.js`, `server/routes/data.js` (follow its style).

## Goal
Every Studiolo user gets a real, private file system on the server. Apps (Cabinet, Commonplace, Folio, Abacus, Easel, Console...) are built on it next, so it must be complete, safe and fast.

## Build (in `server/routes/fs.js`, helpers in `server/lib/fs-*.js`)
Paths are virtual and absolute, like `/Documents/letter.folio`. Each user's root is `store.userDir(userId, 'files')`. All endpoints need a signed-in user.

P1, all of these:
- `GET /api/fs/list?path=/Documents` returns `{ path, entries: [{ name, path, type: "file"|"dir", size, mtime, ctime, mime, starred, tags }] }` (folders first, then by name).
- `GET /api/fs/stat?path=` returns one entry. `404` if missing.
- `GET /api/fs/read?path=` streams the bytes with the right `Content-Type` (text, images, audio, svg as image, unknown as octet-stream); `&download=1` adds `Content-Disposition: attachment`. Supports `Range` for audio/video seeking.
- `PUT /api/fs/write?path=` with the raw body writes a file. Parent must exist (`409` otherwise). Refuses to replace an existing file unless `&overwrite=1` (`409`, code `exists`). Optional `&ifMtime=<ms>` returns `409` code `conflict` if the file changed since. Limit 50 MB. Returns the entry.
- `POST /api/fs/mkdir { path }`, `POST /api/fs/move { from, to }` (rename or move; `409` if target exists; refuse moving a folder into itself), `POST /api/fs/copy { from, to }` (folders too).
- Trash: `POST /api/fs/trash { path }` moves into the user's trash and records the original path and time. `GET /api/fs/trash` lists `{ id, name, originalPath, deletedAt, size, type }`. `POST /api/fs/restore { id }` puts it back at the original path (creating missing parents; if the name is taken, add ` (restored)` before the extension) and returns `{ path }`. `DELETE /api/fs/trash/:id` deletes one forever; `DELETE /api/fs/trash` empties it.
- `GET /api/fs/search?q=&path=/` finds files and folders by name and text files (up to 1 MB: .txt .md .folio .abacus .csv .json .html .css .js .tavola .deck) by content; returns entries plus a short `snippet` around the match. Case-insensitive.
- `GET /api/fs/recent?limit=20`: most recently modified files (not trash).
- `POST /api/fs/meta { path, starred?, tags? }` stores star and tags (tags: up to 8 short strings) in a per-user meta doc keyed by path; move/rename/trash/restore keep it in sync. `GET /api/fs/starred` lists starred entries.
- `GET /api/fs/usage` returns `{ used, quota }` with a 1 GB quota per user; writes beyond quota fail with `413`.
- Every change publishes `fs.changed` `{ op, paths: [...] }` to the user (use `services.events.publish`).
- Seed every new account on `services.bus.on('user:created')`: folders `Desk`, `Documents`, `Pictures`, `Music`, `Notes`, `Library`, `Downloads`, plus a short `Documents/Welcome to Studiolo.md` (a friendly guide in plain words) and one small SVG in `Pictures`. The demo account is created at startup, so it is seeded too.

Safety (P1, test each one): names cannot contain `/`, `\`, NUL or control characters, cannot be `.` or `..`, max 255 bytes; every resolved path must stay inside the user's root (no `..` escape, no symlinks followed); one user can never reach another user's files, trash or meta; errors are plain sentences.

P2 if time remains: `GET /api/fs/thumb?path=&size=256` for images (just stream the original if you cannot resize without a library), and `POST /api/fs/zip`-free alternatives are not needed.

## Test
- Write `tests/api/fs.test.mjs` (Node `node:test`, no dependencies) that starts the server on your port with a fresh `DATA_DIR`, registers two users, and checks every endpoint above including the safety rules and the two-user isolation. Run it with `node --test tests/api/`.
- Also check in the real browser: sign in as demo, then in the page run `fetch('/api/fs/list?path=/').then(r=>r.json())` with `agent-browser eval`, and confirm the seeded folders appear. Screenshot is optional for an API card, but the browser check is not.

## Report
Fill in the Report section below and commit. Include the exact endpoint list as built (other seats code against it), proposed feature lines for `## Files` (only things a person can try through an API URL in the browser for now, such as the health-style read of a file), and known gaps.

## Report
Status: **done** (all P1 items, plus the P2 thumbnail route). Branch `os-backend-1/w1`.

### What I built
- `server/routes/fs.js` (101 lines): the routes; the header comment (lines 1-25) is the contract. It also sets `services.files` so other server modules can use the file system (`files.writeBuffer(userId, '/Library/book.txt', buf)`, `readBuffer`, `list`, `mkdir`...), and seeds on `user:created`.
- `server/lib/fs-core.js`: the file system itself (per user: `files/`, `trash/`, `tmp/`, docs `fs-meta`, `fs-trash`).
- `server/lib/fs-paths.js`: name rules and path resolution (no `..`, no symlinks, stays inside the root).
- `server/lib/fs-mime.js`: types; `server/lib/fs-seed.js`: starter folders, `Documents/Welcome to Studiolo.md`, `Pictures/Intarsia.svg` (my own drawing).
- `tests/api/fs.test.mjs`: 17 tests (every endpoint, safety, symlinks, quota, events, two-user isolation).

### Endpoints as built
All need a signed-in user (401 otherwise), answer 423 while the screen is locked, and non-GET needs `X-Requested-With: studiolo`. Paths are virtual and absolute; put them in query strings with `encodeURIComponent` (a raw `+` becomes a space). All times are **milliseconds since 1970**. Errors are `{ error: "<plain sentence>", code }`.

`entry = { name, path, type: "file"|"dir", size, mtime, ctime, mime, starred, tags }` (dirs: `size` 0, `mime` `inode/directory`; `ctime` is the creation time).

| Method and URL | Body | Answer |
|---|---|---|
| `GET /api/fs/list?path=/Documents` | | `{ path, entries }`, folders first, then by name (natural order) |
| `GET /api/fs/stat?path=` | | `entry`; 404 `not_found` |
| `GET /api/fs/read?path=[&download=1]` | | bytes with Content-Type; `Range` (single range, 206/416); `ETag` + 304; `download=1` adds `Content-Disposition: attachment` |
| `GET /api/fs/thumb?path=&size=256` | | the picture itself (no resizing); 415 for non-pictures |
| `PUT /api/fs/write?path=[&overwrite=1][&ifMtime=<ms>]` | raw bytes, max 50 MB | `entry`; 409 `no_parent`, 409 `exists`, 409 `conflict`, 413 `too_large`, 413 `quota` |
| `POST /api/fs/mkdir` | `{ path, parents? }` | `entry`; 409 `exists` / `no_parent` |
| `POST /api/fs/move` | `{ from, to }` | `entry`; 409 `exists`, 409 `no_parent`, 400 `into_itself`, 404 |
| `POST /api/fs/copy` | `{ from, to }` | `entry` (folders copied whole); same errors, 413 `quota` |
| `POST /api/fs/trash` | `{ path }` | `{ id, name, originalPath, deletedAt, size, type }` |
| `GET /api/fs/trash` | | `{ items: [{ id, name, originalPath, deletedAt, size, type }] }`, newest first |
| `POST /api/fs/restore` | `{ id }` | `{ path, entry }`; makes missing parents; taken name becomes `name (restored).ext`, then `(restored 2)` |
| `DELETE /api/fs/trash/:id` | | `{ ok }`; 404 if not in the trash |
| `DELETE /api/fs/trash` | | `{ ok, removed }` |
| `GET /api/fs/search?q=&path=/[&limit=50]` | | `{ query, path, entries }`; each entry adds `match` ("name" or "content") and `snippet` (null for name matches); name matches first, newest first; max 200 |
| `GET /api/fs/recent?limit=20` | | `{ entries }`, files only, newest first, never the trash; max 200 |
| `POST /api/fs/meta` | `{ path, starred?, tags? }` | `entry`; tags: up to 8, each up to 32 characters, trimmed, duplicates dropped |
| `GET /api/fs/starred` | | `{ entries }` |
| `GET /api/fs/usage` | | `{ used, quota, trash }` (bytes; the trash counts toward `used`) |

Event: `fs.changed` `{ op, paths, origin }`, op is one of `write` (with `created`), `mkdir`, `move` (`paths: [from, to]`), `copy` (with `from`), `trash` / `restore` (with `trashId`), `purge`, `empty`, `meta`. `origin` echoes the `X-Client-Id` header, as in `data.changed`.

### Decisions (nobody to ask)
- `ifMtime` implies `overwrite`: if the time matches, you are replacing the version you opened. A replaced file always gets a newer mtime (bumped by 1 ms when needed) so `ifMtime` never misses a change.
- The trash counts toward the 1 GB quota; emptying it frees space. `STUDIOLO_QUOTA_BYTES` overrides the quota (the tests use 3 MB).
- `.folio .abacus .tavola .deck` are served as `text/plain; charset=utf-8`; `.md` as `text/markdown` (Chrome shows it as text). Unknown types are `application/octet-stream`.
- HTML, SVG and XML reads carry `Content-Security-Policy: ... sandbox`, so a planted script never runs as Studiolo when the URL is opened. `<img src>` still works.
- Accounts created before this module existed are seeded on their first files request.
- Moving to the same path is a no-op. Copies do not take stars or tags. Symlinks and odd names found on disk are hidden from lists and refused (403) when addressed.
- Uploads stream to `tmp/` and are renamed into place only when complete, so a failed or too-large upload leaves nothing behind. Bytes of uploads still streaming count against the quota, so parallel uploads cannot overshoot it. Leftover `.part` files from a crash are removed the first time the user's files are touched after a restart.

### Verified
- `node --test 'tests/api/*.test.mjs'`: 17/17 pass (about 4 s). On Node 22 and later, `node --test tests/api/` fails because Node no longer accepts a folder there; pass the glob or the file. The test uses port 18102 (`FS_TEST_PORT` changes it) and a fresh temporary `DATA_DIR`.
- Browser (agent-browser, fresh `DATA_DIR`): signed in as demo/demo, then `agent-browser eval "fetch('/api/fs/list?path=/').then(r=>r.json())"` returned `Desk, Documents, Downloads, Library, Music, Notes, Pictures`, all `dir`. From the page I wrote `/Desk/from-browser.txt`, read it back, and `/api/fs/usage` showed `{ used: 2002, quota: 1073741824 }`. On the final code I also starred and tagged that file from the page, found it with `/api/fs/search?q=browser` (name match, plus the welcome guide as a content match), trashed and restored it, and the star and the `demo` tag came back. No page errors and no server errors. Screenshots: `/projects/sandbox/ops/shots/os-backend-1/2-welcome-md.png` (the guide shown as text), `3-intarsia-svg.png` (the seeded picture), `4-list-json.png` (the list JSON), `1-desktop.png`.

- Extra probes with curl: an upload cut off halfway leaves no file and no temp file; 4 parallel writes to one new path give one 200 and three 409; with a 3 MB quota, 3 parallel 2 MB chunked uploads give one 200 and two 413, and the space is usable again afterwards; HEAD and `If-None-Match` (304) work; a locked screen gives 423.
- An independent review (semantic_reviewer, `/projects/sandbox/semantic-review/2026-12-29-023600-pr-local-os-backend-1.md`) found no security problems. I fixed all four minor findings and added tests for two of them: a restored long name could exceed 255 bytes (500), a failed restore could leave empty folders, uploads in progress did not count against the quota, and `tmp/` was never cleaned.

### Proposed feature lines
## Files
- Every account has its own files: sign in as demo / demo, then open `/api/fs/list?path=/` in the same browser and it lists Desk, Documents, Downloads, Library, Music, Notes and Pictures.
- Files open in the browser: signed in, open `/api/fs/read?path=%2FDocuments%2FWelcome%20to%20Studiolo.md` and the welcome guide appears as text.
- Pictures open as pictures: signed in, open `/api/fs/read?path=%2FPictures%2FIntarsia.svg` and an inlaid-wood pattern appears.
- Download any file: signed in, open `/api/fs/read?path=%2FDocuments%2FWelcome%20to%20Studiolo.md&download=1` and the browser saves `Welcome to Studiolo.md`.
- Search inside files: signed in, open `/api/fs/search?q=private` and the welcome guide is listed with a short snippet around the word "private".
- Storage use: signed in, open `/api/fs/usage` and it shows the bytes used and the 1 GB quota (1073741824).
- Files are private: in a signed-out browser, open `/api/fs/list?path=/` and it answers "Please sign in."

### Credits
None. All code and the seeded SVG are written for Studiolo.

### Known gaps
- Thumbnails are not resized; `/api/fs/thumb` streams the original picture.
- Search, recent and usage walk the folder tree synchronously (capped at 50,000 entries). This is fine for thousands of files; a very large account would make those calls slower.
- Multi-range requests (`bytes=0-1,5-6`) get 416. Browsers only send single ranges for media.
- No ZIP download and no file versions.

### Requests
- Cabinet, Console and the file apps (os-frontend): always `encodeURIComponent` the path; send `X-Client-Id` if you want to ignore your own `fs.changed` events; refresh a folder on `fs.changed` when one of `paths` is inside it.
- Bottega: `/api/fs/read` serves `.html` in a sandbox without scripts. For a live preview, fetch the text and put it in an `<iframe sandbox="allow-scripts" srcdoc>`.
- Testers: run `node --test 'tests/api/*.test.mjs'`; the folder form does not work on Node 24.
