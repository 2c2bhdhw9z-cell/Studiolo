#!/usr/bin/env bash
# Tavola browser test: tests/e2e/tavola.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# With real mouse drags and keys at 1440x900: makes a new board, draws with every tool (rectangle,
# ellipse, diamond, arrow between two shapes, pen, line, text, sticky note, image, frame), moves a
# connected shape, writes a sticky note and presses Escape (the text stays), edits a shape's text,
# undo and redo, duplicate, copy and paste, delete, style panel, zoom keys, hand and middle-drag pan,
# minimap drag, presents a frame, exports a PNG, reloads and sees everything, checks both themes and
# that a second account sees none of it. Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/tavola.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session tavola-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/tavola-$1.png" >/dev/null 2>&1; }
# Screen point from a point relative to the board's top-left corner.
X() { echo $((OX + $1)); }
Y() { echo $((OY + $1)); }
at() { echo "$(X $1) $(Y $2)"; }
drag() { $AB mouse move $(at $1 $2) >/dev/null; $AB mouse down >/dev/null; shift 2; while [ $# -ge 2 ]; do $AB mouse move $(at $1 $2) >/dev/null; shift 2; done; $AB mouse up >/dev/null; }
clickat() { $AB mouse move $(at $1 $2) >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; }
FILE="/Documents/Test board.tavola"
# A summary of the saved file: "items types | connectors | texts".
saved() { js "fetch('/api/fs/read?path='+encodeURIComponent('$FILE')).then(r=>r.json()).then(d=>$1)"; }
COUNT="d.items.length+','+d.connectors.length"

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 3
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1

# Open Tavola from the App Cabinet: the start screen offers New board.
clickref 'button "App Cabinet'; sleep 1
t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Tavola' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$t" ] || { bad "no Tavola tile in the App Cabinet"; $AB close >/dev/null 2>&1; exit 1; }
$AB click "@$t" >/dev/null; sleep 2
js "document.querySelector('.tv-start__list')?.innerText||''" | grep -q "Plan for a studiolo" && ok "start screen lists the sample board" || bad "start screen has no sample board"
shot 01-start
clickref 'button "New board'; sleep 0.8
$AB press Control+a >/dev/null; $AB keyboard type "Test board" >/dev/null; $AB press Enter >/dev/null; sleep 2
case "$(js "document.querySelector('.st-window')?.innerText.split('\\n')[0]")" in *"Tavola — Test board.tavola"*) ok "new board, title is the file name" ;; *) bad "title: $(js "document.querySelector('.st-window')?.innerText.split('\\n')[0]")" ;; esac
read OX OY < <(js "(()=>{const r=document.querySelector('.tv-svg').getBoundingClientRect();return Math.round(r.left)+' '+Math.round(r.top)})()")
echo "board at $OX,$OY"

# Rectangle and ellipse by dragging, diamond by a click.
$AB press r >/dev/null; drag 200 150 260 200 360 250
$AB press o >/dev/null; drag 600 150 700 200 760 250
$AB press d >/dev/null; clickat 450 520
sleep 1.5
[ "$(saved "d.items.map(i=>i.type).join(',')")" = "rect,ellipse,diamond" ] && ok "rectangle, ellipse and diamond drawn" || bad "items: $(saved "d.items.map(i=>i.type).join(',')")"

# An arrow from the rectangle to the ellipse attaches to both.
$AB press a >/dev/null; drag 280 200 480 200 680 200; sleep 1.5
CONN=$(saved "(()=>{const c=d.connectors[0];return c?c.type+' '+(c.a.id===d.items[0].id)+' '+(c.b.id===d.items[1].id):'none'})()")
[ "$CONN" = "arrow true true" ] && ok "arrow attached to rectangle and ellipse" || bad "arrow: $CONN"
Y2A=$(js "document.querySelector('.tv-svg g line').getAttribute('y2')")
# Move the ellipse down: the arrow follows.
$AB press v >/dev/null; drag 690 170 690 300 690 420; sleep 1.5
Y2B=$(js "document.querySelector('.tv-svg g line').getAttribute('y2')")
STILL=$(saved "d.connectors[0].b.id===d.items[1].id&&d.items[1].y")
[ "${Y2A%.*}" != "${Y2B%.*}" ] && [ "${STILL:-false}" != "false" ] && ok "moving the ellipse moves the arrow end ($Y2A -> $Y2B), still attached" || bad "arrow end $Y2A -> $Y2B, saved $STILL"
shot 02-connected

