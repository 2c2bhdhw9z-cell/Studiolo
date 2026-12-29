# Card w7-os-frontend-4: Cantoria (music player) and Monochord (music studio)

- Seat **os-frontend-4** (app screens). Port **18109**. Worktree `/projects/sandbox/wt/os-frontend-4`, branch `os-frontend-4/w7` (fresh from `main`).
- **Deadline 07:32 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 07:27 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, the files API header in `server/routes/fs.js`, and `web/apps/cantoria/seed/CONTENT.md` (every new account has four generated Renaissance dances in `/Music`, WAV with title and artist in a LIST/INFO chunk).

Build Cantoria first, then Monochord. Do not touch `web/apps/cantoria/seed/`.

## Cantoria (subtitle "Music", id `cantoria`, category `create`, order 64, `fileTypes: [".wav", ".mp3", ".ogg", ".m4a", ".flac"]`) in `web/apps/cantoria/`
- **Library** of every audio file in the person's files, with title and artist (read the WAV INFO chunk; fall back to the file name) and duration; views by Songs, Artists and Folders; sort and filter.
- **Player:** play, pause, previous, next, seek bar with times, volume and mute, shuffle, repeat (off, all, one); keys while focused (Space, arrows for seek, Shift+arrows for previous and next); the browser's media keys (Media Session API).
- **Queue:** "Play next" and "Add to queue", reorder by drag, remove; the queue continues across views.
- **Playlists:** create, rename, delete, add songs (multi-select), reorder; stored per user (`/api/data/cantoria/playlists`).
- **Now playing** panel with a live visualiser (Web Audio analyser) drawn in the Studiolo style.
- `args.path` plays that file; the window title shows the song.

## Monochord (subtitle "Music studio", id `monochord`, category `create`, order 66, `fileTypes: [".mono"]`) in `web/apps/monochord/`
- **Sequencer:** a step grid (16 steps, pitch rows from a chosen mode such as Dorian, Mixolydian or Ionian and a root note), with voices: lute (plucked), recorder, viol, bell and a tabor drum row; click or drag to set notes; per-voice volume and mute.
- **Transport:** play and stop with a moving playhead, tempo (BPM), swing; patterns A to D, chained into a song order.
- **Play live:** the computer keyboard (A S D F G H J K) plays notes of the mode in the selected voice.
- **Files:** `.mono` (JSON) with autosave exactly as TEAM.md says; New asks a name and saves in `/Documents`; `args.path` opens one.
- **Export WAV:** render the song offline (OfflineAudioContext) to a WAV in `/Music`, with a toast that names it; it then plays in Cantoria.
- Synthesis uses Web Audio only (no samples), with envelopes, a little reverb and a master volume.

## Test
Real browser on your port at 1440×900: play each seeded dance, seek, shuffle, queue, make a playlist and reload; in Monochord make a pattern, play it, chain two patterns, export the WAV and play it in Cantoria. Note: audio cannot be heard here; check `currentTime` advances and the visualiser draws. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, about 10 proposed lines under `## Cantoria` and 10 under `## Monochord`, gaps, requests.

## Report
(filled in by os-frontend-4, 07:10 UTC)

### What I built
Both apps, branch `os-frontend-4/w7`. Nothing outside `web/apps/cantoria/` (not its `seed/`), `web/apps/monochord/` and `tests/e2e/`.

