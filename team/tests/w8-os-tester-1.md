# w8-os-tester-1: Horologe, Reckoner and Tavola lines, tested in a real browser

- Tester: os-tester-1, 07:24 to 08:00 UTC, 2026-12-29. Build: `main` at 2073f16 (branch `os-tester-1/w8`), `node server/index.js` with a fresh `DATA_DIR` per app, agent-browser at 1440x900, browser zone UTC.
- Ports: 18114 (Horologe), 18214 (Reckoner), 18314 (Tavola); the three runs ran at the same time (18214 and 18314 are not seat ports and were free).
- Accounts: demo / demo in two sessions per app, plus "otto" made with "Create an account" in each app's first run.
- Method: real mouse clicks and drags (`mouse move/down/up`), keys with `press` one key at a time. `eval` only read state (DOM text, saved files through the files API, caret) and, for evidence only, counted `createOscillator` calls (chime) and recorded export downloads. Native `<select>`s were set with `agent-browser select`.
- Scripts and logs: `/projects/sandbox/ops/os-tester-1/w8/` (`lib.sh`, `h1.sh` to `h4.sh` Horologe, `r1.sh`/`r2.sh` Reckoner, `t1.sh`/`t2.sh` Tavola, matching `.log` files). Screenshots: `/projects/sandbox/ops/shots/os-tester-1/w8/` (`h-*`, `r-*`, `t-*`).
- Verdicts: **PASS** = reproduced as written. **REWORD** = works, but the line is not exactly right; the corrected line holds only what I reproduced. **FAIL** = could not be done as written.

**Totals: 28 PASS, 10 REWORD, 0 FAIL** (Horologe 9 / 4 / 0, Reckoner 8 / 2 / 0, Tavola 11 / 4 / 0). All three apps are done.

## Horologe (w6-os-frontend-5)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Astronomical clock | PASS | h01-clock | App Cabinet > Horologe opened "Horologe — Clock". Readout 07:33:18, face "Clock showing 07:33:19", cornice "07:33"; `date -u` 07:33:19. Outer ring XXIV, I … XXIII (24 numerals) with the gold daylight arc ("Sun is up"). |
| 2 | Sun for a city | PASS | h02-sun-tokyo, h03-sun-reload | "Tokyo, Japan": 16:33 (`TZ=Asia/Tokyo date` 16:33), Sunrise 06:50, Sunset 16:35, Daylight 9 h 46 min, ring "in Tokyo". After a reload the select still read Tokyo, Japan. |
| 3 | 24-hour setting | PASS | h04-settings, h05-clock-12h, h06-world-12h | Settings > Date and time > 24-hour clock off: readout "7:33:35 AM" at once, world rows "8:33 AM", "2:33 …". |
| 4 | World clocks | PASS | h07-syd-list, h08-world-added, h13-world-reload | "syd" + Enter, "London" + Enter, "São Paulo" + Enter: Sydney 18:47 "11 h ahead", London 07:47 "Same time as here", São Paulo 04:47 "3 h behind", all "Today"; matches `TZ=… date`. |
| 5 | City search | PASS | h09-japan, h10-sao, h11-united-moved | "japan": Tokyo, Japan, Added. "sao": São Paulo, Brazil, Added. "united" + Down, Down, Up moved the highlight to Chicago and Enter added Chicago. |
| 6 | Reorder and remove | PASS | h12-reordered, h13-world-reload | After the up arrow on Tokyo and the trash on Kolkata, and a reload: Florence, Tokyo, New York, Sydney, London, São Paulo, Chicago. |
| 7 | Alarm while Horologe is closed | REWORD | h19-tea-form, h20-tea-set, h23-tea-note | Time 07:50 typed digit by digit, label "Tea", Enter; Horologe closed; at 07:50:00 the notification "Tea / Alarm at 07:50 · Once" appeared. **Clicking the notification was not reproduced** (my click missed the toast), so the corrected line leaves it out. |
| 8 | Repeating alarms | PASS | h26-mwf-form, h27-mwf-set, h28-mwf-off | Row "Mon, Wed, Fri · rings in 1 day" (toast "Alarm set for 08:00, in 1 day."); the switch turned it Off and the row read "Mon, Wed, Fri · off". |
| 9 | Ringing alarm | REWORD | h31-ringing, h32-snoozed | In a second session with Horologe open on Clock, at 07:50:00 the Alarms tab came forward with "Tea 07:50", Stop and Snooze 10 minutes; the chime made 3, then 6 oscillators (sound cannot be heard here). **I did not wait ten minutes after Snooze**, so the corrected line leaves the second ring out. |
| 10 | Timer | REWORD | h14-timer-3min, h17-timer-zero | "3 min" started at once: 02:58, a progress bar, "Running · ends at 07:51:00", Pause and Reset. Typing 1 and 30 set "Ready: 1 min 30 s" (h17), but I did not confirm in a picture that Enter started it or that Pause/Resume changed the countdown, so the corrected line holds only the preset. |
| 11 | Timer after closing | PASS | h42-timer-1min, h43-timer-done-note, h47-timer-note, h48-after-note-click, h49-timeisup | "1 min" started at 07:56:42 ("ends at 07:57:41"), Horologe closed; "Timer done / Your 1 min timer has finished." appeared at 07:57:42. Clicking it opened "Horologe — Timer" with "Time is up · finished at 07:57". (h3.sh/h4.sh) |
| 12 | Timer errors | REWORD | h17-timer-zero, h18-timer-neg | 0 and 0 + Enter: "Set a time longer than zero." under the fields, nothing started. **−2 was not reproduced**: my `press Minus` typed nothing, so 2 minutes started (h18). The corrected line names only 0 and 0. |
| 13 | Stopwatch with laps | PASS | h40-stopwatch, h41-stopwatch-reload | Space, L three times, Space: laps 1.35 / 0.96 / 1.25 s with totals 1.35 / 2.31 / 3.57, lap 2 marked Fastest and lap 1 Slowest; stopped at 00:04.33 with Resume. After a reload the same laps and 00:04.33 were there. |

