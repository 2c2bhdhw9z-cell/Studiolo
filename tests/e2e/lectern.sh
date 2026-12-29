#!/usr/bin/env bash
# Lectern browser test: tests/e2e/lectern.sh <port>
# Assumes a Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# Writes a generated 12-chapter Markdown book to /Library, opens Lectern with Ctrl+K, turns pages with
# Right / Page Down / Space / Left, jumps with Contents, highlights text with a real mouse drag, adds a
# note (Ctrl+Enter), bookmarks the page, finds a word (Ctrl+F, Enter), closes the window, reopens the
# book on the same page, exports highlights to /Notes, and checks that a second account sees nothing.
# Exits non-zero on any failure or page error.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/lectern.sh <port>}"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session lectern-$PORT"
WORK="$(mktemp -d /projects/sandbox/ops/lectern-e2e.XXXX 2>/dev/null || mktemp -d)"
JAR="$WORK/jar"
HX='X-Requested-With: studiolo'
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" | tr -d '"'; }
foot() { js "document.querySelector('.lec-foot').innerText.replace(/\\n/g,' | ')"; }
clicksel() {
  local P
  P=$(js "(()=>{const e=document.querySelector(\"$1\");if(!e)return 'none';const r=e.getClientRects()[0];return Math.round(r.left+Math.min(r.width/2,30))+' '+Math.round(r.top+r.height/2)})()")
  [ "$P" = "none" ] && { bad "nothing matches $1"; return 1; }
  set -- $P; $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; sleep 0.4
}
opener() { $AB press Control+k >/dev/null; sleep 0.5; $AB keyboard type "Lectern" >/dev/null; sleep 0.7; $AB press Enter >/dev/null; sleep 1.5; }

# A long book with a word ("astrolabe") in chapters 4, 9 and 11.
node -e "
const W='the of and a to in he was that it his her with as had for she not at but be on him by which you have so all this from were they my one me would or said there been their no when an we very what more could if into than upon some them only out time any made such will little must before much other our great about can then should may now shall like over good these down after see most those own well even never again same how know through man long where first being come thought always might every each nothing house without day life mind way heart hand eyes young lady sister mother father morning evening letter family friend world'.split(' ');
let s=7;const r=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};
const sent=()=>{const n=8+Math.floor(r()*14),w=[];for(let i=0;i<n;i++)w.push(W[Math.floor(r()*W.length)]);w[0]=w[0][0].toUpperCase()+w[0].slice(1);return w.join(' ')+'.'};
const para=()=>{const n=3+Math.floor(r()*5),x=[];for(let i=0;i<n;i++)x.push(sent());return x.join(' ')};
let md='# The Quiet House\n\n*by Margaret Lowell*\n\n';
for(let c=1;c<=12;c++){md+='## Chapter '+c+': Part '+c+'\n\n';for(let p=0;p<28;p++){let x=para();if((c===4&&p===5)||(c===9&&p===2)||(c===11&&p===20))x+=' The astrolabe.';md+=x+'\n\n'}}
require('fs').writeFileSync('$WORK/book.md',md)"
curl -s -c "$JAR" -b "$JAR" -H "$HX" -H 'Content-Type: application/json' -d '{"username":"demo","password":"demo"}' "$BASE/api/auth/login" >/dev/null
curl -s -b "$JAR" -H "$HX" -H 'Content-Type: application/json' -d '{"path":"/Library","parents":true}' "$BASE/api/fs/mkdir" >/dev/null
curl -s -b "$JAR" -H "$HX" -X PUT --data-binary @"$WORK/book.md" "$BASE/api/fs/write?path=%2FLibrary%2Fe2e-quiet-house.md&overwrite=1" >/dev/null
# Start from no saved place, marks or export for this book.
ID=$(node -e "import('$(cd "$(dirname "$0")/../.." && pwd)/web/apps/lectern/book.js').then(m=>console.log(m.bookId('/Library/e2e-quiet-house.md')))")
curl -s -b "$JAR" -H "$HX" -X DELETE "$BASE/api/data/lectern/progress/$ID" >/dev/null
for m in $(curl -s -b "$JAR" -H "$HX" "$BASE/api/data/lectern/marks" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{for(const i of JSON.parse(s).items)if(i.book==='$ID')console.log(i.id)})"); do
  curl -s -b "$JAR" -H "$HX" -X DELETE "$BASE/api/data/lectern/marks/$m" >/dev/null
done

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
sleep 6  # let the saved layout finish restoring
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
opener
clicksel ".lec-cover[title='/Library/e2e-quiet-house.md']" || { $AB close >/dev/null 2>&1; exit 1; }
sleep 3
case "$(foot)" in *"Page 1 of"*) ok "opens on page 1";; *) bad "first page: $(foot)";; esac
case "$(js "document.title + ' ' + [...document.querySelectorAll('.st-window, [class*=win]')].map(e=>e.innerText.split('\\n')[0]).join(' ')")" in *"The Quiet House"*) ok "window title names the book";; *) bad "window title";; esac
for k in ArrowRight ArrowRight PageDown Space; do $AB press $k >/dev/null; sleep 0.3; done
case "$(foot)" in *"Page 5 of"*) ok "four keys turn four pages";; *) bad "after 4 turns: $(foot)";; esac
$AB press ArrowLeft >/dev/null; sleep 0.3
case "$(foot)" in *"Page 4 of"*) ok "Left goes back";; *) bad "after Left: $(foot)";; esac