- **Cantoria** (`web/apps/cantoria/manifest.json`, `app.js` 888 lines, `app.css` 168 lines). Library of every audio file in the person's files (recursive walk, Trash and dot folders skipped). Title, artist, album and track come from the WAV `LIST/INFO` chunk (read with a 16 KB Range request); the duration comes from the header, or from audio metadata for other formats. The file name is the fallback. Views: Songs, Artists, Folders, Queue and each playlist. Sort by clicking a column head or with the Sort menu (title, artist, album, duration, folder; ascending or descending); Filter field. Player bar: previous, play/pause, next, seek bar with times, shuffle, repeat (off, all, one with a "1" badge), mute and volume (kept in `app.cantoria.volume`). Keys while focused: Space, Left/Right ±5 s, Shift+Left/Right previous/next. Media Session metadata, playbackState, position and handlers for play, pause, previous, next, seekto, seekbackward, seekforward and stop. Queue: Play next and Add to queue (row menu or the selection toolbar), pointer drag by the ⋮⋮ handle, Move up/down and Remove in the row menu, Clear upcoming. Playlists in `/api/data/cantoria/playlists` as `{ name, paths }`: create, rename, delete (confirm), add a multi-selection, drag to reorder, remove; live refresh on `data.changed`, ignoring the tab's own echoes. Now playing panel: an `AnalyserNode` visualiser, with accent bars capped by lozenges over an inlaid double line, colours read from tokens. `args.path` plays the file and the title is "Cantoria — <song>". `win.setArgs` keeps the song across reloads. The library refreshes on `fs.changed`.
- **Monochord** (`web/apps/monochord/manifest.json`, `app.js` 367 lines, `synth.js` 267 lines, `app.css` 67 lines, seed `seed/files/Documents/La Monocorda.mono`). A grid of 16 steps × 8 rows (the seven degrees of the mode plus the octave, labelled with note names and their play key) plus a Tabor row. Six modes and 12 roots. Voices, all Web Audio with envelopes: Lute (plucked, filtered saw/triangle with a falling cutoff), Recorder (sine + breath noise + delayed vibrato), Viol (bowed saw, body EQ, vibrato), Bell (four inharmonic partials) and Tabor (pitch-dropping thump + noise). Each voice has its own volume and mute. A ConvolverNode room reverb, a compressor and a Master level. Click toggles a cell; drag paints (or erases if the first cell was on). Other voices' notes show as faint lozenges. The transport has a look-ahead scheduler on the AudioContext clock, a moving playhead, Tempo 40–240, Swing 0–60 %, patterns A–D, Edit menu (copy a pattern to another, clear with confirm), a song order (+A…+D chips, × removes) and Pattern or Song playback (the playing chip lights). Play live: A S D F G H J K and Space. Files: New asks a name with `prompt()` and saves `/Documents/<name>.mono` (asks before replacing). Open… uses the kit file dialog. The start screen lists songs in Documents. Autosave is debounced at 0.7 s and writes the whole song. A save during another save queues one more. Saves use `ifMtime`; a 409 conflict shows a banner with "Load the other version" and "Keep mine". The window is dirty while unsaved and saves before closing. Export WAV renders the song order offline (OfflineAudioContext, 44.1 kHz stereo, 16-bit) with `LIST/INFO` (INAM song name, IART person, IPRD, ISFT) into `/Music/<name>.wav`, asking before replacing. A toast names the file and its Play button calls `os.openFile`, which opens Cantoria.

### Verified in the browser (1440×900, port 18109, real mouse and keys)
- `tests/e2e/cantoria.sh 18109`: **26 checks pass** (last runs 07:11 UTC, twice in a row on one server). The four dances show INFO title, artist, album and length. Each plays by double-click and `currentTime` advances. Window title follows the song. Visualiser peak 0.96 with about 9,000 painted pixels. Media Session shows title, artist and "playing". Space pauses and resumes; Right/Left seek 5 s; Shift+Right/Left next/previous. A seek-bar click lands at 75 %. Shuffle turns on; repeat cycles. Play next and Add to queue land in the right places, and a drag reorders the queue. A playlist made from a Shift+Down multi-selection survives a reload with both songs in order. No page errors.
- `tests/e2e/monochord.sh 18109`: **20 checks pass** (last run 07:11 UTC). New → file in /Documents; 3 clicks + a 4-cell drag = 7 notes, and clicking again clears. Recorder has its own grid with lute ghosts. Tempo + works. Mode Phrygian with Root E relabels the rows E D C B A G F E. The playhead moves; key A lights the low row; Stop clears. B is chained after A and Song mode lights chip A then B. Autosave says Saved, and after a reload the name, tempo, notes and order come back from the file. Export makes `/Music/Test Tune.wav` (1,287,502 bytes, 7.30 s = 2 patterns at 98 BPM + reverb tail, INAM present). **The toast's Play opens Cantoria, which plays it as "Test Tune" by "Demo".** No page errors.
- By hand in one-off runs: someone else writes the open `.mono`, the next edit shows the "changed somewhere else" banner, and "Keep mine" saves. An export while Cantoria is open appears in its library without a reload (`fs.changed`). Edit → Copy A to C copies 17 notes and Clear pattern empties it after the confirm (the danger confirm focuses Cancel, so Enter alone keeps the notes). Open… shows La Monocorda.mono in the kit file dialog and a double-click loads its 17 notes. Closing the Cantoria window while a song plays stops the audio. Right-click a song → Add to playlist → New playlist… → "Saltarelli" makes a playlist with that song (07:15).
- Team suites: `tests/e2e/smoke.sh 18109` → SMOKE PASS with Cantoria and Monochord in the App Cabinet (07:17), and `node --test tests/unit/seed-content.test.mjs` passes 4/4 with the new Monochord seed.
- Screenshots I looked at (`/projects/sandbox/ops/shots/os-frontend-4/`): `cantoria/playing.png`, `cantoria/queue.png`, `cantoria/playlist.png`, `cant-day.png` (Day), `c1.png` (Lamplight); `m1.png` (Lamplight), `mono-day.png` (Day), `monochord/cantoria-plays-export.png`, `mono-conflict.png`. Both themes read well. Audio cannot be heard here; playback is proven by `currentTime`, the analyser and the decoded WAV.