## Reckoner (w6-os-frontend-5)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Keyboard calculation | PASS | r01-20, r02-03 | Opened from the App Cabinet, typed with no click: (2+3)×4 → 20; Escape → 0; 0.1+0.2 → 0.3. |
| 2 | Precedence, powers and percent | PASS | r03-prec | 14, 512, 220. |
| 3 | Plain-word errors | PASS | r04-div0, r05-fixed | "1÷0" with "Can't divide by zero." in the preview line under it; Backspace left "1÷"; 4 + Enter gave 0.25. |
| 4 | Scientific functions | PASS | r06-sin30, r07-asin, r08-rad | sin 30 = 0.5; Inv then sin⁻¹ 1 = 90; Deg switched to RAD and sin 30 gave −0.98803162409286. |
| 5 | Factorial, roots and logarithms | PASS | r09a-fact, r09-sqrt-log | 5 n! = → 120; sqrt 81 → 9; log 1000 → 3. |
| 6 | Memory keys | REWORD | r10a-mplus, r10-mr, r11a-after-reload | M+ after 120, C, MR → 120; after a reload MR → 120. **I could not confirm the "M" mark or that MC clears** (no element with the text "M" was found in my checks), so the corrected line leaves both out. |
| 7 | Tape | PASS | r12-tape-reload, r13-reuse, r14-copy, r15-clear-ask | All lines were back after a reload; clicking the 0.1+0.2 line put 0.3 in the display; the copy button showed "Copied 20"; Clear tape opened a question with a Clear button. |
| 8 | Converter | REWORD | r16-temp, r17-swap | Temperature, 100: "212 degrees Fahrenheit (°F)", "°F = °C × 9/5 + 32", kelvins 373.15. I clicked the swap button but did not confirm the result, so the corrected line leaves the swap out. |
| 9 | Renaissance corner | PASS | r18-braccia, r19-addtape | 10 braccia fiorentine a panno → "5.83626 metres", "1 braccio a panno = 0.583626 m"; the Renaissance corner has a note for each of the nine old measures; Add to tape added "10 braccio a panno to m = 5.83626 m". |
| 10 | Programmer mode | PASS | r20-prog-ff, r21-prog-wrap | FF&0F: HEX F, DEC 15, OCT 17, BIN 1111. 32-bit: 7FFFFFFF+1 → DEC −2147483648 (HEX 80000000). |

