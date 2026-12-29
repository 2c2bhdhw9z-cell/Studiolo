#!/usr/bin/env bash
# Proscenio browser test: tests/e2e/proscenio.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# Real clicks and keys at 1440x900: start screen with the sample deck, New deck, typing in place,
# bold and bullets, a slide of every layout, notes, an image from Pictures moved and resized,
# reorder by dragging a thumbnail and with Alt+Up, themes, undo/redo, present (keys, click, N,
# Escape), presenter view in a second window, reload, export HTML (with New folder in the save
# dialog: the kit focus fix), Lamplight. Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/proscenio.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session proscenio-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/proscenio-$1.png" >/dev/null 2>&1; }
center() { js "(()=>{const r=document.querySelector('$1').getBoundingClientRect();return Math.round(r.left+r.width/2)+' '+Math.round(r.top+r.height/2)})()"; }
clicksel() { local p; p=$(center "$1"); $AB mouse move $p >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; }
FILE="/Documents/Test deck.deck"
saved() { js "fetch('/api/fs/read?path='+encodeURIComponent('$FILE')).then(r=>r.json()).then(d=>$1)"; }
expect() { [ "$2" = "$3" ] && ok "$1" || bad "$1: got '$2', want '$3'"; }
addslide() { clickref 'button "Add slide'; sleep 0.4; clickref "menuitem \"$1\""; sleep 0.5; }
typein() { clicksel ".pr-canvas $1"; sleep 0.2; $AB keyboard type "$2" >/dev/null; }

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 2
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1

# Start screen from the App Cabinet lists the sample deck.
clickref 'button "App Cabinet'; sleep 1
t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Proscenio' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$t" ] || { bad "no Proscenio tile"; $AB close >/dev/null 2>&1; exit 1; }
$AB click "@$t" >/dev/null; sleep 2
js "document.querySelector('.pr-start__list')?.innerText||''" | grep -q "The art of the studiolo" && ok "start screen lists the sample deck" || bad "no sample deck on the start screen"
shot 01-start

# New deck asks for a name and saves in Documents.
clickref 'button "New deck'; sleep 0.8
$AB press Control+a >/dev/null; $AB keyboard type "Test deck" >/dev/null; $AB press Enter >/dev/null; sleep 2
expect "title is the file name" "$(js "document.querySelector('.st-window .st-window__title, .st-window')?.innerText.split('\\n')[0]")" "Proscenio — Test deck.deck"
expect "new deck saved with one title slide" "$(saved "d.slides.length+':'+d.slides[0].layout+':'+d.slides[0].blocks.title.html")" "1:title:Test deck"

# Type in place: subtitle, then bold via Ctrl+B.
typein ".pr-b-subtitle .pr-text" "A talk about "; $AB press Control+b >/dev/null; $AB keyboard type "rooms" >/dev/null; $AB press Control+b >/dev/null
sleep 1.6
expect "subtitle typed in place with bold" "$(saved "d.slides[0].blocks.subtitle.html")" "A talk about <b>rooms</b>"

# Text size from the theme for the block being edited.
clicksel ".pr-canvas .pr-b-title .pr-text"; sleep 0.2
$AB select ".pr-size select" l >/dev/null; sleep 1.5
expect "title set to the theme's Heading size" "$(saved "d.slides[0].blocks.title.size")" "l"
expect "the title is drawn at the Intarsia heading size" "$(js "getComputedStyle(document.querySelector('.pr-canvas .pr-b-title')).fontSize")" "50px"

# A slide of every layout.
addslide "Title and text"
typein ".pr-b-title .pr-text" "Why slides"
clicksel ".pr-canvas .pr-b-body .pr-text"; sleep 0.2; clickref 'button "Bullets'; sleep 0.2
$AB keyboard type "First point" >/dev/null; $AB press Enter >/dev/null; $AB keyboard type "Second point" >/dev/null
addslide "Two columns"
typein ".pr-b-title .pr-text" "Left and right"; typein ".pr-b-left .pr-text" "Urbino"; typein ".pr-b-right .pr-text" "Gubbio"
addslide "Image with caption"
typein ".pr-b-caption .pr-text" "The Gubbio studiolo"
addslide "Quote"
typein ".pr-b-quote .pr-text" "Small rooms hold big thoughts."; typein ".pr-b-attribution .pr-text" "— Anon"
addslide "Section"
typein ".pr-b-title .pr-text" "The end"
# Notes on the section slide.
clicksel ".pr-notes textarea"; $AB keyboard type "Thank the audience." >/dev/null
sleep 1.8
expect "six slides, one of every layout" "$(saved "d.slides.map(s=>s.layout).join(',')")" "title,title-text,two-columns,image-caption,quote,section"
expect "bullets saved" "$(saved "d.slides[1].blocks.body.html")" "<ul><li>First point</li><li>Second point</li></ul>"
expect "two columns saved" "$(saved "[d.slides[2].blocks.left.html,d.slides[2].blocks.right.html].join('|')")" "Urbino|Gubbio"
expect "notes saved" "$(saved "d.slides[5].notes")" "Thank the audience."
shot 02-section

