#!/usr/bin/env bash
# Cantoria browser test: tests/e2e/cantoria.sh <port>
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo) and the four
# seeded dances in /Music. Opens Cantoria with Ctrl+K, checks titles/artist/durations from the WAV INFO
# chunk, plays every dance with a real double-click (currentTime advances, the visualiser draws), seeks
# with the arrow keys and the seek bar, Shift+Right for next, shuffle and repeat, Play next / Add to
# queue and a drag in the queue, makes a playlist from a multi-selection, reloads and finds it again.
# Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/cantoria.sh <port>}"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session cantoria-$PORT"
SHOTS="${SHOTS:-/projects/sandbox/ops/shots/cantoria}"
mkdir -p "$SHOTS"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" | tr -d '"'; }
pos() { js "(()=>{const e=document.querySelector(\"$1\");if(!e)return 'none';const r=e.getBoundingClientRect();return Math.round(r.left+r.width/2)+' '+Math.round(r.top+r.height/2)})()"; }
clicksel() {
  local P; P=$(pos "$1"); [ "$P" = "none" ] && { bad "nothing matches $1"; return 1; }
  set -- $P; $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; sleep 0.4
}
dblsel() { local P; P=$(pos "$1"); [ "$P" = "none" ] && { bad "nothing matches $1"; return 1; }; $AB dblclick "$1" >/dev/null; sleep 0.8; }
ctime() { js "Math.round(document.querySelector('audio.cant-audio').currentTime*10)/10"; }
row() { echo ".cant-list [data-path='/Music/$1']"; }
gt() { awk -v a="$1" -v b="$2" 'BEGIN{exit !(a>b)}'; }
opener() { $AB press Control+k >/dev/null; sleep 0.5; $AB keyboard type "Cantoria" >/dev/null; sleep 0.8; $AB press Enter >/dev/null; sleep 2.5; }

$AB set viewport 1440 900 >/dev/null
$AB open "$BASE/" >/dev/null
$AB fill "input[name=username]" demo >/dev/null; $AB fill "input[name=password]" demo >/dev/null; $AB click "button[type=submit]" >/dev/null
sleep 2
opener

# Library: four dances with INFO titles, artist and durations
LIB=$(js "[...document.querySelectorAll('.cant-list .cant-row')].map(r=>r.innerText.replace(/\\n/g,' / ')).join(' | ')")
echo "library: $LIB"
for t in "Pavana La Studiola" "Gagliarda del Duca" "Saltarello di Urbino" "Bassa danza La Gubbiese"; do
  case "$LIB" in *"$t / Studiolo Consort / Dances for the Studiolo / 0:"*) ok "library shows $t with artist, album and duration";; *) bad "library misses $t";; esac
done

# Play each dance by double-click; currentTime advances; title follows
for f in "01 Pavana La Studiola.wav" "02 Gagliarda del Duca.wav" "03 Saltarello di Urbino.wav" "04 Bassa danza La Gubbiese.wav"; do
  dblsel "$(row "$f")"; sleep 1.6
  T=$(ctime); TITLE=$(js "document.querySelector('.cant-bar__title').innerText")
  if gt "$T" 0.4; then ok "$f plays (currentTime $T, bar shows $TITLE)"; else bad "$f does not advance (currentTime $T)"; fi
done
WT=$(js "[...document.querySelectorAll('.st-window, [class*=window]')].map(w=>w.innerText.split('\\n')[0]).find(s=>/Cantoria/i.test(s))||''")
case "$WT" in *"Bassa danza La Gubbiese"*) ok "window title names the song ($WT)";; *) bad "window title is '$WT'";; esac
PEAK=$(js "document.querySelector('canvas.cant-viz').dataset.peak")
PIX=$(js "(()=>{const c=document.querySelector('canvas.cant-viz');const d=c.getContext('2d').getImageData(0,0,c.width,Math.round(c.height*0.7)).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>0)n++;return n})()")
if gt "$PEAK" 0.05 && gt "$PIX" 200; then ok "visualiser draws (peak $PEAK, $PIX painted pixels above the line)"; else bad "visualiser flat (peak $PEAK, $PIX px)"; fi
MS=$(js "navigator.mediaSession&&navigator.mediaSession.metadata?[navigator.mediaSession.metadata.title,navigator.mediaSession.metadata.artist,navigator.mediaSession.playbackState].join('|'):'none'")
[ "$MS" = "Bassa danza La Gubbiese|Studiolo Consort|playing" ] && ok "Media Session has the song for the media keys ($MS)" || bad "media session: $MS"
$AB screenshot "$SHOTS/playing.png" >/dev/null

