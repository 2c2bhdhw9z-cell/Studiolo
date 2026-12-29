# Card w5-os-frontend-6: Console, a terminal over your own files

- Seat **os-frontend-6** (app screens). Port **18111**. Worktree `/projects/sandbox/wt/os-frontend-6`, branch `os-frontend-6/w5` (fresh from `main`).
- **Deadline 06:02 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 05:57 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the files API header in `server/routes/fs.js`, and the stats and presence endpoints in `team/cards/w1-os-backend-2.md` (Report).

## Goal
Console (subtitle "Terminal", id `console`, category `system`, order 70) is a real command line over the person's own Studiolo files. It never runs anything on the server machine: every command is your own code over the Studiolo APIs.

## Build in `web/apps/console/`
Put the interpreter in `web/apps/console/shell.js` (pure functions over an injected API, so it can be unit-tested in `tests/unit/console-shell.test.mjs` with `node --test`).

P1:
- **Commands:** help (and `help <command>`), ls (-l, -a, paths, globs), cd (with `..`, `~`, `-`), pwd, cat, head and tail (-n), wc (-l -w -c), grep (-i, -n, -v, several files), find (path and -name pattern), tree, mkdir (-p), touch, cp (-r), mv, rm (moves to Trash; -r for folders; says so), echo, date, cal (this month, `cal 3 2027`), whoami, who (people online), uptime and df (from the stats and usage APIs), sort (-r, -n), uniq (-c), history, clear, open (opens a file in its app, or a folder in Cabinet), notify (sends yourself a notification), calc (arithmetic with parentheses, `%`, `^`, `sqrt()`), theme (day, lamplight, auto), apps (lists apps), and `<app id>` alone opens that app.
- **Shell syntax:** quotes and escapes, pipes `|`, redirection `>` and `>>` into files, `;` and `&&`, globs `*` and `?` in paths, `~` for home.
- **Comfort:** Tab completes commands and paths (twice lists the choices); Up and Down walk the history, kept per user on the server (`/api/data/console/history`); Ctrl+C abandons the line; Ctrl+L clears; the prompt shows `user@studiolo:path$`; clickable paths in `ls` output open the file; errors are plain sentences in a distinct colour; long output scrolls, and the window keeps its scrollback.
- `args: { cwd }` opens Console in a folder (Cabinet can offer "Open in Console" later).
- Selecting text and copying works; the font is the mono face from the tokens.

## Test
Unit tests for parsing, pipes, redirection and globs. Real browser on your port at 1440×900 with real key presses: `ls -l`, `cd Documents`, `cat "Welcome to Studiolo.md" | grep -i studiolo | wc -l`, `echo hello > note.txt`, `cat note.txt`, `ls *.txt`, Tab completion, history across a reload, `rm note.txt` then find it in Cabinet's Trash, `open` a file. A second account's Console sees only its own files. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 12 to 15 proposed feature lines under `## Console`, gaps, requests.

## Report
(filled in by os-frontend-6, 2026-12-29 05:44 UTC)

**Status: done (P1).** Console is in `web/apps/console/`: `manifest.json` (id `console`, "Console", subtitle "Terminal", category `system`, order 70), `shell.js` (the interpreter, about 1150 lines, pure functions over an injected `sys` object), `app.js` (the screen and the bridge to the Studiolo APIs), `app.css` (tokens only, mono face). Tests: `tests/unit/console-shell.test.mjs`. Nothing runs on the server machine; every command is our own code over `/api/fs/*`, `/api/stats`, `/api/presence`, `/api/apps`, `/api/data/console/history`, `os.notify`, `os.settings`, `os.openFile` and `os.openApp`.