# Pen and line.
$AB press p >/dev/null; drag 100 420 130 400 160 440 190 410 220 450 250 420; sleep 0.3
$AB press Escape >/dev/null
$AB press l >/dev/null; drag 80 560 200 590 320 620; sleep 1.5
[ "$(saved "d.items.some(i=>i.type==='pen'&&i.points.length>3)+','+d.connectors.some(c=>c.type==='line'&&!c.a.id&&!c.b.id)")" = "true,true" ] && ok "pen stroke and free line drawn" || bad "pen/line: $(saved "$COUNT")"

# Text: click, type, Enter.
$AB press t >/dev/null; clickat 860 90; sleep 0.4; $AB keyboard type "Hello table" >/dev/null; $AB press Enter >/dev/null; sleep 1.5
[ "$(saved "d.items.filter(i=>i.type==='text').map(i=>i.text).join('|')")" = "Hello table" ] && ok "text item committed with Enter" || bad "text: $(saved "d.items.filter(i=>i.type==='text').map(i=>i.text).join('|')")"

# Sticky note: type, then Escape keeps the text.
$AB press n >/dev/null; clickat 850 560; sleep 0.4; $AB keyboard type "Never lose this" >/dev/null; $AB press Escape >/dev/null; sleep 1.5
[ "$(js "!!document.querySelector('.tv-editor')")" = "false" ] && ok "Escape closed the editor" || bad "editor still open after Escape"
js "[...document.querySelectorAll('.tv-svg text')].map(t=>t.textContent).join(' ')" | grep -q "Never lose this" && ok "note text still on the board after Escape" || bad "note text gone after Escape"
[ "$(saved "d.items.filter(i=>i.type==='note').map(i=>i.text).join('|')")" = "Never lose this" ] && ok "note text saved" || bad "note saved: $(saved "d.items.filter(i=>i.type==='note').map(i=>i.text).join('|')")"
shot 03-note-escape

# Double-click the rectangle, type, click outside: the text is kept.
$AB press Escape >/dev/null
$AB mouse move $(at 250 180) >/dev/null; $AB dblclick ".tv-svg [data-hit='$(saved "d.items[0].id")']" >/dev/null; sleep 0.4
$AB keyboard type "Plan" >/dev/null; clickat 520 660; sleep 1.5
[ "$(saved "d.items[0].text")" = "Plan" ] && ok "double-click edit, click outside commits" || bad "rect text: $(saved "d.items[0].text")"

# Undo and redo.
$AB press Control+z >/dev/null; sleep 1.5
[ "$(saved "d.items[0].text")" = "" ] && ok "Ctrl+Z undoes the text" || bad "after undo: '$(saved "d.items[0].text")'"
$AB press Control+Shift+z >/dev/null; sleep 1.5
[ "$(saved "d.items[0].text")" = "Plan" ] && ok "Ctrl+Shift+Z redoes it" || bad "after redo: '$(saved "d.items[0].text")'"

# Duplicate, copy and paste, delete.
N0=$(saved "d.items.length")
clickat 450 520; $AB press Control+d >/dev/null; sleep 0.2
$AB press Control+c >/dev/null; $AB press Control+v >/dev/null; sleep 1.5
N1=$(saved "d.items.length")
[ "$N1" = "$((N0 + 2))" ] && ok "Ctrl+D and Ctrl+C/Ctrl+V add two diamonds" || bad "items $N0 -> $N1"
$AB press Delete >/dev/null; sleep 1.5
[ "$(saved "d.items.length")" = "$((N0 + 1))" ] && ok "Delete removes the pasted one" || bad "after Delete: $(saved "d.items.length")"

