# Card w8-os-frontend-2: a kit fix, then Proscenio, slides

- Seat **os-frontend-2** (app framework, and app screens when free). Port **18107**. Worktree `/projects/sandbox/wt/os-frontend-2`, branch `os-frontend-2/w8` (fresh from `main`).
- **Deadline 08:12 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 08:07 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `team/tests/w6-os-tester-3.md` (the File dialogs failure and the untested lines), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the files API header.

## First, the kit (about 10 minutes)
In the file dialogs, after New folder the focus stays on the New folder button instead of the new folder's name field. Fix it so a person can type the name at once, Enter keeps it, Escape cancels. Also make `Badge` usable inside list rows (it is absolutely positioned and floats to the window corner; add an inline variant and keep the old one working).

## Then Proscenio (subtitle "Slides", id `proscenio`, category `create`, order 68, `fileTypes: [".deck"]`) in `web/apps/proscenio/`
A deck is a `.deck` file (JSON: theme, slides with layout, text blocks, images, notes).

P1:
- **Editor:** slide sorter on the left (add, duplicate, delete, drag to reorder), the slide canvas (16:9) in the middle with editable text in place, and a panel for layout, theme and notes. Layouts: Title, Title and text, Two columns, Image with caption, Quote, Section. Text formatting: bold, italic, bullets, sizes from the theme.
- **Themes** in the Studiolo spirit (for example Intarsia, Fresco, Lapis Night, Parchment), switchable for the whole deck.
- **Images** from your files (`openFileDialog`), placed and resized on the slide.
- **Speaker notes** per slide.
- **Present:** full screen (Fullscreen API), arrow keys, Space and click to advance, Escape to leave, a slide counter; **N** toggles the notes overlay; **Presenter view** in a second window (`window.open`) with the current and next slide, notes and a timer, kept in sync.
- **Files:** autosave exactly as TEAM.md says; New deck asks for a name and saves in `/Documents`; `args.path` opens a deck; export a self-contained HTML file of the deck and print to PDF (one slide per page).
- Undo and redo.

## Seed
`web/apps/proscenio/seed/files/Documents/The art of the studiolo.deck`: a 7-slide deck with good content, an image from `/Pictures` (use a path that exists after seeding, such as one of the Loggia paintings: check `web/apps/loggia/seed/files/Pictures/`), and notes.

## Test
Real browser on your port at 1440×900: the kit fix; build a deck with every layout, an image and notes; reorder; switch themes; present with keys and N; presenter view; reload; export HTML. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: the kit fixes, 12 to 15 proposed feature lines under `## Proscenio` (and a corrected kit line if any), gaps, requests.

## Report
(filled in by os-frontend-2, 07:56 UTC)

### Kit fixes (`web/ui/`)
- **File dialogs, focus after New folder** (`files.js`, `focusMain` before `newFolder`): the New folder prompt already took the keyboard; the bug was after it closed, when focus went back to the New folder button. Now, once the folder is made, focus goes to the save dialog's name field (base name selected, so typing replaces it and Enter saves), or to the list with the new folder selected in the open dialog. Escape or Cancel in the prompt makes nothing and leaves focus on New folder. Seen in `proscenio-09-after-new-folder.png`: inside "Talks", the name field has focus with "Test deck" selected.
- **Badge inline variant** (`controls.js` `Badge`, `ui.css` `.st-badge.st-badge--inline`): `<Badge inline>` stays in the text flow (`position: static`), for list rows, tabs and headings. The old Badge is unchanged, so the cornice bell keeps its corner badge from `shell.css`. `Tabs` counts now use the inline variant; before, inside a window they floated to the window corner. README and gallery ("Status and people" row) are updated. Checked in the gallery: 3 inline badges, all `position: static`, and the tab count sits inside its tab.