# Keys: Space pauses, Right seeks +5 s, Shift+Left goes back a song
clicksel ".cant-now__title"
$AB press Space >/dev/null; sleep 0.5
P=$(js "document.querySelector('audio.cant-audio').paused"); [ "$P" = "true" ] && ok "Space pauses" || bad "Space did not pause ($P)"
A=$(ctime); $AB press ArrowRight >/dev/null; sleep 0.3; B=$(ctime)
if gt "$B" "$(awk -v a="$A" 'BEGIN{print a+4}')"; then ok "Right seeks forward ($A -> $B)"; else bad "Right did not seek ($A -> $B)"; fi
$AB press ArrowLeft >/dev/null; sleep 0.3; C=$(ctime); gt "$B" "$C" && ok "Left seeks back ($B -> $C)" || bad "Left did not seek back ($B -> $C)"
$AB press Space >/dev/null; sleep 0.8
P=$(js "document.querySelector('audio.cant-audio').paused"); [ "$P" = "false" ] && ok "Space plays again" || bad "Space did not resume"
$AB press Shift+ArrowRight >/dev/null; sleep 1
TITLE=$(js "document.querySelector('.cant-bar__title').innerText"); [ "$TITLE" = "Gagliarda del Duca" ] && ok "Shift+Right goes to the next song (Bassa danza -> $TITLE)" || bad "Shift+Right gave '$TITLE'"
$AB press Shift+ArrowLeft >/dev/null; sleep 1
TITLE=$(js "document.querySelector('.cant-bar__title').innerText"); [ "$TITLE" = "Bassa danza La Gubbiese" ] && ok "Shift+Left goes back to the previous song" || bad "Shift+Left gave '$TITLE'"

# Seek bar: a real click at 75 % of the bar
P=$(js "(()=>{const r=document.querySelector('.cant-seek').getBoundingClientRect();return Math.round(r.left+r.width*0.75)+' '+Math.round(r.top+r.height/2)})()")
set -- $P; $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; sleep 0.5
T=$(ctime); D=$(js "Math.round(document.querySelector('audio.cant-audio').duration)")
if gt "$T" "$(awk -v d="$D" 'BEGIN{print d*0.6}')"; then ok "seek bar click jumps to $T s of $D s"; else bad "seek bar click gave $T of $D"; fi

# Shuffle and repeat
clicksel ".cant-shuffle"; S=$(js "document.querySelector('.cant-shuffle').getAttribute('aria-pressed')"); [ "$S" = "true" ] && ok "shuffle on" || bad "shuffle state $S"
clicksel ".cant-shuffle"
clicksel ".cant-repeat"; R1=$(js "document.querySelector('.cant-repeat').getAttribute('aria-label')")
clicksel ".cant-repeat"; R2=$(js "document.querySelector('.cant-repeat').getAttribute('aria-label')")
clicksel ".cant-repeat"; R3=$(js "document.querySelector('.cant-repeat').getAttribute('aria-label')")
[ "$R1|$R2|$R3" = "Repeat all|Repeat one|Repeat off" ] && ok "repeat cycles all, one, off" || bad "repeat gave $R1|$R2|$R3"