## Tavola (w7-os-frontend-3)

| # | Line | Verdict | Evidence | Notes |
|---|---|---|---|---|
| 1 | Sample board | PASS | t01-start, t02-sample | Frames "1 · The room" and "2 · The order of work"; four sticky notes, two texts, flowchart with arrows "two days", "yes", "no", a dashed box, the pen sketch with its caption. |
| 2 | New board | PASS | t03-prompt, t04-ideas, t29-cabinet | The prompt had "Untitled board" selected; typing Ideas + Enter gave "Tavola — Ideas.tavola". Cabinet > Documents listed Ideas.tavola (just now, 4.7 KB; Kind says "Text"). |
| 3 | Shapes and pen | REWORD | t05-shapes | R drag 120×80 rectangle, O drag 120×80 ellipse, D click 160×120 diamond, P drag pen line. **Shift for a square was not reproduced:** a Shift-drag gave 120×60, and a listener showed `shiftKey=false` on every pointermove while Shift was held, so this harness cannot test it. |
| 4 | Connected arrows | PASS | t06-arrow-moved | After dragging the second rectangle down to y 520, both arrow ends were still attached (saved file: a and b ids match the two rectangles). |
| 5 | Arrow labels | PASS | t07-label | Double-click on the arrow opened the label editor; "next" + Enter saved the label. |
| 6 | Sticky notes keep their text | PASS | t08-note, t28-reload | "Buy more paper" + Escape: editor closed, text kept and saved, and still drawn after a reload. |
| 7 | Text in place | PASS | t09-text | Double-click on the rectangle, "Plan", click outside: saved. T, click, "Free words", Enter: saved. |
| 8 | Select and edit | REWORD | t11-marquee, t12-resize, t13-dup | Marquee selected the items inside; the corner handle resized 120×80 to 200×100; Ctrl+D +1 item, Ctrl+C/Ctrl+V +1, Delete −1; Ctrl+] moved the ellipse forward (index 1 → 2). **Shift-click and Shift-resize were not reproduced** (pointer events carry no Shift here), so the corrected line leaves them out. |
| 9 | Style panel | PASS | t14-style | Saved style: fill lapis, dash dashed, width 4 (Bold). |
| 10 | Undo and redo | PASS | t15a-drawn, t15-undone, t16-redone | 1 item → Ctrl+Z 0 → Ctrl+Shift+Z 1. |
| 11 | Pan and zoom | REWORD | t17-zoom-menu | Hand tool (H) and middle-drag moved the view; + gave 125 %, - 100 % and 80 %, 0 fit, 1 100 %; the zoom menu lists Zoom in, Zoom out, Zoom to fit, 50 %, 100 %, 200 %. **Space-drag, the wheel and Ctrl+wheel did not reach the board in this harness** (as the builder noted), so the corrected line leaves them out. |
| 12 | Grid and minimap | PASS | t18-grid-off, t19-minimap | G removed the dot grid and a rectangle drawn then sat off the grid (663, 439.5, 74×56); G brought it back; a drag in the minimap moved the view. |
| 13 | Pictures on the board | REWORD | t20-picker, t21-picture | I opened a picker on Pictures; clicking Lute.svg and Enter placed the picture (saved at 260,180). I did not check that it lands in the middle, so the corrected line says "on the board". |
| 14 | Export | PASS | (t1.log) | Export as PNG downloaded Ideas.png (image/png, 135 KB); Export as SVG downloaded Ideas.svg. |
| 15 | Frames and presenting | PASS | t22-frames, t23-present1, t24-present2, t25-three, t26-left, t26b-space | Two frames; Present "1 of 2", Right "2 of 2", Escape ended it. Three shapes selected: Left gave x 20, 20, 20; Space across spaced them. |

## Judge-style checks