clicksel "button[aria-label=Contents]"; clicksel ".lec-toc li:nth-child(5) button"; sleep 0.6
case "$(foot)" in "Chapter 4: Part 4"*) ok "Contents jumps to chapter 4";; *) bad "Contents jump: $(foot)";; esac
$AB press ArrowRight >/dev/null; sleep 0.4
PAGE=$(foot | grep -o 'Page [0-9]* of [0-9]*')

R=$(js "(()=>{const f=document.querySelector('.lec-flow');const fr=f.getBoundingClientRect();const p=[...f.querySelectorAll('p')].find(p=>{const r=p.getBoundingClientRect();return r.left>=fr.left-1&&r.right<=fr.right+1&&r.top>fr.top+40});const r=p.getClientRects()[0];return Math.round(r.left+60)+' '+Math.round(r.top+8)+' '+Math.round(r.left+360)+' '+Math.round(r.top+8)})()")
set -- $R; $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse move $3 $4 >/dev/null; $AB mouse up >/dev/null; sleep 0.5
clicksel ".lec-selbar .st-btn"; sleep 0.6
$AB keyboard type "e2e note" >/dev/null; $AB press Control+Enter >/dev/null; sleep 1
[ "$(js "document.querySelector('.lec-hl--note')?.title")" = "e2e note" ] && ok "highlight with a note" || bad "no noted highlight"
clicksel "button[aria-label='Bookmark this page']"; sleep 0.8
[ "$(js "document.querySelectorAll('.lec-ribbon').length")" = "1" ] && ok "bookmark ribbon" || bad "no bookmark ribbon"

$AB press Control+f >/dev/null; sleep 0.4; $AB keyboard type "astrolabe" >/dev/null; sleep 0.6; $AB press Enter >/dev/null; sleep 0.6
[ "$(js "document.querySelector('.lec-findbar__count').innerText")" = "2 of 3" ] && ok "find: 2 of 3" || bad "find count: $(js "document.querySelector('.lec-findbar__count').innerText")"
$AB press Escape >/dev/null; sleep 0.3
clicksel ".lec-toc li:nth-child(5) button"; sleep 0.4; $AB press ArrowRight >/dev/null; sleep 1.5
AT=$(foot | grep -o 'Page [0-9]* of [0-9]*')

# Close the window with its close button, open the book again.
P=$(js "(()=>{let w=document.querySelector('.lec-reader');while(w&&!w.querySelector('.is-close'))w=w.parentElement;const b=w.querySelector('.is-close').getBoundingClientRect();return Math.round(b.left+b.width/2)+' '+Math.round(b.top+b.height/2)})()")
set -- $P; $AB mouse move $1 $2 >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; sleep 1
[ "$(js "document.querySelectorAll('.lec-reader').length")" = "0" ] || bad "window did not close"
opener; clicksel ".lec-cover[title='/Library/e2e-quiet-house.md']"; sleep 3
[ "$(foot | grep -o 'Page [0-9]* of [0-9]*')" = "$AT" ] && ok "reopens on $AT" || bad "reopened on $(foot), expected $AT"

clicksel "button[aria-label='Notes and bookmarks']"; $AB find text "Export to Notes" click >/dev/null 2>&1; sleep 1.5
[ "$(js "document.querySelectorAll('.st-dialog, [role=alertdialog]').length")" != "0" ] && { $AB press Enter >/dev/null; sleep 1.5; }
curl -s -b "$JAR" -H "$HX" "$BASE/api/fs/read?path=%2FNotes%2FThe%20Quiet%20House%20(highlights).md" | grep -q "e2e note" && ok "export in /Notes" || bad "export missing"
ERR=$($AB errors 2>&1); [ -z "$(echo "$ERR" | grep -v '^\s*$')" ] || bad "page errors: $ERR"
$AB close >/dev/null 2>&1

# A second account sees none of it.
U="e2e$RANDOM"
curl -s -c "$WORK/jar2" -b "$WORK/jar2" -H "$HX" -H 'Content-Type: application/json' -d "{\"username\":\"$U\",\"password\":\"secret-$U\",\"displayName\":\"E2E\"}" "$BASE/api/auth/register" >/dev/null
N=$(curl -s -b "$WORK/jar2" -H "$HX" "$BASE/api/data/lectern/progress" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).items.length))")
M=$(curl -s -b "$WORK/jar2" -H "$HX" "$BASE/api/data/lectern/marks" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).items.length))")
[ "$N$M" = "00" ] && ok "second account sees no progress or marks" || bad "second account sees progress $N marks $M"
rm -rf "$WORK"
[ $fail = 0 ] && echo "PASS lectern" || echo "FAILED lectern"
exit $fail
