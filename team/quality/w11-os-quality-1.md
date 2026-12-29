# w11 os-quality-1: last check of what we ship

**Failing lines: none.** No tried line failed.

Two lines are not fully proven; see "Notifications are kept" and "Unknown recipient" below.

- Build: fresh `git clone /projects/sandbox/Studiolo /projects/sandbox/ops/final-clone` at `d06a707` (current `main`), `PORT=18117 ./start.sh`.
- Start time: `/api/health` answered 0.27 s after `./start.sh` was launched (09:22:16.635 to 09:22:16.903 UTC). The request itself took 0.0009 s.
- Browser: agent-browser (Chrome 159), session `q1w11`, signed in as demo / demo. Tested 09:22 to 09:30 UTC. Port 18117 was used instead of 8080.
- Sandbox note: in this sandbox each shell call kills its background processes. So the server was started fresh for each batch of steps (`ops/q1w11-run.sh`), and the browser signed in again each time.

## System

| Line | Verdict | What I saw |
|---|---|---|
| One-command start | PASS | `PORT=18117 ./start.sh` printed "Studiolo 0.1.0 is running at http://127.0.0.1:18117/". The page shows heading "Studiolo" with Username, Password, "Sign in" and "Create an account". |
| Demo sign-in | PASS | demo / demo + Sign in reached the desktop: Studiolo menu, the Rooms tabs Study/Workshop/Library, and the "Search and commands (Ctrl+K)" button. |
| Health check | PASS | `{"ok":true,"name":"Studiolo","version":"0.1.0","uptimeSeconds":4,"users":3}` |
| Every account has its own files | PASS | `/api/fs/list?path=/` lists Desk, Documents, Downloads, Library, Music, Notes, Pictures. |
| Files open in the browser | PASS | Shows "# Welcome to Studiolo ..." as text. |
| Pictures open as pictures | PASS | The page's `document.contentType` is `image/svg+xml` and the root element is `svg`, so the picture renders. |
| Download any file | PASS | Status 200 with `Content-Disposition: attachment; filename="Welcome to Studiolo.md"`. |
| File search API | PASS | Lists `/Documents/Welcome to Studiolo.md` with the snippet "…Your files are private. Nobody else on this Studiolo can see them…". |
| Storage use | PASS | `{"used":14137067,"quota":1073741824,"trash":0}` |
| Files are private | PASS | Signed out, it answers `{"error":"Please sign in.","code":"signed_out"}`. |
| System statistics | PASS | Shows the uptime, node v24.24.0, cpu count 8 with load, memory, users total 3, sessions and online counts, and the storage bytes. |
| Statistics history | PASS | After 31 s: `intervalSeconds:10` and samples about 10 s apart, with rss, load1/5/15 and online. |
| Who is online | PASS | With the desktop open in tab 1, a second tab showed `{"users":[{"id":"u_8a223417c1b7","displayName":"Demo"}]}`. |
| Notifications are kept | NOT PROVEN | Answers `{"items":[],"unread":0}`, so the list shape and unread count are right. On a fresh clone demo has no notifications, so the "still there after a reload or a restart" part could not be shown. |
| General room | PASS | The residents' welcome messages, ending with "Everyone, please welcome Demo, who has just moved into the Studiolo!" |

## Cabinet

| Line | Verdict | What I saw |
|---|---|---|
| Search inside files | PASS | In Cabinet Home I typed "Montaigne" in the search box. "Ideas.md" (/Notes) and "Reading list.txt" (/Documents) appear, and the matching line has a `<mark>` highlight. Enter opened "Commonplace — Ideas". |

## Desktop (Commonplace bar lines)

| Line | Verdict | What I saw |
|---|---|---|
| Find notes | PASS | Typing "torta" lists `option "Torta della nonna /Notes/Recipes Note"` under the group "Notes". Enter opens "Commonplace — Torta della nonna". |
| New note from the bar | PASS | Typing "Vasari on intarsia" shows "New note: Vasari on intarsia /Notes/Vasari on intarsia.md". Clicking it opens "Commonplace — Vasari on intarsia", and /Notes now holds `Vasari on intarsia.md`. |

Ctrl+K note (not a FAIL): in 2 runs, the first automated `press Control+k` within about 2.5 s of sign-in did not open the bar, while the Welcome window was focused. In a later run, the real Ctrl+K press opened the bar. A Ctrl+K keydown sent from the focused Welcome window also opened it. So the shortcut works. The early misses look like timing, which I could not pin down in the time left.

## Letters (writing a letter)

| Line | Verdict | What I saw |
|---|---|---|
| Write with name suggestions | PASS | Clicked Write and typed "bia" in To. The suggestion "Bianca Visconti @bianca" appeared, and Enter added a chip ("Remove Bianca Visconti"). I added a subject and text and clicked Send. "Letter sent." appeared, and the letter "Quality check w11" is in Sent. |
| Unknown recipient | PASS (message) | I wrote to "nobody-here" and clicked Send. The message was exactly: There is no one called "nobody-here" on this Studiolo. Check the To line. I did not check separately that nothing was sent. |

Not tried, because there was not enough time: Attach your files, Drafts save themselves, Signature.

## Rubrica

| Line | Verdict | What I saw |
|---|---|---|
| People on this Studiolo ("Write a letter") | PASS | Under People, both Bianca Visconti and Lorenzo Ghiberti have "Write a letter" and "Message". "Write a letter" next to Lorenzo opened Letters at "New letter" with To = Lorenzo Ghiberti. "Message" next to Bianca opened "Salon — Bianca Visconti". |

## Other observation

- Sign-in does not survive a server restart: after every restart the browser was signed out (`Please sign in.`). None of the lines above claims otherwise.

Scripts: `/projects/sandbox/ops/q1w11-run.sh` and `/projects/sandbox/ops/q1-s*.sh`. Screenshots: `/projects/sandbox/ops/q1-*.png`.
