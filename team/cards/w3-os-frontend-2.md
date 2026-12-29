# Card w3-os-frontend-2: file dialogs in the kit, and the Settings app

- Seat **os-frontend-2** (app framework, and app screens when free). Port **18107**. Worktree `/projects/sandbox/wt/os-frontend-2`, branch `os-frontend-2/w3` (fresh from `main`).
- **Deadline 04:30 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 04:25 stop, commit, report.
- Read `team/TEAM.md` (including "Building an app"), `web/theme/LOOK.md`, `web/os/README.md`, `server/routes/fs.js` (header), `server/routes/settings.js`, `server/routes/auth.js`.

## Build
P1, the kit (`web/ui/`):
- `openFileDialog({ title, startIn, accept: ['.md'], multiple })` -> paths or null, and `saveFileDialog({ title, startIn, suggestedName, accept })` -> path or null. A real dialog over the files API: places sidebar, breadcrumb, folder list with icons from `/theme/icons/files/`, New folder, a name field for saving, filtering by `accept`, Enter and double-click to choose, Escape to cancel, and "Replace existing file?" before choosing an existing name to save over. Add them to the gallery and the README.
- `Popover` (anchored panel that stays in the viewport).

P1, the Settings app (`web/apps/settings/`, subtitle "Preferences", category `system`, order 800, single instance), all saved on the server:
- **Appearance:** theme Day, Lamplight or Auto; the six accent pigments as swatches (readable text on every accent); wall picker with live previews of every wall in `/theme/walls/walls.json`; text size; reduce motion. Changes apply at once to every open window and every tab (`settings.changed`).
- **Account:** display name, an avatar chosen from a set of emblems (draw them or use the app/ui icons), change password (current + new, with clear errors), and the list of signed-in sessions with "Sign out" for any other session.
- **Date and time:** 24-hour clock on/off, first day of the week.
- **Notifications:** Do not disturb on/off (shows its effect: notifications still arrive in the tray, without toasts).
- **Storage:** used and free space from `/api/fs/usage`, and a button that opens Cabinet.
- **About:** Studiolo's version and uptime from `/api/health`, the credits (render `CREDITS.md` if the server can serve it, otherwise a short list), and a link that opens Vademecum when it exists (hide it if not).
- Left sidebar of sections, keyboard reachable; `args: { section }` opens a section directly (the shell and other apps will use this).

## Test
Real browser on your port at 1440×900: every item above with real clicks and keys, in both themes; change the accent in one tab and see a second session update; change the password and see the other session signed out. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you built, proposed feature lines under `## Settings` (and any kit lines a person can see), requests.

## Report
(filled in by os-frontend-2, 2026-12-29 ~04:05 UTC; work started 03:36 UTC)

### Built
**Kit (`web/ui/`)**
- `files.js` (383 lines): `openFileDialog({ title, startIn, accept, multiple })` returns **an array of paths** (also for one file) or `null`; `saveFileDialog({ title, startIn, suggestedName, accept })` returns one path or `null` and writes nothing (the caller writes with `overwrite=1`). `FileDialog` (l. 41-355): places sidebar (Home and the top-level folders, with `folder-documents/-pictures/-music/-notes/-library` icons), clickable breadcrumb, folders-first list with icons from `/theme/icons/files/` chosen by extension (`fileIconFor`, l. 21), size and date columns, New folder (kit `prompt`, then enters the new folder when saving or selects it when opening), name field with the base name selected, `accept` filter (other files hidden, "Showing .md files and folders"; `accept[0]` is added to a typed name without one), Enter and double-click to open folders and choose files, Backspace / Alt+Up for the parent folder, Shift/Ctrl+click, Shift+arrows, Space and Ctrl+A with `multiple`, Escape cancels, "Replace existing file?" (danger confirm, Escape keeps the save dialog) before an existing name, plain errors ("A name cannot contain “/”.", "There is a folder called … here.", "Sign in to Studiolo to browse your files.").
- `popover.js` (127 lines): `Popover` component (`open`, `anchor` ref or element, `onClose(reason)`, `placement` bottom|top-start|end|center, `label`), `openPopover(anchorEl, content, opts) -> { close }`, `placePopover()`. It flips and shifts to stay in the viewport, follows scroll and resize, and closes on Escape (focus goes back to the anchor) or an outside click.
- `ui.css` l. 459-500 (`.st-filedlg*`, `.st-popover`), exports in `index.js`, gallery sections `FileDialogsDemo` / `PopoverDemo` (`gallery.js` l. 49-85), README sections "File dialogs" and "Popover".

