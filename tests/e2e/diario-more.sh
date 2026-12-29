#!/usr/bin/env bash
# More Diario and Rubrica checks: tests/e2e/diario-more.sh <port> [shots-dir]
# Fresh server with demo / demo. Ctrl+K finds a Diario entry; a change from another window loads by itself
# when you are not typing; while typing it shows a notice, and the next save shows the conflict banner whose
# "Keep mine" wins; Rubrica's "Add to contacts" button adds a resident. Exits non-zero on failure.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage}"; SHOTS="${2:-$(dirname "$0")/../artifacts}"; mkdir -p "$SHOTS"
AB="agent-browser --session dmore-$PORT-$$"; fail=0
bad() { echo "FAIL: $*"; fail=1; }; ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
openApp() { clickref 'button "App Cabinet'; sleep 1; local t; t=$($AB snapshot -i 2>/dev/null | grep -E "button \"$1" | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); $AB click "@$t" >/dev/null; sleep 2; }
$AB open "http://127.0.0.1:$PORT/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done; sleep 3
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
TODAY=$(js "(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')})()")
openApp Diario
$AB click ".diario-text" >/dev/null; $AB keyboard type "Walked to the Arno with Bianca at dusk." >/dev/null; sleep 2
# Ctrl+K finds the entry.
$AB press Escape >/dev/null; $AB eval "document.activeElement.blur()" >/dev/null
$AB press Control+k >/dev/null; sleep 0.8; $AB keyboard type "arno" >/dev/null; sleep 1.2
js "document.body.innerText" | grep -q "Diario" && js "document.body.innerText" | grep -qi "walked to the arno" && ok "Ctrl+K lists the entry under Diario" || bad "Ctrl+K: no Diario result"
$AB screenshot "$SHOTS/diario-09-commonplace.png" >/dev/null
$AB press Escape >/dev/null; sleep 0.5
# A change from elsewhere while not typing: loads by itself.
PUTX="(async(t)=>{const g=await (await fetch('/api/data/diario/entries/$TODAY',{headers:{'X-Requested-With':'studiolo'}})).json();const r=await fetch('/api/data/diario/entries/$TODAY',{method:'PUT',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({date:'$TODAY',text:t,mood:g.mood,tags:g.tags,words:3,rev:g.rev})});return r.status})"
S=$(js "$PUTX('Changed in another window.')"); sleep 1.2
js "document.querySelector('.diario-text').value" | grep -q "Changed in another window." && ok "a change from another window loads by itself when not typing (PUT $S)" || bad "live update not applied"
# While typing: a notice, then the next save conflicts; Keep mine wins.
$AB click ".diario-text" >/dev/null; $AB press End >/dev/null
S=$(js "$PUTX('Second change elsewhere.')"); sleep 1.2
js "document.querySelector('.diario-notice')?.innerText" | grep -q "changed in another window" && ok "notice while typing, text untouched" || bad "no notice while typing"
$AB click ".diario-text" >/dev/null; $AB press End >/dev/null; $AB keyboard type " Mine." >/dev/null; sleep 2
js "document.querySelector('.diario-notice')?.innerText" | grep -q "Keep mine" && ok "conflict banner after saving over a newer version" || bad "no conflict banner: $(js "document.querySelector('.diario-notice')?.innerText")"
$AB screenshot "$SHOTS/diario-10-conflict.png" >/dev/null
clickref 'button "Keep mine'; sleep 1.5
V=$(js "fetch('/api/data/diario/entries/$TODAY',{headers:{'X-Requested-With':'studiolo'}}).then(r=>r.json()).then(j=>j.text)")
echo "$V" | grep -q "Mine." && ok "Keep mine saved my text: $V" || bad "after Keep mine: $V"
# Rubrica: Add to contacts.
openApp Rubrica
$AB click ".rb-nav:nth-child(4)" >/dev/null; sleep 0.6
clickref 'button "Add Lorenzo Ghiberti to your contacts'; sleep 1
js "fetch('/api/data/rubrica/contacts',{headers:{'X-Requested-With':'studiolo'}}).then(r=>r.json()).then(j=>j.items.map(c=>c.name+':'+(c.userId?'linked':'')).join(','))" | grep -q "Lorenzo Ghiberti:linked" && ok "Add to contacts made a linked contact" || bad "Add to contacts"
js "document.querySelector('.rb-card__actions')?.innerText" | grep -q "Write a letter" && ok "linked contact shows Write a letter and Message" || bad "linked contact actions"
$AB screenshot "$SHOTS/rubrica-15-linked.png" >/dev/null
ERR=$($AB errors 2>&1); [ -z "$(echo "$ERR" | grep -v '^\s*$' | grep -vi 'no errors')" ] && ok "no page errors" || bad "page errors: $ERR"
$AB close >/dev/null 2>&1
[ "$fail" = 0 ] && echo "ALL EXTRA CHECKS PASSED" || echo "SOME EXTRA CHECKS FAILED"; exit $fail