### What it does
- **Commands:** help (and `help <command>`), ls (-l, -a, -R, -1, paths, globs), cd (`..`, `~`, `-`, no argument = home), pwd, cat, head and tail (-n N and -N), wc (-l -w -c), grep (-i -n -v -c -l -r -F, several files, matches highlighted), find (paths, -name, -iname, -type f|d), tree (-a, -d), mkdir (-p), touch, cp (-r), mv, rm (to the Trash, -r for folders, -f; says "Moved “x” to the Trash."; refuses the home folder), echo (-n), date, cal (this month with today marked, `cal 3 2027`, `cal march 2027`), whoami, who, uptime, df, sort (-r -n -u -f), uniq (-c -d -i), history (N, -c), clear, open (file in its app, folder in Cabinet), notify, calc (+ - * / % ^ and **, parentheses, unary minus, sqrt abs round floor ceil sin cos tan ln log exp, pi, e), theme (day, lamplight, auto), apps (ids are clickable), stat (name, path, kind and type, size, times, star, tags), exit. An app id alone opens that app; `<app id> <file>` opens the file in that app.
- **Shell syntax:** single and double quotes, backslash escapes, `|`, `>`, `>>`, `<`, `;`, `&&`, `||`, `*` and `?` in paths (quoted ones stay literal; no match keeps the word, and commands then say "nothing matches “*.zip”"), `~`, `$HOME $USER $PWD $?` (expanded when the command runs), `#` comments. Syntax errors are plain sentences ("This line opens a quote (") that is never closed.", "There is no command after “|”.").
- **Comfort:** Tab completes commands, app ids, the command after `help`, the choices after `theme`, and paths (spaces escaped, or kept inside an open quote; folders get `/`); a second Tab lists the choices. Up/Down walk the history (draft kept), saved per user in `/api/data/console/history/lines` (last 500, shared by all Console windows, updated from other tabs through `data.changed`). Ctrl+C abandons the line or stops waiting for a running command, but copies when text is selected. Ctrl+L clears, Ctrl+U clears to the start. Ctrl+R searches the history as you type (Enter runs the match, Ctrl+R again finds an older one, Escape or an arrow puts it in the line to edit, Ctrl+G or Ctrl+C cancels and gives back what you had typed); it also stops the browser's reload shortcut from throwing the window away. The prompt is `user@studiolo:~/path$`; the window title is "Console — ~/path" and the folder is kept in the window args, so a reload reopens Console in the same folder. File names in ls, find, tree and grep output are links: a file opens in its app, a folder runs `cd <folder> && ls`. Errors are in `--st-danger`. Output scrolls; the scrollback (up to 4000 blocks) is kept while the window is open, minimised or in another room. Text selection and copy work; the face is `--st-font-mono`.
- `os.openApp('console', { cwd: '/Documents' })` opens Console in that folder (a missing folder is reported and Console starts at home).

