#!/usr/bin/env bash
# Easel browser test: tests/e2e/easel.sh <port>
# Assumes a Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# Paints with real mouse drags and keys (brush, rectangle, fill, text + Escape, a second layer),
# checks that 6 undos and 6 redos give back the same pixels, saves to /Pictures/Easel test.png,
# closes the window, reopens the file from Cabinet with right-click > Open with > Easel (a double-click
# now opens pictures in Loggia), and compares the pixels
# with the saved file. Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/easel.sh <port>}"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session easel-$PORT"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
drag() { $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; shift 2; while [ $# -ge 2 ]; do $AB mouse move $1 $2 >/dev/null; shift 2; done; $AB mouse up >/dev/null; }
clickat() { $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; }
js() { $AB eval "$1" | tr -d '"'; }
SUM="(()=>{const v=[...document.querySelectorAll('.easel-view')].pop();const d=v.getContext('2d').getImageData(0,0,v.width,v.height).data;let h=0;for(let i=0;i<d.length;i+=7)h=(h*31+d[i])>>>0;return v.width+'x'+v.height+':'+h})()"
STEPS="[...document.querySelectorAll('.easel-status')].pop().innerText.match(/(\\d+) of (\\d+) steps/)[0]"

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 5  # let the saved layout finish restoring
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
r=$(refof 'button "App Cabinet'); $AB click "@$r" >/dev/null; sleep 1
t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Easel [^"]*"' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$t" ] || { bad "no Easel tile in the App Cabinet"; $AB close >/dev/null 2>&1; exit 1; }
$AB click "@$t" >/dev/null; sleep 2
P=$(js "(()=>{const p=document.querySelector('.easel-paper').getBoundingClientRect();return Math.round(p.x)+' '+Math.round(p.y)})()"); set -- $P; X=$1; Y=$2
$AB press b >/dev/null; drag $((X+50)) $((Y+100)) $((X+150)) $((Y+60)) $((X+250)) $((Y+120)) $((X+330)) $((Y+90))
$AB press r >/dev/null; drag $((X+400)) $((Y+60)) $((X+500)) $((Y+130)) $((X+600)) $((Y+220))
$AB press g >/dev/null; $AB click "button[aria-label=Vermilion]" >/dev/null; clickat $((X+500)) $((Y+140))
$AB press t >/dev/null; clickat $((X+60)) $((Y+300)); sleep 0.3; $AB keyboard type "Easel test" >/dev/null; $AB press Escape >/dev/null
$AB click "button[aria-label='Add layer']" >/dev/null
$AB press b >/dev/null; $AB click "button[aria-label=Ochre]" >/dev/null; drag $((X+60)) $((Y+420)) $((X+300)) $((Y+380)) $((X+600)) $((Y+430))
[ "$(js "$STEPS")" = "6 of 6 steps" ] || bad "expected 6 of 6 steps, got $(js "$STEPS")"
A=$(js "$SUM")
for i in 1 2 3 4 5 6; do $AB press Control+z >/dev/null; done
[ "$(js "$STEPS")" = "0 of 6 steps" ] || bad "after 6 undos: $(js "$STEPS")"
[ "$(js "$SUM")" != "$A" ] || bad "undo did not change the picture"
for i in 1 2 3 4 5 6; do $AB press Control+y >/dev/null; done
[ "$(js "$SUM")" = "$A" ] || bad "redo did not give back the same pixels"
$AB press Control+s >/dev/null; sleep 1
$AB press Control+a >/dev/null; $AB keyboard type "Easel test.png" >/dev/null; $AB press Enter >/dev/null; sleep 1
js "(()=>{const b=[...document.querySelectorAll('[aria-modal=true] button')].find(b=>/Replace/.test(b.textContent));if(b)b.click();return 'ok'})()" >/dev/null; sleep 1.5
case "$(js "[...document.querySelectorAll('.st-window')].map(w=>w.innerText.split('\\n')[0]).join('/')")" in
  *"Easel — Easel test.png"*) echo "ok: saved as /Pictures/Easel test.png" ;;
  *) bad "the title does not show Easel test.png" ;;
esac
r=$(refof 'button "Close"'); $AB click "@$r" >/dev/null; sleep 1.5
r=$(refof 'button "Cabinet"'); $AB click "@$r" >/dev/null; sleep 2
p=$($AB snapshot -i 2>/dev/null | grep -m1 'Pictures' | grep -o 'ref=e[0-9]*' | cut -d= -f2); [ -n "$p" ] && $AB click "@$p" >/dev/null; sleep 1.5
js "(()=>{const el=[...document.querySelectorAll('.st-window *')].find(x=>x.children.length===0&&x.textContent.trim()==='Easel test.png');if(!el)return 'none';(el.closest('.cab-item')||el).id='easel-test-row';return 'ok'})()" >/dev/null
set -- $(js "(()=>{const r=document.getElementById('easel-test-row');if(!r)return '0 0';const b=r.getBoundingClientRect();return Math.round(b.x+b.width/2)+' '+Math.round(b.y+b.height/2)})()")
$AB mouse move $1 $2 >/dev/null; $AB mouse down right >/dev/null; $AB mouse up right >/dev/null; sleep 0.6
r=$(refof 'menuitem "Open with'); [ -n "$r" ] && $AB click "@$r" >/dev/null; sleep 0.6
r=$(refof 'menuitem "Easel'); if [ -n "$r" ]; then $AB click "@$r" >/dev/null; else bad "no Open with > Easel on the saved picture"; fi; sleep 2.5
[ "$(js "$SUM")" = "$A" ] || bad "the reopened picture differs from the one saved"
errs=$($AB errors 2>&1 | grep -v -E '^\s*$|No (page )?errors')
[ -z "$errs" ] || { bad "page errors:"; echo "$errs"; }
$AB screenshot "$(dirname "$0")/../artifacts/easel-reopened.png" >/dev/null 2>&1
$AB close >/dev/null 2>&1
[ $fail = 0 ] && echo "EASEL PASS" || echo "EASEL FAIL"
exit $fail
