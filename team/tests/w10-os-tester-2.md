# w10 os-tester-2: regression check of FEATURES.md lines 1 to 181

`main` at 99d0158, `PORT=18115 ./start.sh` with a fresh `DATA_DIR`, Chrome 1440×900 through agent-browser, signed in as demo / demo. Real clicks and keys. Numbers are the order of `- ` lines in FEATURES.md (1 = line 6, 181 = line 206). Screenshots: `/projects/sandbox/ops/shots/os-tester-2-w10/`.

## Lines that FAIL or need REWORD (exact current text)

```
(filled in below as found)
```

## Results

### System (1 to 15)
- 1 One-command start: PASS (`PORT=18115 ./start.sh`, sign-in page "Sign in to your study.").
- 2 Demo sign-in: PASS.
- 3 Health check: PASS (`ok:true`, version 0.1.0, uptimeSeconds, users 3).
- 4 Every account has its own files: PASS (exactly Desk, Documents, Downloads, Library, Music, Notes, Pictures).
- 5 Files open in the browser: PASS (text/markdown, welcome guide).
- 6 Pictures open as pictures: PASS (image/svg+xml, Intarsia).
- 7 Download any file: PASS (`Content-Disposition: attachment; filename="Welcome to Studiolo.md"`).
- 8 File search API: PASS (Welcome to Studiolo.md listed with snippet "…Your files are private. Nobody else…"; Library books are listed too).
- 9 Storage use: PASS (used, quota 1073741824).
- 10 Files are private: PASS (`{"error":"Please sign in."}` without a cookie).
- 11 System statistics: PASS.
- 12 Statistics history: PASS (intervalSeconds 10, samples with rss, load, online).
- 13 Who is online: PASS (`Demo`).
- 14 Notifications are kept: PASS (`{"items":[],"unread":0}` on a fresh account; the shape is right).
- 15 General room: PASS (last message "Everyone, please welcome Demo, who has just moved into the Studiolo!").

### Desktop (103 to 141)
- Studiolo menu: PASS (About Studiolo, Keyboard shortcuts, Lock screen, Sign out).
- Clock: PASS ("Tuesday, December 29, 2026 08:52:51 UTC", ticking).
- App Cabinet: REWORD. The shelves are now Work, Create, Connect, **Play** (Scacchi) and System; filter "reck" + Enter opened Reckoner; Escape closes.
- Command bar: PASS (the dialog is now called "Commonplace bar", Ctrl+K still opens it).
- Theme from the command bar: PASS (Theme: Day, Theme: Lamplight, Theme: Auto; "theme: day" + Enter sets the Day palette).
- Notification tray: PASS (Mark all read and Clear).
- Keyboard shortcuts: PASS (Ctrl+/ card, Escape closes).
- Find files: PASS ("Household budget.abacus" under Files, Enter opens it in Abacus).
- Find notes: PASS.
- Find tasks: PASS (Docket opens with "Book the dentist" open in the right panel; `d-dentist.png`).
- Recent picks: PASS (a new sign-in, Ctrl+K: "Vasari on intarsia" first under Recent).
- Add a task from the bar: PASS (first row "Add task: Call Anna" "due tomorrow at 10:00"; saved due 2026-12-30 10:00).
- Add a task to a list from the bar: PASS (saved "Buy stamps", due 2027-01-01 = Friday, list errands).
- One window per file: PASS (second open of Torta della nonna brings the same window forward; no second window).
- New note from the bar: PASS (/Notes/Vasari on intarsia.md, window "Commonplace — Vasari on intarsia").
