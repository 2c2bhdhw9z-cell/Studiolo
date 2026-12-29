#!/usr/bin/env bash
# More Loggia checks: tests/e2e/loggia-more.sh <port> [shots-dir]
# Upload through the toolbar's file input, Replace original after the confirm (a rotated JPG),
# the viewer coming back after a reload (args.path), and a double-click on a picture in Cabinet
# opening it in Loggia. Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/loggia-more.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session loggiamore-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
TITLES="[...document.querySelectorAll('.st-window')].map(w=>w.innerText.split('\\n')[0]).join(' / ')"
SIZE() { js "fetch('/api/fs/read?path='+encodeURIComponent('$1')).then(r=>r.blob()).then(createImageBitmap).then(b=>b.width+'x'+b.height).catch(e=>'none')"; }

# A small real PNG on disk for the upload.
UP="$(mktemp -d /projects/sandbox/ops/loggia-up.XXXX)/Upload test.png"
python3 - "$UP" <<'PY'
import struct, sys, zlib
w, h = 64, 48
raw = b''.join(b'\x00' + bytes([200, 60 + y, 40]) * w for y in range(h))
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
open(sys.argv[1], 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b''))
PY

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 4
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
js "(async()=>{const cv=document.createElement('canvas');cv.width=1200;cv.height=800;const g=cv.getContext('2d');g.fillStyle='#7a3b2e';g.fillRect(0,0,1200,800);g.fillStyle='#e8c070';g.fillRect(0,0,300,800);const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',0.9));return (await fetch('/api/fs/write?path='+encodeURIComponent('/Pictures/Replace me.jpg')+'&overwrite=1',{method:'PUT',headers:{'X-Requested-With':'studiolo'},body:b})).status})()" >/dev/null

clickref 'button "App Cabinet'; sleep 1
t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Loggia' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); $AB click "@$t" >/dev/null; sleep 3

