#!/usr/bin/env bash
# Loggia browser test: tests/e2e/loggia.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# Makes three pictures (two JPGs in /Pictures, a PNG in /Documents/Trip), then with real clicks and keys:
# browses and filters the Library, groups by date, selects two pictures and adds them to a new album,
# opens the viewer (arrows, wheel zoom, 0 fits, drag pans, info panel), runs a slideshow (pause, speed,
# Escape), edits (square crop, a handle drag, brightness, Sepia) and saves a copy, favourites it,
# shows it in Cabinet, opens it in Easel, trashes a picture and undoes it, checks both themes and that
# a second account sees none of demo's pictures. Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/loggia.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session loggia-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/loggia-$1.png" >/dev/null 2>&1; }
TILES="document.querySelectorAll('.lg-app .lg-grid .lg-tile').length"
TITLES="[...document.querySelectorAll('.st-window')].map(w=>w.innerText.split('\\n')[0]).join(' / ')"
VNAME="(document.querySelector('.lg-v-name')||{}).textContent"
ZOOM="(document.querySelector('.lg-zoom')||{}).textContent"
tile() { echo ".lg-tile[data-path='$1']"; }
centre() { js "(()=>{const el=document.querySelector(\"$1\");if(!el)return '0 0';const r=el.getBoundingClientRect();return Math.round(r.x+r.width/2)+' '+Math.round(r.y+r.height/2)})()"; }

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 4
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
MADE=$(js "(async()=>{const H={'X-Requested-With':'studiolo'};const put=async(p,w,h,c1,c2,type,label)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;const g=cv.getContext('2d');const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,c1);gr.addColorStop(1,c2);g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='#fff';g.font='bold '+(h/6)+'px serif';g.fillText(label,w/10,h/2);const b=await new Promise(r=>cv.toBlob(r,type,0.9));return (await fetch('/api/fs/write?path='+encodeURIComponent(p)+'&overwrite=1',{method:'PUT',headers:H,body:b})).status};await fetch('/api/fs/mkdir',{method:'POST',headers:{...H,'Content-Type':'application/json'},body:JSON.stringify({path:'/Documents/Trip',parents:true})});const a=await put('/Pictures/Firenze.jpg',1600,1000,'#2a4d8f','#e0a040','image/jpeg','Firenze');await new Promise(r=>setTimeout(r,50));const b=await put('/Pictures/Tower.jpg',800,1400,'#6b2d1a','#f0d890','image/jpeg','Tower');const c=await put('/Documents/Trip/Garden.png',1200,900,'#3c7a4a','#c33','image/png','Garden');return a+','+b+','+c})()")
[ "$MADE" = "200,200,200" ] || bad "could not make the test pictures: $MADE"

# Open Loggia from the App Cabinet.
clickref 'button "App Cabinet'; sleep 1
t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Loggia' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$t" ] || { bad "no Loggia tile in the App Cabinet"; $AB close >/dev/null 2>&1; exit 1; }
$AB click "@$t" >/dev/null; sleep 3
N=$(js "$TILES"); [ "${N:-0}" -ge 6 ] && ok "library shows $N pictures" || bad "library shows ${N:-0} pictures"
js "[...document.querySelectorAll('.lg-group-title')].map(x=>x.textContent).join(',')" | grep -q "Documents/Trip" && ok "grouped by folder (Documents/Trip found)" || bad "no Documents/Trip group"
case "$(js "$TITLES")" in *"Loggia — Library"*) ok "title Loggia — Library" ;; *) bad "title: $(js "$TITLES")" ;; esac