### Verified
- `node --test tests/unit/console-shell.test.mjs`: **23/23 pass** (tokenizer, parser errors, globs, ls/cd/cat/head/tail/wc/grep/find/tree/mkdir/touch/cp/mv/rm/sort/uniq/history/calc/cal/who/uptime/df/theme/notify/open/apps, redirection, `; && ||`, `$?`, Tab completion, two accounts).
- Real browser, port 18111, 1440×900, real key presses (agent-browser `keyboard type` / `press`), fresh data dir:
  - `ls -l`, `cd Documents`, `cat "Welcome to Studiolo.md" | grep -i studiolo | wc -l` → 4, `echo hello > note.txt`, `cat note.txt` → hello, `ls *.txt` → note.txt and Reading list.txt: `/projects/sandbox/ops/shots/os-frontend-6/c2-commands.png` (lamplight).
  - Tab: `cat Wel` + Tab → `cat Welcome\ to\ Studiolo.md `; `c` + Tab Tab lists cabinet cal calc cat cd clear commonplace console cp; `calc (2 + 3) * 4 ^ 2` → 80; `cal 3 2027`; `tree ~`: `c3-tab-calc.png`.
  - History across a reload: after signing in again, Up gave `tree ~`, Up again `cal 3 2027`; the restored window was "Console — ~/Documents".
  - `rm note.txt` → "Moved “note.txt” to the Trash.", then `cabinet`, Trash: note.txt with original location /Documents: `c8-cabinet-trash.png`. Day theme, red error line: `c4-day-rm.png`.
  - `open "Welcome to Studiolo.md"` opened Commonplace on it (`c6-cabinet-trash.png` shows that window); clicking "Household budget.abacus" in `ls` output opened Abacus (`c7-click-link.png`); clicking `Desk/` ran `cd /Desk && ls`; `open ~/Pictures` opened "Cabinet — Pictures" (`c12-open-folder.png`).
  - `uptime`, `df`, `who`, `notify "Tea is ready" "The pot is on the stove"` (found in `/api/notifications` and the bell shows 1): `c11-system.png`. Selecting output and pressing Ctrl+C copied and did not abandon the line. Ctrl+L left 0 blocks. `help`: `c10-help.png` (long output scrolls).
  - Second account `ana` (registered in a second browser session): `whoami` → ana, `ls Documents` shows only her seeded files, `cat Documents/secret.txt` (demo's file) → "there is no file or folder called…", `find / -name "secret*"` → nothing, `history` shows only her five commands, `who` → Ana Ferrara (you): `c9-second-account.png`.
  - The feature lines below were run as written on a fresh account (`mkdir -p Projects/2027`, `cp -r Notes Projects/2027`, `mv …`, `tree Projects`, `ls "*.txt"`, `rm Notes`, `calc 1/0`, `find . -name "*.md"`, `grep -n -i`, `head`, `wc -w`, `cal` with today marked, `open Documents/"Welcome to Studiolo.md"`): `c13-lines.png`. Console also opens from the shelf icon.
  - `agent-browser errors` was empty in every run.
- Independent review (semantic_reviewer, 5 minutes) found four bugs, all fixed with tests: `tail -n +2` showed the last 2 lines; `mv a.txt NewFolder/` renamed the file when the folder did not exist; `rm -r .` trashed the folder you were in; `mkdir -p file/sub` reported success. A bug found by hand is fixed too: the shell focused the window frame after opening, so the command line had no focus until clicked.
- Second review (semantic_reviewer, 4 minutes, `app.js` only) found four more, all fixed and rechecked in the browser with real keys: Ctrl+U on an empty line (or Up then Home) left a stale cursor position, so typing `ls` gave `sl` (now `ls`, and Up, Home, `xy` gives `xyls`); a slow Tab completion could overwrite what was typed after Tab (now ignored if the line changed; `cd Doc` Tab gives `cd Documents/`, then `x` stays); history was loaded once per tab, so a second tab's lines could be overwritten (now every new window reloads it); a failed history load could replace the saved history with one line (now nothing is saved until a load succeeds). After a reload, Up gave `echo kept`, then `ls`, and Down twice gave back the empty draft.
- Last run after adding `stat` and argument completion: `theme la` + Tab → `theme lamplight `, `help gr` + Tab → `help grep `, `stat Documents/"Welcome to Studiolo.md"`, `ls -l Pictures`, `apps`, then `theme day`: `c14-lamplight-stat.png`, `c15-day.png`; errors empty.
- `ls -R Notes`, and a deep folder (`mkdir -p` and `cd` into "A rather long folder name/with another long name inside/and a third"): the long prompt takes its own line and the command line wraps under it: `c16-narrow-lsR.png`.
- Ctrl+R with real keys: after `echo apple`, `echo banana`, `ls`, Ctrl+R `ech` showed `echo banana`, Ctrl+R again `echo apple`, Enter printed apple; Ctrl+R `ban` Escape left `echo banana` in the line; Ctrl+R `zzz` said "nothing in the history matches" and Ctrl+G gave back the draft; the page did not reload: `c17-ctrl-r.png`.
- `node --test tests/unit/console-shell.test.mjs`: 23/23 pass; all unit tests in the repo (`node --test tests/unit/*.test.mjs`, 73) pass.

### Proposed feature lines
## Console
- Console opens ready to type: sign in as demo / demo, click Console (Terminal) in the Welcome window, and see `demo@studiolo:~$` with the cursor in the line; type `help` and press Enter to see every command.
- List and move around: in Console type `ls -l` and press Enter to see your folders with sizes and times, then `cd Documents` and `pwd` to see `/Documents`; the prompt and the title show `~/Documents`, and `cd ..`, `cd ~` and `cd -` go up, home and back.
- Pipes: in Console type `cd Documents`, then `cat "Welcome to Studiolo.md" | grep -i studiolo | wc -l` and see 4.
- Redirection: in Console type `echo hello > note.txt`, `echo again >> note.txt` and `cat note.txt` to see both lines; note.txt is also in Cabinet.
- Globs: in Console type `cd Documents` and `ls *.txt` to see only the .txt files; `ls "*.txt"` looks for a file really called *.txt and says nothing matches.
- Tab completion: in Console type `cd Documents`, then `cat Wel` and press Tab to get the full file name; type `c` and press Tab twice to list every command that starts with c.
- History kept on the server: type a few commands in Console, reload the page, click into Console and press Up to get your last command back; press Ctrl+R and type part of an older command to find it; `history` lists them numbered and another account never sees them.
- rm moves to the Trash: in Console type `echo x > old.txt` and `rm old.txt` to see "Moved “old.txt” to the Trash.", then open Cabinet's Trash to find old.txt; `rm Notes` refuses and says to use `rm -r`.
- Open things from Console: type `open Documents/"Welcome to Studiolo.md"` to open it in Commonplace, `open Pictures` to open Cabinet there, `folio` to open Folio, or click a file name in `ls` output to open it.
- Text tools: in Console type `cd Documents`, then `grep -n -i studiolo "Welcome to Studiolo.md"` (matches highlighted), `head -n 3 "Reading list.txt"`, `sort -r "Reading list.txt"` and `wc -w "Reading list.txt"`.
- find and tree: in Console type `find . -name "*.md"` to list every Markdown file in your home, and `tree ~` to draw all folders with a count of folders and files.
- mkdir, cp and mv: in Console type `mkdir -p Projects/2027`, `cp -r Notes Projects/2027`, `mv Projects/2027/Notes Projects/2027/Old` and `tree Projects` to see the result.
- calc and cal: in Console type `calc (2 + 3) * 4 ^ 2` to get 80 and `calc 1/0` to get a plain error in red; `cal` shows this month with today marked and `cal 3 2027` shows March 2027.
- System facts: in Console type `who` to see who is online, `uptime` for how long the server has run, `df` for how much of your 1 GB you use, and `whoami` for your user name.
- Theme, notifications and keys: in Console type `theme day` or `theme lamplight` to switch the theme and `notify "Tea is ready"` to get a notification in the bell; Ctrl+C abandons a typed line (but copies selected text) and Ctrl+L clears the screen.

### Decisions
- Home is `/` (the files API root), shown as `~`; `pwd` prints the real virtual path (`/Documents`).
- A glob that matches nothing stays as typed (like bash), so the command reports "nothing matches “*.zip”". `calc` skips glob expansion so `calc 2*3` works unquoted.
- `>` reads nothing first, so `cat a > a` keeps the file (bash would empty it). `>` and `>>` write with `overwrite=1`.
- Clicking a folder in output runs `cd <folder> && ls` visibly rather than opening Cabinet; `open <folder>` opens Cabinet.
- Lines that start with a space are not added to history (like `HISTCONTROL=ignorespace`); repeats in a row are stored once.

### Credits
None. Own code only.

### Known gaps
- `touch` on an existing file leaves it alone (the files API has no way to change only the time).
- No variables assignment (`X=1`), `$(…)`, `2>`, background jobs, `less`, or `chmod`-style commands (Studiolo has no permissions).
- Scrollback lives as long as the window; after a page reload only the history comes back (no user content in localStorage).
- Ctrl+C stops waiting for a command but cannot cancel a request already sent (a `cp -r` in progress still finishes on the server).
- `grep -r` silently skips files that are not text.

### Requests
- Cabinet (os-frontend-3 seat or whoever owns it): add "Open in Console" to a folder's menu, calling `os.openApp('console', { cwd: folder.path })`.
