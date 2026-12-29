#!/usr/bin/env bash
# Monochord browser test: tests/e2e/monochord.sh <port>
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# New song (prompt) -> /Documents/<name>.mono; real clicks and a drag set notes; voice, tempo; Play moves
# the playhead; pattern B chained after A plays in Song mode; live keys; reload brings the song back from
# the file; Export WAV writes /Music/<name>.wav (decodes, right length); the toast's Play opens Cantoria.
# Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/monochord.sh <port>}"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session monochord-$PORT"
SHOTS="${SHOTS:-/projects/sandbox/ops/shots/monochord}"
WORK="$(mktemp -d /projects/sandbox/ops/mono-e2e.XXXX 2>/dev/null || mktemp -d)"
JAR="$WORK/jar"; HX='X-Requested-With: studiolo'
mkdir -p "$SHOTS"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" | tr -d '"'; }
pos() { js "(()=>{const e=document.querySelector(\"$1\");if(!e)return 'none';const r=e.getBoundingClientRect();return Math.round(r.left+r.width/2)+' '+Math.round(r.top+r.height/2)})()"; }
clicksel() {
  local P; P=$(pos "$1"); [ "$P" = "none" ] && { bad "nothing matches $1"; return 1; }
  set -- $P; $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; sleep 0.3
}
cell() { echo ".mono-cell[data-row='$1'][data-step='$2']"; }
on() { js "document.querySelectorAll('.mono-cell.is-on').length"; }
head() { js "[...document.querySelectorAll('.mono-stepno')].findIndex(e=>e.classList.contains('is-head'))"; }
curl -s -c "$JAR" -b "$JAR" -H "$HX" -H 'Content-Type: application/json' -d '{"username":"demo","password":"demo"}' "$BASE/api/auth/login" >/dev/null

$AB set viewport 1440 900 >/dev/null
$AB open "$BASE/" >/dev/null
$AB fill "input[name=username]" demo >/dev/null; $AB fill "input[name=password]" demo >/dev/null; $AB click "button[type=submit]" >/dev/null
sleep 2
$AB press Control+k >/dev/null; sleep 0.5; $AB keyboard type "Monochord" >/dev/null; sleep 0.8; $AB press Enter >/dev/null; sleep 2

# New song through the kit prompt
js "[...document.querySelectorAll('.mono button')].find(b=>b.innerText.trim()==='New song').setAttribute('data-t','new')" >/dev/null
clicksel ".mono button[data-t=new]"; sleep 0.4
$AB press Control+a >/dev/null; $AB keyboard type "Test Tune" >/dev/null; $AB press Enter >/dev/null; sleep 1.2
S=$(curl -s -b "$JAR" -H "$HX" "$BASE/api/fs/stat?path=%2FDocuments%2FTest%20Tune.mono")
case "$S" in *'"name":"Test Tune.mono"'*) ok "New made /Documents/Test Tune.mono";; *) bad "no file after New: $S";; esac

# Notes: three clicks and a drag across four steps of one row
clicksel "$(cell 0 0)"; clicksel "$(cell 2 4)"; clicksel "$(cell 4 8)"
set -- $(pos "$(cell 5 10)"); $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null
for st in 11 12 13; do set -- $(pos "$(cell 5 $st)"); $AB mouse move $1 $2 >/dev/null; done
$AB mouse up >/dev/null; sleep 0.3
N=$(on); [ "$N" = "7" ] && ok "clicks and a drag set 7 lute notes" || bad "expected 7 notes, found $N"
clicksel "$(cell 2 4)"; N=$(on); [ "$N" = "6" ] && ok "clicking a note again clears it" || bad "clear gave $N"
clicksel "$(cell tabor 0)"; clicksel "$(cell tabor 8)"
# Recorder voice gets its own notes; lute notes show as ghosts
js "[...document.querySelectorAll('.mono-voice__name')].find(b=>b.innerText==='Recorder').setAttribute('data-t','rec')" >/dev/null
clicksel ".mono-voice__name[data-t=rec]"
G=$(js "document.querySelectorAll('.mono-cell.is-ghost').length"); clicksel "$(cell 7 2)"
N=$(on); [ "$N" = "3" ] && [ "$G" -ge 6 ] && ok "Recorder has its own grid (3 on incl. tabor, $G lute ghosts)" || bad "recorder grid on=$N ghosts=$G"
# Tempo + button twice
js "[...document.querySelectorAll('.mono-tempo button')].pop().setAttribute('data-t','plus')" >/dev/null
clicksel ".mono-tempo button[data-t=plus]"; clicksel ".mono-tempo button[data-t=plus]"
T=$(js "document.querySelector('.mono-tempo input').value"); [ "$T" = "98" ] && ok "tempo 98 after two +" || bad "tempo $T"

