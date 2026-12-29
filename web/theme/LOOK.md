# The Studiolo look

A Renaissance study rendered with modern restraint. The **wall** carries the ornament (geometric intarsia in walnut, pear and maple). **Working surfaces are calm parchment** with walnut ink. The only ornament on surfaces is the **fine inlaid double line** (walnut, maple, walnut) and **small capitals of the display face** for titles. Pigments (lapis, vermilion, verdigris, ochre, malachite, murex) mark the one thing that matters on a screen: the current choice, the primary action, the selection.

Live reference: `/theme/guide.html` (no sign-in; `?theme=lamplight&accent=murex` works). Every value below is a token from `tokens.css`. No hard-coded colours anywhere.

## Rules for everyone

- Themes: `<html data-theme="day|lamplight" data-accent="lapis|…">`. Both also work on an inner element.
- Faces: `--st-font-display` (EB Garamond) for headings, window titles, the brand, table heads, legends; `--st-font-ui` (Alegreya Sans) for everything you read and click; `--st-font-mono` (IBM Plex Mono) for code, the Console, file sizes in columns.
- Small caps: `font-family: var(--st-font-display); font-variant-caps: all-small-caps; letter-spacing: var(--st-tracking-caps);` (helper class `.st-smallcaps`). Never set real uppercase text.
- Body text `--st-text-m` (15 px, Alegreya Sans has a small x-height) on `--st-surface`, line-height `--st-leading`. Secondary text `--st-ink-2`; hints and timestamps `--st-ink-3`. All three pass AA on all three surfaces in both themes.
- `--st-accent` is safe both as a fill (with `--st-accent-ink` on it) and as text/link colour on any surface. Hover on a filled accent: `--st-accent-strong`. Tinted rows/selection: `--st-accent-soft`. Text selection: `--st-selection` (set globally).
- Focus: base.css draws `2px solid var(--st-focus)` with 2 px offset on `:focus-visible`; inputs get an accent border + `--st-accent-soft` halo. Do not remove outlines without a replacement.
- Radii are small (woodwork, not pebbles): `--st-radius-s` 3 px (inputs, chips), `-m` 6 px (buttons, windows, cards), `-l` 10 px (overlays).
- Elevation: `--st-shadow-1` (chips, menus inside windows), `-2` (unfocused windows, popovers), `-3` (focused window, dialogs, the lock card).
- The inlay: `box-shadow: var(--st-inlay-ring), var(--st-shadow-N);` gives three 1 px rings outside the edge (`--st-inlay-dark`, `--st-inlay-light`, `--st-inlay-dark`). Helper: `.st-inlay`. A horizontal inlaid rule is a plain `<hr>`.
- Motion: `--st-dur-1` (120 ms) for hover/press, `--st-dur-2` (220 ms) for opening windows and overlays, easing `--st-ease`. Opening = fade + 4 px rise or scale from 0.98; no bounces. `prefers-reduced-motion` is honoured in base.css.
- Controls: native `button`, `input`, `select`, `textarea`, tables and checkboxes are already styled by base.css with zero specificity (`:where`), so any class wins. Control height `--st-control-h` (30 px). Field borders use `--st-line-input` (3:1 or more on every surface); `--st-line` and `--st-line-strong` are for decorative rules and dividers only. `button[type=submit]` and `.st-primary` are filled with the accent.

## Walls

- Files `/theme/walls/<id>-day.svg` and `<id>-lamplight.svg`; list with names and descriptions in `/theme/walls/walls.json` (`certosina` default, `spina`, `cubi`, `graticola`, `intonaco`, `ottagoni`).
- Easiest: put `class="st-wall" data-wall="<id>"` on the element that shows the wall (the room). walls.css picks the right file for the current theme through `--st-wall-image`. Or set the background yourself: `background: var(--st-wall) url(/theme/walls/<id>-<theme>.svg) repeat;`.
- Do not scale the tiles (they are drawn on whole pixels). Do not put text straight on a wall; put it on a surface or a `--st-shelf` plate.

## The cornice (top bar)