# Hover shows name and size.
$AB hover "$(tile /Pictures/Firenze.jpg)" >/dev/null; sleep 0.4
[ "$(js "getComputedStyle(document.querySelector(\"$(tile /Pictures/Firenze.jpg) .lg-cap\")).opacity")" = "1" ] && ok "hover caption" || bad "hover caption not shown"
shot 01-library-hover

# Filter, then clear with Escape.
$AB click ".lg-filter input" >/dev/null; $AB keyboard type "tow" >/dev/null; sleep 0.5
[ "$(js "$TILES")" = "1" ] && ok "filter 'tow' leaves 1" || bad "filter 'tow' leaves $(js "$TILES")"
$AB press Escape >/dev/null; sleep 0.4
[ "$(js "$TILES")" = "$N" ] && ok "Escape clears the filter" || bad "after Escape: $(js "$TILES")"

# Group by date, sort by name, back.
clickref 'radio "Dates"'; sleep 0.5
G=$(js "[...document.querySelectorAll('.lg-group-title')].map(x=>x.textContent).join(',')")
echo "$G" | grep -q -E "[A-Z][a-z]+ 20[0-9][0-9]" && ok "grouped by month: $G" || bad "date groups: $G"
clickref 'button "Newest first'; sleep 0.4; clickref 'menuitemcheckbox "By name'; sleep 0.4
FIRST=$(js "document.querySelector('.lg-grid .lg-tile').dataset.path")
clickref 'radio "Folders"'; sleep 0.4
FIRST=$(js "[...document.querySelectorAll('.lg-group')].pop().querySelector('.lg-tile').dataset.path")
# The sample "Albrecht Dürer - St Jerome in his Study.jpg" sorts before Astrolabe.svg (prefix match avoids the ü).
case "$FIRST" in "/Pictures/Albrecht D"*"St Jerome in his Study.jpg") ok "sorted by name" ;; *) bad "first in Pictures by name: $FIRST" ;; esac
clickref 'button "By name'; sleep 0.4; clickref 'menuitemcheckbox "Newest first'; sleep 0.4

# Select two pictures and add them to a new album.
$AB hover "$(tile /Pictures/Tower.jpg)" >/dev/null; $AB click ".lg-cell:has($(tile /Pictures/Tower.jpg)) .lg-check" >/dev/null; sleep 0.2
$AB click "$(tile /Pictures/Firenze.jpg)" >/dev/null; sleep 0.3   # with a selection, a click selects
[ "$(js "document.querySelector('.lg-count').textContent")" = "2 selected" ] && ok "2 selected" || bad "selection: $(js "(document.querySelector('.lg-count')||{}).textContent")"
shot 02-selected
clickref 'button "Add to album'; sleep 0.4; clickref 'menuitem "New album'; sleep 0.6
$AB press Control+a >/dev/null; $AB keyboard type "Trip to Florence" >/dev/null; $AB press Enter >/dev/null; sleep 1
AL=$(js "fetch('/api/data/loggia/albums').then(r=>r.json()).then(d=>d.items.map(a=>a.name+':'+a.paths.length).join(','))")
[ "$AL" = "Trip to Florence:2" ] && ok "album saved on the server ($AL)" || bad "albums: $AL"
clickref 'button "Trip to Florence'; sleep 0.6
[ "$(js "$TILES")" = "2" ] && ok "album shows 2" || bad "album shows $(js "$TILES")"
shot 03-album