# Mode and root: E Phrygian relabels the rows
$AB select ".mono-mode select" phrygian >/dev/null; sleep 0.2; $AB select ".mono-root select" 4 >/dev/null; sleep 0.4
LB=$(js "[...document.querySelectorAll('.mono-rowlabel')].slice(0,8).map(e=>e.firstChild.textContent).join(' ')")
[ "$LB" = "E D C B A G F E" ] && ok "E Phrygian rows: $LB" || bad "rows after mode/root: $LB"
# Play: the playhead moves
clicksel ".mono-play"; sleep 0.6; H1=$(head); sleep 0.7; H2=$(head)
[ "$H1" != "$H2" ] && [ "$H1" -ge 0 ] && ok "playhead moves ($H1 -> $H2)" || bad "playhead $H1 -> $H2"
$AB press a >/dev/null; L=$(js "document.querySelectorAll('.mono-row.is-lit').length"); [ "$L" = "1" ] && ok "key A plays and lights the low row" || bad "live key lit $L rows"
$AB screenshot "$SHOTS/playing.png" >/dev/null
clicksel ".mono-play"; sleep 0.3; H3=$(head); [ "$H3" = "-1" ] && ok "Stop clears the playhead" || bad "after stop head=$H3"

# Pattern B, chain A B, Song mode
js "[...document.querySelectorAll('.mono-pat')].find(b=>b.innerText==='B').setAttribute('data-t','pb')" >/dev/null
clicksel ".mono-pat[data-t=pb]"
clicksel "$(cell 6 0)"; clicksel "$(cell 6 4)"
js "document.querySelector('[aria-label=\"Add pattern B to the song\"]').setAttribute('data-t','addb')" >/dev/null
clicksel "[data-t=addb]"
CH=$(js "[...document.querySelectorAll('.mono-chip > span')].map(e=>e.innerText).join(' ')"); [ "$CH" = "A B" ] && ok "song order is A B" || bad "song order '$CH'"
js "[...document.querySelectorAll('.mono-transport [role=radio], .mono-transport button')].find(b=>b.innerText.trim()==='Song').setAttribute('data-t','songmode')" >/dev/null
clicksel "[data-t=songmode]"
clicksel ".mono-play"; sleep 0.8
C1=$(js "[...document.querySelectorAll('.mono-chip')].findIndex(e=>e.classList.contains('is-playing'))"); sleep 2.6
C2=$(js "[...document.querySelectorAll('.mono-chip')].findIndex(e=>e.classList.contains('is-playing'))")
[ "$C1" = "0" ] && [ "$C2" = "1" ] && ok "Song mode plays A then B (chip $C1 -> $C2)" || bad "chain chips $C1 -> $C2"
$AB screenshot "$SHOTS/song-mode.png" >/dev/null
clicksel ".mono-play"
sleep 1.6
SV=$(js "document.querySelector('.mono-save').innerText"); [ "$SV" = "Saved" ] && ok "autosave says Saved" || bad "save state $SV"

