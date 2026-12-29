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
(to be filled in by os-frontend-2)