# Viewer: open, arrows, zoom, fit, pan, info.
$AB click "$(tile /Pictures/Firenze.jpg)" >/dev/null; sleep 1
[ "$(js "$VNAME")" = "Firenze.jpg" ] && ok "viewer opens Firenze.jpg" || bad "viewer shows $(js "$VNAME")"
case "$(js "$TITLES")" in *"Loggia — Firenze.jpg"*) ok "title follows the picture" ;; *) bad "title: $(js "$TITLES")" ;; esac
$AB press ArrowLeft >/dev/null; sleep 0.4; A=$(js "$VNAME"); $AB press ArrowRight >/dev/null; sleep 0.4; B=$(js "$VNAME")
[ "$A" = "Tower.jpg" ] && [ "$B" = "Firenze.jpg" ] && ok "arrow keys go previous and next" || bad "arrows: $A then $B"
FIT=$(js "$ZOOM"); set -- $(centre .lg-v-stage); CX=$1; CY=$2
# agent-browser's "mouse wheel" lands at (0,0) whatever the pointer, so the wheel is dispatched at the stage centre.
js "document.querySelector('.lg-v-stage').dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,clientX:$CX,clientY:$CY,deltaY:-400}))" >/dev/null; sleep 0.4; Z1=$(js "$ZOOM")
[ "${Z1%\%}" -gt "${FIT%\%}" ] 2>/dev/null && ok "wheel zooms in ($FIT -> $Z1)" || bad "wheel zoom: $FIT -> $Z1"
$AB press 0 >/dev/null; sleep 0.3; [ "$(js "$ZOOM")" = "$FIT" ] && ok "0 fits" || bad "0 gives $(js "$ZOOM")"
$AB press + >/dev/null; $AB press + >/dev/null; sleep 0.3; Z2=$(js "$ZOOM"); [ "${Z2%\%}" -gt "${FIT%\%}" ] 2>/dev/null && ok "+ zooms ($Z2)" || bad "+ gives $Z2"
T0=$(js "document.querySelector('.lg-v-img').style.transform")
$AB mouse move $CX $CY >/dev/null; $AB mouse down >/dev/null; $AB mouse move $((CX+60)) $((CY+30)) >/dev/null; $AB mouse move $((CX+120)) $((CY+60)) >/dev/null; $AB mouse up >/dev/null; sleep 0.3
T1=$(js "document.querySelector('.lg-v-img').style.transform")
echo "$T1" | grep -q "translate(120px, 60px)" && ok "drag pans" || bad "pan: $T0 -> $T1"
$AB press - >/dev/null; sleep 0.2; $AB press 0 >/dev/null; sleep 0.2
$AB dblclick ".lg-v-stage" >/dev/null; sleep 0.3; Z3=$(js "$ZOOM"); [ "$Z3" != "$FIT" ] && ok "double-click zooms ($Z3)" || bad "double-click: $Z3"
$AB dblclick ".lg-v-stage" >/dev/null; sleep 0.3; [ "$(js "$ZOOM")" = "$FIT" ] && ok "second double-click fits" || bad "second double-click: $(js "$ZOOM")"
$AB press i >/dev/null; sleep 0.4
INFO=$(js "(document.querySelector('.lg-info')||{}).innerText")
echo "$INFO" | grep -q "1600 × 1000 px" && echo "$INFO" | grep -q "Pictures" && ok "info panel: dimensions and folder" || bad "info: $INFO"
shot 04-viewer-info

# Slideshow from the viewer: pause, speed, Escape.
$AB click ".lg-v-bar button[aria-label=Slideshow]" >/dev/null; sleep 1
[ "$(js "!!document.querySelector('.lg-show')")" = "true" ] && ok "slideshow runs" || bad "no slideshow"
$AB mouse move 700 400 >/dev/null; sleep 0.3; shot 05-slideshow
$AB press Space >/dev/null; sleep 0.3
[ "$(js "!!document.querySelector('.lg-show-paused')")" = "true" ] && ok "Space pauses" || bad "Space did not pause"
clickref 'radio "3 s"'; sleep 0.2; [ "$(js "fetch('/api/settings').then(r=>r.json()).then(s=>String(s.settings['app.loggia.speed']))")" = "3" ] && ok "speed 3 s saved" || bad "speed not saved"
$AB press Escape >/dev/null; sleep 0.4
[ "$(js "!document.querySelector('.lg-show') && !!document.querySelector('.lg-viewer')")" = "true" ] && ok "Escape ends the slideshow" || bad "slideshow still open"