**Settings app (`web/apps/settings/`)**: `manifest.json` (Preferences, `system`, order 800, single), `app.js` (537 lines), `app.css`.
- Left sidebar of sections (Up/Down/Home/End move and open, roving tab stop); `args: { section }` (`appearance|account|datetime|notifications|storage|about`) opens a section, also when new args reach the open window (l. 485-537). Title "Settings — <Section>".
- Appearance (l. 56-127): theme Day / Lamplight / Auto, six accent swatches each drawn with "Aa" in `--st-accent-ink` on its own accent, wall picker with live tiles of every wall in `walls.json` (theme-correct SVG via `st-wall`), text size Small/Normal/Large/Larger/Largest (0.9-1.5) with a sample line, reduce motion.
- Account (l. 143-307): display name (Enter or Save name; server error under the field), 12 emblems from `/theme/icons/ui/` plus Initials, saved as `avatar: "emblem:<icon>"`; change password with plain errors (wrong current password, fewer than 6 characters, the two do not match) and a success line; "Where you are signed in" list (browser and system from the user agent, signed in / last active, "This browser", Sign out for the others, Refresh).
- Date and time: 24-hour clock with a live sample, first day of the week Monday/Sunday/Saturday with a preview of the week, the time zone.
- Notifications: Do not disturb with its effect in words, "Send a test notification" (its action opens Settings at Notifications).
- Storage: used of quota with a progress bar, free, Trash size, Open Cabinet; refreshes on `fs.changed`.
- About: version and a ticking uptime from `/api/health`; credits (renders `/CREDITS.md` with marked + DOMPurify if the server ever serves it as Markdown, otherwise a short table from CREDITS.md); "Open Vademecum, the guide" only when an app `vademecum` is installed (it is not yet, so it is hidden).

### Verified in a real browser (port 18107, 1440×900, agent-browser, `errors` empty every run)
Screenshots in `/projects/sandbox/ops/shots/os-frontend-2/`:
- Settings opened with Ctrl+K "Settings" Enter. Day theme click: `data-theme=day` in tab A **and in a second signed-in session B**; Vermilion accent: B's `data-accent` became `vermilion` at once (`set-appearance-day.png`). Wall Spina saved (`/api/settings` wall=spina). Text size Large: `--st-text-scale` 1.15, cornice text grows (`set-textsize.png`). Reduce motion: `data-reduce-motion=true`. Lamplight: `set-appearance.png`, `set-account-lamp.png`, `set-about-lamp.png`, `set-datetime-lamp.png`.
- Account: name "Ana Ferrara" + Quill emblem saved (`/api/auth/me`). Password: wrong current -> "Your current password is not right." under the field; mismatch -> "The two new passwords do not match."; "abc" -> "Passwords need at least 6 characters."; correct -> "Password changed…", sessions list 2 -> 1 and **session B was on the sign-in page at once**. Sign out of another session from the list: 2 -> 1, B signed out (`set-account-signedout.png`).
- Date and time: 24-hour off -> sample and cornice clock show "3:49 AM"; Sunday -> "Sun Mon Tue…" (`set-datetime.png`). Keyboard: ArrowDown twice from Appearance opens Date and time.
- Notifications: test notification shows a toast with DND off (`set-notif-toast.png`), none with DND on (`set-notif-dnd.png`) while it still lands in the tray; clicking it in the tray from the About section opened Settings at Notifications (args.section).
- Storage (`set-storage.png`), About (`set-about-lamp.png`).
- File dialogs from `/ui/gallery.html` while signed in: open .md (`fd-open.png`), save dialog with the base name selected, New folder "Letters" created and entered, "first" saved as `/Documents/Letters/first.md`; double-click into folders, Backspace to the parent, Shift+ArrowDown chose 2 files -> `["/Documents/Letters/first.md","/Documents/Letters/second.md"]` (`fd-open-multi.png`); saving over first.md asks "Replace existing file?" (`fd-replace.png`), Escape there keeps the save dialog, Replace returns the path; Escape cancels -> null; "a/b" -> error (`fd-save-lamp.png`). Popover opens under its button, flips above the button at the bottom-right corner (`popover-edge.png`), Escape closes it and focus returns to the button.
- Inside the shell (lamplight): `openFileDialog` / `saveFileDialog` called from the signed-in desktop sit above the windows (`fd-shell-lamp.png`, `fd-shell-save.png`); "Plan.md" is shown with "Plan" selected, typing "Plan of the garden" + Enter returned `/Notes/Plan of the garden.md`.
- With Settings open in two sessions, choosing Ochre in A marks Ochre in B's Settings at once (`set-live-b.png`). Storage > Open Cabinet opens a Cabinet window (`set-open-cabinet.png`). The Vademecum button stays hidden (no such app yet).
- An independent review (semantic_reviewer, 03:58-04:02) found 4 bugs; all fixed and retested: an unsaved display name was wiped when an emblem was chosen; popovers inside a dialog were fought by the dialog's focus trap; a popover stayed open after Shift+Tab out of it; closing a popover from a button inside it dropped focus on `<body>` (now back on the anchor).
- `node --test tests/unit/*.test.mjs tests/api/*.test.mjs`: 67 pass.