| # | Check | Result | Evidence | Notes |
|---|---|---|---|---|
| J1 | A second account sees nothing of the first | PASS | h33-otto, r25-otto, t30-otto | otto: Horologe "Sun for" Rome (demo had Tokyo); Reckoner tape "No calculations yet."; Tavola lists only the sample board and `/Documents/Ideas.tavola` answers 404. |
| J2 | Same account, second session | PASS | h34-second-session, r26-second, t31-second | Sun for Tokyo; the same tape lines; the Ideas board with the same texts. |
| J3 | Typing slowly | PASS | r22-slow, t-log, h19-tea-form | One key per second: converter Value "12345" caret 5; sticky note "slow" caret 4; alarm label "Tea" caret 3. |
| J4 | Escape while editing | PASS | r23-escape-value, t08-note, h29-escape-form | Escape kept "12345" in Value and kept the note text. In the New alarm form, Escape cancels the form (like Cancel). |
| J5 | Later edits saved too | PASS | t27-reopen, r24-reopen | A note added after earlier autosaves was there after closing and reopening the board; the tape kept the later 7×6 after close and reopen. |
| J6 | Local time | PASS | h01-clock, t29-cabinet | Zone UTC (could not be changed here). Readout 07:33:18 against `date -u` 07:33:19; Cabinet shows Ideas.tavola "just now". |

## Bugs found (worst first)
1. No line failed. The worst wording problems: Tavola's Shift features (square, Shift-click, keep proportions), Space-drag and the wheel cannot be reproduced in this harness. Please try them by hand before they go back in.
2. Cabinet shows Ideas.tavola with Kind "Text" (no Tavola kind or icon), as the builder's request for a `.tavola` file icon says.
3. Untested parts left out of corrected lines: clicking the alarm notification, the second ring after Snooze, typed timer start and Pause/Resume, −2 minutes, the "M" mark and MC, the converter swap, the picture landing in the middle.

## Final lines for FEATURES.md (all reproduced as written)