### Proscenio (`web/apps/proscenio/`: `app.js`, `deck.js`, `app.css`, `manifest.json`, seed)
- Deck file `.deck` is JSON: `{ type: "proscenio.deck", version: 1, theme, slides: [{ id, layout, blocks: { <name>: { html, size? } }, images: [{ id, path, x, y, w, h }], notes }] }`. Image positions are fractions of the slide. Block HTML is limited to b/i/u/br/ul/ol/li/div/p (`cleanHtml` runs on load and on export), and paste is plain text.
- Editor: a slide sorter (thumbnails; drag to reorder; right-click for Duplicate, Move up, Move down, Delete), a 16:9 canvas with editable text in place and grey hints in empty boxes, and a right panel (Layout, Theme for the whole deck, Speaker notes, plus the selected image with Remove image). Toolbar: Add slide (one entry per layout), Duplicate, Delete, Bold, Italic, Bullets, Text size (Small, Body, Heading, Display: px values from each theme), Image, Undo, Redo, Saved/Saving…, Export, Presenter view, Present.
- Layouts: Title, Title and text, Two columns, Image with caption, Quote, Section. Themes: Intarsia (walnut and gold inlay border), Fresco (plaster with a pigment band), Lapis Night (deep blue, gold), Parchment (cream, double rule).
- Images from Pictures with `openFileDialog`, placed fitted to the layout's frame. Drag the image to move it; drag the round corner handle to resize it (keeps the aspect ratio). Delete key or Remove image takes it away.
- Present: the slides fill the page from slide 1 (the Fullscreen API on the page, drawn on a layer over every window). Arrows, Space, Enter, PageUp/PageDown and click move between slides (right-click goes back), Home and End jump, there is an "n / N" counter, N toggles the notes overlay, F toggles full screen, Escape leaves. Ctrl+Enter or F5 in the editor also presents.
- Presenter view: `window.open` opens a second window that the main app renders into with Preact. It shows Now and Next slides, the notes and a timer, with Previous, Next, Reset timer and End show buttons and arrow keys, kept in sync with the show.
- Files: autosave follows TEAM.md, taken from Tavola (700 ms debounce, whole document, one queued save, `ifMtime`, a "Changed somewhere else" banner with Load theirs and Keep mine, a keepalive flush on pagehide, saving before close). New deck asks for a name and saves in /Documents (asks before replacing). `args.path` opens a deck, and the start screen lists the decks in Documents. Export ▸ HTML file… writes one self-contained page with pictures as data URLs and arrow-key navigation. Export ▸ Print or save as PDF… prints a hidden frame with one slide per page.
- Undo and redo: up to 200 steps. Typing is grouped per pause of about 0.9 s. Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y and the toolbar buttons.
- Seed: `seed/files/Documents/The art of the studiolo.deck`, 7 slides (Title; What a studiolo was; the Gubbio studiolo picture with caption; Urbino and Gubbio in two columns; the Machiavelli quote; Intarsia with Antonello's St Jerome; a Section close), all with notes. Both pictures come from Loggia's seed `/Pictures`.

### Verified (fresh server, port 18107, 1440×900, real clicks and keys)
- `tests/e2e/proscenio.sh 18107 <shots>`: **44 checks, ALL PASS**, twice on fresh servers (07:52 and 07:55). It covers the start screen and sample deck, New deck, typing in place with Ctrl+B, the Heading size (50px in Intarsia), a slide of every layout, bullets, two columns, notes, an image from Pictures moved and resized, a thumbnail dragged from 2 to 4, Alt+Up, Lapis Night, Parchment and Fresco, Ctrl+Z and Ctrl+Shift+Z, Present (ArrowRight, Space, click, ArrowLeft, N on and off, Escape), and the presenter view (slide, next, notes, timer 00:0x; ArrowLeft and Next in the second window move the main show to 6 / 6). It then reloads and finds the deck reopened, exports HTML into a new folder made in the save dialog (6 frames, picture inlined, the downloaded copy shows 2 / 6 after ArrowRight), runs print (the hidden frame is cleaned up), switches slide 2 from Two columns to Title and text (title kept, left text moved into the body), removes an image, duplicates and deletes a slide, brings it back with Ctrl+Z, switches to Lamplight, and `agent-browser errors` is empty. An earlier run caught the show staying open after the browser left full screen. That is fixed: the fullscreenchange listener is always on, and only exits Proscenio asks for itself are ignored.
- `tests/e2e/smoke.sh`: SMOKE PASS (07:47; every app opens, Proscenio included).
- Screenshots (looked at): `/projects/sandbox/ops/shots/os-frontend-2/p02-deck.png` (sample deck), `proscenio-03-image.png`, `proscenio-06-present-notes.png`, `proscenio-07-presenter.png`, `proscenio-09-after-new-folder.png`, `proscenio-11-lamplight.png`, `gallery-badges.png`.

### Proposed feature lines

## Proscenio
- Sample deck: open Proscenio from the App Cabinet and click "The art of the studiolo"; its 7 slides show in the sorter, slide 3 with the Gubbio studiolo picture, and every slide has speaker notes.
- New deck: in Proscenio press New deck, type Talk and press Enter; the title bar shows "Proscenio — Talk.deck" and the deck is in Documents.
- Text in place: click the subtitle on the slide and type, press Ctrl+B, type a word and press Ctrl+B again; the word is bold and the toolbar shows "Saved" a second later.
- Bullets: Add slide ▸ Title and text, click the text box, press the Bullets button and type two lines with Enter between them; they show as a bulleted list.
- Text sizes: click a slide's title and choose Heading in the Text size menu; the title changes to the theme's heading size.
- Layouts: press Add slide and pick each of Title and text, Two columns, Image with caption, Quote and Section; each new slide has its own boxes with grey hints. On a Two columns slide, choosing Title and text under Layout keeps the title and puts the left column's text in the body.
- Images: on a slide press Image, double-click a picture in Pictures; it appears on the slide, dragging it moves it, dragging its round corner handle resizes it, and Remove image in the right panel takes it off.
- Speaker notes: type in Speaker notes on the right, reload the page; the deck opens again with the notes still there.
- Reorder slides: drag a slide thumbnail down past two others and drop it; it moves there. Alt+Up moves the selected slide up one place.
- Duplicate and delete: select a slide and press Duplicate slide; a copy appears right after it. Press Delete slide and it goes, and Ctrl+Z brings it back.
- Themes: choose Lapis Night, Parchment or Fresco under "Theme (whole deck)"; every slide changes at once.
- Undo and redo: change the theme, press Ctrl+Z and the old theme comes back, Ctrl+Shift+Z brings the new one back.
- Present: press Present; the deck fills the screen from slide 1 with a "1 / 6"-style counter; ArrowRight, Space and a click go on, ArrowLeft goes back, N shows the notes over the slide and Escape leaves.
- Presenter view: press Presenter view; a second window shows the current and next slide, the notes and a running timer, and its Next button or arrow keys move the show in the main window too.
- Export HTML: choose Export ▸ HTML file… and press Save; the .html file appears in Documents with every slide and its pictures inside it. Downloaded from Cabinet (right-click ▸ Download) and opened, it steps through the slides with the arrow keys.

## UI kit (corrected line)
- File dialogs: in Proscenio choose Export ▸ HTML file…, click New folder, type Talks and press Enter, type talk and press Enter; talk.html is saved in /Documents/Talks.

### Gaps (honest)
- Not tested in the browser: the right-click menu on thumbnails, the conflict banner (it is the same code as Tavola's tested one), Text size on boxes other than the title, the Delete key on a selected image, and the toast's Undo button. None of these are in the feature lines.
- Print or save as PDF: in headless Chrome the print call returns at once, so I saw no print preview. One slide per page comes from `@page { size: 1280px 720px }` and `break-after: page`, and is not checked by eye.
- With Presenter view the main window is not full screen at first: Chrome leaves full screen when a second window opens, so the show starts as a page-filling layer and F makes it full screen on the audience screen. Plain Present goes full screen.
- Opened from the server (`/api/fs/read`), an exported .html runs no scripts (the backend's sandbox CSP), so all slides show one under the other. A downloaded copy runs as a show.
- Text size applies to a whole box, not to selected words. Images resize from one corner only, with no crop or rotate. There is no upload from the computer, only from Studiolo's files.

### Requests
- Architect: add the Proscenio lines and the corrected File dialogs line after a tester reproduces them. The old "Replace check" and "Open several files" lines are still untested (Shift+click is still missing in agent-browser).
- Tester: for the Export line, my test opened a local copy of the exported file (the same bytes) rather than clicking Cabinet's Download, so please check that step by hand.

### Credits
- None new. The pictures are Loggia's seed paintings (already credited). Fonts are the theme's EB Garamond and Alegreya Sans.