# Image from Pictures on the image slide, moved and resized.
clicksel '.pr-thumb:nth-child(4) .pr-thumb__btn'; sleep 0.5
clickref 'button "Image'; sleep 1.2
r=$($AB snapshot -i 2>/dev/null | grep -m1 'option "Francesco di Giorgio' | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$r" ] && $AB dblclick "@$r" >/dev/null || bad "no Gubbio picture in the open dialog"
sleep 1.5
expect "image placed" "$(saved "d.slides[3].images.length+':'+d.slides[3].images[0].path")" "1:/Pictures/Francesco di Giorgio Martini - Studiolo from the Ducal Palace in Gubbio.jpg"
x0=$(saved "d.slides[3].images[0].x.toFixed(3)"); w0=$(saved "d.slides[3].images[0].w.toFixed(3)")
read IX IY < <(center ".pr-imgbox")
$AB mouse move $IX $IY >/dev/null; $AB mouse down >/dev/null; $AB mouse move $((IX+40)) $((IY+10)) >/dev/null; $AB mouse move $((IX+80)) $((IY+20)) >/dev/null; $AB mouse up >/dev/null
read HX HY < <(center ".pr-handle")
$AB mouse move $HX $HY >/dev/null; $AB mouse down >/dev/null; $AB mouse move $((HX-30)) $((HY-10)) >/dev/null; $AB mouse move $((HX-60)) $((HY-20)) >/dev/null; $AB mouse up >/dev/null
sleep 1.6
x1=$(saved "d.slides[3].images[0].x.toFixed(3)"); w1=$(saved "d.slides[3].images[0].w.toFixed(3)")
[ "$x1" != "$x0" ] && ok "image moved by dragging ($x0 -> $x1)" || bad "image did not move ($x0)"
awk "BEGIN{exit !($w1 < $w0)}" && ok "image resized from the corner ($w0 -> $w1)" || bad "image not resized ($w0 -> $w1)"
shot 03-image

# Reorder: drag thumbnail 2 below thumbnail 4, then Alt+Up on the moved slide.
read AX AY < <(center ".pr-thumb:nth-child(2)")
read BX BY < <(js "(()=>{const r=document.querySelector('.pr-thumb:nth-child(4)').getBoundingClientRect();return Math.round(r.left+r.width/2)+' '+Math.round(r.bottom-8)})()")
$AB mouse move $AX $AY >/dev/null; $AB mouse down >/dev/null
for f in 0.25 0.5 0.75 1; do $AB mouse move $AX $(awk "BEGIN{printf \"%d\", $AY+($BY-$AY)*$f}") >/dev/null; done
$AB mouse up >/dev/null; sleep 1.5
expect "dragged slide 2 to place 4" "$(saved "d.slides.map(s=>s.layout).join(',')")" "title,two-columns,image-caption,title-text,quote,section"
js "document.activeElement.blur(); document.querySelector('.pr-app').focus(); 1" >/dev/null
$AB press Alt+ArrowUp >/dev/null; sleep 1.5
expect "Alt+Up moves the current slide up" "$(saved "d.slides.map(s=>s.layout).join(',')")" "title,two-columns,title-text,image-caption,quote,section"

# Themes for the whole deck, undo and redo.
$AB select ".pr-panel .st-field:nth-child(2) select" lapis >/dev/null; sleep 1.5
expect "theme Lapis Night saved" "$(saved "d.theme")" "lapis"
shot 04-lapis
js "document.querySelector('.pr-app').focus(); 1" >/dev/null
$AB press Control+z >/dev/null; sleep 1.5
expect "Ctrl+Z undoes the theme" "$(saved "d.theme")" "intarsia"
$AB press Control+Shift+z >/dev/null; sleep 1.5
expect "Ctrl+Shift+Z redoes it" "$(saved "d.theme")" "lapis"
$AB select ".pr-panel .st-field:nth-child(2) select" parchment >/dev/null; sleep 0.4
shot 05-parchment
$AB select ".pr-panel .st-field:nth-child(2) select" fresco >/dev/null; sleep 1.5
expect "theme Fresco saved" "$(saved "d.theme")" "fresco"

# Present from the first slide: keys, click, N, Escape.
clickref 'button "Present"'; sleep 1
cnt() { js "document.querySelector('.pr-show__count')?.innerText||'none'"; }
expect "presenting, counter on slide 1" "$(cnt)" "1 / 6"
$AB press ArrowRight >/dev/null; $AB press Space >/dev/null; sleep 0.3
expect "ArrowRight and Space advance" "$(cnt)" "3 / 6"
$AB mouse move 700 400 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; sleep 0.3
expect "a click advances" "$(cnt)" "4 / 6"
$AB press ArrowLeft >/dev/null; sleep 0.3
expect "ArrowLeft goes back" "$(cnt)" "3 / 6"
$AB press n >/dev/null; sleep 0.3
expect "N shows the notes overlay" "$(js "document.querySelector('.pr-show__notes')?'shown':'none'")" "shown"
shot 06-present-notes
$AB press n >/dev/null; sleep 0.3
expect "N again hides it" "$(js "document.querySelector('.pr-show__notes')?'shown':'none'")" "none"
$AB press Escape >/dev/null; sleep 0.5
expect "Escape leaves the show" "$(js "document.querySelector('.pr-show')?'still':'gone'")" "gone"

# Presenter view in a second window, kept in sync (agent-browser switches to the new tab).
clicksel '.pr-thumb:nth-child(6) .pr-thumb__btn'; sleep 0.3
clickref 'button "Presenter view'; sleep 1.5
$AB tab list 2>/dev/null
pv() { js "document.body.innerText.replace(/\\n+/g,' | ')"; }
pv | grep -q "Slide 6 of 6" && pv | grep -q "Thank the audience." && ok "presenter view shows the slide, next and notes" || bad "presenter view: $(pv)"
pv | grep -Eq "00:0[0-9]" && ok "presenter timer runs" || bad "no timer: $(pv)"
$AB set viewport 1100 720 >/dev/null 2>&1; sleep 0.5; shot 07-presenter
$AB press ArrowLeft >/dev/null; sleep 1.2
pv | grep -q "Slide 5 of 6" && ok "ArrowLeft in the presenter window goes back" || bad "presenter view after ArrowLeft: $(pv)"
clickref 'button "Next"'; sleep 1.2
pv | grep -q "Slide 6 of 6" && ok "Next in the presenter window advances" || bad "presenter view after Next: $(pv)"
$AB tab t1 >/dev/null 2>&1 || $AB tab 0 >/dev/null 2>&1
expect "the show in the main window follows" "$(js "document.querySelector('.pr-show__count')?.innerText||'none'")" "6 / 6"
$AB press Escape >/dev/null; sleep 0.5
js "window.__proscenioPresenter&&window.__proscenioPresenter.close(); 1" >/dev/null; sleep 0.5
$AB tab list 2>/dev/null

# Reload: the window comes back on the same deck with everything.
$AB open "$BASE/" >/dev/null; sleep 4
expect "after reload the deck is open again" "$(js "document.querySelectorAll('.pr-thumb').length")" "6"
expect "after reload the text is there" "$(js "document.querySelector('.pr-thumb:nth-child(1)').innerText.replace(/\\s+/g,' ').trim()")" "1 Test deck A talk about rooms"
shot 08-reload

# Export HTML: in the save dialog make a folder "Talks", type the name at once and press Enter.
clickref 'button "Export'; sleep 0.4; clickref 'menuitem "HTML file'; sleep 1.2
clickref 'button "New folder'; sleep 0.6
$AB press Control+a >/dev/null; $AB keyboard type "Talks" >/dev/null; $AB press Enter >/dev/null; sleep 1.2
expect "after New folder the name field has focus" "$(js "document.activeElement?.closest('.st-filedlg')&&document.activeElement.tagName==='INPUT'?'name field':(document.activeElement?.innerText||document.activeElement?.tagName)")" "name field"
shot 09-after-new-folder
$AB keyboard type "talk" >/dev/null; $AB press Enter >/dev/null; sleep 2
H="/Documents/Talks/talk.html"
expect "exported HTML has six slides" "$(js "fetch('/api/fs/read?path='+encodeURIComponent('$H')).then(r=>r.text()).then(t=>(t.match(/class=\"frame\"/g)||[]).length)")" "6"
expect "exported HTML has the picture inlined" "$(js "fetch('/api/fs/read?path='+encodeURIComponent('$H')).then(r=>r.text()).then(t=>t.includes('src=\"data:image/jpeg;base64')&&!t.includes('/api/fs/read')?'inlined':'not inlined')")" "inlined"
# Open the exported page itself and step through it.
# (The server serves .html with a sandbox CSP, so open a downloaded copy the way a person would.)
OUT="${TMPDIR:-/projects/sandbox/ops}/proscenio-talk-$$"
$AB eval "fetch('/api/fs/read?path='+encodeURIComponent('$H')).then(r=>r.text())" > "$OUT.json" 2>/dev/null
node -e 'const fs=require("fs");fs.writeFileSync(process.argv[1]+".html",JSON.parse(fs.readFileSync(process.argv[1]+".json","utf8")))' "$OUT"
$AB open "file://$OUT.html" >/dev/null; sleep 1.5
$AB press ArrowRight >/dev/null; sleep 0.3
expect "exported page shows 2 / 6 after ArrowRight" "$(js "document.querySelector('.count')?.innerText")" "2 / 6"
shot 10-exported
rm -f "$OUT.json" "$OUT.html"
$AB open "$BASE/" >/dev/null; sleep 4

# Print to PDF builds one page per slide in a hidden frame and opens the print dialog.
clickref 'button "Export'; sleep 0.4; clickref 'menuitem "Print or save as PDF'; sleep 2
expect "print runs and its hidden frame is cleaned up" "$(js "document.querySelector('.pr-print-frame')?'still there':'removed'")" "removed"

# Change a slide's layout: text in boxes of the same name stays, the rest moves into free boxes.
clicksel '.pr-thumb:nth-child(2) .pr-thumb__btn'; sleep 0.4
$AB select ".pr-panel .st-field:nth-child(1) select" title-text >/dev/null; sleep 1.5
expect "Two columns -> Title and text keeps the title and the left text" "$(saved "d.slides[1].layout+'|'+d.slides[1].blocks.title.html+'|'+d.slides[1].blocks.body.html")" "title-text|Left and right|Urbino"
# Remove image from the panel.
clicksel '.pr-thumb:nth-child(4) .pr-thumb__btn'; sleep 0.4
clicksel '.pr-canvas .pr-imgbox'; sleep 0.3
clickref 'button "Remove image'; sleep 1.5
expect "Remove image takes it off the slide" "$(saved "d.slides[3].images.length")" "0"
# Duplicate and delete a slide, undo the delete.
clicksel '.pr-thumb:nth-child(1) .pr-thumb__btn'; sleep 0.3
clickref 'button "Duplicate slide'; sleep 1.5
expect "Duplicate makes a copy after the slide" "$(saved "d.slides.length+'|'+d.slides[1].blocks.title.html")" "7|Test deck"
clickref 'button "Delete slide'; sleep 1.5
expect "Delete slide removes it" "$(saved "d.slides.length+'|'+d.slides[1].blocks.title.html")" "6|Left and right"
js "document.querySelector('.pr-app').focus(); 1" >/dev/null
$AB press Control+z >/dev/null; sleep 1.5
expect "Ctrl+Z brings the deleted slide back" "$(saved "d.slides.length")" "7"

# Lamplight.
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'lamplight'})}).then(r=>r.status)" >/dev/null; sleep 1.5
shot 11-lamplight
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'day'})}).then(r=>r.status)" >/dev/null; sleep 0.5

errs=$($AB errors 2>/dev/null | grep -v '^\s*$' || true)
[ -z "$errs" ] && ok "no page errors" || bad "page errors: $errs"
$AB close >/dev/null 2>&1
[ $fail = 0 ] && echo "ALL PASS" || echo "SOME FAILED"
exit $fail