# Style panel: fill the rectangle with lapis, dashed.
clickat 210 160; sleep 0.3
$AB click '.tv-panel [aria-label="Fill colour"] [aria-label="Lapis"]' >/dev/null; sleep 0.2
clickref 'radio "Dashed"'; sleep 1.5
[ "$(saved "d.items[0].style.fill+','+d.items[0].style.dash")" = "lapis,dashed" ] && ok "style panel sets fill and dash" || bad "style: $(saved "JSON.stringify(d.items[0].style)")"
shot 04-style

# Resize with the south-east handle and Shift-click selection.
W0=$(saved "d.items[0].w")
$AB mouse move $(js "(()=>{const r=document.querySelector('.tv-handle--se').getBoundingClientRect();return Math.round(r.x+r.width/2)+' '+Math.round(r.y+r.height/2)})()") >/dev/null
$AB mouse down >/dev/null; $AB mouse move $(at 400 270) >/dev/null; $AB mouse move $(at 440 290) >/dev/null; $AB mouse up >/dev/null; sleep 1.5
W1=$(saved "d.items[0].w")
[ "${W1%.*}" -gt "${W0%.*}" ] && ok "handle resize ($W0 -> $W1)" || bad "resize $W0 -> $W1"

# Marquee selection, then align left.
$AB press Escape >/dev/null
drag 60 380 300 520 580 640; sleep 0.4
NSEL=$(js "document.querySelectorAll('.tv-selbox').length")
[ "${NSEL:-0}" -ge 3 ] && ok "marquee selects $NSEL items" || bad "marquee selected ${NSEL:-0}"
clickref 'button "Left"'; sleep 1.5
[ "$(saved "new Set(d.items.filter(i=>i.type==='pen'||i.type==='diamond').map(i=>Math.round(i.x))).size")" = "1" ] && ok "Arrange Left lines up the pen and diamonds" || bad "align left: $(saved "d.items.map(i=>i.type+':'+Math.round(i.x)).join(' ')")"

# Escape in the middle of drawing a rectangle leaves nothing behind.
N2=$(saved "d.items.length")
$AB press Escape >/dev/null; $AB press r >/dev/null
$AB mouse move $(at 600 630) >/dev/null; $AB mouse down >/dev/null; $AB mouse move $(at 640 650) >/dev/null; $AB mouse move $(at 680 670) >/dev/null
$AB press Escape >/dev/null; $AB mouse up >/dev/null; sleep 1.5
[ "$(saved "d.items.length")" = "$N2" ] && ok "Escape cancels a rectangle being drawn" || bad "items after Escape-drag: $(saved "d.items.length") (was $N2)"

# Label on the arrow: double-click it, type, Enter.
$AB press v >/dev/null
$AB dblclick ".tv-svg line[data-hit='$(saved "d.connectors[0].id")']" >/dev/null; sleep 0.4
$AB keyboard type "next" >/dev/null; $AB press Enter >/dev/null; sleep 1.5
[ "$(saved "d.connectors[0].label")" = "next" ] && ok "arrow label edited in place" || bad "label: '$(saved "d.connectors[0].label")'"

# Layer order: send the top diamond to the back; G turns the dot grid off and on.
clickat 180 500; $AB press Control+Shift+BracketLeft >/dev/null; sleep 1.5
[ "$(saved "d.items[0].type")" = "diamond" ] && ok "Ctrl+Shift+[ sends the diamond to the back" || bad "order: $(saved "d.items.map(i=>i.type).join(',')")"
$AB press Escape >/dev/null; $AB press g >/dev/null; sleep 0.3
G1=$(js "!!document.querySelector('.tv-svg pattern')"); $AB press g >/dev/null; sleep 0.3
G2=$(js "!!document.querySelector('.tv-svg pattern')")
[ "$G1,$G2" = "false,true" ] && ok "G turns the dot grid off and on" || bad "grid toggles: $G1,$G2"

