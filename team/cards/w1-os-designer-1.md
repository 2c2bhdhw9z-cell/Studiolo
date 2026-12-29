# Card w1-os-designer-1: the Studiolo look

- Seat: **os-designer-1** (the look). Port **18112**. Worktree `/projects/sandbox/wt/os-designer-1`, branch `os-designer-1/w1`.
- **Deadline: 03:02 UTC.** Hard stop of the whole build: 09:51:59 UTC. Run `date -u`; never guess the time.
- First read `PLAN.md` section 1 (the idea) and `team/TEAM.md` (token names), then `web/theme/`.

## Goal
Give Studiolo its own look, one that nobody would mistake for another operating system: a Renaissance study rendered with modern restraint. Walls of geometric marquetry (intarsia) in walnut, pear and maple; plaster and parchment by day; the same room by lamplight at night; pigment accents. Ornament lives on the wall and in fine inlaid lines; the working surfaces stay calm and very readable. You own `web/theme/`.

## Build
P1:
1. **Tokens** (`web/theme/tokens.css`): refine every value for both themes (`day`, `lamplight`) and the six accents (lapis, vermilion, verdigris, ochre, malachite, murex). Keep the token names in TEAM.md (add more if needed, never rename). Text on every surface and `--st-accent-ink` on `--st-accent` must meet WCAG AA contrast (4.5:1 for body text) in both themes; check the numbers and list them in your report.
2. **Fonts** (`web/theme/fonts/` + `web/theme/fonts.css`): pick open-licensed (OFL) families and vendor the woff2 files, for example a Renaissance serif for display (EB Garamond, Cormorant Garamond or Alegreya), a humanist sans for the interface (Alegreya Sans, Source Sans 3 or similar) and a mono (JetBrains Mono or IBM Plex Mono). Tip: `npm pack @fontsource/<family>` in `/projects/sandbox/ops/` and copy the latin woff2 files you need (400, 600, italic where useful). Set `--st-font-*` to them.
3. **Base styles** (`web/theme/base.css`): reset, body text, headings in the display face, links, `::selection`, focus ring (`--st-focus`), thin themed scrollbars, sensible defaults for native inputs, buttons and tables. `web/theme/studiolo.css` must `@import` tokens, fonts and base in that order (it is already linked from index.html). Remove the placeholder rules from `studiolo.css` only when the shell no longer needs them; keep `.boot` working.
4. **Walls** (`web/theme/walls/`): at least five intarsia wall patterns as seamless SVG tiles, each with a day and a lamplight file (`<id>-day.svg`, `<id>-lamplight.svg`), plus `walls.json` listing `{ id, name, description }`. Ideas: `certosina` (small inlaid stars and lozenges), `spina` (herringbone), `cubi` (tumbling-block cubes, the famous trompe-l'oeil), `graticola` (cupboard lattice), `intonaco` (plain plaster with faint grain). They must be quiet enough to sit behind windows. Settings will offer them by id; the default is `certosina`.
5. **The mark**: redraw `web/theme/icons/studiolo.svg` as Studiolo's own emblem (for example an open cupboard door or an inlaid star), clear at 16 px and 128 px.
6. **The look spec** (`web/theme/LOOK.md`): how the window frame (fine inlaid double line, title in small caps of the display face), the cornice (top bar), the shelf rail, the App Cabinet overlay, the lock card and the sign-in page should look, with the exact tokens to use. The shell seat follows it; your partner seat polishes the shell from it next.
7. **Style guide page** (`web/theme/guide.html`): type scale, every token swatch, accents, walls in both themes, with a theme and accent switch. No sign-in needed.

## Test
Open `http://127.0.0.1:18112/theme/guide.html` in the real browser on your port (see TEAM.md), switch themes and accents, and screenshot both themes and every wall into `/projects/sandbox/ops/shots/os-designer-1/`. Look at the pictures and fix what looks wrong. Also sign in as demo and confirm the desktop still loads with your base styles. `agent-browser errors` must be empty.

## Report
Fill in the Report section below and commit: what you made, the contrast numbers, every font with its license and source (for CREDITS.md), and requests for the shell seat.

## Report
(filled in by os-designer-1, branch `os-designer-1/w1`)

### What I made (all in `web/theme/`)
- `tokens.css`: every value refined for `day` (plaster, parchment, pear and maple, walnut ink) and `lamplight` (walnut in shadow, candle-warm parchment ink). The six pigments are tuned per theme: deep pigments with parchment-white ink by day, lit pigments with walnut ink by lamplight. No token renamed. Added: `--st-text-xxl`, `--st-leading`, `--st-leading-tight`, `--st-tracking-caps`, `--st-control-h`, `--st-inlay-w`, `--st-ease`, `--st-dur-1`, `--st-dur-2`, `--st-frame`, `--st-inlay-light`, `--st-inlay-dark`, `--st-inlay-ring` (the walnut-maple-walnut double line), `--st-line-input`, `--st-shelf`, `--st-shelf-ink`, `--st-scrim`, `--st-accent-strong`, and `--st-wall-image` (in walls.css). Changed on purpose: the type scale is one step larger (`--st-text-m` is 15 px, because Alegreya Sans has a small x-height) and the radii are smaller (3/6/10 px, like woodwork). `data-theme` and `data-accent` also work on inner elements.
- `fonts.css` + `fonts/`: 9 faces (EB Garamond 400, 400 italic, 600; Alegreya Sans 400, 400 italic, 500, 700; IBM Plex Mono 400, 600), each as a latin and a latin-ext woff2 with `unicode-range`, so latin-ext downloads only when a page contains such letters (checked: "Łukasz Ştefan" loaded the Alegreya Sans latin-ext file). The three OFL licence texts are included. Weight 600 in Alegreya Sans maps to Medium on purpose, which keeps it calm.
- `base.css`: reset, body, display-face headings, links, `::selection`, `:focus-visible` ring, thin themed scrollbars, native buttons, inputs, selects, textareas, checkboxes, tables (small-caps heads), code, kbd, the inlaid `<hr>`, reduced motion. Every element rule uses `:where()`, so any class from the shell, the UI kit or an app wins without `!important`. Helpers: `.st-display`, `.st-smallcaps`, `.st-muted`, `.st-faint`, `.st-inlay`, `.st-primary`.
- `studiolo.css`: imports tokens, fonts, base, walls in that order. The first-version shell classes are kept and restyled on the tokens (sign-in card, cornice, window, title bar). `.boot` still works.
- `walls/`: six walls, `certosina` (default), `spina`, `cubi`, `graticola`, `intonaco` and `ottagoni`. Each has `-day.svg` and `-lamplight.svg`, plus `walls.json` with `{ id, name, description }`. `walls.css` picks the file for the current theme: `class="st-wall" data-wall="<id>"`.
- `icons/studiolo.svg`: the new mark. It is an eight-point certosina star with each ray split into maple and pear, a lapis boss in the centre, on a walnut tile with an inlaid line. Checked at 16, 24, 32, 64 and 128 px.
- `LOOK.md`: the look spec, with exact tokens, for the cornice, window, shelf rail, App Cabinet, lock card, sign-in, walls and icons. It also covers the UI kit pieces: menus, dialogs, toasts, tooltips, tabs, lists, empty states and badges.
- `guide.html`: type scale, the mark, every token swatch, live contrast numbers, pigments, all walls in both themes, sample pieces. Theme and accent switches are in the top bar; `?theme=lamplight&accent=murex` also works. No sign-in needed.
- `tools/make-walls.mjs` regenerates the wall tiles. `tools/contrast.mjs` prints the contrast table below and the number of failures.

### Verified in the browser (port 18112)
Screenshots are in `/projects/sandbox/ops/shots/os-designer-1/`:
- Guide: `guide-day-top.png`, `guide-lamplight-top.png`, `guide-day-accents.png`, `guide-lamplight-accents.png`, `guide-day-pieces.png`, `guide-lamplight-pieces.png`, `guide-lamplight-vermilion.png`, `guide-day-murex-pieces.png`, `guide-day-walls.png`, `guide-mark.png`. I clicked the theme and accent buttons; the URL followed (`?theme=day&accent=murex`).
- Every wall full screen in both themes, checked for seams: `wall-<certosina|spina|cubi|graticola|intonaco|ottagoni>-<day|lamplight>.png`. After looking at the pictures I made the day certosina and graticola calmer, made the spina planks larger and softer, and enlarged the intonaco tile to 400 px so its repeat no longer shows.
- Desktop: signed in as demo/demo, opened Welcome and tabbed to the close button: `signin-day.png`, `desktop-day.png`, `desktop-lamplight.png`, `desktop-window-day.png`, `desktop-window-lamplight.png`. The focus ring shows in both themes.
- Narrow widths: `guide-narrow-lamplight.png` (820 px, the top bar wraps and nothing overflows) and `signin-narrow.png` (390 px, the card fits).
- `agent-browser errors` was empty on the guide and on the desktop. `document.fonts` reported all 9 faces loaded. The live contrast table in the guide showed 0 failures in both themes.

### Contrast (WCAG 2 ratio; values for surface / surface-2 / surface-3; all at least 4.5:1)
Day:
- ink 14.29 / 12.86 / 15.54; ink-2 7.89 / 7.10 / 8.58; ink-3 5.85 / 5.27 / 6.36
- danger 6.41 / 5.77 / 6.98; warn 5.82 / 5.24 / 6.33; ok 6.10 / 5.49 / 6.63; info 6.68 / 6.01 / 7.26
- accent-ink on accent: lapis 8.07, vermilion 6.38, verdigris 6.58, ochre 6.17, malachite 6.76, murex 9.11
- accent as text: lapis 7.42 / 6.68 / 8.07; vermilion 5.87 / 5.28 / 6.38; verdigris 6.05 / 5.45 / 6.58; ochre 5.68 / 5.11 / 6.17; malachite 6.22 / 5.60 / 6.76; murex 8.38 / 7.54 / 9.11
- cornice-ink on cornice 12.86; titlebar-ink on titlebar 11.29; field border (`--st-line-input`) 3.63 / 3.27 / 3.95

Lamplight:
- ink 13.03 / 14.17 / 11.42; ink-2 8.85 / 9.63 / 7.76; ink-3 5.82 / 6.33 / 5.10
- danger 6.74 / 7.34 / 5.91; warn 8.43 / 9.17 / 7.39; ok 8.32 / 9.05 / 7.29; info 7.59 / 8.26 / 6.65
- accent-ink on accent: lapis 7.54, vermilion 7.02, verdigris 7.54, ochre 8.24, malachite 8.25, murex 7.26
- accent as text: lapis 6.61 / 7.19 / 5.79; vermilion 6.15 / 6.69 / 5.39; verdigris 6.60 / 7.18 / 5.79; ochre 7.22 / 7.85 / 6.33; malachite 7.22 / 7.86 / 6.33; murex 6.36 / 6.92 / 5.58
- cornice-ink on cornice 14.99; titlebar-ink on titlebar 11.28; field border 3.78 / 4.11 / 3.31

### Credits (for CREDITS.md)
- EB Garamond: SIL Open Font License 1.1, © 2017 The EB Garamond Project Authors (github.com/octaviopardo/EBGaramond12). woff2 from the npm package `@fontsource/eb-garamond` 6.0.1. Licence text in `web/theme/fonts/OFL-EB-Garamond.txt`.
- Alegreya Sans: SIL Open Font License 1.1, © 2013 The Alegreya Sans Project Authors (github.com/huertatipografica/Alegreya-Sans). From `@fontsource/alegreya-sans` 6.0.1. Licence text in `web/theme/fonts/OFL-Alegreya-Sans.txt`.
- IBM Plex Mono: SIL Open Font License 1.1, © 2017 IBM Corp., Reserved Font Name "Plex". From `@fontsource/ibm-plex-mono` 6.0.1. Licence text in `web/theme/fonts/OFL-IBM-Plex-Mono.txt`.
- The walls and the mark are our own drawings, made by `web/theme/tools/make-walls.mjs` and by hand.

### Proposed feature lines (only once a tester has tried them)
```
## Look
- Style guide: open /theme/guide.html, click Lamplight and then Murex in the top bar; the page switches to the night palette with murex accents and the contrast table shows no "fails".
```
The following lines need the shell and Settings to wire up themes and walls first:
```
- Lamplight theme: in Settings → Appearance choose Lamplight; the whole desktop turns to the night palette and stays that way after a reload.
- Pigment accents: in Settings → Appearance choose Verdigris; buttons, links and selections turn verdigris green.
- Intarsia walls: in Settings → Appearance choose the Cubi wall; the wall behind your windows becomes tumbling-block marquetry.
```

### Decisions (nobody to ask)
- Lamplight accents are lit pigments with dark walnut ink on them, so `--st-accent` passes AA both as a button fill and as link text in both themes.
- `--st-focus` is the accent itself. On dark chrome (cornice, shelf) the ring uses `--st-cornice-ink` instead, because a deep day pigment does not show on walnut. `studiolo.css` already does this for `.topbar`.
- Field borders get a new token `--st-line-input` (3:1 or more). `--st-line-strong` stays decorative, at about 2.2:1.
- Latin and latin-ext only, to keep the download small: about 210 KB for the latin files, and latin-ext loads on demand.

### Known problems
- Greek and Cyrillic are not vendored. They fall back to the next font in the stack.
- Small caps are synthesized by the browser where the font subset lacks true small capitals. They look right in the screenshots.
- The first-version shell rules in `studiolo.css` (`.topbar`, `.window`, `.titlebar`, `.signin*`, `.app-button`, `.welcome`) should be deleted once the new shell has its own CSS. Keep `.boot`.

### Requests
- **Shell (os-frontend-1):** set `data-theme` and `data-accent` on `<html>` from `os.settings` (default `day` / `lapis`). Put `class="st-wall" data-wall="<the room's wall id>"` on each room element. Build the cornice, window, shelf rail, App Cabinet and lock card from `web/theme/LOOK.md`. Window title bars are 34 px, the cornice is 38 px, and the type scale is now one step larger.
- **Settings app:** list the walls from `/theme/walls/walls.json`, using the id as the value and showing the name and description. The default is `certosina`. Show a preview with `class="st-wall" data-theme="…" data-wall="<id>"`.
- **UI kit (os-frontend-2):** base.css already styles native controls with zero specificity. Use `--st-control-h`, `--st-line-input` for field borders, `--st-radius-s` for fields and `--st-radius-m` for buttons, and `var(--st-inlay-ring), var(--st-shadow-3)` for dialogs.
- **Design seats, next card:** the app icons in `/theme/icons/apps/<id>.svg` do not exist yet (see LOOK.md, Icons).
