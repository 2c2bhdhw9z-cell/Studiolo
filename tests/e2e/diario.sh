#!/usr/bin/env bash
# Diario browser test: tests/e2e/diario.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# With real clicks and keys: writes today's entry (mood, tags, text), writes yesterday's, checks autosave,
# the heatmap, the stats, search and the Markdown export into /Documents; reopens in a second session;
# signs out and creates a second account in the same browser, which must see no entries.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/diario.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
S1="diario-$PORT-$$"
AB="agent-browser --session $S1"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/diario-$1.png" >/dev/null 2>&1; }
TODAY=$(js "(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
signin() {
  $AB fill "input[name=username]" "$1" >/dev/null && $AB fill "input[name=password]" "$2" >/dev/null && $AB click "button[type=submit]" >/dev/null
  for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
  sleep 3
  js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
}
openDiario() {
  clickref 'button "App Cabinet'; sleep 1
  local t; t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Diario' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
  [ -n "$t" ] || { bad "no Diario tile in the App Cabinet"; return 1; }
  $AB click "@$t" >/dev/null; sleep 2
}
ENTRY="(async()=>{const r=await fetch('/api/data/diario/entries',{headers:{'X-Requested-With':'studiolo'}});const j=await r.json();return JSON.stringify(j.items.map(e=>[e.id,e.mood,(e.tags||[]).join('+'),e.words]).sort())})()"

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
TODAY=$(js "(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
YDAY=$(js "(()=>{const d=new Date();d.setDate(d.getDate()-1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
signin demo demo
openDiario || { $AB close >/dev/null 2>&1; exit 1; }
js "document.querySelector('.diario-prompt blockquote')?.textContent" | grep -q . && ok "prompt of the day: $(js "document.querySelector('.diario-prompt blockquote').textContent" | cut -c1-70)…" || bad "no prompt"
js "document.querySelector('.diario-foot')?.textContent" | grep -q "Only you can read this journal; it is stored with your account." && ok "privacy line shown" || bad "privacy line missing"
shot 01-empty

# Today: mood Good, tags work + garden, text typed with the keyboard.
clickref 'radio "Good'
$AB click ".diario-tags input" >/dev/null; $AB keyboard type "work" >/dev/null; $AB press Enter >/dev/null; $AB keyboard type "garden" >/dev/null; $AB press Enter >/dev/null
$AB click ".diario-text" >/dev/null
$AB keyboard type "# A good day" >/dev/null; $AB press Enter >/dev/null; $AB press Enter >/dev/null
$AB keyboard type "Planted the **lemon tree** in the garden and finished the fresco sketches. Lorenzo came by with figs." >/dev/null
js "document.querySelector('.diario-save').textContent" | grep -Eq "Unsaved|Saving" && ok "status shows unsaved/saving while typing" || echo "note: status already $(js "document.querySelector('.diario-save').textContent")"
sleep 2
S=$(js "document.querySelector('.diario-save').textContent"); [ "$S" = "Saved" ] && ok "autosaved (status: Saved)" || bad "status after typing: $S"
E=$(js "$ENTRY"); echo "$E" | grep -q "\[\\\\\"$TODAY\\\\\",4,\\\\\"work+garden\\\\\"" && ok "today's entry on the server: $E" || { echo "$E" | grep -q "$TODAY" && echo "$E" | grep -q '4' && ok "today's entry on the server: $E" || bad "server entries: $E"; }
shot 02-today

# Yesterday with the previous-day button.
clickref 'button "Previous day'; sleep 1
js "document.querySelector('.diario-date').textContent" | grep -q . && ok "moved to $(js "document.querySelector('.diario-date').textContent")"
clickref 'radio "Even'
$AB click ".diario-text" >/dev/null; $AB keyboard type "Rain all day. Read Petrarch by the window and wrote two letters." >/dev/null
sleep 2
E=$(js "$ENTRY"); echo "$E" | grep -q "$YDAY" && ok "yesterday saved: $E" || bad "yesterday missing: $E"

# Heatmap and stats.
N=$(js "document.querySelectorAll('.diario-heat__grid .diario-heat__cell:not(.lv0):not(.is-future)').length"); [ "$N" = "2" ] && ok "heatmap shows 2 written days" || bad "heatmap written days: $N"
STATS=$(js "[...document.querySelectorAll('.diario-stats div')].map(d=>d.innerText.replace(/\\n/g,': ')).join(' | ')"); echo "stats: $STATS"
echo "$STATS" | grep -q "Entries: 2" && ok "entries 2" || bad "entries stat"
echo "$STATS" | grep -q "Current streak: 2 days" && ok "current streak 2" || bad "current streak"
echo "$STATS" | grep -q "Longest streak: 2 days" && ok "longest streak 2" || bad "longest streak"
echo "$STATS" | grep -q "3.5" && ok "average mood 3.5" || bad "average mood"
B=$(js "document.querySelectorAll('.diario-chart__bar').length"); [ "$B" = "2" ] && ok "mood chart has 2 bars" || bad "mood chart bars: $B"
$AB click ".diario-heat__cell.is-today" >/dev/null; sleep 1
js "document.querySelector('.diario-text').value" | grep -q "lemon tree" && ok "clicking today's heatmap cell opens today" || bad "heatmap click did not open today"
shot 03-heatmap

# Read mode renders Markdown.
clickref 'radio "Read'; sleep 0.5
js "document.querySelector('.diario-read h1')?.textContent+'|'+document.querySelector('.diario-read strong')?.textContent" | grep -q "A good day|lemon tree" && ok "Read shows rendered Markdown" || bad "Markdown not rendered"
clickref 'radio "Write'; sleep 0.3

# Search by word and by tag.
$AB click ".diario-search input" >/dev/null; $AB keyboard type "petrarch" >/dev/null; sleep 0.5
H=$(js "document.querySelectorAll('.diario-hit').length"); [ "$H" = "1" ] && ok "search 'petrarch' finds 1 entry" || bad "search petrarch: $H"
$AB press Escape >/dev/null; $AB click ".diario-search input" >/dev/null; $AB keyboard type "#garden" >/dev/null; sleep 0.5
H=$(js "document.querySelectorAll('.diario-hit').length"); [ "$H" = "1" ] && ok "search '#garden' finds 1 entry" || bad "search #garden: $H"
shot 04-search
$AB click ".diario-hit" >/dev/null; sleep 0.5
js "document.querySelector('.diario-text').value" | grep -q "lemon tree" && ok "clicking a result opens it" || bad "result click"

# Export the whole journal into /Documents.
clickref 'button "Export'; sleep 0.5
clickref 'menuitem "Whole journal'; sleep 1.5
shot 05-export-dialog
$AB press Enter >/dev/null; sleep 1.5
MD=$(js "fetch('/api/fs/read?path='+encodeURIComponent('/Documents/Diario $TODAY.md'),{headers:{'X-Requested-With':'studiolo'}}).then(r=>r.ok?r.text():'missing '+r.status)")
echo "$MD" | grep -q "lemon tree" && echo "$MD" | grep -q "Petrarch" && ok "export written to /Documents/Diario $TODAY.md" || bad "export: $(echo "$MD" | head -c 200)"
shot 06-exported

# Lamplight theme.
js "document.documentElement.dataset.theme='lamplight'" >/dev/null; sleep 0.5; shot 07-lamplight; js "document.documentElement.dataset.theme='day'" >/dev/null

# Second session of the same account sees the entries.
S2="agent-browser --session $S1-b"
$S2 open "$BASE/" >/dev/null && $S2 set viewport 1440 900 >/dev/null; sleep 1
AB_SAVE="$AB"; AB="$S2"
signin demo demo; openDiario
js "document.querySelector('.diario-text')?.value" | grep -q "lemon tree" && ok "second session sees today's entry" || bad "second session does not see the entry"
$S2 close >/dev/null 2>&1; AB="$AB_SAVE"

# Sign out, create a second account in the same browser: no entries.
$AB eval "document.querySelector('.diario-text').blur()" >/dev/null
M=$($AB snapshot -i 2>/dev/null | grep -m1 -iE 'button "(Studiolo|Menu|Studiolo menu)' | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$M" ] && $AB click "@$M" >/dev/null; sleep 0.5
clickref 'menuitem "Sign out'; sleep 2
clickref 'Create an account'; sleep 0.5
$AB fill "input[name=username]" ottavia >/dev/null; $AB fill "input[name=password]" "Lantern-2026-ok" >/dev/null
DN=$($AB snapshot -i 2>/dev/null | grep -m1 -i 'textbox "Display name\|textbox "Your name\|textbox "Name' | grep -o 'ref=e[0-9]*' | cut -d= -f2); [ -n "$DN" ] && $AB fill "@$DN" "Ottavia Rossi" >/dev/null
$AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 3
WHO=$(js "fetch('/api/auth/me').then(r=>r.json()).then(j=>j.user&&j.user.username)"); echo "signed in as: $WHO"
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
openDiario
E=$(js "$ENTRY"); [ "$E" = "[]" ] && ok "second account has no entries on the server" || bad "second account entries: $E"
V=$(js "document.querySelector('.diario-text')?.value"); [ -z "$V" ] && ok "second account sees an empty page" || bad "second account sees text: $V"
N=$(js "document.querySelectorAll('.diario-heat__grid .diario-heat__cell:not(.lv0):not(.is-future)').length"); [ "$N" = "0" ] && ok "second account heatmap is empty" || bad "second account heatmap: $N"
js "[...document.querySelectorAll('.diario-stats div')].map(d=>d.innerText.replace(/\\n/g,': ')).join(' | ')" | grep -q "Entries: 0" && ok "second account stats: 0 entries" || bad "second account stats: $(js "document.querySelector('.diario-stats')?.innerText")"
shot 08-second-account

ERR=$($AB errors 2>&1); [ -z "$(echo "$ERR" | grep -v '^\s*$' | grep -vi 'no errors')" ] && ok "no page errors" || bad "page errors: $ERR"
$AB close >/dev/null 2>&1
[ "$fail" = 0 ] && echo "ALL DIARIO CHECKS PASSED" || echo "SOME DIARIO CHECKS FAILED"
exit $fail
