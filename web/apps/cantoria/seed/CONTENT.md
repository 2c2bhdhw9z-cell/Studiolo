# Cantoria sample music: sources and licences

These tracks are copied into every new account's `/Music` folder. They are original compositions in the style of Italian Renaissance dances, written by the Studiolo team (os-backend-4) and synthesised by `server/tools/compose.mjs` (Node, no dependencies): a Karplus-Strong plucked lute and bass, recorder-like voices, a tabor and a small room reverb, tuned in quarter-comma meantone. No recordings, samples or third-party music were used, so there is nothing to license; they are the team's own work.

Format: 22.05 kHz, mono, 16-bit PCM WAV. Each file carries a `LIST/INFO` chunk: INAM (title), IART (artist, "Studiolo Consort"), IPRD (album, "Dances for the Studiolo"), IGNR (genre), ICRD (2026), ITRK (track number), ICMT, ISFT.

Regenerate (byte-identical) with `node server/tools/compose.mjs`.

- 01 Pavana La Studiola.wav: 2,161,236 bytes; original work, Studiolo team.
- 02 Gagliarda del Duca.wav: 1,885,134 bytes; original work, Studiolo team.
- 03 Saltarello di Urbino.wav: 1,869,270 bytes; original work, Studiolo team.
- 04 Bassa danza La Gubbiese.wav: 1,903,098 bytes; original work, Studiolo team.