# Edit: square crop, drag a handle, brightness, Sepia, Save a copy.
ORIG=$(js "fetch('/api/fs/stat?path='+encodeURIComponent('/Pictures/Firenze.jpg')).then(r=>r.json()).then(e=>e.mtime+':'+e.size)")
$AB press e >/dev/null; sleep 1.2
[ "$(js "!!document.querySelector('.lg-editor canvas')")" = "true" ] && ok "editor opens" || bad "no editor canvas"
$AB press r >/dev/null; sleep 0.5; R1=$(js "document.querySelector('.lg-ed-dims').textContent")
$AB press Shift+R >/dev/null; sleep 0.5; R2=$(js "document.querySelector('.lg-ed-dims').textContent")
[ "$R1" = "1000 × 1600 px" ] && [ "$R2" = "1600 × 1000 px" ] && ok "R rotates right, Shift+R back ($R1, $R2)" || bad "rotate: $R1 then $R2"
$AB select ".lg-ed-panel select" "1" >/dev/null; sleep 0.6
set -- $(centre ".lg-handle--se"); HX=$1; HY=$2
$AB mouse move $HX $HY >/dev/null; $AB mouse down >/dev/null; $AB mouse move $((HX-40)) $((HY-40)) >/dev/null; $AB mouse move $((HX-80)) $((HY-80)) >/dev/null; $AB mouse up >/dev/null; sleep 0.4
DIMS=$(js "document.querySelector('.lg-ed-dims').textContent"); W=${DIMS%% ×*}; H=$(echo "$DIMS" | sed 's/.*× \([0-9]*\) px/\1/')
[ -n "$W" ] && [ "$W" = "$H" ] && [ "$W" -lt 1000 ] && ok "square crop after a handle drag ($DIMS)" || bad "crop dims: $DIMS"
shot 06-crop
clickref 'button "Done cropping'; sleep 0.3
$AB focus "input[type=range]" >/dev/null 2>&1 || $AB click "input[type=range]" >/dev/null
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do $AB press ArrowRight >/dev/null; done; sleep 0.2
BR=$(js "document.querySelector('input[type=range]').value")
clickref 'radio "Sepia"'; sleep 0.6
shot 07-edit
clickref 'button "Save a copy'; sleep 2.5
[ "$(js "$VNAME")" = "Firenze (edited).jpg" ] && ok "saved a copy (brightness $BR, Sepia) and the viewer shows it" || bad "after save the viewer shows: $(js "$VNAME")"
COPY=$(js "fetch('/api/fs/read?path='+encodeURIComponent('/Pictures/Firenze (edited).jpg')).then(r=>r.blob()).then(createImageBitmap).then(b=>b.width+'x'+b.height)")
case "$COPY" in *x*) W=${COPY%x*}; H=${COPY#*x}; [ "$W" = "$H" ] && ok "the copy is square ($COPY)" || bad "copy is $COPY" ;; *) bad "copy unreadable: $COPY" ;; esac
[ "$(js "fetch('/api/fs/stat?path='+encodeURIComponent('/Pictures/Firenze.jpg')).then(r=>r.json()).then(e=>e.mtime+':'+e.size)")" = "$ORIG" ] && ok "original untouched" || bad "the original changed"
TONE=$(js "fetch('/api/fs/read?path='+encodeURIComponent('/Pictures/Firenze (edited).jpg')).then(r=>r.blob()).then(createImageBitmap).then(b=>{const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const g=c.getContext('2d');g.drawImage(b,0,0);const d=g.getImageData(8,8,1,1).data;return d[0]>d[2]+10?'warm':'cool '+d.join(',')})")
[ "$TONE" = "warm" ] && ok "the copy is sepia-toned (the blue corner turned brown)" || bad "the copy is not sepia: $TONE"

# Favourite the copy with F, then see it under Favourites.
$AB press f >/dev/null; sleep 0.8
[ "$(js "fetch('/api/fs/starred').then(r=>r.json()).then(d=>d.entries.map(e=>e.name).join(','))")" = "Firenze (edited).jpg" ] && ok "F favourites (starred on the server)" || bad "starred: $(js "fetch('/api/fs/starred').then(r=>r.json()).then(d=>d.entries.map(e=>e.name).join(','))")"

# Show in Cabinet and Open in Easel from the More menu.
clickref 'button "More"'; sleep 0.4; clickref 'menuitem "Show in Cabinet'; sleep 2
case "$(js "$TITLES")" in *"Cabinet — Pictures"*) ok "Show in Cabinet opens Pictures" ;; *) bad "windows: $(js "$TITLES")" ;; esac
SELROW=$(js "[...document.querySelectorAll('.st-window [aria-selected=true], .st-window .is-selected')].map(x=>x.innerText.split('\\n')[0]).join('|')")
echo "$SELROW" | grep -q "Firenze (edited).jpg" && ok "the copy is selected in Cabinet" || echo "note: Cabinet selection shows: $SELROW"
shot 08-cabinet
$AB click ".lg-viewer" >/dev/null 2>&1; sleep 0.3
clickref 'button "More"'; sleep 0.4; clickref 'menuitem "Open in Easel'; sleep 2.5
case "$(js "$TITLES")" in *"Easel — Firenze (edited).jpg"*) ok "Open in Easel" ;; *) bad "windows: $(js "$TITLES")" ;; esac
shot 09-easel
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)if(w.appId!=='loggia')m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1

# Back to the grid, Favourites view.
$AB click ".lg-viewer .lg-v-bar" >/dev/null 2>&1; $AB press Escape >/dev/null; sleep 0.5
[ "$(js "!!document.querySelector('.lg-viewer')")" = "false" ] && ok "Escape goes back to the grid" || bad "viewer still open"
clickref 'button "Favourites'; sleep 0.5
[ "$(js "$TILES")" = "1" ] && ok "Favourites shows 1" || bad "Favourites shows $(js "$TILES")"
clickref 'button "Library'; sleep 0.5