# Reload: the window comes back on the file
$AB open "$BASE/" >/dev/null; sleep 3
R=$(js "(()=>{const t=document.querySelector('.mono-tempo input');return [document.querySelector('.mono-file')?.innerText, t&&t.value, document.querySelectorAll('.mono-cell.is-on').length, [...document.querySelectorAll('.mono-chip > span')].map(e=>e.innerText).join(' ')].join('|')})()")
[ "$R" = "Test Tune|98|8|A B" ] && ok "after reload: name, tempo 98, 8 notes on pattern A lute+tabor, order A B" || bad "after reload got $R"

# Export WAV
clicksel ".mono-export"; sleep 4
TO=$(js "[...document.querySelectorAll('.st-toast')].map(t=>t.innerText.replace(/\\n/g,' ')).join(' / ')")
case "$TO" in *"Test Tune.wav"*) ok "toast names the file: $TO";; *) bad "toast: $TO";; esac
W=$(curl -s -b "$JAR" -H "$HX" "$BASE/api/fs/stat?path=%2FMusic%2FTest%20Tune.wav")
SZ=$(echo "$W" | sed -n 's/.*"size":\([0-9]*\).*/\1/p')
[ -n "$SZ" ] && [ "$SZ" -gt 500000 ] && ok "/Music/Test Tune.wav is $SZ bytes" || bad "wav stat: $W"
curl -s -b "$JAR" -H "$HX" "$BASE/api/fs/read?path=%2FMusic%2FTest%20Tune.wav" -o "$WORK/t.wav"
INFO=$(node -e "const b=require('fs').readFileSync('$WORK/t.wav');const s=b.toString('latin1',0,400);const sr=b.readUInt32LE(24),ch=b.readUInt16LE(22);const i=s.indexOf('data');const n=b.readUInt32LE(i+4);console.log(s.slice(0,4)+' '+sr+' '+ch+' '+(n/(sr*ch*2)).toFixed(2)+' '+/INAM[\\s\\S]{4}Test Tune/.test(s))")
echo "wav: $INFO"
DUR=$(echo "$INFO" | cut -d' ' -f4); EXP=$(awk 'BEGIN{print 2*16*60/98/4 + 2.4}')
awk -v d="$DUR" -v e="$EXP" 'BEGIN{exit !(d>e-0.2 && d<e+0.3)}' && ok "WAV lasts $DUR s (two patterns at 98 BPM plus the reverb tail, expected $EXP)" || bad "WAV duration $DUR, expected $EXP"
case "$INFO" in RIFF*true) ok "WAV has RIFF header and INAM title";; *) bad "WAV header/tags: $INFO";; esac

# The toast's Play opens it in Cantoria
js "[...document.querySelectorAll('.st-toast button')].find(b=>b.innerText.trim()==='Play').setAttribute('data-t','tplay')" >/dev/null
clicksel "[data-t=tplay]"; sleep 2.5
CT=$(js "(()=>{const a=document.querySelector('audio.cant-audio');return a?[a.currentTime.toFixed(1),document.querySelector('.cant-bar__title').innerText].join('|'):'none'})()")
case "$CT" in 0.0*|none) bad "Cantoria did not play the export ($CT)";; *"|Test Tune") ok "Cantoria plays the export ($CT)";; *) bad "Cantoria shows $CT";; esac
$AB screenshot "$SHOTS/cantoria-plays-export.png" >/dev/null
$AB eval "(()=>{const t=document.documentElement.dataset.theme==='day'?'lamplight':'day';fetch('/api/settings',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'studiolo'},body:JSON.stringify({theme:t})});return t})()" >/dev/null; sleep 1.2
TH=$(js "document.documentElement.dataset.theme"); echo "theme now $TH"
$AB screenshot "$SHOTS/other-theme.png" >/dev/null

ERR=$($AB errors 2>&1)
if [ -n "$(echo "$ERR" | grep -v '^\s*$' | grep -vi 'no errors')" ]; then bad "page errors: $ERR"; else ok "no page errors"; fi
$AB close >/dev/null 2>&1
[ $fail = 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $fail
