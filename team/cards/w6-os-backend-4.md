# Card w6-os-backend-4: the library, the pictures and the music

- Seat **os-backend-4** (server and data). Port **18105**. Worktree `/projects/sandbox/wt/os-backend-4`, branch `os-backend-4/w6` (fresh from `main`).
- **Deadline 06:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 06:40 stop, commit, report.
- Read `PLAN.md`, `team/TEAM.md` (seed rules in "Building an app"), `server/routes/seed.js`, `server/routes/fs.js` (header).

## Goal
Three apps come next: Lectern (a reader), Loggia (photos) and Cantoria (a music player). They need real, legally reusable content in every new account, so the demo looks alive. Content goes in the seed folders of those apps (the app seats have not started on them yet, so you will not collide): `web/apps/lectern/seed/files/Library/`, `web/apps/loggia/seed/files/Pictures/`, `web/apps/cantoria/seed/files/Music/`.

## Build
P1 **Library:** 5 or 6 public-domain books from Project Gutenberg, converted to clean Markdown (one `#` title, `##` chapters, front matter with title, author, year and source as a short header paragraph; remove the Gutenberg licence header and footer, which their licence allows for public-domain texts, and credit Project Gutenberg). Choose books that suit a Renaissance study, for example Machiavelli's *The Prince* (#1232), Benvenuto Cellini's *Autobiography* (#4028, or a long excerpt), Dante's *Inferno* in Longfellow's translation (#1001), Shakespeare's *Sonnets* (#1041), Aesop's *Fables* (#21 or #11339), Vasari's *Lives* (one volume, or the lives of Leonardo, Raphael and Michelangelo). Keep the library under 4 MB in total.
P1 **Pictures:** 8 to 10 public-domain paintings and objects, downloaded from Wikimedia Commons (PD-Art; send a proper User-Agent) or The Metropolitan Museum's Open Access collection (CC0), as JPEGs about 1600 px on the long side, under 500 KB each. Choose for the theme: Antonello da Messina's *St Jerome in his Study*, Carpaccio's *Vision of St Augustine*, the Gubbio studiolo intarsia at the Met (CC0), Botticelli's *Primavera* or *Birth of Venus*, Leonardo's *Lady with an Ermine*, Raphael's *School of Athens*, Dürer's *St Jerome in his Study*, Piero della Francesca's *Federico da Montefeltro*. Use descriptive file names ("Antonello da Messina - St Jerome in his Study.jpg").
P1 **Music:** Cantoria needs tracks, and we may not ship recordings we cannot license. Write a generator, `server/tools/compose.mjs` (Node, no dependencies), that synthesises 4 or 5 short pieces (40 to 70 s each) in the style of Renaissance dances (a pavane, a galliard, a saltarello, a basse danse), with plucked-string and recorder-like voices, written as 22.05 kHz mono 16-bit WAV files into `web/apps/cantoria/seed/files/Music/`. Each file carries a title and artist ("Studiolo Consort") in a WAV `LIST/INFO` chunk. Commit the generated files (under 8 MB total) and the generator.
P1 **Credits:** a `CONTENT.md` next to each seed folder listing every item with its source URL and licence, and a ready block for CREDITS.md in your report.
P2: `POST /api/fs/send { path, to }` that copies one of my files into another user's `/Downloads` and notifies them ("Bianca sent you ..."), with tests; Cabinet can offer "Send to..." later.

## Test
Start the server on your port with a fresh `DATA_DIR` and check in the real browser as demo (with `agent-browser eval` and by opening `/api/fs/read?path=...` URLs) that a new account has the books, the pictures (they display) and the music (the WAV plays in an `<audio>` element: check `duration` and that `play()` resolves). Run `node --test 'tests/api/*.test.mjs'` and fix any test your seeds break (for example size assumptions), without weakening what the test protects.

## Report
Fill in the Report section and commit: what you added, the CREDITS block, sizes, anything you could not get.

## Report
(filled in by os-backend-4, 06:25 UTC. Every P1 item is done and P2 is done with tests.)

### What I added
- **Library** (`web/apps/lectern/seed/files/Library/`, 6 books, 2,349,698 bytes): *The Prince* (Marriott, with introduction, 33 `##` sections), *Inferno* (Longfellow, 34 cantos titled with their contents line), *Shakespeare's Sonnets* (154), *Three Hundred Aesop's Fables* (Townsend, 316 sections with preface, life and footnotes), *The Autobiography of Benvenuto Cellini* (Symonds, complete, Book One and Two chapters), and Vasari's *Lives*, Volume IV (de Vere; 20 Lives including Leonardo, Giorgione, Correggio, Bramante and Raphael, without illustration captions and index). The converter keeps one `#` title, puts a short italic header paragraph under it (author, dates, translator, Project Gutenberg URL), turns chapters into `##`, joins prose paragraphs and keeps verse line by line with CommonMark hard breaks (two trailing spaces). It removes the Gutenberg header, footer, contents lists and Aesop's index.
- **Pictures** (`web/apps/loggia/seed/files/Pictures/`, 9 JPEGs, 3,941,276 bytes, each between 349 and 482 KB): Antonello *St Jerome*, Carpaccio *Vision of St Augustine*, Botticelli *Primavera* and *Birth of Venus*, Leonardo *Lady with an Ermine*, Raphael *School of Athens*, Dürer *St Jerome* (NGA, CC0, greyscale), Piero *Federico da Montefeltro*, and the Met's Gubbio studiolo (CC0). Each is resized to 1600 px on the long side with Pillow (Lanczos).
- **Music** (`web/apps/cantoria/seed/files/Music/`, 4 WAVs, 7,818,738 bytes): `01 Pavana La Studiola` (49.0 s), `02 Gagliarda del Duca` (42.7 s), `03 Saltarello di Urbino` (42.4 s), `04 Bassa danza La Gubbiese` (43.1 s). Each is 22.05 kHz mono 16-bit. The `LIST/INFO` chunk holds INAM title, IART "Studiolo Consort", IPRD "Dances for the Studiolo", IGNR, ICRD, ITRK, ICMT and ISFT.
- **`server/tools/compose.mjs`** (Node, no dependencies, about 1.4 s to run). The four pieces are original compositions written in the file as notes and chords: AABB strains, with divisions (running notes) improvised on the repeats. The voices are a Karplus-Strong lute, a plucked bass, recorders (with breath, chiff, vibrato and a pitch scoop), a tabor in the galliard and saltarello, a tenor cantus firmus in the basse danse, and a small Schroeder room reverb. Tuning is quarter-comma meantone. Output is deterministic, and a test checks that it rewrites the committed files byte for byte.
- **Credits**: `web/apps/{lectern,loggia,cantoria}/seed/CONTENT.md` list every file with its source URL, licence and size.
- **P2 `POST /api/fs/send { path, to }`** (`server/routes/fs.js`, documented in the header). `to` is a username or user id. The copy lands in the recipient's `/Downloads`, which is recreated if missing, under a free name like `Plan (2).txt`, and never overwrites. The recipient gets the notification "<sender> sent you <file>", whose action opens `{ app: 'cabinet', args: { path } }`, plus `fs.changed`.
  - **Recipient's quota:** a send that does not fit is refused before anything changes (413 `quota`, "<name> has no room left for this file."). The recipient also gets a warning, "<sender> tried to send you <file>", so nobody can quietly probe their free space.
  - **Privacy:** the response is only `{ to: { id, username, displayName }, size }`, so the sender learns nothing about the recipient's files: not the chosen name, and not whether their Downloads is a file (409 `undeliverable`, "<name> cannot receive this file right now.").
  - **Other errors** are plain sentences: `no_user` 404, `self` 400, `bad_recipient` 400, `is_dir` 400, a missing file 404, a bad path 400.
  - **Review:** an independent review found these two privacy problems and both are fixed. It confirmed the WAV structure and that the test changes are not weaker.

### Decisions
- I put `CONTENT.md` in `seed/`, next to `files/`, and not inside `seed/files/`, because everything under `files/` is copied into every account. A test checks this.
- I made 4 tracks, not 5, because 5 tracks of at least 40 s at 22.05 kHz 16-bit come to at least 8.8 MB, over the 8 MB cap.
- I used Aesop #21 (Townsend, 300 fables). I kept Cellini complete (1.0 MB) because the total still fits well under 4 MB.
- The Piero file shows Federico's panel only, so I named it for him.
- **Test changes, without weakening them.** In `tests/api/fs.test.mjs`, the 3 MB quota was smaller than the new seeds. It is now `SEED_BYTES + 3 MB`, where `SEED_BYTES` is the size of all `web/apps/*/seed/files`, so the limit test still fills exactly 3 MB. "Seeded files are counted" is stricter: it now checks `used >= SEED_BYTES`. The isolation test searched Bob's files for "treasure" and "secret" and expected nothing, but the books contain both words. It now proves that Alice finds her own file and that Bob gets exactly Alice's results minus that file.

### Verified
- `node --test 'tests/api/*.test.mjs'`: 56/56 pass, including the new `tests/api/fs-send.test.mjs` (8 tests on port 18105, including the full-recipient case with a small quota). `node --test 'tests/unit/*.test.mjs'`: 85/85 pass, including the new `tests/unit/seed-content.test.mjs` (4 tests: sizes, clean Markdown, JPEG dimensions, WAV format and tags, every file credited, generator byte-identical).
- All 6 books were rendered with the vendored `marked` (GFM). They produce only headings, paragraphs and blank space, with no code blocks, lists or raw HTML, and verse comes out as `<br>` line breaks: 3,124 in the Inferno, 2,001 in the Sonnets and 177 in Cellini's poems.
- `tests/e2e/smoke.sh 18105` printed SMOKE PASS and `tests/e2e/easel.sh 18105` printed EASEL PASS, both with the new seeds.
- **Real browser, fresh `DATA_DIR`, signed in as demo:**
  - `/api/fs/list` shows the books, 9 JPEGs and 4 WAVs, and `/api/fs/read` serves the Inferno as `text/markdown`. A final check at 06:24 listed all 6 books and served the Vasari.
  - Every picture decodes at its expected size.
  - An `<audio>` element for the Pavana reported `duration` 49, `play()` resolved, and `currentTime` was 2.57 s after 2.5 s. All four tracks load their metadata (49.00, 42.74, 42.38, 43.15 s).
  - Cabinet's Preview shows the School of Athens at 1600 × 1242 and plays the Saltarello (0:42). `agent-browser errors` was empty.
- Screenshots in `/projects/sandbox/ops/shots/os-backend-4/`: `music-playing.png`, `picture-antonello.png`, `book-sonnets.png`, `cabinet-pictures.png`, `cabinet-preview-picture.png`, `cabinet-preview-music.png`, `picture-carpaccio.png`, `book-vasari.png`. A last fresh-start check at 06:22 decoded all 9 JPEGs at their sizes, Carpaccio at 1600 × 1072, and played the Bassa danza (43.15 s, `play()` resolved).

### Proposed feature lines
## Cabinet
- Sample paintings: open Cabinet, click Pictures, press Preview, then click "Raphael - The School of Athens.jpg"; the fresco appears in the preview pane.
- Sample music: open Cabinet, click Music, press Preview, click "03 Saltarello di Urbino.wav" and press play in the preview pane; a 42-second Renaissance dance plays.
- Sample books: open Cabinet and click Library; six public-domain books are listed (Machiavelli, Dante, Shakespeare, Aesop, Cellini, Vasari).

### CREDITS block (ready to paste into CREDITS.md)
```
## Sample content

| What | Used for | License | Where |
|---|---|---|---|
| Six books from [Project Gutenberg](https://www.gutenberg.org): Machiavelli, *The Prince* (tr. W. K. Marriott, [#1232](https://www.gutenberg.org/ebooks/1232)); Dante, *Inferno* (tr. H. W. Longfellow, [#1001](https://www.gutenberg.org/ebooks/1001)); Shakespeare, *Sonnets* ([#1041](https://www.gutenberg.org/ebooks/1041)); *Three Hundred Aesop's Fables* (tr. G. F. Townsend, [#21](https://www.gutenberg.org/ebooks/21)); *The Autobiography of Benvenuto Cellini* (tr. J. A. Symonds, [#4028](https://www.gutenberg.org/ebooks/4028)); Vasari, *Lives of the Most Eminent Painters, Sculptors and Architects*, Vol. IV (tr. G. du C. de Vere, [#28420](https://www.gutenberg.org/ebooks/28420)) | Lectern's sample Library, converted to Markdown | Public domain (US); Gutenberg licence header and footer removed | `web/apps/lectern/seed/files/Library/`, sources in `web/apps/lectern/seed/CONTENT.md` |
| Seven paintings from [Wikimedia Commons](https://commons.wikimedia.org): Antonello da Messina, Carpaccio, Botticelli (2), Leonardo, Raphael, Piero della Francesca | Loggia's sample Pictures, resized to 1600 px | Public domain (PD-Art) | `web/apps/loggia/seed/files/Pictures/`, file pages in `web/apps/loggia/seed/CONTENT.md` |
| Albrecht Dürer, *St Jerome in his Study* (1514), [National Gallery of Art](https://www.nga.gov) image via Wikimedia Commons | Loggia's sample Pictures | CC0 1.0 (NGA Open Access) | as above |
| *Studiolo from the Ducal Palace in Gubbio* (about 1478–82), [The Metropolitan Museum of Art](https://www.metmuseum.org/art/collection/search/198556), Rogers Fund 1939 | Loggia's sample Pictures | CC0 1.0 (The Met Open Access) | as above |
| Four Renaissance-style dances by the Studiolo team, synthesised by `server/tools/compose.mjs` | Cantoria's sample Music | Team's own work (no outside material) | `web/apps/cantoria/seed/files/Music/` |
```

### Known problems and requests
- **Only new accounts get these seeds.** Seeding runs on `user:created`, so accounts in an existing data folder do not get the new files. The demo server needs a fresh `DATA_DIR`, or the demo account must be recreated.
- Each account now starts with about 14.1 MB of sample files (books 2.35 MB, pictures 3.94 MB, music 7.82 MB). `/api/fs/usage` reports 14,125,162 bytes for a fresh demo account.
- **Request to the Cabinet seat:** add "Send to…" on a file, calling `POST /api/fs/send { path, to }`. Take people from `/api/users` and show the server's error text as it is.
- **Request to the Loggia and Cabinet seats:** `/api/fs/thumb` returns the full picture (no resizing). Lazy-load grid thumbnails, or ask a server seat for real resizing; 9 pictures are about 3.9 MB.
- **Request to the Lectern seat:** render with the vendored `marked`. `##` headings are the chapters, verse uses two trailing spaces for line breaks, and the italic paragraph under the title is the book's front matter.
- **Request to the Cantoria seat:** read titles from the WAV `LIST/INFO` chunk (INAM, IART, IPRD, ITRK). `tests/unit/seed-content.test.mjs` has a 30-line parser to copy. File names start with the track number.
- `/api/fs/send` has no rate limit, so a user could fill someone's Downloads with copies (the same exposure as Letters attachments).