# Trash with the context menu, then Undo.
N=$(js "$TILES")
set -- $(centre "$(tile /Pictures/Lute.svg)"); $AB mouse move $1 $2 >/dev/null
js "document.querySelector(\"$(tile /Pictures/Lute.svg)\").dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:$1,clientY:$2}))" >/dev/null; sleep 0.4
clickref 'menuitem "Move to Trash'; sleep 1
[ "$(js "$TILES")" = "$((N-1))" ] && ok "Move to Trash removes it" || bad "after trash: $(js "$TILES") (was $N)"
shot 10-trash-toast
clickref 'button "Undo"'; sleep 1.5
[ "$(js "$TILES")" = "$N" ] && [ "$(js "!!document.querySelector(\"$(tile /Pictures/Lute.svg)\")")" = "true" ] && ok "Undo puts it back" || bad "after undo: $(js "$TILES")"

# An album follows a picture renamed elsewhere while Loggia is open.
js "fetch('/api/fs/move',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({from:'/Pictures/Tower.jpg',to:'/Pictures/Tower of Pisa.jpg'})}).then(r=>r.status)" >/dev/null; sleep 2
AP=$(js "fetch('/api/data/loggia/albums').then(r=>r.json()).then(d=>d.items[0].paths.sort().join(','))")
[ "$AP" = "/Pictures/Firenze.jpg,/Pictures/Tower of Pisa.jpg" ] && ok "the album follows a rename ($AP)" || bad "album paths after rename: $AP"

# Both themes.
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'day'})}).then(r=>r.status)" >/dev/null; sleep 1
[ "$(js "document.documentElement.dataset.theme")" = "day" ] && ok "Day theme" || bad "theme: $(js "document.documentElement.dataset.theme")"
shot 11-day
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'lamplight'})}).then(r=>r.status)" >/dev/null; sleep 1
shot 12-lamplight

errs=$($AB errors 2>&1 | grep -v -E '^\s*$|No (page )?errors')
[ -z "$errs" ] || { bad "page errors:"; echo "$errs"; }
$AB close >/dev/null 2>&1

# A second account sees only its own pictures and albums.
AB2="agent-browser --session loggia2-$PORT-$$"
$AB2 open "$BASE/" >/dev/null && $AB2 set viewport 1440 900 >/dev/null; sleep 1
U="lg$RANDOM"
$AB2 eval "fetch('/api/auth/register',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({username:'$U',password:'loggia-pass-1',displayName:'Second'})}).then(r=>r.status)" >/dev/null
$AB2 open "$BASE/" >/dev/null; sleep 4
$AB2 eval "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
$AB2 eval "import('/os/shell/store.js').then(m=>m.openApp?m.openApp('loggia',{}):'no')" >/dev/null 2>&1; sleep 3
if [ "$($AB2 eval "!!document.querySelector('.lg-app')" 2>/dev/null)" != "true" ]; then
  r=$($AB2 snapshot -i 2>/dev/null | grep -m1 'button "App Cabinet' | grep -o 'ref=e[0-9]*' | cut -d= -f2); $AB2 click "@$r" >/dev/null; sleep 1
  t=$($AB2 snapshot -i 2>/dev/null | grep -E 'button "Loggia' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); $AB2 click "@$t" >/dev/null; sleep 3
fi
P2=$($AB2 eval "[...document.querySelectorAll('.lg-tile')].map(t=>t.dataset.path).join(',')" 2>/dev/null | tr -d '"')
A2=$($AB2 eval "document.querySelectorAll('.lg-side .st-sidebar__item').length" 2>/dev/null)
case "$P2" in *Firenze*|*Tower*|*Garden*) bad "second account sees demo's pictures: $P2" ;; *) ok "second account sees only its own pictures (${P2:-none}), $A2 sidebar items" ;; esac
$AB2 screenshot "$SHOTS/loggia-13-second-account.png" >/dev/null 2>&1
errs=$($AB2 errors 2>&1 | grep -v -E '^\s*$|No (page )?errors')
[ -z "$errs" ] || { bad "page errors (second account):"; echo "$errs"; }
$AB2 close >/dev/null 2>&1

[ $fail = 0 ] && echo "PASS: loggia" || echo "FAILED: loggia"
exit $fail