```
## Horologe
- Astronomical clock: open Horologe and see a clock face whose hands and large digital readout show the same time as the cornice clock, ringed by the 24 hours in Roman numerals with a gold arc for the hours of daylight.
- Sun for a city: on the Clock tab choose "Tokyo, Japan" under "Sun for" and see Tokyo's local time, sunrise, sunset and daylight length, with the gold arc and the sun dot moved to Tokyo's hours; the choice is still there after a reload.
- 24-hour setting: turn the 24-hour clock off in Settings and the Horologe readout and world clocks switch to "6:21:59 AM" style at once.
- World clocks: on the World tab type "syd" in the search field and press Enter, then add "London" and "São Paulo" the same way, and each row shows the city's local time, Today or Tomorrow, and how many hours it is ahead or behind.
- City search: type "japan" or "sao" in the World search to find Tokyo or São Paulo, move with Up and Down and add with Enter; a city already in the list is marked "Added".
- Reorder and remove world clocks: click the up arrow next to Tokyo and the trash next to Kolkata, reload the page, and the new order is kept and Kolkata is gone.
- Alarm while Horologe is closed: on the Alarms tab click New alarm, type a time two minutes ahead and the label "Tea", press Enter, close Horologe, and two minutes later a "Tea" notification appears.
- Repeating alarms: click New alarm, click Mon, Wed and Fri under "Repeat on", click Set alarm, and the row reads "Mon, Wed, Fri · rings in …"; its switch turns it off and the row then says "off".
- Ringing alarm: with Horologe open on another tab when an alarm comes due, the Alarms tab comes forward with the alarm's label, a soft chime, and Stop and Snooze 10 minutes buttons.
- Timer: on the Timer tab click "3 min" and the countdown starts with a progress bar and the time it ends, with Pause and Reset buttons.
- Timer after closing: click the "1 min" preset, close Horologe, and a minute later a "Timer done" notification appears; reopening Horologe shows "Time is up · finished at" that time.
- Timer errors: type 0 minutes and 0 seconds and press Enter; "Set a time longer than zero." appears under the fields and nothing starts.
- Stopwatch with laps: on the Stopwatch tab press Space, press L three times, press Space again, and see each lap's split and total with the fastest and slowest marked; it is still there after a reload.

## Reckoner
- Keyboard calculation: open Reckoner, type (2+3)*4 and press Enter to see 20, press Escape, then type 0.1+0.2 and press Enter to see 0.3.
- Precedence, powers and percent: type 2+3*4 Enter to get 14, 2^3^2 Enter to get 512, and 200+10% Enter to get 220.
- Plain-word errors: type 1/0 and press Enter to read "Can't divide by zero." under the number; Backspace fixes the calculation, which is kept.
- Scientific functions: click Scientific, click sin, type 30 and press Enter to get 0.5; click Inv, then sin⁻¹, type 1 and press Enter to get 90; the Deg key switches to radians.
- Factorial, roots and logarithms: in Scientific type 5, click n! and = to get 120; click sqrt, type 81, Enter for 9; click log, type 1000, Enter for 3.
- Memory keys: after 5! = 120 click M+, click C, then MR to bring back 120; the memory is still there after a reload.
- Tape: do two calculations, reload the page, and both are still on the Tape; click a line to reuse its result, click its copy button to copy it, and Clear tape asks before removing everything.
- Converter: click Converter, choose Temperature, type 100 and see 212 degrees Fahrenheit with the formula and the value in kelvins.
- Renaissance corner: in Converter choose Renaissance, type 10 with From "braccia fiorentine a panno" and To "metres" to see 5.83626 metres, with a historical note for every old measure; Add to tape puts it on the tape.
- Programmer mode: click Programmer, type FF&0F and press Enter to see HEX F, DEC 15, OCT 17 and BIN 1111; with 32-bit chosen, 7FFFFFFF+1 Enter wraps to −2147483648.

## Tavola
- Sample board: open Tavola from the App Cabinet and click "Plan for a studiolo" under Boards in Documents; two titled frames show sticky notes, text, a flowchart of shapes joined by labelled arrows and a pen sketch.
- New board: in Tavola choose Board > New board…, type "Ideas" and press Enter; the title reads "Tavola — Ideas.tavola" and Cabinet shows Ideas.tavola in Documents.
- Shapes and pen: press R and drag for a rectangle, O and drag for an ellipse, D and click for a diamond, P and drag for a smooth freehand line.
- Connected arrows: draw two rectangles, press A and drag from inside the first to inside the second, press V and drag the second rectangle away; the arrow stays attached at both ends.
- Arrow labels: double-click an arrow, type "next" and press Enter; the label sits on the middle of the arrow.
- Sticky notes keep their text: press N, click the board, type a sentence and press Escape; the note keeps the text, and it is still there after reloading the page.
- Text in place: double-click a shape, type and click outside (or press Enter); press T and click the board to write free text.
- Select and edit: drag a box around shapes to select them, drag a corner handle to resize, Ctrl+D duplicates, Ctrl+C then Ctrl+V copies, Delete removes, Ctrl+] brings forward.
- Style panel: select a rectangle and pick Lapis under Fill, Dashed and Bold in the panel at the top right; the rectangle changes at once.
- Undo and redo: draw a shape, press Ctrl+Z and it disappears, press Ctrl+Shift+Z and it is back.
- Pan and zoom: the hand tool (H) or a middle-button drag moves the board; + and - zoom, 0 fits everything, 1 goes to 100%, and the zoom menu offers 50%, 100% and 200%.
- Grid and minimap: press G to turn the dot grid and snapping off and on, and drag inside the minimap at the bottom right to move around the board.
- Pictures on the board: press I, pick a picture in Pictures and press Enter; it appears on the board.
- Export: choose Board > Export as PNG (or Export as SVG); a picture of the whole board downloads.
- Frames and presenting: press F and drag two frames, click Present, press Right for the next frame and Escape to stop; select three shapes and click Left or Space across in the panel to line them up.
```

Left out: no line is left out; all 38 are in the block, 10 of them corrected. Parts removed from corrected lines because I could not reproduce them here: clicking the alarm notification, the second ring ten minutes after Snooze, starting a typed 1 min 30 s with Enter and Pause/Resume, −2 minutes, the "M" mark and MC, the converter swap, Tavola's Shift features, Space-drag, the wheel and Ctrl+wheel, and the picture landing in the middle.