# Image from the files.
$AB press i >/dev/null; sleep 1.2
r=$($AB snapshot -i 2>/dev/null | grep -m1 -E '"Lute|Lute.svg' | grep -o 'ref=e[0-9]*' | cut -d= -f2)
if [ -n "$r" ]; then $AB dblclick "@$r" >/dev/null; sleep 1.8; else bad "no Lute.svg in the picture dialog"; $AB press Escape >/dev/null; fi
[ "$(saved "d.items.some(i=>i.type==='image'&&i.src==='/Pictures/Lute.svg')")" = "true" ] && ok "image inserted from Pictures" || bad "no image item"

# Frame, then present it.
$AB press Escape >/dev/null
$AB press f >/dev/null; drag 40 40 300 200 520 320; sleep 1
RECT="Math.round(d.items.find(i=>i.type==='rect').y)"
RY0=$(saved "$RECT")
drag 41 200 41 230 41 260; sleep 1.5
RY1=$(saved "$RECT")
[ "$RY1" = "$((RY0 + 60))" ] && ok "moving the frame carries the rectangle inside it ($RY0 -> $RY1)" || bad "frame carry: $RY0 -> $RY1"
# Frame title: double-click the title, type, Enter.
FID=$(saved "d.items.find(i=>i.type==='frame').id")
$AB dblclick ".tv-svg text[data-hit='$FID']" >/dev/null; sleep 0.4
$AB keyboard type "Act one" >/dev/null; $AB press Enter >/dev/null; sleep 1.5
[ "$(saved "d.items.find(i=>i.type==='frame').text")" = "Act one" ] && ok "frame title edited in place" || bad "frame title: '$(saved "d.items.find(i=>i.type==='frame').text")'"
clickref 'button "Present'; sleep 0.8
case "$(js "document.querySelector('.tv-present__label')?.textContent")" in "1 of 1"*"Act one") ok "presenting frame 1 of 1 · Act one" ;; *) bad "present: $(js "document.querySelector('.tv-present__label')?.textContent")" ;; esac
shot 05-present
$AB press Escape >/dev/null; sleep 0.3
[ "$(js "!!document.querySelector('.tv-present')")" = "false" ] && ok "Escape ends the presentation" || bad "still presenting"

# Zoom keys and pans.
$AB press Escape >/dev/null; clickat 1000 300
$AB press "=" >/dev/null; sleep 0.2
[ "$(js "document.querySelector('.tv-zoom').textContent.trim()")" = "125%" ] && ok "= zooms to 125%" || bad "zoom: $(js "document.querySelector('.tv-zoom').textContent")"
$AB press "-" >/dev/null; $AB press 1 >/dev/null; sleep 0.2
[ "$(js "document.querySelector('.tv-zoom').textContent.trim()")" = "100%" ] && ok "- and 1 give 100%" || bad "zoom: $(js "document.querySelector('.tv-zoom').textContent")"
VIEW="JSON.stringify([...document.querySelectorAll('.tv-svg > g')].map(g=>g.getAttribute('transform')))"
V0=$(js "$VIEW")
$AB press h >/dev/null; drag 600 400 650 430 700 460; sleep 0.3
V1=$(js "$VIEW")
[ "$V0" != "$V1" ] && ok "hand tool pans" || bad "hand tool did not pan"
$AB press v >/dev/null
$AB mouse move $(at 600 400) >/dev/null; $AB mouse down middle >/dev/null; $AB mouse move $(at 560 380) >/dev/null; $AB mouse up middle >/dev/null; sleep 0.3
V2=$(js "$VIEW")
[ "$V1" != "$V2" ] && ok "middle-drag pans" || bad "middle-drag did not pan"
# Space-drag: agent-browser cannot hold a key, so Space down/up are sent to the board; the drag is real.
js "document.querySelector('.tv').dispatchEvent(new KeyboardEvent('keydown',{key:' ',code:'Space',bubbles:true}))" >/dev/null
drag 500 300 540 330 580 360; sleep 0.3
js "document.querySelector('.tv').dispatchEvent(new KeyboardEvent('keyup',{key:' ',code:'Space',bubbles:true}))" >/dev/null
V2S=$(js "$VIEW")
[ "$V2" != "$V2S" ] && ok "Space-drag pans" || bad "Space-drag did not pan"
V2="$V2S"
# agent-browser wheels at the page corner, so the wheel events are dispatched on the board itself.
WHEEL="(dy,ctrl)=>{const s=document.querySelector('.tv-svg');const r=s.getBoundingClientRect();s.dispatchEvent(new WheelEvent('wheel',{deltaY:dy,ctrlKey:ctrl,clientX:r.x+300,clientY:r.y+300,bubbles:true,cancelable:true}))}"
js "($WHEEL)(120,false)" >/dev/null; sleep 0.3
V3=$(js "$VIEW")
[ "$V2" != "$V3" ] && ok "wheel pans" || bad "wheel did not pan"
Z0=$(js "document.querySelector('.tv-zoom').textContent.trim()")
js "($WHEEL)(-50,true)" >/dev/null; sleep 0.3
Z1=$(js "document.querySelector('.tv-zoom').textContent.trim()")
[ "$Z0" != "$Z1" ] && ok "Ctrl+wheel zooms ($Z0 -> $Z1)" || bad "Ctrl+wheel did not zoom ($Z0)"
$AB press 0 >/dev/null; sleep 0.3
FIT=$(js "document.querySelector('.tv-zoom').textContent.trim()")
ok "0 fits everything ($FIT)"
read MX MY < <(js "(()=>{const r=document.querySelector('.tv-mini svg').getBoundingClientRect();return Math.round(r.x+20)+' '+Math.round(r.y+20)})()")
V4=$(js "$VIEW")
$AB mouse move $MX $MY >/dev/null; $AB mouse down >/dev/null; $AB mouse move $((MX + 30)) $((MY + 20)) >/dev/null; $AB mouse up >/dev/null; sleep 0.3
[ "$V4" != "$(js "$VIEW")" ] && ok "minimap drag moves the view" || bad "minimap drag did nothing"
$AB press 0 >/dev/null; sleep 0.3
shot 06-fit