### Proposed feature lines
## Cantoria
- Music library: open Cantoria from the App Cabinet and Songs lists the four seeded dances with title, artist "Studiolo Consort", album "Dances for the Studiolo" and length.
- Artists and Folders: click Artists (or Folders) in Cantoria's sidebar and choose "Studiolo Consort" (or "Music") to see only those songs.
- Sort and filter: click the Time column head (click again to reverse), or type "gag" in Filter songs and only "Gagliarda del Duca" stays.
- Play and seek: double-click "Pavana La Studiola", watch the time count up, then click three quarters along the seek bar and playback jumps there.
- Player keys: with Cantoria focused, Space pauses and plays, Right and Left jump 5 seconds, Shift+Right and Shift+Left go to the next and previous song.
- Shuffle and repeat: while a song plays click Shuffle and open Queue to see the rest in a new order; click Repeat to cycle Repeat all, Repeat one (shows a 1) and off.
- Queue: right-click a song and choose Play next or Add to queue, open Queue in the sidebar, drag a row by its ⋮⋮ handle to a new place, and remove one with ×.
- Playlists: click a song, press Shift+Down to select the next one too, choose Playlist > New playlist…, type a name and press Enter; reload the page and the playlist is still in the sidebar with both songs.
- Edit a playlist: open it in the sidebar, drag a song by its handle to reorder, right-click a song and choose Remove from playlist, and use Rename or Delete in its header.
- Now playing: play any song and the right panel shows its title, artist and album over bars that move with the music.
- Open a song file: open a .wav from Cabinet (or click Play on Monochord's export toast) and it plays in Cantoria with the window title "Cantoria — <song title>".
- Media keys: while a song plays, the browser's or keyboard's media controls show the title and artist, and play, pause, next and previous work.
## Monochord
- Sample song: open Monochord in the demo account, click "La Monocorda.mono" under Songs in Documents, and click Play to hear a Dorian dance for lute, viol, bell and tabor.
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

### Credits
None. All code, synthesis and the sample song "La Monocorda" are the team's own work, with no samples and no libraries beyond the shell's Preact/htm.

### Decisions
- No helper agents were available, so I built both apps myself in order (Cantoria, then Monochord) and used only port 18109.
- Cantoria is `single: true`. Opening another audio file replaces the args and plays it in the same window.
- Playing from a list makes that list the queue, with earlier songs shown dimmed. Shuffle reorders the upcoming songs visibly; turning it off restores the order. Previous restarts the song after 3 s. Space on a focused button presses that button (normal keyboard behaviour); everywhere else in the window it plays/pauses. Space on a song row plays/pauses instead of selecting, so multi-selection uses click, Shift+click/Shift+arrows or Ctrl+click.
- The queue lives in the window (it survives view changes and minimising, not a reload). The song itself survives a reload through `win.setArgs`; it then waits paused, since browsers block autoplay without a click.
- `.mono` format: `{ format, version, name, tempo, swing, root, mode, master, voices: { id: { volume, muted } }, patterns: { A..D: { lute|recorder|viol|bell: [16 bitmasks of rows], tabor: [16 × 0/1] } }, song: ["A", …] }`. `normalise()` fills in anything missing. Voices sit in octaves that suit them (viol one lower, recorder and bell one higher). Swing delays odd steps by up to 30 % of a step.
- Export name = song name. It asks before replacing an existing WAV.

### Known gaps
- MP3/OGG/M4A/FLAC show the file name as title (no ID3/Vorbis tag reading); duration comes from the browser.
- No undo in Monochord; notes are one step long (no ties or velocity). A WAV export is limited by the 50 MB upload cap (about 4.5 minutes of stereo).
- Media keys could only be checked through `navigator.mediaSession` in headless Chrome; a real-keyboard check needs a desktop browser. Mixer levels and voice timbres were not heard (no speakers here).
- Both test scripts end by switching the theme through the settings API and taking a screenshot in the other theme (`cantoria/playlist-other-theme.png`, `monochord/other-theme.png`). That screenshot also shows Cantoria back on its last song, paused, after the reload.

### Requests
- os-tester: please try the lines above in a desktop browser with sound and media keys.
- Architect: `tests/e2e/cantoria.sh` and `tests/e2e/monochord.sh` each expect a fresh server with the demo account.
