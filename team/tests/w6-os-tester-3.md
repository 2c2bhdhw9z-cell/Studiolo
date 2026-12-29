# w6-os-tester-3: Desktop and Settings lines, tested in a real browser

- Tester: os-tester-3, 05:53 to 06:30 UTC, 2026-12-29. Build: `main` at 466b46d (branch `os-tester-3/w6`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser 0.27.0 at 1440x900, browser zone UTC. Fresh demo starts in theme Auto (Lamplight before 07:00), accent Lapis, wall Certosina.
- Accounts: demo / demo in two sessions (`ost3`, `ost3b`), plus "otto" and "nina" made with "Create an account" in the same browser.
- Method: real clicks, double-clicks, right-clicks, pointer drags (`mouse move/down/up`) and keys (`press`, `keyboard type`). `eval` only read state (rects, `data-theme`, `data-accent`, `data-wall`, computed styles, GET requests).
- Ports: 18116, and 18216 for the runs that ran at the same time (s3, s5). 18216 is not a seat port and was free.
- Scripts and logs: `/projects/sandbox/ops/os-tester-3/s1.sh` to `s9.sh`, `lib.sh`, `s1.log` to `s6.log`. Screenshots: `/projects/sandbox/ops/shots/os-tester-3/w6/`. `agent-browser errors` was empty in every session of every run.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = could not be done as written. **UNTESTED** = not tried (out of time).

**Totals: 52 PASS, 8 REWORD, 1 FAIL, 2 UNTESTED** (Desktop, first card: 14 / 3 / 0, one line superseded; Desktop, second card: 17 / 3 / 0; Settings: 13 / 1 / 0; Look: 4 / 0 / 0; UI kit gallery: 4 / 1 / 1 / 2 untested). Judge checks: 6 PASS, 1 FAIL.

## Desktop, first card (w1-os-frontend-1)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Windows | REWORD | s1-01-firstrun, s1-02-menu, s1-03-dragged, s1-04-minsize, s1-05-resized | The shelf is now at the bottom, and Welcome is not pinned: it only shows on the shelf while it is open. Studiolo menu > About Studiolo opened Welcome. Title drag 250,58 -> 370,128. Every edge and corner resized (SE -160/-140, E +60, W -50, N -40, S +30, NW, NE, SW), and the minimum held at 420x320. |
| 2 | Maximize and restore | PASS | s1-06-max, s1-07-restored | Double-click: 0,38 1440x810 (cornice bottom 38 to shelf top 848). Double-click again: back to 330,88 701x521, the old rect. |
| 3 | Minimize | PASS | s1-08-minimized, s1-09-unminimized | The buttons are Minimize, Maximize, Close. The shelf said "Welcome, minimized", and clicking it restored the same rect. |
| 4 | Snap | PASS | s1-10-snap-left-preview, s1-11-snap-left, s1-12/13 previews, s1-14-snap-top | During the drag an outline showed (0,38 720x810 on the left, 0,38 1440x810 at the top). Left gave 0,38 720x810, right 720,38 720x810, top maximized. |
| 5 | Rooms | PASS | s1-15-workshop-docket, s1-16-study, s1-17-library | Clicking Workshop and opening Docket put Docket there. Ctrl+Alt+2 showed only "Docket — Today", Ctrl+Alt+3 showed Library with nothing, and Ctrl+Alt+1 showed only Welcome. |
| 6 | Your own rooms | PASS | s1-18-newroom-input, s1-19-atelier, s2-01-rename-input, s2-02-renamed, s2-08-tabmenu, s2-09-removed | + and "Atelier" Enter made the tab. A double-click selected its name, and typing "Bottega" + Enter renamed it. The right-click menu reads "Rename room / Remove room / New room". Remove room moved Welcome to Study ("Study 2", both windows shown). |
| 7 | Move to room | PASS | s2-03-titlemenu, s2-04-moved, s2-05-before-reload | The menu reads Minimize, Maximize, "Move to room" with Workshop / Library / Bottega, then Close. Bottega emptied Study, and Welcome was waiting in Bottega. |
| 8 | Saved layout | PASS | s2-05-before-reload, s2-06-after-reload, s2-07-second-session | Tabs Study 1 / Workshop / Library / Bottega 1. After a reload and in a second session: the same tabs, Welcome at 310,138 820x720 in Bottega and Docket in Study. |
| 9 | Studiolo menu | PASS | s1-02-menu | About Studiolo, "Keyboard shortcuts Ctrl+/", "Lock screen Ctrl+Alt+L", Sign out; About Studiolo opened Welcome. |
| 10 | Clock | PASS | s1-28-clock | The popover read "Tuesday, December 29, 2026", "06:01:29", "UTC" (`date -u` 06:01). |
| 11 | Lock screen | PASS | s1-29-locked, s1-30-locked-reload, s1-31-wrong, s1-32-unlocked | Card: large "06:01", the date, "Demo", "Your studiolo is locked.", Unlock, "Sign out instead". Still locked after a reload. "That password is not right. Try again." Then demo gave back the same rooms and windows. |
| 12 | Sign out | PASS | s1-33-signedout, s1-34-signedout-reload | The sign-in page with "Create an account" showed 0.3 s after the click, and again after a reload. |
| 13 | App Cabinet | REWORD | s2-10-cabinet, s2-11-cabinet-filter, s2-12-cabinet-arrow, s2-13-cabinet-opened | The button is at the right end of the bottom shelf, not "at the bottom of the shelf". Shelves Work / Create / Connect / System, with focus in "Filter apps". "al" left Almanac, Salon, Console; ArrowRight and Enter opened Salon; Escape closed it. |
| 14 | Shelf pins | superseded | s5-01-abacus-menu | The menu now says "Pin to shelf" / "Unpin from shelf", not "Keep on shelf" / "Remove from shelf". The second card's lines replace this one; not counted. |
| 15 | Command bar | PASS | s2-14-bar-empty, s2-15-bar-library, s2-16-bar-lock, s2-17-bar-locked | "library" highlighted "Switch to room: Library" and Enter switched rooms. "alma" + Down + Up + Enter opened Almanac. "lock" + Enter locked the screen. |
| 16 | Theme from the command bar | REWORD | s2-18-theme-day, s5-theme-day-bar, s5-theme-colon-day, s6-17-theme-colon, s6-18-theme-day | **As written it does the wrong thing:** "theme day" matches no command, the only rows are "Add task: theme day" / "New note: theme day", and Enter adds a task called "theme day" (the theme stays Lamplight). "theme:" lists Theme: Day / Lamplight / Auto, and "theme: day" + Enter switched to Day at once ("theme: lamplight" back to Lamplight). |
| 17 | Notification tray | PASS | s2-20-tray, s6-08-tray, s6-09-tray-read, s6-10-tray-cleared | Bell "Notifications, 2 unread", badge 2. Mark all read took unread to 0 and removed the badge. Clear left "No notifications." |
| 18 | Keyboard shortcuts | PASS | s2-23-shortcuts | The card lists Ctrl+K, Ctrl+Alt+1…9, Ctrl+Alt+L, Ctrl+Alt+arrows, Alt+`, Ctrl+/, and the title-bar and room gestures. Escape closed it. |

## Desktop, second card (w3-os-frontend-1)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Window buttons | PASS | s3-01-close-hover | 14x14 glyphs in Welcome and Abacus. Hovering close gave a red tint and a red glyph (bg danger 14 %, colour rgb(240,143,118)). |
| 2 | Find files | PASS | s3-03-bar-budget, s3-04-budget-open | "Household budget.abacus /Documents" under Files, highlighted; Enter opened the workbook in Abacus. |
| 3 | Find notes | PASS | s3-05-bar-torta, s3-06-torta-open | Under Notes, first and highlighted; Enter opened "Commonplace — Torta della nonna". |
| 4 | Find tasks | PASS | s3-08-bar-dentist, s3-09-dentist-open | "Book the dentist due Sun, Dec 27" under Tasks; Enter opened Docket with that task's details on the right. |
| 5 | Recent picks | PASS | s3-10-recent | After a reload the empty box showed Recent: Book the dentist (last pick, first), Torta della nonna, Household budget.abacus. |
| 6 | Add a task from the bar | REWORD | s3-11-bar-callanna, s8-01-docket-upcoming, s3-16-docket | The row reads "Add task: Call Anna" then "due tomorrow at 10:00", with no comma. Saved due 2026-12-30 10:00, with the toast "Task added: Call Anna. Due tomorrow at 10:00. Open it in Docket." Docket opened afterwards listed "Call Anna, Tomorrow 10:00" under Upcoming. **An already open Docket window does not show the new task** (s3-16: counts unchanged), so the corrected line starts with Docket closed. |
| 7 | Add a task to a list from the bar | REWORD | s3-13-bar-stamps, s5-stamps-toast, s5-docket-errands, s5-docket-open-add | With Docket closed: Errands 4, with "Buy stamps, Friday" (due 2027-01-01, list errands). With Docket open, "Post the parcel friday @Errands" did not appear in it within 2 s. |
| 8 | One window per file | PASS | s3-07-torta-again | Opened again with Abacus in front: the Commonplace window came forward, and there was still 1 Commonplace window. |
| 9 | New note from the bar | PASS | s3-14-bar-vasari, s3-15-vasari-open | Clicking the row opened "Commonplace — Vasari on intarsia"; /Notes lists "Vasari on intarsia.md". |
| 10 | Unpin from the shelf | PASS | s5-01-abacus-menu, s5-02-unpinned-reload | The menu reads "Open a new window / Unpin from shelf / Move left / Move right". Abacus left the shelf and was still gone after a reload. |
| 11 | Pin to the shelf | PASS | s5-03-easel-open, s5-04-easel-pinned | Easel (after the divider) offered "Pin to shelf", and it stayed on the shelf after its window closed. |
| 12 | Move a pinned app | PASS | s5-05-moveleft-reload | Docket's Move left made the order Cabinet, Docket, Commonplace, which held after a reload. |
| 13 | Title bar menu | PASS | s3-02-titlemenu | The menu opened at 488,150, the pointer's spot: Minimize, Maximize, Move to room (Workshop, Library), Close. |
| 14 | Reorder the shelf | PASS | s5-06-dragging, s5-07-drag-reload | A pointer drag of Docket onto the left of Cabinet gave Docket, Cabinet, …, and the order held after a reload. |
| 15 | Running mark in any room | PASS | s5-08-workshop-mark, s5-09-back-in-study | In Workshop there was a small lozenge under Docket ("Docket, 1 in other rooms"). Clicking it went to Study with Docket in front. |
| 16 | Desk on the wall | PASS | s5-14-newfolder, s5-15-drafts, s5-16-desk-library, s5-16b-desk-workshop, s5-17-drafts-open | A "Drafts" icon appeared at 16,54 in Study, Workshop and Library. A double-click opened "Cabinet — Drafts" (Home › Desk › Drafts). |
| 17 | Desk from the keyboard | REWORD | s5-18-desk-down, s5-19-desk-enter, s9-01-desk-down, s9-02-desk-enter | **As written it fails.** A fresh wall has one icon (Ideas.txt). With Drafts made, the next icon after Drafts is Ideas.txt, and Enter on it says "No app opens this file / Nothing in this studiolo opens .txt files yet." Clicking Drafts, Down (focus on Ideas.txt), Up and Enter opened "Cabinet — Drafts". |
| 18 | Welcome on first sign-in | PASS | s5-21-otto-first, s6-20-nina-first, s6-21-nina-second | nina's Welcome opened by itself, with buttons for all 11 other apps. After × close, sign out and sign in, no window opened. |
| 19 | Keyboard snapping | PASS | s5-10-kb-left, s5-11-kb-restored | Left gave 0,38 720x810, Up maximized to 1440x810, and Down gave back 254,182 980x600. |
| 20 | Window switcher | PASS | s5-12-alt-backquote, s5-13-alt-shift-backquote | With 6 windows, Alt+` brought the back window ("Commonplace — Welcome to Studiolo") to the front. Alt+Shift+` gave the old order back, with Letters in front. |

## Settings (w3-os-frontend-2)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Theme | PASS | s4-01-settings, s4-02-day | Ctrl+K "Settings" Enter. Lamplight (already lamplight under Auto), then Day: `data-theme=day` in this session and in the second one at once. |
| 2 | Accent | PASS | s6-01-vermilion, s6-02-B-vermilion | Session B's tab underline and shelf mark turned vermilion within 1 s. |
| 3 | Wall | PASS | s4-05-spina, s4-07-spina-reload | Spina got a blue ring and ✓, the desk became herringbone in both sessions, and it was still chosen after a reload. |
| 4 | Text size | PASS | s4-08-large | Large: `--st-text-scale` 1.15, cornice and window text 15 px -> 17.25 px; Normal: 15 px again. |
| 5 | Reduce motion | REWORD | s4-09-reduce-motion, s6 log | **No window has an opening animation with the switch on or off** (`animation none 0s`), so the line describes nothing a person can see. The setting does remove the overlay fade: App Cabinet `st-fade 0.22s` -> `none 0s`. Measured, not visible in a still; the architect may prefer to leave this line out. |
| 6 | Display name and emblem | PASS | s6-11-name-quill, s6-12-account-after-reload | "Ana Ferrara" + Enter, Quill emblem; after a reload the cornice said "Ana Ferrara" and Account showed the name and Quill chosen. |
| 7 | Change password | PASS | s4-34-pw-wrong, s4-35-pw-changed, s4-36-B-after-pw | Wrong current password: "Your current password is not right." With the right one: "Password changed. Your other sessions are signed out." Session B showed the sign-in page within 2.5 s, with no reload. |
| 8 | Signed-in sessions | PASS | s6-13-sessions, s6-14-sessions-after, s6-15-B-after | Two "Chrome on Linux" rows, one marked "This browser". Sign out on the other gave the toast "Chrome on Linux is signed out.", the row left, and B showed sign-in. |
| 9 | 24-hour clock | PASS | s4-21-12h | The cornice clock read "6:09 AM". |
| 10 | First day of the week | PASS | s4-22-sunday | "Calendars start: Sun Mon Tue Wed Thu Fri Sat". |
| 11 | Do not disturb | PASS | s6-05-toast-dnd-off, s6-06-dnd-on, s6-07-dnd-on-later, s6-08-tray | DND off: the toast "A test notification". DND on: no toast (0 after 1.5 s), and the tray had "Do not disturb is on, so this arrived quietly in the tray." |
| 12 | Storage | PASS | s4-29-storage, s4-30-cabinet | "15 KB used of 1 GB", Free 1024 MB, Trash 0 B (server: used 15450). Open Cabinet opened "Cabinet — Home". |
| 13 | About | PASS | s4-31-about, s4-32-about-later | Version 0.1.0, "Server running for 1 min 21 s" and then 1 min 24 s, and a credits table. |
| 14 | Sections by keyboard | PASS | s7-01-tab-in-nav, s7-02-down-down | After a click in the window, the 4th Tab reached "Appearance" in the section list. Down opened Account, then Date and time, and Up went back. |

## Look (w1-os-designer-1)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Lamplight theme | PASS | s8-02-lamplight, s8-03-lamplight-reload | Day, then Lamplight: night palette, and still lamplight after a reload (setting `theme: lamplight`). |
| 2 | Pigment accents | PASS | s6-03-verdigris | The selected section, the chosen wall ring and the swatch ring turned verdigris green. |
| 3 | Intarsia walls | PASS | s4-12-cubi-desk, s4-13-B-cubi | Tumbling-block cubes behind the windows, in both sessions. |
| 4 | Style guide (/theme/guide.html) | PASS | g2-13-guide-lamplight-murex | Lamplight then Murex in the top bar gave `lamplight murex`: dark page, Murex chip lit, links in murex. The word "fail" appears 0 times on the page. |

## UI kit gallery (w1-os-frontend-2, w3-os-frontend-2)

Signed in as demo, then /ui/gallery.html in the same browser (scripts `g1.sh` to `g3.sh`, log `g2.log`).

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Component gallery | REWORD | g2-01-lamplight-vermilion | Lamplight and the Vermilion swatch gave `lamplight vermilion`. Buttons, fields, checkboxes, switches and the slider turned vermilion on a dark page. I did not look at every menu and list, so the corrected line names only what I saw. |
| 2 | Context menus with submenus | PASS | g2-02-submenu, g2-03-menu-result | Right-click, Down ×4, Right, Down, Enter: "Move the wall to Notes" under the box. |
| 3 | Prompt with inline validation | PASS | g2-04-prompt-error | "ab" + Enter showed "Use at least 3 letters." Then "c" + Enter closed the dialog (`prompt -> "abc"`). |
| 4 | Stacked toasts | PASS | g2-05-three-toasts, g2-06-one-left | Three notes at the bottom right. All 3 were still there after 6 s with the pointer on them; 6.5 s after leaving, only "Third of three." was left. |
| 5 | File dialogs | FAIL | g3-02-in-letters, g3-03-after-first | Save as…, New folder, "Letters" + Enter made and entered the folder, but **focus lands on the New folder button**. Typing "first" goes nowhere, and Enter opens another New folder prompt, so no path is shown. Clicking the name field first would probably work; not tested. |
| 6 | Replace check | UNTESTED | g2-09-replace | Depends on first.md from line 5, which I could not make as written. |
| 7 | Open several files | UNTESTED | | agent-browser 0.27 has no Shift+click (no keydown/modifier command). |
| 8 | Popover | PASS | g3-01-popover | The panel was at 1057,772 to 1417,840, above the button (top 846) and inside 1440x900. Escape closed it. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | Lock, reload: still locked, desktop not in the page | PASS | s1-29-locked, s1-30-locked-reload | DOM while locked: 0 windows, no shelf, 0 room tabs, no Welcome text. Page text was only clock, date, "Demo", "Your studiolo is locked.", Unlock, "Sign out instead". `/api/auth/me` said `locked: true`, and `/api/data/shell/state` returned 423. |
| J2 | Wrong password stays locked | PASS | s1-31-wrong, s1-32-unlocked | "That password is not right. Try again.", still 0 windows; demo then gave back the same desktop. |
| J3 | Sign out shows the sign-in page at once | PASS | s1-33-signedout, s1-34-signedout-reload | Sign-in form 0.3 s after the click, and still there after a reload. |
| J4 | A second account in the same browser sees nothing of the first | PASS | s5-22-otto-bar-empty, s5-23-otto-zebra, s5-24-otto-tray | demo had made the note "Zebra secret plan", the room "Hideout", a Drafts folder on the desk and recent picks. otto, in the same browser, saw no Recent group (Apps first) and nothing for "zebra" but the Create rows. He had the default rooms, only Ideas.txt on the wall, an empty tray and accent Lapis. API: recents `{"items":[]}`, fs search zebra `entries: []`. |
| J5 | Same account, second session: same rooms and windows | PASS | s1-25-second-session, s2-07-second-session | Same tabs, same windows in the same rooms, same rects. |
| J6 | Open a file from the command bar with Enter: the right app | **FAIL** | s3-04-budget-open, s3-06-torta-open, s5-j6-open-welcome_to_studiolo, s5-j6-open-Intarsia, s5-19-desk-enter | Working: .abacus -> Abacus, notes -> Commonplace, /Documents/Welcome to Studiolo.md -> Commonplace. **/Pictures/Intarsia.svg -> "No app opens this file / Nothing in this studiolo opens .svg files yet."**, and /Desk/Ideas.txt says the same for .txt. Typing "Documents" highlights the Folio app (subtitle "Documents"), so the folder needs a Down first. |
| J7 | Accent and wall from Settings show on the desktop at once and in another session | PASS | s4-05-spina, s4-06-B-spina, s4-12-cubi-desk, s4-13-B-cubi, s6-01-vermilion, s6-02-B-vermilion | Wall and accent changed on both desktops without a reload. |

## Bugs found (worst first)
1. **No app opens pictures (.svg) or text files (.txt).** The only icon on every fresh wall is /Desk/Ideas.txt, and double-clicking it or pressing Enter shows "No app opens this file / Nothing in this studiolo opens .txt files yet." /Pictures/Intarsia.svg from Ctrl+K says the same for .svg (s5-j6-open-Intarsia, s5-19-desk-enter). A judge is likely to try the desk icon first. (Seats: Commonplace or Folio could take `.txt`; Easel or a viewer could take `.svg`.)
2. **A task added from the Ctrl+K bar does not appear in an open Docket window.** Seen in s3-16 and s5-docket-open-add; it appears once Docket is opened fresh. It looks like Docket drops the change as its own echo, because the shell and Docket share one clientId. (Seats: Docket / shell.)
3. **Ctrl+K "theme day" silently adds a task "theme day"** instead of switching the theme; only "theme: day" or "day" find the command (s5-theme-day-bar). The command search should ignore the colon.
4. Reduce motion has no visible effect on windows: they never animate. Only the overlays' 0.22 s fade goes.
5. **UI kit save dialog: after New folder, focus goes to the New folder button, not the name field**, so typing a name and pressing Enter opens another New folder prompt (g3-02, g3-03). Every app that uses `saveFileDialog` inherits this.
6. Ctrl+K "Documents": Enter opens the Folio app (subtitle "Documents") before the Documents folder.
7. Out-of-date wording in the first card's lines: the shelf is at the bottom, the App Cabinet button is at its right end, and Welcome is not on the shelf unless open.

## Final lines for FEATURES.md (all reproduced as written)

```
## Desktop
- Windows: click the Studiolo mark at the top left and choose About Studiolo to open Welcome, then drag the window by its title bar and resize it from any edge or corner.
- Maximize and restore: Double-click a window's title bar to fill the desk, and double-click it again to get the old size back.
- Minimize: Click the first button at the right of a window's title bar; the window goes away, and clicking its icon on the shelf brings it back.
- Snap: Drag a window by its title bar to the left or right edge of the screen to fill that half, or to the top edge to maximize it; an outline shows where it will land.
- Rooms: Click Workshop or Library in the top bar (or press Ctrl+Alt+2 or Ctrl+Alt+3) and only that room's windows are shown; Ctrl+Alt+1 goes back to Study.
- Your own rooms: Click + next to the room tabs, type a name and press Enter; double-click a tab to rename it, or right-click it and choose Remove room, which moves its windows to the first room.
- Move to room: Right-click a window's title bar and choose another room under Move to room; the window leaves this room and is waiting in the other one.
- Saved layout: Make a room, move a window there, then reload the page or sign in from another browser, and the same rooms and windows are back where you left them.
- Studiolo menu: Click the Studiolo mark at the top left to get About Studiolo (opens Welcome), Keyboard shortcuts, Lock screen and Sign out.
- Clock: The time at the top right is your local time; click it to see the full date with seconds and your time zone.
- Lock screen: Press Ctrl+Alt+L; the desktop is replaced by a lock card with a large clock, it is still locked after a reload, a wrong password shows a message, and the password demo brings back the same desktop.
- Sign out: Choose Sign out in the Studiolo menu and the sign-in page appears at once.
- App Cabinet: click the App Cabinet button at the right end of the shelf to see every app on shelves by kind (Work, Create, Connect, System); type to filter, choose with the arrow keys, press Enter to open, Escape to close.
- Command bar: Press Ctrl+K, type part of an app's name or a command such as "lock" or "library", move with the arrow keys and press Enter.
- Theme from the command bar: press Ctrl+K and type "theme:" to list Theme: Day, Theme: Lamplight and Theme: Auto; type "theme: day" and press Enter, and the whole desktop switches to the light Day palette at once.
- Notification tray: Click the bell at the top right to open the notification tray, with Mark all read and Clear.
- Keyboard shortcuts: Press Ctrl+/ to see every desktop shortcut; Escape closes the card.
- Window buttons: every window's title bar shows clear minimize, maximize and close glyphs at the right; hover the close button and it turns red.
- Find files: press Ctrl+K and type "budget"; "Household budget.abacus" is listed under Files; press Enter and it opens in Abacus.
- Find notes: press Ctrl+K and type "torta"; "Torta della nonna" is listed under Notes; press Enter and it opens in Commonplace.
- Find tasks: press Ctrl+K and type "dentist"; "Book the dentist" is listed under Tasks; press Enter and Docket opens on that task.
- Recent picks: open something from Ctrl+K, reload the page and press Ctrl+K; it is listed first under Recent.
- Add a task from the bar: with no Docket window open, press Ctrl+K and type "Call Anna tomorrow 10am"; the first row reads "Add task: Call Anna" with "due tomorrow at 10:00"; press Enter, open Docket and choose Upcoming, and "Call Anna" is there for tomorrow at 10:00.
- Add a task to a list from the bar: with no Docket window open, press Ctrl+K, type "Buy stamps friday @Errands" and press Enter; open Docket and the Errands list shows "Buy stamps", due Friday.
- One window per file: press Ctrl+K, type "torta" and open "Torta della nonna"; do it again; the open window comes forward and no second window opens.
- New note from the bar: press Ctrl+K, type "Vasari on intarsia" and click "New note: Vasari on intarsia"; Commonplace opens the new note /Notes/Vasari on intarsia.md.
- Unpin from the shelf: with no Abacus window open, right-click Abacus on the shelf and choose "Unpin from shelf"; it leaves the shelf and is still gone after a reload.
- Pin to the shelf: open an app that is not pinned (it shows after the divider on the shelf), right-click it and choose "Pin to shelf"; it stays on the shelf after you close it.
- Move a pinned app: right-click a pinned app on the shelf and choose "Move left"; it swaps places with the app on its left, and the order stays after a reload.
- Title bar menu: right-click a window's title bar; a menu with Minimize, Maximize, Move to room and Close appears next to the pointer.
- Reorder the shelf: drag Docket on the shelf to the left of Cabinet and let go; the new order is still there after a reload.
- Running mark in any room: open Docket, switch to the Workshop room; Docket's shelf icon still has a small lozenge under it; click it and you are back in Study with Docket in front.
- Desk on the wall: in Cabinet open Desk and make a folder "Drafts"; it appears as an icon at the top left of the wall in every room; double-click it and Cabinet opens on it.
- Desk from the keyboard: with the "Drafts" folder from the line above on the wall, click Drafts, press the Down arrow to move to Ideas.txt, press the Up arrow to go back to Drafts and press Enter; Cabinet opens on Drafts.
- Welcome on first sign-in: create a new account; Welcome opens by itself with a guide and a button for each app; close it, sign out and in again, and it does not open by itself.
- Keyboard snapping: click a window and press Ctrl+Alt+Left; it fills the left half; Ctrl+Alt+Up maximizes it; Ctrl+Alt+Down restores it.
- Window switcher: with three windows open in a room, press Alt+`; the window at the back comes to the front; press Alt+Shift+` and the previous order is back.

## Settings
- Theme: open Settings (Ctrl+K, type Settings, Enter), click Lamplight, then Day: every window and the cornice change at once.
- Accent: in Settings > Appearance click Vermilion: buttons and selections turn vermilion in this tab and in a second browser signed in as the same person.
- Wall: in Settings > Appearance click the Spina tile: it is marked chosen and is still chosen after a reload.
- Text size: in Settings > Appearance click Large: text in the cornice and in windows grows; click Normal to go back.
- Reduce motion: in Settings > Appearance switch Reduce motion on, then open the App Cabinet: it appears at once, without its short fade-in.
- Display name and emblem: in Settings > Account change Display name and press Enter, then click the quill emblem: both are still there after a reload.
- Change password: in Settings > Account type a wrong current password and press Change password to see "Your current password is not right."; with the right one and a new one typed twice, a second signed-in browser is sent to the sign-in page.
- Signed-in sessions: sign in from a second browser, open Settings > Account and press Sign out next to the other Chrome: it leaves the list and that browser is signed out.
- 24-hour clock: in Settings > Date and time switch 24-hour clock off: the cornice clock shows "3:49 AM" style times.
- First day of the week: in Settings > Date and time click Sunday: the preview reads "Sun Mon Tue …".
- Do not disturb: in Settings > Notifications switch Do not disturb on and press Send a test notification: no message pops up, but it is in the notifications tray.
- Storage: open Settings > Storage to see space used of the quota, free space and the Trash size; Open Cabinet opens Cabinet.
- About: open Settings > About to see the version, a ticking uptime and the credits.
- Sections by keyboard: in Settings press Tab into the section list and use the arrow keys to move between sections.
```

Also approved, but they repeat the Theme, Accent and Wall lines above; add them only if wanted:
```
- Lamplight theme: in Settings → Appearance choose Lamplight; the whole desktop turns to the night palette and stays that way after a reload.
- Pigment accents: in Settings → Appearance choose Verdigris; buttons, links and selections turn verdigris green.
- Intarsia walls: in Settings → Appearance choose the Cubi wall; the wall behind your windows becomes tumbling-block marquetry.
```

Also approved: the style guide and gallery pages, if the architect wants them in FEATURES.md (for example under `## Look` and `## UI kit`):
```
- Style guide: open /theme/guide.html, click Lamplight and then Murex in the top bar; the page switches to the night palette with murex accents and the contrast table shows no "fails".
- Component gallery: open `/ui/gallery.html`, choose Lamplight and the Vermilion swatch at the top; the page turns dark and its buttons, fields, checkboxes and switches turn vermilion.
- Context menus with submenus: in the gallery, right-click the dashed box, press Down four times, then Right, Down and Enter; the line under the box says "Move the wall to Notes".
- Prompt with inline validation: in the gallery click Prompt, type "ab" and press Enter; "Use at least 3 letters." appears under the field, and the dialog closes after you type one more letter and press Enter.
- Stacked toasts: in the gallery click "Stack three"; three notes stack at the bottom right; while the pointer rests on the stack none of them closes, and 5 seconds after it leaves only the third (which stays until dismissed) is left.
- Popover: press Popover at the edge (bottom-right): the panel opens above the button inside the screen; Escape closes it.
```

Left out: the first card's "Shelf pins" (superseded by Unpin / Pin to the shelf), "File dialogs" (FAIL), and "Replace check" and "Open several files" (untested).