- Height 38 px, full width, above everything else on the desktop. Background `--st-cornice`, text `--st-cornice-ink`.
- Its bottom edge is a moulding: `box-shadow: 0 1px 0 var(--st-inlay-light), 0 2px 0 var(--st-inlay-dark), var(--st-shadow-2);`.
- Left: the mark (`/theme/icons/studiolo.svg`, 20 px) and the brand "Studiolo" in display small caps, `--st-text-l`, letter-spacing 0.14em. Then the room tabs (Study, Workshop, Library): UI face `--st-text-m`; the current room gets `--st-cornice-ink` text with a 2 px accent underline at the cornice bottom (`box-shadow: inset 0 -2px 0 var(--st-accent)`), the others `color-mix(in srgb, var(--st-cornice-ink) 72%, transparent)`.
- Right: the Commonplace box (Ctrl+K) as a quiet field: background `color-mix(in srgb, var(--st-cornice-ink) 10%, transparent)`, 1 px border `color-mix(in srgb, var(--st-cornice-ink) 22%, transparent)`, radius `--st-radius-s`, placeholder `--st-cornice-ink` at 65%, then the clock (UI face, tabular numbers) and the person's name.
- Cornice buttons: transparent, hover `color-mix(in srgb, var(--st-cornice-ink) 12%, transparent)`. Focus ring on the cornice and the shelf uses `outline-color: var(--st-cornice-ink)` (a deep day pigment does not show on dark walnut); everywhere else it is `--st-focus`.

## The window

- Panel: `background: var(--st-surface); color: var(--st-ink); border-radius: var(--st-radius-m); overflow: hidden;`
- Frame: `box-shadow: var(--st-inlay-ring), var(--st-shadow-2);` focused window `var(--st-inlay-ring), var(--st-shadow-3)`. No other border.
- Title bar: 34 px, `background: var(--st-titlebar); color: var(--st-titlebar-ink); border-bottom: 1px solid var(--st-line);` padding `0 var(--st-space-2) 0 var(--st-space-4)`.
- Title: display face, `--st-text-l`, weight 500, all-small-caps, `--st-tracking-caps`, ellipsis. Pattern "App — what" (e.g. "Commonplace — perspective.md"). Unfocused windows: title in `--st-ink-2`. Dirty documents: a small 6 px `--st-accent` dot before the title (not an asterisk).
- Controls on the right, 26 px square, `--st-radius-s`, glyphs in `--st-ink-2`: minimise, maximise, close. Hover: `--st-surface-2`; close hover `color-mix(in srgb, var(--st-danger) 14%, transparent)` with `--st-danger` glyph.
- Body: app content on `--st-surface`; toolbars inside apps sit on `--st-surface` with a `--st-line` bottom border; side panels and wells on `--st-surface-2`; hover rows `--st-surface-3` (day) which is also the raised colour for menus.
- Resize handle: invisible 6 px edges; the bottom-right corner may show three short diagonal lines in `--st-line-strong`.

## The shelf rail (dock)

- A slim rail along the bottom edge of the wall, like the shelf of an intarsia cupboard: height 52 px, centred, width fits its content, radius `--st-radius-l` at the top corners only, `background: var(--st-shelf); color: var(--st-shelf-ink); box-shadow: var(--st-inlay-ring), var(--st-shadow-2);`.
- Items: 36 px line-drawn app icons (`/theme/icons/apps/<id>.svg`) with no tile behind them; hover lifts 2 px (`--st-dur-1`) and shows the name in a small tooltip on `--st-surface` with `--st-shadow-2`. Running apps: a 4 px `--st-accent` lozenge (rotated square) under the icon; the focused app's lozenge is 6 px.
- Separator between pinned and running: a vertical inlaid line (1 px `--st-inlay-dark`, 1 px `--st-inlay-light`).

## The App Cabinet (all apps overlay)

- Opens over the room with `--st-scrim` behind it and a 220 ms fade. The cabinet itself is a large panel (max 920 px wide, `--st-radius-l`) on `--st-surface` with `var(--st-inlay-ring), var(--st-shadow-3)`, like the open doors of a cupboard.
- Header: "Cabinet" heading is not needed; a search field (autofocus) full width, then category shelves (Work, Create, Connect, Play, System) as h5-style labels: display small caps, `--st-text-s`, `--st-ink-2`, with an `<hr>`-style inlaid rule under each.
- Grid of compartments: 112 px cells, icon 40 px, name in UI face `--st-text-m` `--st-ink`, subtitle `--st-text-xs` `--st-ink-3`. Hover/keyboard focus: `--st-surface-2` cell with `--st-radius-m`; the selected cell gets `--st-accent-soft` and `--st-focus` ring. Arrow keys move, Enter opens, Escape closes.

## The lock card

