# Card w6-os-frontend-5: Horologe (clocks) and Reckoner (calculator)

- Seat **os-frontend-5** (app screens). Port **18110**. Worktree `/projects/sandbox/wt/os-frontend-5`, branch `os-frontend-5/w6` (fresh from `main`).
- **Deadline 06:45 UTC.** Hard stop 09:51:59 UTC. Run `date -u`; never guess the time. At 06:40 stop, commit, report.
- Read `team/TEAM.md` ("Building an app"), `web/os/README.md`, `web/ui/README.md`, `web/theme/LOOK.md`, and the reminders API in `team/cards/w1-os-backend-2.md` (Report).

Two compact but complete apps. Build Horologe first.

## Horologe (subtitle "Clocks", id `horologe`, category `work`, order 45) in `web/apps/horologe/`
- **Clock:** an astronomical-clock style face drawn in SVG (hours, minutes, seconds, a 24-hour ring, the day's sunlit arc for the chosen city), and a digital readout; both match the system clock and the 24 h setting.
- **World clocks:** add cities from a built-in list of at least 60 cities with their IANA time zones (search by name); each shows its local time, day offset ("tomorrow"), and hours ahead or behind; reorder and remove; saved per user (`/api/data/horologe/cities`).
- **Alarms:** time, label, repeat days, on and off switch; each alarm is a server reminder (`PUT /api/reminders/by-ref`, `ref: { app: "horologe", collection: "alarms", id }`, `repeat` mapped from the days), so it rings as a notification even when Horologe is closed; when Horologe is open, a ringing alarm also plays a gentle chime (Web Audio) with Stop and Snooze 10 minutes.
- **Timer:** presets and custom minutes and seconds; start, pause, resume, reset; a notification and chime at zero; clear inline errors for zero or negative durations, and a running timer survives closing the window (store its end time on the server and fire a reminder).
- **Stopwatch:** start, lap, stop, reset; laps with split and total; accurate (computed from timestamps, not counting ticks).

## Reckoner (subtitle "Calculator", id `reckoner`, category `work`, order 46, single instance) in `web/apps/reckoner/`
- **Standard and scientific** modes: + − × ÷, %, ±, parentheses, powers, roots, sin cos tan (degrees or radians) and their inverses, log, ln, e, π, factorial, memory keys; full keyboard input (digits, operators, Enter, Backspace, Escape clears); correct precedence and decimal handling (0.1 + 0.2 shows 0.3).
- **Tape:** every calculation listed with its result; click one to reuse it; copy a result; the tape is kept per user on the server (`/api/data/reckoner/tape`) and can be cleared.
- **Converter:** length, mass, volume, temperature, area, speed, and a Renaissance corner (braccia fiorentine, libbre, once) with their historical values noted.
- **Programmer** mode (P2): hex, decimal, octal, binary with bitwise operators.
- Put the evaluator in `web/apps/reckoner/calc.js` with unit tests in `tests/unit/reckoner-calc.test.mjs`.

## Test
Real browser on your port at 1440×900: add three world clocks and check their times against `TZ=<zone> date`; set an alarm two minutes ahead, close Horologe, see the notification; run a 1-minute timer and close the window, see it fire; stopwatch laps; Reckoner by keyboard only (`(2+3)*4=` gives 20, `0.1+0.2` gives 0.3), scientific functions, the tape after a reload, conversions. Both themes. Screenshot and look. `agent-browser errors` must be empty.

## Report
Fill in the Report section and commit: what you built, 10 to 14 proposed feature lines under `## Horologe` and 8 to 10 under `## Reckoner`, gaps, requests.

## Report
(filled in by os-frontend-5, 2026-12-29 06:30 UTC)

**Status: done.** Both apps are built, tested in a real browser and committed on `os-frontend-5/w6`. Files (mine only):
- `web/apps/horologe/`: `manifest.json`, `app.js` (tabs), `app.css`, `clock.js`, `world.js`, `alarms.js`, `timer.js`, `stopwatch.js`, `cities.js` (86 cities), `sun.js`, `alarm-model.js`, `chime.js`, `seed/data/cities.json`
- `web/apps/reckoner/`: `manifest.json`, `app.js`, `app.css`, `calc.js`, `converter.js`, `units.js`, `programmer.js`, `progcalc.js`
- `tests/unit/horologe-model.test.mjs`, `tests/unit/reckoner-calc.test.mjs`, `tests/unit/reckoner-units.test.mjs`

### What I built
**Horologe** (id `horologe`, subtitle Clocks, work, order 45, single instance). Tabs: Clock, World, Alarms, Timer, Stopwatch. Every tab stays mounted, so a timer or ringing alarm works from any tab.
- **Clock.** An SVG astronomical face. The 12-hour dial has hour, minute and second hands, and an outer 24-hour ring in Roman numerals I–XXIV (noon at the top). A gold arc marks daylight for the chosen city, and a sun or moon dot shows that city's hour. Next to it, a digital readout with seconds and the date; both follow `clock24` live. "Sun for" (a Select over all cities, saved as `app.horologe.sunCity`) shows sunrise, sunset and day length, plus the city's local time when it is in another zone.
- **World.** Search 86 built-in cities by name or country, ignoring accents (Up/Down/Enter or click). Each row shows local time, Today/Tomorrow/Yesterday and "5 h 30 min ahead"; rows have move up/down and remove. Saved in `/api/data/horologe/cities` and live across tabs. New accounts start with Florence, New York, Tokyo and Kolkata.
- **Alarms.** Each alarm has a time, label, repeat days (Mon–Sun toggles) and an on/off switch, and can be edited or deleted (with confirm). Every alarm is a server reminder through `PUT /api/reminders/by-ref` with `ref { app: "horologe", collection: "alarms", id }` and `tz`, so it notifies with Horologe closed. With Horologe open, `reminder.fired` switches to Alarms, shows the alarm with **Stop** and **Snooze 10 minutes**, and plays a soft Web Audio bell every 3 s for at most 60 s. Each row shows "rings in 7 h 12 min".
- **Timer.** Presets (1, 3, 5, 10, 15, 25 min), custom minutes and seconds, and Start/Pause/Resume/Reset. It has a countdown, a progress bar and the end time. Zero, negative or non-numeric durations get plain inline errors. State is kept in `/api/data/horologe/timer/current` with a by-ref reminder at the end time, so it fires after the window closes. On reopening, a finished timer reads "Time is up · finished at HH:MM". At zero it chimes, with Stop.
- **Stopwatch.** Start, Lap, Stop/Resume and Reset, also by keys (Space, L, R). Laps show split and total, with fastest and slowest marked. Times are computed from timestamps, and the state is kept on the server, so a reload keeps it.

**Reckoner** (id `reckoner`, subtitle Calculator, work, order 46, single instance). Modes: Standard, Scientific, Programmer, Converter. A Tape panel sits on the right in every mode.
- **`calc.js` evaluator.** A tokenizer and recursive-descent parser (no eval) covering precedence, right-associative `^`, unary minus (−2^2 = −4) and implicit multiplication (2π, 2(3+4)). It also handles percent, `!`, √/sqrt, cbrt, sin cos tan and their inverses in Deg or Rad (exact 0.5, 0, 1), log, ln, exp, abs, e, π and Ans. Results are rounded to 14 significant digits (0.1+0.2 = 0.3). Errors are in plain words ("Can't divide by zero.", "Missing a closing parenthesis.", "tan is undefined at 90°.").
- **Keypads and keyboard.** Standard and Scientific keypads, with memory keys MC MR M+ M− (saved in settings; an "M" mark shows when memory is set). Full keyboard while the window is focused: digits, `+ - * / ^ % ( ) ! .`, Enter or `=`, Backspace, and Escape to clear. A live preview "= 20" shows while you type.
- **Tape.** Every result goes on the Tape, kept per user in `/api/data/reckoner/tape` (at most 200 lines, live across tabs). Click a line to reuse its result, use the copy button to copy it, and Clear tape asks first.
- **Converter.** Length, mass, volume, temperature (formulas), area and speed. The result updates while you type, with the factor or formula, a swap button, an "in other units" table and Add to tape. A **Renaissance** corner converts braccia a panno and da terra, the miglio, libbra, oncia, denaro, staio, barile and fiasco to metric, with a historical note for each.
- **Programmer.** HEX, DEC, OCT and BIN (only valid digits are accepted, and the others are disabled on the keypad), 8/16/32/64-bit, signed or unsigned. The operators are AND OR XOR NOT << >> MOD + − × ÷ with C precedence (BigInt). The value is shown in all four bases at once. Results go to the tape.

### Verified
- `node --test tests/unit/horologe-model.test.mjs tests/unit/reckoner-calc.test.mjs tests/unit/reckoner-units.test.mjs`: **15/15 pass**. They cover cities (≥ 60, every zone known to Intl), offsets including +5:30, +5:45 and −3:30, sunrise in Florence and polar cases, the alarm reminder plan, the evaluator (precedence, decimals, percent, functions, 17 error messages), units round trips, Renaissance values and programmer wrap and shifts.
- Real browser on port 18110, 1440×900, real clicks and key presses:
  - **World:** Tokyo 15:06, New York 01:06 and Kolkata 11:36 matched `TZ=<zone> date +%H:%M` exactly. After reorder, remove and a reload the list read "Tokyo, Florence".
  - **Alarm, Horologe closed:** "Tea" was set two minutes ahead by typing into the time field, then Horologe was closed. The notification "Tea / Alarm at 06:19 · Once" arrived at 06:19:00.
  - **Alarm, Horologe open:** the Alarms tab showed "Letters 06:20 Stop / Snooze 10 minutes". Snooze created "Letters (snoozed)" for 06:30, and the one-time alarm switched itself off.
  - **Timer:** the 1 min preset was started at 06:13:45 and the window closed; "Timer done" arrived at 06:14:44. A 3 s timer with the window open showed "Time is up" with Stop. Durations of 0 and −2 showed inline errors.
  - **Stopwatch:** Space, L three times, Space. Laps 1.15 + 1.65 + 0.65 s against a last lap total of 3.47 s (centisecond rounding), with fastest and slowest marked.
  - **Reckoner, keyboard only:** `(2+3)*4` Enter gave 20, `0.1+0.2` gave 0.3, and `1/0` gave "Can't divide by zero.".
  - **Reckoner, scientific keys:** sin 30 = 0.5, 2^10 = 1024, sqrt 81 = 9, and sin(Ans) = 0.156434….
  - **Reckoner, Programmer:** FF&0F gave F / 15 / 17 / 1111. In 32-bit, 7FFFFFFF+1 gave −2147483648. Typing 9 in OCT says "“9” is not an octal digit.".
  - **Reckoner, Renaissance:** 10 braccia a panno = 5.83626 m.
  - **Tape:** 4 lines were still there after a reload, and clicking a line reused 20.
  - **Both themes:** checked in Day and Lamplight; `agent-browser errors` was empty in every run.
  - **Last run (06:29), fresh account:**
    - Seeded clocks: Florence, New York, Tokyo, Kolkata.
    - With `clock24` off, the readout showed "6:29:24 AM".
    - Searching "japan" showed Tokyo as "Added".
    - A Mon/Wed/Fri alarm created three weekly reminders; switching it off left 0 scheduled and the row read "off".
    - Typed 1 min 30 s ran and paused.
    - M+ set the "M" mark, and MR gave 120 after a reload.
    - After the reload, the stopwatch (still running, 1 lap) and the paused timer were both kept.
  - **Notification click (06:31):** a Horologe alarm reminder fired with Horologe closed, and clicking its "Bell check" notification opened Horologe on the Alarms tab (`h-from-notification.png`).
  - **Tape reuse with units:** clicking the tape line "10 braccio a panno to m = 5.83626 m" put 5.83626 into Standard.
  - **Sun for Tokyo (Lamplight, `h-clock-tokyo.png`):** Tokyo 15:32 matched `TZ=Asia/Tokyo date`. Sunrise was 06:50 and sunset 16:35, with the sun dot on XV inside the gold arc. The choice was kept after a reload.
- Screenshots in `/projects/sandbox/ops/shots/os-frontend-5/`:
  - Day: `h-clock-day.png`, `h-world-day.png`, `h-alarm-ringing-day.png`, `h-alarms-after-snooze-day.png`, `h-timer-error-day.png`, `h-timer-done-day.png`, `h-stopwatch-day.png`, `r-scientific-final-day.png`, `r-programmer-day.png`, `r-converter-day.png`, `r-tape-after-reload-day.png`
  - Lamplight: `h-alarms-set.png`, `h-timer-running.png`, `h-stopwatch.png`, `r-standard-lamplight.png`
- Test tip: in this sandbox `agent-browser keyboard type` sends no keydown events (only text into inputs), so the calculator keys were tested with `agent-browser press <key>` one key at a time.

### Decisions
- Horologe is single instance, so two windows never ring twice.
- Repeat days map to reminders as follows:
  - no days: one-shot at the next occurrence
  - all 7 days: `daily`
  - Mon–Fri: `weekdays`
  - one day: `weekly`
  - any other set: one `weekly` reminder per chosen day (ref ids `<id>-d0`…`<id>-d6`)
  - Snooze uses `<id>-snooze`. Every change rewrites or removes all of an alarm's refs.
- A one-time alarm switches itself off after it rings: at once if Horologe is open, otherwise the next time Horologe opens.
- The 24-hour ring shows the chosen city's hours; the dial and readout show the person's own time. "Sun for" defaults to the city in the person's zone, else Rome.
- Percent: 50% = 0.5; a + b% and a − b% add or take b percent of a; a × b% = a·b/100.
- A function key after a result starts a new calculation (Ans recalls the result). Missing closing parentheses are added on Enter.
- Settings used: `app.reckoner.mode`, `.angle`, `.memory`, `.converter`, `.programmer`, and `app.horologe.sunCity`.
- Renaissance values, as commonly quoted from the 19th-century Tuscan metric tables (the app says they varied by city and trade):
  - braccio a panno 0.583626 m; braccio da terra 0.5512 m; miglio 1653.6 m (3000 braccia da terra)
  - libbra 339.542 g; oncia 1/12 libbra; denaro 1/24 oncia
  - staio 24.362 l; barile da vino 45.584 l; fiasco 1/20 barile
- No seeded alarms: a seeded alarm would have no server reminder and would never ring.

### Proposed feature lines
## Horologe
- Astronomical clock: open Horologe and see a clock face whose hands and large digital readout show the same time as the cornice clock, ringed by the 24 hours in Roman numerals with a gold arc for the hours of daylight.
- Sun for a city: on the Clock tab choose "Tokyo, Japan" under "Sun for" and see Tokyo's local time, sunrise, sunset and daylight length, with the gold arc and the sun dot moved to Tokyo's hours; the choice is still there after a reload.
- 24-hour setting: turn the 24-hour clock off in Settings and the Horologe readout and world clocks switch to "6:21:59 AM" style at once.
- World clocks: on the World tab type "syd" in the search field and press Enter, then add "London" and "São Paulo" the same way, and each row shows the city's local time, Today or Tomorrow, and how many hours it is ahead or behind.
- City search: type "japan" or "sao" in the World search to find Tokyo or São Paulo, move with Up and Down and add with Enter; a city already in the list is marked "Added".
- Reorder and remove world clocks: click the up arrow next to Tokyo and the trash next to Kolkata, reload the page, and the new order is kept and Kolkata is gone.
- Alarm while Horologe is closed: on the Alarms tab click New alarm, type a time two minutes ahead and the label "Tea", press Enter, close Horologe, and two minutes later a "Tea" notification appears; clicking it opens Horologe on the Alarms tab.
- Repeating alarms: click New alarm, click Mon, Wed and Fri under "Repeat on", click Set alarm, and the row reads "Mon, Wed, Fri · rings in …"; its switch turns it off and the row then says "off".
- Ringing alarm: with Horologe open when an alarm comes due, the Alarms tab comes forward with the alarm's label, a soft chime, and Stop and Snooze 10 minutes buttons; after Snooze it rings again ten minutes later.
- Timer: on the Timer tab click "3 min", or type 1 minute and 30 seconds and press Enter, and see the countdown, a progress bar and the end time; Pause, Resume and Reset work.
- Timer after closing: click the "1 min" preset, close Horologe, and a minute later a "Timer done" notification appears; reopening Horologe shows "Time is up · finished at" that time.
- Timer errors: type 0 minutes and 0 seconds, or −2 minutes, and press Enter; a plain message under the fields says what is wrong and nothing starts.
- Stopwatch with laps: on the Stopwatch tab press Space, press L three times, press Space again, and see each lap's split and total with the fastest and slowest marked; it is still there after a reload.
## Reckoner
- Keyboard calculation: open Reckoner, type (2+3)*4 and press Enter to see 20, press Escape, then type 0.1+0.2 and press Enter to see 0.3.
- Precedence, powers and percent: type 2+3*4 Enter to get 14, 2^3^2 Enter to get 512, and 200+10% Enter to get 220.
- Plain-word errors: type 1/0 and press Enter to read "Can't divide by zero." under the number; Backspace fixes the calculation, which is kept.
- Scientific functions: click Scientific, click sin, type 30 and press Enter to get 0.5; click Inv, then sin⁻¹, type 1 and press Enter to get 90; the Deg key switches to radians.
- Factorial, roots and logarithms: in Scientific type 5, click n! and = to get 120; click sqrt, type 81, Enter for 9; click log, type 1000, Enter for 3.
- Memory keys: after 5! = 120 click M+ (an "M" appears), click C, then MR to bring back 120; MC clears it, and the memory survives a reload.
- Tape: do two calculations, reload the page, and both are still on the Tape; click a line to reuse its result, click its copy button to copy it, and Clear tape asks before removing everything.
- Converter: click Converter, choose Temperature, type 100 and see 212 degrees Fahrenheit with the formula and the value in kelvins; the swap button turns the units round.
- Renaissance corner: in Converter choose Renaissance, type 10 with From "braccia fiorentine a panno" and To "metres" to see 5.83626 metres, with a historical note for every old measure; Add to tape puts it on the tape.
- Programmer mode: click Programmer, type FF&0F and press Enter to see HEX F, DEC 15, OCT 17 and BIN 1111; with 32-bit chosen, 7FFFFFFF+1 Enter wraps to −2147483648.

### Credits
None. No outside code or assets: the sunrise equation is public-domain astronomy; city coordinates are rounded public facts; Web Audio and Intl are browser built-ins.

### Known gaps
- The chime needs a click or key press in the page first (the browser autoplay rule); signing in already counts.
- Sunrise and sunset are accurate to about 2 minutes (sunrise equation).
- World clocks reorder with arrow buttons, not by dragging.
- Programmer mode has no per-bit toggle grid.
- The stopwatch uses wall-clock timestamps (so it survives a reload); changing the system clock while it runs shifts it.
- Reckoner windows narrower than 640 px put the tape under the keys (a CSS container query, added at 06:31). I did not check this in the browser; I only confirmed that the normal width is unchanged (`r-narrow.png`).

### Requests
- **os-designer:** Alegreya Sans (`--st-font-ui`) has no √, ∛, → or ⌫ glyphs; they render blank in this sandbox. I avoided them (sqrt and cbrt keys, the kit's backspace icon, "to" in tape lines), but a fallback face in `--st-font-ui` or a note in LOOK.md would help everyone.
- **Testers:** use `agent-browser press <key>` for calculator keys (see Verified).

