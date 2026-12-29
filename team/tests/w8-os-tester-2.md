# w8-os-tester-2: Cantoria, Monochord, Diario and Rubrica lines, tested in a real browser

- Tester: os-tester-2, 07:24 to 08:06 UTC, 2026-12-29. Build: `main` at 2073f16 (branch `os-tester-2/w8`), `node server/index.js` with a fresh `DATA_DIR` for every run, agent-browser at 1440x900, browser zone UTC.
- Accounts: demo / demo in two sessions per app, plus a new account made with "Create an account" (otto, or ottavia for Diario).
- Method: real clicks, double-clicks, right-clicks and pointer drags (`mouse move/down/up`), real keys (`press`, one press per character for all typed text). `eval` only read state (DOM text, input values and carets, `audio.currentTime`, canvas pixels, the data and files APIs). Native `<select>` fields (Monochord Mode and Root) were set with `agent-browser select`.
- Ports: 18115, 18215, 18315, 18415 (one run at a time). Scripts and logs: `/projects/sandbox/ops/os-tester-2/w8/` (`c1.sh` Cantoria, `m1.sh` Monochord, `d1.sh` Diario, `r1.sh` Rubrica, `f1.sh`, `s1.sh` and `x1.sh` re-checks, matching `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-2/w8/` (`c-*`, `m-*`, `d-*`, `r-*`, `f-*`, `s-*`, `x-*`). `agent-browser errors` was empty in every session of every run.
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line contains only what I reproduced. **FAIL** = could not be reproduced as written here; the line is left out.

**Totals: 46 PASS, 4 REWORD, 1 FAIL** (Cantoria 10 / 1 / 1, Monochord 12 / 1 / 0, Diario 13 / 0 / 0, Rubrica 11 / 2 / 0). The one FAIL is Cantoria's media keys, which cannot be pressed here; it is not a proven app bug. Judge checks: 6 PASS, 0 FAIL (each across all four apps).

## Cantoria (w7-os-frontend-4)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Music library | PASS | c-01-library | App Cabinet > Cantoria: Bassa danza La Gubbiese 0:43, Gagliarda del Duca 0:42, Pavana La Studiola 0:49, Saltarello di Urbino 0:42, all "Studiolo Consort" / "Dances for the Studiolo". |
| 2 | Artists and Folders | PASS | c-02..c-05 | Artists > Studiolo Consort and Folders > Music each listed the 4 songs. |
| 3 | Sort and filter | PASS | f-c-time-reversed, c-07-filter-gag | Time: 0:42, 0:42, 0:43, 0:49; again: 0:49 … 0:42. "gag" left only Gagliarda del Duca. |
| 4 | Play and seek | PASS | c-08-playing, c-09-seek75 | Double-click Pavana: 0:01, then 0:04; a click at 75 % of the bar gave 0:38 of 0:49. |
| 5 | Player keys | REWORD | c1.log, s-c-shift-right | Space paused and played; Right 40.4 → 46.0 s, Left 46.2 → 41.8 s; Shift+Right Bassa danza → Gagliarda. **Shift+Left more than 3 s into a song restarts it (1.2 s, same song); only a second press goes to the previous song.** On the last song of the list Shift+Right does nothing. |
| 6 | Shuffle and repeat | PASS | c-11-shuffled-queue, f-c-repeat-one | Shuffle on: Queue showed the rest in a new order; off restored it. Repeat: Repeat all, Repeat one (a small 1 on the button), Repeat off. |
| 7 | Queue | PASS | c-13-row-menu, c-14-queue-dragged, c-15-queue-removed | Right-click menu: Play / Play next / Add to queue / Add to playlist. Both landed in Queue; a drag by ⋮⋮ moved the last row up; × removed a row. |
| 8 | Playlists | PASS | c-16-playlist-made, c-17-playlist-after-reload | Click + Shift+Down selected 2; Playlist > New playlist… (name field pre-selected), "Evening dances" + Enter. After a reload: "Evening dances 2" with both songs. |
| 9 | Edit a playlist | PASS | c-19..c-23 | Drag reordered the two songs; right-click > Remove from playlist left 1; Rename > "Late dances"; Delete asked "Delete “Late dances”?" and removed it. |
| 10 | Now playing | PASS | c-10-now-playing | Panel: Bassa danza La Gubbiese / Studiolo Consort / Dances for the Studiolo; visualiser pixels changed between reads (11,878 → 13,191 painted, peak 0.94 → 0.96). |
| 11 | Open a song file | PASS | f-c-from-cabinet, m-18-cantoria-plays | Cabinet > Music, double-click "03 Saltarello di Urbino.wav": "Cantoria — Saltarello di Urbino", playing at 3.2 s. Monochord's toast Play gave "Cantoria — My tune". |
| 12 | Media keys | FAIL | c1.log | Not reproducible here: `press MediaPlayPause` / `MediaTrackNext` changed nothing (hardware media keys go through the OS). `navigator.mediaSession` did hold "Bassa danza La Gubbiese / Studiolo Consort / playing". Left out; please try by hand. |

## Monochord (w7-os-frontend-4)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Sample song | REWORD | m-01-start, m-02-sample-loaded, m-03-sample-playing | Loaded Dorian, root D, 112 BPM, song A A B A. **It also has recorder notes** (lute 17, recorder 6, viol 10, bell 8, tabor 6). Play: playhead 7 → 12 → 2, button "Stop". Sound not heard here. |
| 2 | New song | PASS | m-04-new-prompt, m-05-new-song | "New" (start screen: "New song") asks with "Untitled song" selected; "My tune" + Enter gave "Monochord — My tune.mono" and /Documents/My tune.mono (3,132 B). |
| 3 | Step grid | PASS | m-06-grid | 3 clicks = 3 notes, a 4-cell drag = 7, clicking a lit cell = 6. |
| 4 | Voices and drum | PASS | m-07-recorder | Recorder: own grid with 6 lute lozenges; Tabor row took 2 hits. |
| 5 | Mode and root | PASS | m-08-phrygian | Rows D′ C B A G F E D became E′ D C B A G F E. |
| 6 | Play, tempo and swing | PASS | m-09-tempo-swing | Playhead 5 8 11 14 2 5; tempo 96 → 98 → 97; Swing dragged to 34 % while playing. |
| 7 | Mixer | PASS | m-10-mixer | Lute 0.8 → 0.28, speaker → "Unmute Lute", Master 0.8 → 0.38, all saved in the file. Levels not heard here. |
| 8 | Patterns and song order | PASS | m-11-song-A, m-12-song-B | +B made "A B"; Song + Play lit chip A, then B. |
| 9 | Copy and clear | PASS | m-15-clear-confirm | Edit: Copy A to B / C / D, Clear pattern A. Copy A to C gave C 9 notes; "Clear pattern C" + confirm emptied it (the item names the current pattern). |
| 10 | Play live | PASS | m1.log, f-m-space | A S D F G H J K lit 8 different rows, low to high. Space started (playhead 4 → 9, "Stop") and stopped. Once (m1.log) Space right after the live keys did not start; it did in the re-check. |
| 11 | Autosave | PASS | m-14-after-reload | "Saved"; after a reload: 9 notes, tempo 97, song order A B. |
| 12 | Changed elsewhere | PASS | x-m-conflict, x-m-kept | Re-check (x1.log): a second session restored the same song window. A note changed in the first session saved; a note changed in the second then gave "This song was changed somewhere else since you opened it." with Load the other version and Keep mine; Keep mine saved. (First try, m-16: the App Cabinet had opened a second Monochord window on top, so my clicks missed.) |
| 13 | Export WAV | PASS | m-17-export-toast, m-18-cantoria-plays | Toast "Exported “My tune.wav” to Music (7 s). Play" (1,296,408 B); Play opened "Cantoria — My tune" by Demo, playing at 3.2 s. |

## Diario (w7-os-frontend-6)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Today's page | PASS | d-01-today | "Tuesday, December 29, 2026", prompt "What are three things you are grateful for right now?", footer text exact. |
| 2 | Autosave | PASS | d-02-saved, d-03-after-reload | "Unsaved changes" while typing, "Saved" by 1.5 s; text there after a reload. |
| 3 | Mood | PASS | d-04-mood-good, d-05-mood-cleared | Good filled with the accent (rgb 42,77,140 = #2a4d8c), saved as 4; a second click cleared it. |
| 4 | Tags | PASS | d-06-tag | "work" + Enter became a chip; saved. |
| 5 | Markdown | PASS | d-07-read | Read rendered `<h1>A good day</h1>` and `<strong>lemon tree</strong>`; Write came back. |
| 6 | Past days | PASS | d-08-yesterday | Left arrow: Monday, December 28; right arrow and Today came back; "Next day" disabled on today; Alt+Left worked. |
| 7 | Heatmap | PASS | d-09-heat-yesterday | Two squares (Dec 28: 8 words, Dec 29: 9 words); clicking opened that day. |
| 8 | Stats | PASS | d-10-stats | Entries 2, Current 2 days, Longest 2 days, Words this month 17, Average mood 3.5 · Good, 2 bars. |
| 9 | Search | PASS | d-11-search-word, d-12-search-open | "lemon", "#work" and "petrarch" each gave 1 hit with date and snippet; a click opened it. |
| 10 | Export | PASS | d-13-export-dialog, d-14-export-toast, d-15-export-opened | "Exported 2 entries to /Documents/Diario 2026-12-29.md." Open gave "Commonplace — Diario 2026-12-29". |
| 11 | Private journal | PASS | d-23-signed-out, d-24-ottavia | Mark menu > Sign out, Create an account "ottavia": empty page, no squares, Entries 0; server `[]`. |
| 12 | Commonplace search | PASS | d-16-ctrlk | Ctrl+K "lemon": group "Diario" with "Tuesday, December 29, 2026" and the snippet. ottavia saw no Diario group (d-25). |
| 13 | Changed elsewhere | PASS | x-d-notice, x-d-banner, x-d-kept | Re-check (x1.log): while the first session typed, the second added " S2" and saved. The first showed "This page was changed in another window." and kept its text; when it stopped: "… Your words are still here and not saved." with Keep mine / Load the other version. Keep mine saved the first session's text on the server. (First try missed: Commonplace was on top.) |

## Rubrica (w7-os-frontend-6)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Contacts | PASS | r-01-list | 8 contacts: Isabella d'Este, Leonardo da Vinci, then Aldo … Sofonisba A to Z. |
| 2 | New contact | PASS | r-06-form-filled, r-07-added | Birthday typed as digits after clicking the field (1474-04-21). "Giulia Farnese" selected; "Rome 1" under Groups. |
| 3 | Emblem | PASS | f-r-emblem | Emblem quill on Aldo Manuzio; the avatar shows the quill. |
| 4 | Edit | PASS | r-10-after-reload | 06 6889 1474 → 06 1111 2222, still there after a reload. |
| 5 | Delete with Undo | PASS | r-12-deleted, r-13-undone | "Deleted Giulia Farnese. Undo"; Undo brought her back. |
| 6 | Favourites | PASS | r-11-favourite | The star moved Giulia to the top; Favourites 2 → 3. |
| 7 | Search | REWORD | r-04-search | "leo", "cremona" (email) and "painters" narrowed the list. I did not try a phone number, so the corrected line leaves it out. |
| 8 | Groups | PASS | r-03-painters | Leonardo da Vinci, Sandro Botticelli, Sofonisba Anguissola. |
| 9 | Upcoming birthdays | PASS | r-02-birthdays | Caterina Tomorrow, Isabella In 5 days, then 19, 33, 48 days; Marsilio (120 days) not listed. |
| 10 | People on this Studiolo | PASS | r-15-letter-lorenzo, r-16-letter-bianca-letters-open, r-17-salon-bianca | Write a letter: Letters with "New letter" To Lorenzo Ghiberti. **With Letters already open, Write a letter to Bianca opened a new letter to her too (the fix works).** Message: "Salon — Bianca Visconti". |
| 11 | vCard export | PASS | r-19-export-dialog | "Exported 1 contact to /Documents/Giulia Farnese.vcf."; Export all: "Exported 10 contacts to /Documents/Contacts.vcf." |
| 12 | vCard import | REWORD | f-r-imported, f-r-import-again | Leonardo's exported .vcf, double-clicked after deleting him: "Imported 1 contact." with email, phone, birthday, notes and groups; again: "Imported 0 contacts; 1 already in your contacts." I did not check an address; the emblem does not come back (vCard has none). |
| 13 | Add a resident | PASS | r-18-resident-added | Lorenzo Ghiberti became a contact with Edit, Write a letter, Message. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | Second account sees nothing | PASS | c-26-otto, m-19-otto, d-24-ottavia, r-25-otto | otto: no playlists; only La Monocorda.mono; the 8 seeded contacts. ottavia: empty journal. |
| J2 | Same account, second session | PASS | c-18, m1.log, d-17, r-22 | Same playlist and songs; same song file; today's entry with mood; the same 9 contacts. |
| J3 | Typing slowly | PASS | c-24-slow-filter, f-d-slow, f1.log | 1 key per second: Cantoria Filter while playing ("saltarello", caret 10); Diario mid-line with saves between keys ("PlantedXYZ12 …", caret 12); Rubrica address field (caret at the end). Monochord's name field: "Slow", caret 4. |
| J4 | Escape while editing | PASS | f-d-slow, f-r-escape | Diario kept the text. Rubrica's first Escape asks to discard, the second keeps the form and text. Cantoria Filter and Monochord's New prompt: Escape clears or cancels, as a search box or dialog does. |
| J5 | Later edits saved | PASS | c1.log, m-14, f-d-reopened, f1.log | Rename after creation survived closing Cantoria; Monochord notes survived a reload; Diario " more" survived closing; Rubrica's address edit survived closing. |
| J6 | Local time | PASS | d1.log, r-02-birthdays | Zone UTC: Diario's heading and export name match the local date; Caterina's birthday (Dec 30) shows "Tomorrow". |

## Bugs found (worst first)
1. No line failed because of an app bug. The nearest: Cantoria's **Shift+Left restarts the song** once it has played over 3 s; only a second press goes to the previous song (the corrected line says so).
2. Monochord: once, Space right after the A–K live keys did not start playback (m1.log); in the re-check it did. Please try by hand.
3. Monochord is not single-window: with a song window already open (restored in a second session), the App Cabinet opens a second Monochord window on top.
4. Not reproduced here, please try by hand: media keys (Cantoria), a phone-number search in Rubrica, the address in a vCard import.

## Final lines for FEATURES.md (all reproduced as written)

```
## Cantoria
- Music library: open Cantoria from the App Cabinet and Songs lists the four seeded dances with title, artist "Studiolo Consort", album "Dances for the Studiolo" and length.
- Artists and Folders: click Artists (or Folders) in Cantoria's sidebar and choose "Studiolo Consort" (or "Music") to see only those songs.
- Sort and filter: click the Time column head (click again to reverse), or type "gag" in Filter songs and only "Gagliarda del Duca" stays.
- Play and seek: double-click "Pavana La Studiola", watch the time count up, then click three quarters along the seek bar and playback jumps there.
- Player keys: with Cantoria focused, Space pauses and plays, Right and Left jump 5 seconds, Shift+Right goes to the next song, and Shift+Left goes back to the start of the song (press it again for the previous song).
- Shuffle and repeat: while a song plays click Shuffle and open Queue to see the rest in a new order; click Repeat to cycle Repeat all, Repeat one (shows a 1) and off.
- Queue: right-click a song and choose Play next or Add to queue, open Queue in the sidebar, drag a row by its ⋮⋮ handle to a new place, and remove one with ×.
- Playlists: click a song, press Shift+Down to select the next one too, choose Playlist > New playlist…, type a name and press Enter; reload the page and the playlist is still in the sidebar with both songs.
- Edit a playlist: open it in the sidebar, drag a song by its handle to reorder, right-click a song and choose Remove from playlist, and use Rename or Delete in its header.
- Now playing: play any song and the right panel shows its title, artist and album over bars that move with the music.
- Open a song file: open a .wav from Cabinet (or click Play on Monochord's export toast) and it plays in Cantoria with the window title "Cantoria — <song title>".

## Monochord
- Sample song: open Monochord in the demo account, click "La Monocorda.mono" under Songs in Documents, and click Play; the playhead runs across the 16 steps as the Dorian dance plays on lute, recorder, viol, bell and tabor.
- New song: click New, type "My tune" and press Enter; the window title reads "Monochord — My tune.mono" and the file is in Documents.
- Step grid: click cells to set notes, drag along a row to set several at once, and click a lit cell to clear it.
- Voices and drum: click Recorder, Viol, Bell or Lute on the left to write that voice's notes (the others show as small lozenges), and click cells in the Tabor row for the drum.
- Mode and root: choose Mode "Phrygian" and Root "E" and the row labels change to the notes of E Phrygian.
- Play, tempo and swing: click Play and the playhead runs across the 16 steps; change Tempo with + and − and drag Swing while it plays.
- Mixer: while a song plays, drag a voice's slider to change its level or click its speaker to mute it; Master sets the overall level.
- Patterns and song order: click B, set some notes, click +B so the song order reads A B, choose Song and click Play; the chips light in turn as each pattern plays.
- Copy and clear: click Edit next to the pattern letters and choose "Copy A to C", or "Clear pattern A" and confirm.
- Play live: with Monochord focused, press A S D F G H J K to play the eight notes of the mode in the chosen voice; Space starts and stops.
- Autosave: set a note, wait until it says Saved, reload the page, and the song comes back with its notes, tempo and song order.
- Changed elsewhere: open the same song in two browser tabs, change a note in the first, then change a note in the second, and the second says "This song was changed somewhere else" with Load the other version or Keep mine.
- Export WAV: click Export WAV and a toast names "<song>.wav" in Music; click Play on the toast and Cantoria plays it under the song's name.

## Diario
- Today's page: open Diario from the App Cabinet (Work); it opens on today's date with a prompt of the day above the page and "Only you can read this journal; it is stored with your account." at the bottom.
- Autosave: type a few sentences on today's page; within a second the status under it changes from "Unsaved changes" to "Saved", and the text is still there after a reload.
- Mood: click one of the five faces (Heavy, Low, Even, Good, Bright) above the page; it fills with the accent colour and is saved with the entry, and clicking it again clears it.
- Tags: type "work" in Tags and press Enter; it becomes a chip that is saved with the entry.
- Markdown: write "# A good day" and "**lemon tree**" on the page and click Read; the heading and the bold words are shown formatted, and Write goes back to editing.
- Past days: click the left arrow beside the date (or press Alt+Left) and write something for yesterday; the right arrow and the Today button bring you back, and the right arrow is disabled on today.
- Heatmap: after writing on today and yesterday, "The last 26 weeks" shows two coloured squares (darker means more words); clicking a square opens that day.
- Stats: with entries on today and yesterday, the side panel shows Entries 2, Current streak 2 days, Longest streak 2 days, Words this month, Average mood, and a 30-day mood chart with a bar for each day that has a mood.
- Search: type a word from an entry (or "#work" for a tag) in "Search words or #tags"; the matching entries are listed with a snippet, and clicking one opens it.
- Export: click Export, choose "Whole journal as Markdown…" or the month, and press Save; the toast names the file in /Documents, and its Open button opens it.
- Private journal: write an entry, sign out from the Studiolo mark menu, create a new account in the same browser and open Diario; its page, heatmap and stats are empty.
- Commonplace search: with Diario open, press Ctrl+K and type a word from an entry; the entry is listed under "Diario" with its date and a snippet.
- Changed elsewhere: edit today's entry in a second browser while typing in the first; the first shows "This page was changed in another window" without touching your text, and "Keep mine" saves yours.

## Rubrica
- Contacts: open Rubrica from the App Cabinet (Connect); the demo account has eight contacts, with the favourites Isabella d'Este and Leonardo da Vinci first and the rest from A to Z.
- New contact: click "New contact", type a name, an email and a phone, pick a birthday, add the group "Rome" and click "Add contact"; the contact is selected in the list and "Rome" appears under Groups.
- Emblem: in the contact form, click one of the emblems (quill, palette, star…) next to the initials; the contact's avatar shows that emblem.
- Edit: select a contact, click Edit, change the phone and click Save; the new number is shown and is still there after a reload.
- Delete with Undo: select a contact and choose More → Delete; click Undo in the toast and the contact is back.
- Favourites: click the star at the top right of a contact; it moves to the top of the list and is counted under Favourites.
- Search: type part of a name ("leo"), an email ("cremona") or a group ("painters") in "Search contacts"; the list narrows as you type.
- Groups: click "Painters" under Groups in the sidebar; only Leonardo da Vinci, Sandro Botticelli and Sofonisba Anguissola are listed.
- Upcoming birthdays: click "Upcoming birthdays"; the next 60 days are listed in date order, with Caterina Sforza marked "Tomorrow" and Isabella d'Este "In 5 days".
- People on this Studiolo: click it and every account is listed; "Write a letter" next to Lorenzo Ghiberti opens Letters with a new letter to him, and "Message" next to Bianca Visconti opens Salon in your conversation with her.
- vCard export: select a contact, choose More → "Export as vCard…" and press Save; a .vcf with that name is written to /Documents ("Export all as vCard…" writes every contact to /Documents/Contacts.vcf).
- vCard import: export a contact with More → "Export as vCard…", delete it, then click "Import vCard…" and double-click its .vcf; it comes back with its email, phone, birthday, notes and groups, and importing it again says it is already in your contacts.
- Add a resident: in "People on this Studiolo" click the add-person button next to Lorenzo Ghiberti; he becomes a contact whose card has "Write a letter" and "Message".
```

Left out (1 line): Cantoria "Media keys". Corrected (4): Cantoria "Player keys", Monochord "Sample song", Rubrica "Search" and "vCard import". All four apps are done.