# Queue: play Pavana, then "Play next" Saltarello and "Add to queue" Gagliarda via the selection toolbar
dblsel "$(row '01 Pavana La Studiola.wav')"; sleep 0.5
clicksel "$(row '03 Saltarello di Urbino.wav')"
B1=$(js "[...document.querySelectorAll('.cant-tools button')].map(b=>b.innerText.trim()).join(',')")
echo "toolbar: $B1"
js "[...document.querySelectorAll('.cant-tools button')].find(b=>b.innerText.trim()==='Play next').setAttribute('data-t','pn')" >/dev/null
clicksel ".cant-tools button[data-t=pn]"
clicksel "$(row '02 Gagliarda del Duca.wav')"
js "[...document.querySelectorAll('.cant-tools button')].find(b=>b.innerText.trim()==='Add to queue').setAttribute('data-t','aq')" >/dev/null
clicksel ".cant-tools button[data-t=aq]"
js "[...document.querySelectorAll('.cant-side button')].find(b=>/Queue/.test(b.innerText)).setAttribute('data-t','qv')" >/dev/null
clicksel ".cant-side button[data-t=qv]"
Q=$(js "[...document.querySelectorAll('.cant-dlist .cant-q-title')].map(e=>e.innerText.replace('Now playing','').trim()).join(' > ')")
echo "queue: $Q"
case "$Q" in "Bassa danza La Gubbiese > Gagliarda del Duca > Pavana La Studiola > Saltarello di Urbino > Saltarello di Urbino > Gagliarda del Duca") ok "Play next puts Saltarello right after Pavana, Add to queue puts Gagliarda last";; *) bad "queue order is $Q";; esac
# drag the last queue row to the second place
N=$(js "document.querySelectorAll('.cant-dlist .cant-drow').length")
FROM=$(js "(()=>{const h=[...document.querySelectorAll('.cant-dlist .cant-handle')].pop().getBoundingClientRect();return Math.round(h.left+h.width/2)+' '+Math.round(h.top+h.height/2)})()")
TO=$(js "(()=>{const r=document.querySelectorAll('.cant-dlist .cant-drow')[1].getBoundingClientRect();return Math.round(r.left+20)+' '+Math.round(r.top+4)})()")
set -- $FROM $TO
$AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse move $1 $(( ($2 + $4) / 2 )) >/dev/null; $AB mouse move $3 $4 >/dev/null; $AB mouse up >/dev/null; sleep 0.4
Q2=$(js "[...document.querySelectorAll('.cant-dlist .cant-q-title')].map(e=>e.innerText.replace('Now playing','').trim()).join(' > ')")
echo "queue after drag: $Q2"
case "$Q2" in "Bassa danza La Gubbiese > Gagliarda del Duca > Gagliarda del Duca > Pavana La Studiola > Saltarello di Urbino > Saltarello di Urbino") ok "dragging the last row to second place reorders the queue ($N rows)";; *) bad "drag gave $Q2";; esac
$AB screenshot "$SHOTS/queue.png" >/dev/null

# Playlist from a multi-selection, then reload
js "[...document.querySelectorAll('.cant-side button')].find(b=>/Songs/.test(b.innerText)).setAttribute('data-t','sv')" >/dev/null
clicksel ".cant-side button[data-t=sv]"
clicksel "$(row '02 Gagliarda del Duca.wav')"
$AB press Shift+ArrowDown >/dev/null
sleep 0.4
SEL=$(js "document.querySelectorAll('.cant-list [aria-selected=true]').length"); [ "$SEL" = "2" ] && ok "two songs selected" || bad "selected $SEL songs"
js "[...document.querySelectorAll('.cant-tools button')].find(b=>/Playlist/.test(b.innerText)).setAttribute('data-t','ap')" >/dev/null
clicksel ".cant-tools button[data-t=ap]"; sleep 0.3
js "[...document.querySelectorAll('[role=menuitem]')].find(b=>/New playlist/.test(b.innerText)).setAttribute('data-t','np')" >/dev/null
clicksel "[data-t=np]"; sleep 0.4
$AB press Control+a >/dev/null; $AB keyboard type "Evening dances" >/dev/null; $AB press Enter >/dev/null; sleep 1
$AB open "$BASE/" >/dev/null; sleep 3
PLS=$(js "[...document.querySelectorAll('.cant-side .st-sidebar__item')].map(b=>b.innerText.replace(/\\n/g,' ')).join(',')")
echo "sidebar after reload: $PLS"
case "$PLS" in *"Evening dances 2"*) ok "playlist with 2 songs survives a reload";; *) bad "playlist missing after reload";; esac
js "[...document.querySelectorAll('.cant-side button')].find(b=>/Evening dances/.test(b.innerText)).setAttribute('data-t','pl')" >/dev/null
clicksel ".cant-side button[data-t=pl]"
PL=$(js "[...document.querySelectorAll('.cant-dlist .cant-q-title')].map(e=>e.innerText.trim()).join(' > ')")
[ "$PL" = "Gagliarda del Duca > Pavana La Studiola" ] && ok "playlist holds $PL" || bad "playlist holds $PL"
$AB screenshot "$SHOTS/playlist.png" >/dev/null
$AB eval "(()=>{const t=document.documentElement.dataset.theme==='day'?'lamplight':'day';fetch('/api/settings',{method:'PATCH',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Requested-With':'studiolo'},body:JSON.stringify({theme:t})});return t})()" >/dev/null; sleep 1.2
TH=$(js "document.documentElement.dataset.theme"); echo "theme now $TH"
$AB screenshot "$SHOTS/playlist-other-theme.png" >/dev/null

ERR=$($AB errors 2>&1)
if [ -n "$(echo "$ERR" | grep -v '^\s*$' | grep -vi 'no errors')" ]; then bad "page errors: $ERR"; else ok "no page errors"; fi
$AB close >/dev/null 2>&1
[ $fail = 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $fail
