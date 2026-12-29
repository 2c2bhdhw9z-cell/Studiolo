# How the Studiolo team works

Read this and `PLAN.md` before you start your card. The brief is `team/BRIEF.md`; its fixed points are binding.

## Time
- Hard stop: **2026-12-29 09:51:59 UTC**. What is in `main` at that moment is the OS.
- Your card has a deadline. Run `date -u` when you start and often while you work. **Never guess the time.**
- 5 minutes before your deadline: stop starting new things, commit, fill in your report, reply.

## Seats, ports, worktrees

| Seat | Port | Seat | Port |
|---|---|---|---|
| os-architect | 18101 | os-frontend-5 | 18110 |
| os-backend-1 | 18102 | os-frontend-6 | 18111 |
| os-backend-2 | 18103 | os-designer-1 | 18112 |
| os-backend-3 | 18104 | os-designer-2 | 18113 |
| os-backend-4 | 18105 | os-tester-1 | 18114 |
| os-frontend-1 | 18106 | os-tester-2 | 18115 |
| os-frontend-2 | 18107 | os-tester-3 | 18116 |
| os-frontend-3 | 18108 | os-quality-1 | 18117 |
| os-frontend-4 | 18109 | os-quality-2 | 18118 |

- Your worktree is `/projects/sandbox/wt/<seat>`, already on your card's branch, starting from the latest `main`. Work only there.
- Commit small and often: `git -c user.name=<seat> -c user.email=<seat>@studiolo.local commit -m "..."`.
- Never rewrite history (no rebase, no reset of other branches, no force). Never delete another role's files. Never touch `main`; the architect merges your branch.
- Stay inside your layer (see PLAN.md section 4). If you need something from another layer, write it under **Requests** in your report.
- Do not edit `FEATURES.md`, `CREDITS.md` or `REPORT.md`. Put proposed feature lines and credits in your report; the architect adds them.

## The sandbox (important)
- Every bash call runs in its own sandbox. **Background processes die when the call ends**, and `/tmp` is wiped between calls. Use `/projects/sandbox/ops/` for scratch files.
- `HOME` is read-only. Before using the browser: `export HOME=/projects/sandbox/.home`.
- **Never use `pkill -f` or `killall`**: the pattern matches your own shell and kills it. Stop servers with `kill $PID`.
- Do the whole browser check in ONE bash call: start the server, run the browser commands, take screenshots, stop the server.

```sh
cd /projects/sandbox/wt/<seat>
export HOME=/projects/sandbox/.home
DATA_DIR=/projects/sandbox/ops/data-<seat> PORT=<port> node server/index.js > /projects/sandbox/ops/<seat>.log 2>&1 & PID=$!
sleep 1
AB="agent-browser --session <seat>"
$AB open http://127.0.0.1:<port>/
$AB fill "input[name=username]" demo; $AB fill "input[name=password]" demo; $AB click "button[type=submit]"
sleep 1
$AB snapshot -i            # find elements and their @refs
$AB click @e12             # real clicks
$AB screenshot /projects/sandbox/ops/shots/<seat>/step1.png
$AB errors                 # page errors must be empty
$AB close; kill $PID
```

Then open each screenshot with `read_file` and look at it. You are not done until you have seen your work on screen. `agent-browser --help` lists every command (`keyboard type`, `press`, `dblclick`, `drag`, `hover`, `wait`, `eval`, `set viewport`...). Delete `DATA_DIR` to start from an empty server; the demo account (demo / demo) is created on every fresh start.

## Quality bar (everyone)
- No placeholders, no "coming soon", no buttons that do nothing. If something is not built, it is not shown.
- Honest empty states and error messages in plain words.
- Data a person makes is saved on the server and is still there after a reload and in another browser. Never put user content in localStorage.
- No user can see anything of another user unless it was sent to them.
- Keyboard: Enter submits, Escape cancels without losing typed text, Tab order makes sense, focus is visible.
- Typing is never interrupted: live updates must not steal focus or move the cursor.
- Times and dates use the person's local time zone and sensible defaults.
- No errors in the browser console. Colours, fonts and spacing come from the design tokens.

## Feature lines
Format (from the brief): `- <feature>: <how a person tries it, in one sentence>`. One line per real feature, written so a stranger can try it exactly as written. Propose them in your report; an independent tester must reproduce each line before it goes into FEATURES.md.

## Design tokens (from `web/theme/tokens.css`)
Fonts `--st-font-ui`, `--st-font-display`, `--st-font-mono`. Surfaces `--st-wall`, `--st-surface`, `--st-surface-2` (sunken), `--st-surface-3` (raised/hover). Text `--st-ink`, `--st-ink-2`, `--st-ink-3`. Lines `--st-line`, `--st-line-strong`. Accent `--st-accent`, `--st-accent-ink`, `--st-accent-soft`. States `--st-danger`, `--st-warn`, `--st-ok`, `--st-info`, `--st-focus`, `--st-selection`. Chrome `--st-cornice`, `--st-cornice-ink`, `--st-titlebar`, `--st-titlebar-ink`. Shape `--st-radius-s|m|l`, `--st-shadow-1|2|3`. Space `--st-space-1..6` (4, 8, 12, 16, 24, 32 px). Type `--st-text-xs|s|m|l|xl`.

## Your report
At the end of your card, fill in the **Report** section of your card file (in your worktree) and commit it:
- What you built and what you verified in the browser (with screenshot paths).
- Proposed feature lines, exactly in the FEATURES.md format, grouped by `## App` heading.
- Outside code or assets used, with license (for CREDITS.md).
- Known problems and requests for other layers.

Then reply to the architect in at most 120 words: branch name, done or not, the one most important thing to know.

## Building an app (app-screen seats)
- Your folder is `web/apps/<id>/`: `manifest.json`, `app.js`, `app.css`, more modules as you like. Read `web/os/README.md` (the app contract), `web/ui/README.md` (the kit: use it for every button, menu, dialog and toast), `web/theme/LOOK.md` and `server/routes/fs.js` (the files API, header comment) or `server/routes/data.js` (the data API).
- The icon path in your manifest is `/theme/icons/apps/<id>.svg`; the icon seat draws it. Until it exists the shell shows a fallback.
- Document apps open the file in `args.path` (the shell passes it when a file is opened from Cabinet or the command bar) and set the window title to the file name. **Autosave**: save every change to the server within about a second (debounced), show a quiet "Saved" / "Saving…" state, and never lose text: every save writes the whole current document, later edits are never dropped, and saving while another save is in flight queues one more save. Use `ifMtime` to detect a change made somewhere else and say so instead of overwriting.
- "New" asks for a name with the kit's `prompt()` and saves into the app's default folder; never overwrite an existing file without asking.
- Live updates (`fs.changed`, `data.changed`) refresh lists, but never re-render an input the person is typing in and never move their cursor. Skip your own echoes (`origin === clientId` from `/os/api.js`).
- Sample content for new accounts goes in your own folder: `web/apps/<id>/seed/files/<Folder>/<file>` is copied into every new account's files; `web/apps/<id>/seed/data/<collection>.json` (an array of items) goes into `/api/data/<id>/<collection>`. Strings like `"@today+1d 09:30"` or `"@now+2h"` become real times. Make samples good enough that a person exploring the demo account sees the app at its best.
- Deep beats wide: an app is done when a person can do real work in it, every control works, and it survives a reload.
- Write 8 to 15 proposed feature lines for your app, each a real feature with exact steps.
