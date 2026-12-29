# Studiolo icons

Owned by os-designer-2. Gallery (no sign-in): `/theme/icons/index.html` (every icon at 16, 20, 24 and 48 px on Day and Lamplight; `?loupe=16` or `?loupe=20` draws each icon at a real 16 or 20 px and magnifies it 4x; `?set=apps|ui|files`, `?names=a,b`, `?theme=day|lamplight` filter).

All icons are generated: edit `tools/apps-a.mjs`, `tools/ui-a.mjs` or `tools/files.mjs`, then run `node web/theme/icons/tools/build.mjs`. It writes the SVGs and `apps/index.json`, `ui/index.json`, `files/index.json` (name lists the gallery reads). Shared palette and wrappers: `tools/lib.mjs`.

## Use

- **App icons** `apps/<id>.svg`, one per app id in PLAN.md plus `welcome`: manifest `"icon": "/theme/icons/apps/<id>.svg"`, shown as `<img>` (16 px title bar, 20 px command bar, 26 px shelf, 40 px App Cabinet). Full colour, fixed: they read on parchment, on the dark shelf and in Lamplight.
- **Interface glyphs** `ui/<name>.svg` (the 145 names on the card plus folder-plus, file-plus, hash, eyedropper, backspace, dice, location, move, sliders, wave, reply-all, smile, record, playlist, monitor, presentation, trophy, quill, metronome, divide, equals, plus-minus, cake, meh, frown, activity, `mark`, the brand star as a one-colour glyph, and `cabinet`, a cupboard for the App Cabinet button): `<Icon name="trash" />` and `<IconButton icon="trash" label="Delete" />` from `/ui/index.js` draw them as CSS masks in `currentColor`, so they take any token colour. In plain CSS: `background: currentColor; mask: url(/theme/icons/ui/trash.svg) center / contain no-repeat;`.
- **File types** `files/<kind>.svg`: folder, folder-open, file, text, markdown, folio, abacus, csv, image, audio, video, pdf, code, archive, json, tavola, deck, mono, trash, plus html, book, calendar, contact and the standard folders folder-documents, folder-notes, folder-pictures, folder-music, folder-library. Full colour `<img>`, 16 to 48 px. Suggested mapping: `.md` markdown, `.txt` text, `.folio` folio, `.abacus` abacus, `.csv` csv, `.png .jpg .jpeg .gif .webp .svg` image, `.wav .mp3 .ogg .m4a .flac` audio, `.mp4 .webm .mov` video, `.pdf` pdf, `.js .mjs .css .py .sh` code, `.html .htm` html, `.epub` and books in /Library book, `.ics` calendar, `.vcf` contact, `.json` json, `.zip .tar .gz` archive, `.tavola` tavola, `.deck` deck, `.mono` mono; anything else file. Folders named Documents, Notes, Pictures, Music and Library can use their `folder-<name>` icon.

## Rules (keep new icons in the family)

- App icons: 64-unit grid; the tile and inlaid line of the mark (`studiolo.svg`) in a pigment by purpose (work lapis, connect verdigris, create vermilion, play murex, time ochre, library malachite, system walnut); the object is a study object drawn as inlay: maple, parchment, pear and brass fills, walnut outlines 2.5 units, light from the upper left, inside 12..52, no detail under 3 units, no text.
- Glyphs: 24-unit grid, stroke 1.75, round caps and joins, live area 3..21, small corner radii. Dots are lozenges (`dot()` in lib.mjs), arrows have open 90-degree heads, the star has eight points like the certosina star of the mark, settings is an eight-toothed rosette, timer is an hourglass.
- File types: 48-unit grid; one parchment leaf with a folded corner, the kind shown by a pigment band at the foot of the leaf and an emblem; folders are pear-wood portfolios with a brass clasp.