### Proposed feature lines
## Settings
- Theme: open Settings (Ctrl+K, type Settings, Enter), click Lamplight, then Day: every window and the cornice change at once.
- Accent: in Settings > Appearance click Vermilion: buttons and selections turn vermilion in this tab and in a second browser signed in as the same person.
- Wall: in Settings > Appearance click the Spina tile: it is marked chosen and is still chosen after a reload.
- Text size: in Settings > Appearance click Large: text in the cornice and in windows grows; click Normal to go back.
- Reduce motion: in Settings > Appearance switch Reduce motion on: windows open without movement.
- Display name and emblem: in Settings > Account change Display name and press Enter, then click the quill emblem: both are still there after a reload.
- Change password: in Settings > Account type a wrong current password and press Change password to see "Your current password is not right."; with the right one and a new one typed twice, a second signed-in browser is sent to the sign-in page.
- Signed-in sessions: sign in from a second browser, open Settings > Account and press Sign out next to the other Chrome: it leaves the list and that browser is signed out.
- 24-hour clock: in Settings > Date and time switch 24-hour clock off: the cornice clock shows "3:49 AM" style times.
- First day of the week: in Settings > Date and time click Sunday: the preview reads "Sun Mon Tue …".
- Do not disturb: in Settings > Notifications switch Do not disturb on and press Send a test notification: no message pops up, but it is in the notifications tray.
- Storage: open Settings > Storage to see space used of the quota, free space and the Trash size; Open Cabinet opens Cabinet.
- About: open Settings > About to see the version, a ticking uptime and the credits.
- Sections by keyboard: in Settings press Tab into the section list and use the arrow keys to move between sections.
## UI kit (gallery, signed in)
- File dialogs: on /ui/gallery.html press Save as…, click New folder, type Letters and Enter, type first and Enter: the result shows "/Documents/Letters/first.md".
- Replace check: press Save as… again, open Letters, click a file that exists and press Enter: "Replace existing file?" appears before anything is chosen.
- Open several files: press Open several .md files…, open a folder with .md files, Shift+click two of them and press Open: both paths are shown.
- Popover: press Popover at the edge (bottom-right): the panel opens above the button inside the screen; Escape closes it.

### Credits
Nothing new. Emblems are the team's own `/theme/icons/ui/` icons; About can use the vendored marked + DOMPurify (already credited).

### Decisions
- `openFileDialog` always resolves to an array (the card says "paths"); `saveFileDialog` does not write, so apps keep their own `ifMtime` / `overwrite` logic.
- Text size is five fixed steps (0.9, 1, 1.15, 1.3, 1.5) instead of a free slider, so each click is one save.
- Avatar stored as `"emblem:<ui-icon>"` (fits the 64-character `avatar` field); "Initials" stores `null`.
- Theme Auto is explained as "Day from 07:00 to 19:00", matching `shell/theme.js`.

### Known problems and requests
- **Shell (os-frontend-1): the desk ignores the `wall` setting.** Settings saves it, but `.st-desk` draws its own pattern; please add `class="st-wall" data-wall=${settings.wall}` to the desk (walls.css already picks the day/lamplight file) and listen with `os.settings.on('wall')`.
- Shell: show the emblem: `user.avatar` `"emblem:star"` means `/theme/icons/ui/star.svg` on an accent disc (cornice name, lock card).
- Shell CSS: `shell/shell.css` l. 52 has a global `.st-badge { position: absolute; … }` that also hits the kit's `Badge` inside every app (it floated to the window corner in Settings); please scope it to the shelf/cornice.
- Server: serve `/CREDITS.md` as `text/markdown` if you want About to show the full file; otherwise the short table stays.
- Testers: agent-browser does not scroll a window's inner pane before clicking; use `scrollintoview <selector>` first for controls below the fold.
