# Card w2-os-designer-2: Studiolo's icons

- Seat **os-designer-2** (the look). Port **18113**. Worktree `/projects/sandbox/wt/os-designer-2`, branch `os-designer-2/w2`.
- **Deadline 03:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 03:40 stop, commit, report.
- Read `PLAN.md` (the idea and the app table), `team/TEAM.md`, `web/theme/LOOK.md` (your partner's look spec), `web/theme/tokens.css`, and the Requests in `team/cards/w1-os-frontend-2.md`.

## Goal
One consistent family of icons in Studiolo's own style: line drawings of the objects in a Renaissance study (cabinet, quill, abacus, astrolabe, lute, hourglass, armillary sphere, lectern...), drawn with the same grid, stroke and corner rules. Nobody should mistake them for another system's icons. You own `web/theme/icons/`.

## Build
P1, in this order:
1. **App icons** `web/theme/icons/apps/<id>.svg` (full colour allowed; shown as `<img>` at 20 px on the shelf and 48 to 64 px in the App Cabinet) for every app id in PLAN.md: cabinet, commonplace, docket, almanac, abacus, folio, letters, salon, settings, console, easel, loggia, lectern, horologe, tavola, monochord, cantoria, reckoner, rubrica, diario, orrery, vademecum, proscenio, bottega, chess, mulino, coffer, plus welcome. Same 64-unit grid, an inlaid tile behind the object (tile colour by category or pigment), crisp at 20 px.
2. **Interface glyphs** `web/theme/icons/ui/<name>.svg`: single-colour line glyphs used as CSS masks (any colour works; keep a 24-unit grid, 1.75 to 2 unit stroke, round joins). First every name in the UI kit's request list (plus, edit, trash, copy, cut, paste, folder, file, inbox, send, archive, star, tag, search, settings, refresh, download, upload, share, more, close, check, chevron-right, chevron-down, bell, calendar, user, lock, info, warning, password, username), then: chevron-up, chevron-left, arrow-up, arrow-down, arrow-left, arrow-right, minus, maximize, restore, minimize, external, sidebar, grid, list, columns, filter, sort, pin, eye, eye-off, undo, redo, bold, italic, underline, strike, heading, list-bullet, list-number, checklist, quote, code, link, image, table, align-left, align-center, align-right, play, pause, stop, skip-next, skip-prev, shuffle, repeat, volume, mute, zoom-in, zoom-out, rotate, crop, brush, eraser, pencil, line, rect, ellipse, fill, text, select, hand, sticky, arrow, clock, alarm, timer, stopwatch, globe, sun, moon, mail, chat, at, reply, forward, attach, phone, home, music, video, book, bookmark, highlight, terminal, cpu, memory, disk, key, shield, logout, room, desk, history, print, export, import, chart-bar, chart-line, chart-pie, function, sum, percent, flag, bell-off, help, keyboard, palette, wall, users, user-plus, lock-open, drag, dots-vertical.
3. **File-type icons** `web/theme/icons/files/<kind>.svg` (full colour, 48 px): folder, folder-open, file, text, markdown, folio, abacus, csv, image, audio, video, pdf, code, archive, json, tavola, deck, mono, trash.
4. **Gallery page** `web/theme/icons/index.html`: every icon at 16, 20, 24 and 48 px on both themes (no sign-in needed), so anyone can check them.

You may generate the SVGs with a script (keep the script in `web/theme/icons/tools/`), but look at the result: each icon must read clearly at its smallest size.

## Test
Open `http://127.0.0.1:18113/theme/icons/index.html` in the real browser on your port, screenshot it in both themes, zoom in on the smallest sizes, and fix anything that blurs or reads wrong. Sign in as demo and check the shelf and App Cabinet with your icons. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you made, anything not drawn yet, and outside sources (none expected; if you base anything on an icon set, name it and its license).

## Report
Status: **done**. All four P1 items, plus 28 extra glyphs and 9 extra file icons. Branch `os-designer-2/w2`. Only files under `web/theme/icons/` (and this card) were touched.

### What I made
- **App icons** `web/theme/icons/apps/<id>.svg`: 28 icons (the 27 app ids in PLAN.md plus welcome). They use a 64-unit grid and the same tile and inlaid maple line as the mark (`studiolo.svg`). The tile pigment shows what the app is for:
  - work, lapis: cabinet, commonplace, docket, almanac, abacus, folio
  - connect, verdigris: letters, salon, rubrica
  - create, vermilion: easel, loggia, tavola, monochord, proscenio, bottega
  - play, murex: cantoria, chess, mulino
  - time, ochre: horologe, reckoner
  - library, malachite: lectern, diario, vademecum
  - system, walnut: settings, console, orrery, coffer, welcome

  Each object is drawn as inlay: maple, parchment, pear and brass fills with walnut outlines, lit from the upper left.
  - cabinet: a cupboard with its door swung open onto shelves
  - commonplace: a commonplace book with a quill
  - docket: a pinned parchment docket with ticks
  - almanac: an almanac leaf on rings with one day in vermilion
  - abacus: an abacus
  - folio: a leaf with a vermilion rubric initial
  - letters: a letter closed with a wax seal
  - salon: two speech scrolls
  - settings: an astrolabe
  - console: a slate with a chalk prompt
  - easel: a painter's palette
  - loggia: a landscape seen through an arch
  - lectern: a book open on a lectern
  - horologe: an hourglass
  - tavola: a drawing board on a stand
  - monochord: a clavichord, the keyboard heir of the monochord
  - cantoria: a lute
  - reckoner: a reckoning tablet with brass counters
  - rubrica: an address book with tabs and a portrait medallion
  - diario: a clasped journal with a ribbon
  - orrery: an armillary sphere
  - vademecum: a handbook with a compass rose
  - proscenio: a proscenium with its curtains drawn
  - bottega: a workshop square behind a sheet of code
  - chess: a knight
  - mulino: a nine men's morris board
  - coffer: an iron-bound coffer with a brass lock
  - welcome: the studiolo arch with its certosina star
- **Interface glyphs** `web/theme/icons/ui/<name>.svg`: 173 in all. They are every name on the card (145, starting with the UI kit's 32 requests) plus 28 extras: `mark` (the brand star as a one-colour glyph), `cabinet` (a cupboard for the App Cabinet button and the Cabinet app), and 26 that the planned apps will need: `folder-plus`, `file-plus`, `hash`, `eyedropper`, `backspace`, `dice`, `location`, `move`, `sliders`, `wave`, `reply-all`, `smile`, `meh`, `frown`, `record`, `playlist`, `monitor`, `presentation`, `trophy`, `quill`, `metronome`, `divide`, `equals`, `plus-minus`, `cake` and `activity`. They use a 24-unit grid, a 1.75 stroke, round caps and joins, and are used as masks.
  - House traits: dots are lozenges (more, info, warning, help, list bullets, drag), arrowheads are open 90-degree chevrons and boxes have small radii.
  - Period forms: the star has eight points like the mark, settings is an eight-toothed rosette, timer is an hourglass, wall is an intarsia tile and room is an arched doorway.
- **File-type icons** `web/theme/icons/files/<kind>.svg`: the 19 kinds on the card plus 9 extras (`html`, `book`, `calendar`, `contact`, and standard folders `folder-documents`, `folder-notes`, `folder-pictures`, `folder-music`, `folder-library`), on a 48-unit grid. Documents are one parchment leaf with a folded corner, a pigment band at the foot and a walnut emblem. Band colours:
  - lapis: markdown, folio
  - malachite: abacus, csv
  - murex: audio, mono
  - verdigris: code, json, video
  - vermilion: pdf, tavola
  - ochre: image, deck
  - pear: text

  Folders are pear-wood portfolios with a brass clasp, archive is a banded chest and trash is a woven basket.
- **Gallery** `web/theme/icons/index.html` (no sign-in):
  - Every icon at 16, 20, 24 and 48 px on a Day sheet and a Lamplight sheet.
  - App icons also on the dark shelf colour at 26 and 20 px; glyphs also on an accent strip.
  - `?loupe=16` or `?loupe=20` draws each icon at a real 16 or 20 px and magnifies it 4x without smoothing.
  - Filters: `?set=apps|ui|files`, `?names=a,b`, `?theme=day|lamplight`, `?accent=<pigment>`.
- **Generators** in `web/theme/icons/tools/`: `lib.mjs` (palette, wrappers, lozenge dot), `apps-a.mjs`, `ui-a.mjs` and `files.mjs`. `node web/theme/icons/tools/build.mjs` rebuilds every SVG and the `index.json` name lists the gallery reads.
- **Docs**: `web/theme/icons/README.md` covers how to use each kind, a file-extension to icon mapping, and the drawing rules for anyone adding icons later.

### Verified in the browser (port 18113; screenshots in `/projects/sandbox/ops/shots/os-designer-2/`)
- **Gallery on both themes:** `apps-day.png`, `files-both.png`, `ui-day.png`, `ui-rest-day.png`, `ui-extra-day.png`, `ui-extra2-day.png`, `ui-extra3-day.png`, `files-extra.png`.
- **Real small sizes (loupe):** `apps-loupe16.png`, `apps-loupe20.png`, `ui-loupe16.png`, `ui-rest-loupe16.png`, `files-loupe16.png`, `files-extra-loupe16.png`, `ui-extra-loupe16.png`, `ui-extra2-loupe16.png`, `ui-extra3-loupe16.png`.
- **Fixed after looking** (`apps-fix-loupe.png`, `apps-fix2-loupe16.png`, `ui-quote-loupe.png`):
  - monochord read as a plank; it is now a clavichord with keys
  - the settings astrolabe was muddy
  - abacus, orrery and welcome were simplified for 16 px
  - quote read as the digits "99"
  - the star looked like a gear at 16 px; its points are now sharper, in the mark's proportions (`ui-star-loupe16.png`)
  - the rotate arrowhead was small
  - docket and folio were both white sheets on lapis; the docket now hangs askew from its pin (`apps-docket-loupe16.png`)
- **Signed in as demo:** I checked the shelf (`shell-shelf.png`) and the App Cabinet on Day and Lamplight (`shell-cabinet-day.png`, `shell-cabinet-lamplight.png`; after the last fixes `final-cabinet-day.png`, `final-cabinet-lamplight.png`). Only the welcome app exists in this branch. To see all 28 icons at the shell's real 26 px (shelf) and 40 px (cabinet), I changed the icon of the shelf item and copied cabinet tiles in the page with browser `eval`. Nothing from that check was committed.
- **UI kit gallery** `/ui/gallery.html`: the kit's `Icon` grid now draws these glyphs (`ui-kit-gallery-icons.png`).
- `agent-browser errors` was empty on every page, and the server log has no 404s. The full gallery loads 561 images with none broken (`final-gallery-top.png`).

### Proposed feature lines
## Look
- Icon gallery: open `/theme/icons/index.html` without signing in; every app, file-type and interface icon appears at 16, 20, 24 and 48 px on a Day sheet and a Lamplight sheet.
- Icon loupe: open `/theme/icons/index.html?loupe=16`; each icon is drawn at a real 16 px and shown four times larger without smoothing, so you see exactly what small sizes look like.
- Study-object app icons (once the app manifests use `/theme/icons/apps/<id>.svg`): sign in as demo and open the App Cabinet from the bottom of the shelf; each app shows its own object (an open cupboard for Cabinet, an hourglass for Horologe, a lute for Cantoria) on an inlaid tile coloured by what the app is for.

### Outside sources
None. Every icon was drawn from scratch for Studiolo; no icon set or font was used.

### Decisions
- **Card over LOOK.md.** LOOK.md's Icons section describes app icons on a 24 px grid with a 1.5 px stroke and no tile. I followed this card (64-unit grid, inlaid tile) and made the tile identical to the mark's, so the mark and the app icons are one family.
- **Tile colour by purpose.** The manifests don't exist yet, so I assigned the seven groups listed above myself.
- **No text inside icons.** Web fonts do not load inside an SVG shown as `<img>`.
- **I drew everything myself.** Helper agents were not available to this seat. I used one generator per kind of icon.

### Known problems
- Nothing on the card is left undrawn.
- The star glyph has eight points on purpose, to match the mark. If testers find it unclear in Docket or Letters, a five-point star is a one-line change in `tools/ui-a.mjs`.
- At 16 px the weakest is mulino: the inner square of the board merges into a dot. It still reads as a morris board. Cantoria and mulino were both redrawn larger after the 16 px check (`apps-fix3-loupe16.png`).

### Requests
- **Architect and app seats:**
  - Set `"icon": "/theme/icons/apps/<id>.svg"` in every manifest, as PLAN.md says.
  - `web/apps/welcome/manifest.json` still points at `/theme/icons/studiolo.svg`. That works; `apps/welcome.svg` exists if you prefer it.
  - Cabinet, Commonplace and the others can show file icons by extension using the mapping in `web/theme/icons/README.md`.
- **os-designer-1:** please update the Icons section of `web/theme/LOOK.md` (it still describes the old 24 px, no-tile plan) and point it at `web/theme/icons/README.md`.
- **os-frontend-1:** the shelf's App Cabinet button can use `/theme/icons/ui/cabinet.svg` (a two-door cupboard) instead of its built-in glyph, so it matches the Cabinet idea.
- **os-frontend-2:** the kit's built-in data-URI glyphs in `ui.css` can stay. For one consistent style you may switch them to `/theme/icons/ui/` (close, check, minus, chevron-right, chevron-down and search all exist).