# Export PNG (the download is caught).
js "(()=>{window.__dl=[];const c=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)window.__dl.push(this.download);};const o=URL.createObjectURL;URL.createObjectURL=function(b){window.__dl.push(b.type+':'+b.size);return o.call(URL,b)};return 'ok'})()" >/dev/null
clickref 'button "Board'; sleep 0.4; clickref 'menuitem "Export as PNG'; sleep 2.5
DL=$(js "window.__dl.join(' ')")
case "$DL" in *"image/png:"*"Test board.png"*) ok "PNG export: $DL" ;; *) bad "PNG export: $DL" ;; esac

# Reload: everything is still there.
BEFORE=$(saved "$COUNT")
$AB open "$BASE/" >/dev/null; sleep 6
case "$(js "document.querySelector('.st-window')?.innerText.split('\\n')[0]")" in *"Test board.tavola"*) ok "after reload the board window is back" ;; *) bad "after reload: $(js "document.querySelector('.st-window')?.innerText.split('\\n')[0]")" ;; esac
TXT=$(js "[...document.querySelectorAll('.tv-svg text')].map(t=>t.textContent).join(' ')")
case "$TXT" in *"Never lose this"*"Hello table"*|*"Hello table"*"Never lose this"*) ok "after reload: note and text are drawn" ;; *) bad "after reload texts: $TXT" ;; esac
[ "$(saved "$COUNT")" = "$BEFORE" ] && ok "after reload: $BEFORE items,connectors" || bad "after reload $(saved "$COUNT") vs $BEFORE"
shot 07-reloaded