- Full-screen: the current room's wall, darkened with `--st-scrim`. Centre: a card 340 px wide on `--st-surface`, `--st-radius-m`, `var(--st-inlay-ring), var(--st-shadow-3)`.
- Content: the time in the display face at `--st-text-xxl` weight 500 with tabular numbers, the date below in display small caps `--st-ink-2`, then the person's name (UI face `--st-text-l`), a password field and a filled accent "Unlock" button. Errors in `--st-danger` under the field, plain words.

## The sign-in page

- The default wall (`certosina`) in the current theme (Day if unknown), one parchment card 360 px wide: padding `--st-space-6`, `--st-radius-m`, `var(--st-inlay-ring), var(--st-shadow-3)`.
- The mark at 52 px, "Studiolo" as an h1 in the display face (`--st-text-xxl`, weight 500), a one-line welcome in `--st-ink-2`, labels in `--st-text-s` `--st-ink-2`, inputs full width, the filled accent submit button (34 px high), the switch to "Create an account" as an underlined link in `--st-accent`, the demo hint in `--st-text-s`. Already built this way in `studiolo.css` for the first-version classes.

## UI kit pieces (for os-frontend-2)

- **Menu / context menu:** `--st-surface-3` panel, `--st-radius-m`, `box-shadow: 0 0 0 1px var(--st-line), var(--st-shadow-2)` (no inlay: menus are tools, not furniture), padding `--st-space-1`. Items 28 px high, padding `0 var(--st-space-3)`, `--st-text-m`; hover/keyboard item `--st-accent` fill with `--st-accent-ink` text; shortcut hints right-aligned in `--st-ink-3` (`--st-accent-ink` on the active item); separators are 1 px `--st-line` with `--st-space-1` margin; danger items in `--st-danger`.
- **Dialog (confirm, prompt):** `--st-scrim` behind; panel 420 px max on `--st-surface`, `--st-radius-m`, `var(--st-inlay-ring), var(--st-shadow-3)`; title in the display face `--st-text-xl` weight 500; body `--st-ink-2`; buttons right-aligned, primary last (filled accent), destructive primary filled with `--st-danger` and `--st-surface-3` text. Enter confirms, Escape cancels.
- **Toast:** bottom-right above the shelf, 320 px, `--st-cornice` background with `--st-cornice-ink` text (it reads as a brass plate on the wall in both themes), `--st-radius-m`, `--st-shadow-2`, a 3 px left edge in the state colour (`--st-ok`, `--st-warn`, `--st-danger`, `--st-info`); an action button as a `--st-cornice-ink` underlined link. Leaves after 5 s unless hovered.
- **Tooltip:** `--st-ink` background with `--st-surface` text, `--st-text-s`, `--st-radius-s`, 400 ms delay.
- **Tabs inside apps:** UI face `--st-text-m`, `--st-ink-2`; the current tab `--st-ink` with a 2 px `--st-accent` underline; a 1 px `--st-line` under the whole row.
- **Segmented control / toggle group:** `--st-surface-2` track, `--st-radius-m`; the chosen segment `--st-surface-3` with `--st-shadow-1` and `--st-ink`.
- **Lists and sidebars:** rows 30 px, hover `--st-accent-soft`, selected `--st-accent` fill with `--st-accent-ink` (focused window) or `--st-surface-2` with `--st-ink` (unfocused window). Group headings in display small caps `--st-text-s` `--st-ink-2`.
- **Empty states:** centred, a 48 px line icon at 60% opacity, one sentence in the display face `--st-text-l` (`--st-ink-2`) saying what is missing and one primary action. No illustrations of people, no "coming soon".
- **Badges / counts:** `--st-accent` fill, `--st-accent-ink` text, `--st-text-xs`, weight 700, height 18 px, fully rounded.

## Icons

- The mark (`icons/studiolo.svg`): an eight-point certosina star, each ray split into light maple and dark pear, a lapis boss in the centre, on a walnut tile with an inlaid maple line. Reads at 16 px as a star on a dark square.
- App icons (`icons/apps/<id>.svg`, made by the design seats): line drawings of study objects on a 24 px grid with a 1.5 px stroke and no tile behind them. They are loaded as images, so `currentColor` does not reach them: draw them in fixed walnut (`#4a3220`) with maple and pigment fills, which read on both the parchment and the dark shelf.

## Contrast (WCAG AA, measured)

Run `node` on `tokens.css` or open the guide; the "Pigments" sheet measures live. Lowest values: day `--st-ink-3` on `--st-surface-2` 5.27:1, lamplight `--st-ink-3` on `--st-surface-3` 5.10:1, lowest accent case day ochre on `--st-surface-2` 5.11:1. Full table in the card report.