# Upload through the toolbar.
$AB upload ".lg-app input[type=file]" "$UP" >/dev/null; sleep 2
[ "$(js "!!document.querySelector(\".lg-tile[data-path='/Pictures/Upload test.png']\")")" = "true" ] && ok "upload puts the picture in Pictures and the Library" || bad "uploaded picture not in the grid"
[ "$(SIZE '/Pictures/Upload test.png')" = "64x48" ] && ok "uploaded file is intact (64x48)" || bad "uploaded size: $(SIZE '/Pictures/Upload test.png')"

# Replace original after the confirm.
$AB click ".lg-tile[data-path='/Pictures/Replace me.jpg']" >/dev/null; sleep 1
$AB press e >/dev/null; sleep 1; $AB press r >/dev/null; sleep 0.5
clickref 'button "Replace original'; sleep 0.6
$AB screenshot "$SHOTS/loggia-20-replace-confirm.png" >/dev/null 2>&1
js "[...document.querySelectorAll('[aria-modal=true] h2, [role=dialog] h2, [aria-modal=true] .st-dialog__title')].map(x=>x.textContent).join('|')" | grep -q "Replace “Replace me.jpg”?" && ok "Replace asks first" || bad "no Replace confirm"
r=$($AB snapshot -i 2>/dev/null | grep -E 'button "Replace"' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); [ -n "$r" ] && $AB click "@$r" >/dev/null; sleep 2.5
[ "$(SIZE '/Pictures/Replace me.jpg')" = "800x1200" ] && ok "Replace overwrote the original with the rotated picture (800x1200)" || bad "after Replace: $(SIZE '/Pictures/Replace me.jpg')"
[ "$(js "(document.querySelector('.lg-v-name')||{}).textContent")" = "Replace me.jpg" ] && ok "viewer shows the replaced picture" || bad "viewer: $(js "(document.querySelector('.lg-v-name')||{}).textContent")"

# Album rename and delete from the sidebar's right-click menu.
$AB press Escape >/dev/null; sleep 0.5
js "fetch('/api/data/loggia/albums',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({name:'Sketches',paths:['/Pictures/Lute.svg']})}).then(r=>r.status)" >/dev/null; sleep 1.5
set -- $(js "(()=>{const b=[...document.querySelectorAll('.lg-side .st-sidebar__item')].find(x=>/Sketches/.test(x.textContent));if(!b)return '0 0';const r=b.getBoundingClientRect();return Math.round(r.x+20)+' '+Math.round(r.y+r.height/2)})()")
[ "$1" != "0" ] && ok "an album made in another tab appears (data.changed)" || bad "album Sketches not in the sidebar"
js "(()=>{const b=[...document.querySelectorAll('.lg-side .st-sidebar__item')].find(x=>/Sketches/.test(x.textContent));b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:$1,clientY:$2}));return 'ok'})()" >/dev/null; sleep 0.4
clickref 'menuitem "Rename'; sleep 0.5; $AB press Control+a >/dev/null; $AB keyboard type "Drawings" >/dev/null; $AB press Enter >/dev/null; sleep 1
[ "$(js "fetch('/api/data/loggia/albums').then(r=>r.json()).then(d=>d.items.map(a=>a.name).join(','))")" = "Drawings" ] && ok "Rename… renames the album on the server" || bad "albums after rename: $(js "fetch('/api/data/loggia/albums').then(r=>r.json()).then(d=>d.items.map(a=>a.name).join(','))")"
js "(()=>{const b=[...document.querySelectorAll('.lg-side .st-sidebar__item')].find(x=>/Drawings/.test(x.textContent));b.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:$1,clientY:$2}));return 'ok'})()" >/dev/null; sleep 0.4
clickref 'menuitem "Delete album'; sleep 0.5
r=$($AB snapshot -i 2>/dev/null | grep -E 'button "Delete album"' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); [ -n "$r" ] && $AB click "@$r" >/dev/null; sleep 1
[ "$(js "fetch('/api/data/loggia/albums').then(r=>r.json()).then(d=>d.items.length+':'+(document.querySelectorAll('.lg-side .st-sidebar__item').length))")" = "0:2" ] && ok "Delete album asks, then removes it (pictures stay)" || bad "after delete: $(js "fetch('/api/data/loggia/albums').then(r=>r.json()).then(d=>d.items.length)")"
[ "$(js "!!document.querySelector(\".lg-tile[data-path='/Pictures/Lute.svg']\")")" = "true" ] && ok "Lute.svg is still in the Library" || bad "Lute.svg gone"
$AB click ".lg-tile[data-path='/Pictures/Replace me.jpg']" >/dev/null; sleep 1

# Looks and sliders change the preview; Cancel asks before throwing the edits away.
PX="(()=>{const c=document.querySelector('.lg-ed-canvas');const d=c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height*0.8),1,1).data;return d[0]+','+d[1]+','+d[2]})()"
spread() { echo "$1" | awk -F, '{m=$1;n=$1;for(i=2;i<=3;i++){if($i>m)m=$i;if($i<n)n=$i};print m-n}'; }
$AB press e >/dev/null; sleep 1.2; P0=$(js "$PX")
clickref 'radio "Ink"'; sleep 0.6; P1=$(js "$PX")
[ "$(spread "$P1")" -le 6 ] && ok "Ink turns the picture grey ($P0 -> $P1)" || bad "Ink: $P0 -> $P1"
clickref 'radio "Fresco"'; sleep 0.6; P2=$(js "$PX")
[ "$(spread "$P2")" -lt "$(spread "$P0")" ] && [ "$P2" != "$P0" ] && ok "Fresco softens the colours ($P0 -> $P2)" || bad "Fresco: $P0 -> $P2"
clickref 'radio "None"'; sleep 0.4
js "document.querySelectorAll('.lg-ed-tools input[type=range]')[2].focus();'ok'" >/dev/null; $AB press Home >/dev/null; sleep 0.6; P3=$(js "$PX")
[ "$(spread "$P3")" -le 3 ] && ok "Saturation -100 gives grey ($P3)" || bad "saturation -100: $P3"
$AB press End >/dev/null; sleep 0.6; P4=$(js "$PX")
[ "$(spread "$P4")" -gt "$(spread "$P0")" ] && ok "Saturation +100 is more vivid ($P0 -> $P4)" || bad "saturation +100: $P0 -> $P4"
clickref 'button "Reset"'; sleep 0.4
js "document.querySelectorAll('.lg-ed-tools input[type=range]')[3].focus();'ok'" >/dev/null; $AB press End >/dev/null; sleep 0.6; P5=$(js "$PX")
W0=$(echo "$P0" | awk -F, '{print $1-$3}'); W5=$(echo "$P5" | awk -F, '{print $1-$3}')
[ "$W5" -gt "$W0" ] && ok "Warmth +100 warms it (red minus blue $W0 -> $W5)" || bad "warmth: $P0 -> $P5"
clickref 'button "Cancel"'; sleep 0.6
r=$($AB snapshot -i 2>/dev/null | grep -E 'button "Discard"' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$r" ] && { $AB click "@$r" >/dev/null; ok "Cancel asks before discarding"; } || bad "no Discard confirm"; sleep 0.8
[ "$(js "!document.querySelector('.lg-editor') && !!document.querySelector('.lg-viewer')")" = "true" ] && ok "back in the viewer after Discard" || bad "editor still open"
[ "$(SIZE '/Pictures/Replace me.jpg')" = "800x1200" ] && ok "the file is unchanged after Discard" || bad "file changed: $(SIZE '/Pictures/Replace me.jpg')"

# The viewer comes back after a reload.
$AB open "$BASE/" >/dev/null; sleep 6
case "$(js "$TITLES")" in *"Loggia — Replace me.jpg"*) ok "after a reload the viewer is back on Replace me.jpg" ;; *) bad "after reload: $(js "$TITLES")" ;; esac
[ "$(js "!!document.querySelector('.lg-viewer')")" = "true" ] && ok "viewer open after reload" || bad "no viewer after reload"

# Double-click a picture in Cabinet: it opens in Loggia.
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
clickref 'button "App Cabinet'; sleep 1
t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Cabinet' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); $AB click "@$t" >/dev/null; sleep 2
p=$($AB snapshot -i 2>/dev/null | grep -m1 'Pictures' | grep -o 'ref=e[0-9]*' | cut -d= -f2); [ -n "$p" ] && $AB click "@$p" >/dev/null; sleep 1.5
js "(()=>{const el=[...document.querySelectorAll('.st-window *')].find(x=>x.children.length===0&&x.textContent.trim()==='Lute.svg');if(!el)return 'none';(el.closest('.cab-item')||el).id='lute-row';return 'ok'})()" >/dev/null
$AB dblclick "#lute-row" >/dev/null 2>&1; sleep 2.5
case "$(js "$TITLES")" in *"Loggia — Lute.svg"*) ok "double-click in Cabinet opens Lute.svg in Loggia" ;; *) bad "windows: $(js "$TITLES")" ;; esac
$AB screenshot "$SHOTS/loggia-21-from-cabinet.png" >/dev/null 2>&1

errs=$($AB errors 2>&1 | grep -v -E '^\s*$|No (page )?errors')
[ -z "$errs" ] || { bad "page errors:"; echo "$errs"; }
$AB close >/dev/null 2>&1
rm -rf "$(dirname "$UP")"
[ $fail = 0 ] && echo "PASS: loggia-more" || echo "FAILED: loggia-more"
exit $fail