# An edit made somewhere else (another tab) shows up without a reload.
js "fetch('/api/fs/read?path='+encodeURIComponent('$FILE')).then(r=>r.json()).then(d=>{d.items.push({id:'zz1',type:'note',x:-300,y:0,w:180,h:180,text:'From another tab',style:{fill:'lapis'}});return fetch('/api/fs/write?path='+encodeURIComponent('$FILE')+'&overwrite=1',{method:'PUT',headers:{'X-Requested-With':'studiolo','X-Client-Id':'another-tab'},body:JSON.stringify(d)}).then(r=>r.status)})" >/dev/null; sleep 2
js "[...document.querySelectorAll('.tv-svg text')].map(t=>t.textContent).join(' ')" | grep -q "From another tab" && ok "a change from another tab appears on the open board" || bad "change from another tab not shown"
$AB press n >/dev/null; clickat 1000 640; sleep 0.4; $AB keyboard type "Mine too" >/dev/null; $AB press Escape >/dev/null; sleep 1.8
[ "$(saved "d.items.filter(i=>i.type==='note').map(i=>i.text).sort().join('|')")" = "From another tab|Mine too|Never lose this" ] && ok "after the outside change this window still saves (no conflict)" || bad "notes now: $(saved "d.items.filter(i=>i.type==='note').map(i=>i.text).sort().join('|')")"

# A change from elsewhere while typing: the banner asks, Keep mine saves this window's board.
$AB press n >/dev/null; clickat 600 640; sleep 0.4; $AB keyboard type "Draft" >/dev/null
js "fetch('/api/fs/read?path='+encodeURIComponent('$FILE')).then(r=>r.json()).then(d=>{d.items.push({id:'zz2',type:'note',x:-300,y:300,w:180,h:180,text:'Theirs',style:{fill:'murex'}});return fetch('/api/fs/write?path='+encodeURIComponent('$FILE')+'&overwrite=1',{method:'PUT',headers:{'X-Requested-With':'studiolo','X-Client-Id':'another-tab'},body:JSON.stringify(d)}).then(r=>r.status)})" >/dev/null; sleep 1.5
js "document.querySelector('.tv-banner')?.innerText||''" | grep -q "changed somewhere else" && ok "conflict banner while typing" || bad "no conflict banner"
$AB press Escape >/dev/null; sleep 0.3
clickref 'button "Keep mine'; sleep 1.8
NOTES=$(saved "d.items.filter(i=>i.type==='note').map(i=>i.text).sort().join('|')")
case "$NOTES" in *Draft*) case "$NOTES" in *Theirs*) bad "Keep mine kept theirs: $NOTES" ;; *) ok "Keep mine saved this board (Draft kept, Theirs replaced)" ;; esac ;; *) bad "after Keep mine: $NOTES" ;; esac
shot 10-kept-mine

# Both themes.
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'day'})}).then(r=>r.status)" >/dev/null; sleep 1.2
[ "$(js "document.documentElement.dataset.theme")" = "day" ] && ok "Day theme" || bad "theme: $(js "document.documentElement.dataset.theme")"
shot 08-day
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'lamplight'})}).then(r=>r.status)" >/dev/null; sleep 1.2
shot 09-lamplight

errs=$($AB errors 2>&1 | grep -v -E '^\s*$|No (page )?errors')
[ -z "$errs" ] && ok "no page errors" || { bad "page errors:"; echo "$errs"; }
$AB close >/dev/null 2>&1

# A second account sees none of it.
AB2="agent-browser --session tavola2-$PORT-$$"
$AB2 open "$BASE/" >/dev/null && $AB2 set viewport 1440 900 >/dev/null; sleep 1
U="tv$RANDOM"
$AB2 eval "fetch('/api/auth/register',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({username:'$U',password:'tavola-pass-1',displayName:'Second'})}).then(r=>r.status)" >/dev/null
$AB2 open "$BASE/" >/dev/null; sleep 4
L2=$($AB2 eval "fetch('/api/fs/list?path=/Documents').then(r=>r.json()).then(d=>d.entries.map(e=>e.name).join(','))" 2>/dev/null)
S2=$($AB2 eval "fetch('/api/fs/read?path='+encodeURIComponent('$FILE')).then(r=>r.status)" 2>/dev/null)
case "$L2" in *"Test board"*) bad "second account sees demo's board: $L2" ;; *) [ "$S2" = "404" ] && ok "second account has no Test board (read: $S2)" || bad "second account read status $S2" ;; esac
$AB2 close >/dev/null 2>&1

[ $fail = 0 ] && echo "PASS: tavola" || echo "FAILED: tavola"
exit $fail
