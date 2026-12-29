#!/usr/bin/env bash
# Coffer browser test: tests/e2e/coffer.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# Real clicks and keys at 1440x900: create a vault (weak passphrase refused), add a login, a secure note
# and a card, reveal and copy, lock and unlock (wrong passphrase first), generator (characters and words)
# and copy, change passphrase, reload (locked, items there after unlock), delete + Undo, favourites,
# search, export a .coffer backup to /Documents and import it back, idle lock, screen lock, the server
# holds no plain text, a second account sees no vault, both themes, no page errors.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/coffer.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session coffer-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/coffer-$1.png" >/dev/null 2>&1; }
typein() { $AB click "$1" >/dev/null; $AB keyboard type "$2" >/dev/null; }
H="{headers:{'X-Requested-With':'studiolo'}}"
VAULT="fetch('/api/data/coffer/vault/main',$H).then(r=>r.text())"
pick() { local i; i=$(js "[...document.querySelectorAll('.coffer-row__title')].findIndex(x=>x.textContent==='$1')"); [ "$i" -ge 0 ] 2>/dev/null && $AB click ".coffer-list [data-index='$i']" >/dev/null || bad "no row $1"; sleep 0.6; }
pasted() {
  js "(()=>{const i=document.querySelector('.coffer-toolbar input[type=search]');i.value='';i.focus();return 'ok'})()" >/dev/null
  $AB press Control+v >/dev/null; sleep 0.4
  js "document.querySelector('.coffer-toolbar input[type=search]').value"
  $AB press Escape >/dev/null; sleep 0.3
}
names() { js "[...document.querySelectorAll('.coffer-row__title')].map(x=>x.textContent).join(',')"; }
P1='lantern orchid mosaic 7 vapor'
P2='quiet harbor velvet 42 ember'
PW='Hunter2-Secret-Pw!'
openCoffer() {
  for try in 1 2 3; do
    js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 0.8
    clickref 'button "App Cabinet'; sleep 1.5
    $AB keyboard type "Coffer" >/dev/null; sleep 0.6; $AB press Enter >/dev/null; sleep 2
    [ -n "$(js "document.querySelector('.coffer')?'y':''")" ] && return 0
  done
  shot fail-open; $AB snapshot -i 2>&1 | head -12; bad "Coffer did not open from the App Cabinet"; return 1
}
signin() {
  $AB fill "input[name=username]" "$1" >/dev/null && $AB fill "input[name=password]" "$2" >/dev/null && $AB click "button[type=submit]" >/dev/null
  for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
  sleep 2
}

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
signin demo demo
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'day'})}).then(r=>r.status)" >/dev/null
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
openCoffer || { $AB close >/dev/null 2>&1; exit 1; }
[ -n "$(js "document.querySelector('.coffer-gate input[name=coffer-new]')?'y':''")" ] && ok "a new account sees the create screen" || bad "no create screen"
js "document.querySelector('.coffer-gate__warn')?.textContent.trim()"
shot 01-create

# Weak passphrase refused, then a good one.
typein "input[name=coffer-new]" "password"
typein "input[name=coffer-confirm]" "password"; $AB press Enter >/dev/null; sleep 0.5
E=$(js "document.querySelector('.coffer-gate .coffer-error')?.textContent||''"); echo "weak: $E"
[ -n "$E" ] && ok "weak passphrase refused" || bad "weak passphrase accepted"
$AB fill "input[name=coffer-new]" "" >/dev/null; $AB fill "input[name=coffer-confirm]" "" >/dev/null
typein "input[name=coffer-new]" "$P1"
echo "meter: $(js "document.querySelector('.coffer-meter__label').textContent")"
typein "input[name=coffer-confirm]" "$P1"; shot 02-create-filled
$AB press Enter >/dev/null; sleep 3
[ -n "$(js "document.querySelector('.coffer-toolbar')?'y':''")" ] && ok "vault created and open" || bad "vault not open after create"
shot 03-empty

# Add a login.
clickref 'button "New"'; sleep 0.5; clickref 'menuitem "Login"'; sleep 0.8
$AB keyboard type "Bank" >/dev/null
typein "input[name=username]" "ana@example.com"
typein "input[name=password]" "$PW"
typein "input[name=website]" "bank.example.com"
typein "textarea[name=notes]" "Branch code 0042"
shot 04-editor
$AB click "input[name=title]" >/dev/null; $AB press Enter >/dev/null; sleep 1.5
# A secure note.
clickref 'button "New"'; sleep 0.5; clickref 'menuitem "Secure note'; sleep 0.8
$AB keyboard type "Wi-Fi at home" >/dev/null
typein "textarea[name=notes]" "Network Casa, key verde-oliva-42"
$AB press Control+Enter >/dev/null; sleep 1.5
# A card.
clickref 'button "New"'; sleep 0.5; clickref 'menuitem "Card"'; sleep 0.8
$AB keyboard type "Travel card" >/dev/null
typein "input[name=holder]" "Ana Ferrara"
typein "input[name=number]" "4111111111111111"
typein "input[name=expiry]" "09/29"
typein "input[name=cvv]" "123"
$AB press Enter >/dev/null; sleep 1.5
N=$(names); echo "list: $N"
[ "$N" = "Bank,Travel card,Wi-Fi at home" ] && ok "three items listed" || bad "items: $N"
shot 05-card

# Reveal and copy.
pick Bank
V=$(js "document.querySelector('[data-field=Password]').textContent.trim()"); echo "hidden: $V"
[ "$V" != "$PW" ] && ok "password hidden until Reveal" || bad "password shown before Reveal"
clickref 'button "Reveal"'; sleep 0.4
V=$(js "document.querySelector('[data-field=Password]').textContent.trim()")
[ "$V" = "$PW" ] && ok "Reveal shows the password" || bad "after Reveal: $V"
shot 06-revealed
$AB clipboard write "something else" >/dev/null 2>&1
$AB click "[data-field=Password] ~ .coffer-field__actions button:last-child" >/dev/null; sleep 0.8
CB=$(pasted); echo "clipboard: $CB"
[ "$CB" = "$PW" ] && ok "Copy puts the password on the clipboard" || bad "clipboard has: $CB"
T=$(js "[...document.querySelectorAll('.st-toast')].map(t=>t.textContent).join(' | ')"); echo "toast: $T"
echo "$T" | grep -q "30 seconds" && ok "copy toast says it clears in 30 s" || bad "no copy toast"
sleep 31; $AB click ".coffer-list__head" >/dev/null; sleep 0.8; CB=$(pasted); echo "after 30 s: [$CB]"
[ -z "$CB" ] && ok "clipboard cleared after 30 seconds" || bad "clipboard after 30 s: $CB"
$AB click "[data-field=Username] ~ .coffer-field__actions button" >/dev/null; sleep 0.6
CB=$(pasted)
[ "$CB" = "ana@example.com" ] && ok "Copy username" || bad "username copy: $CB"

# The server holds no plain text.
check_server() {
  local D; D=$(js "$VAULT")
  for s in "$PW" "ana@example.com" "Bank" "verde-oliva" "4111" "Travel" "$P1" "$P2" "Ferrara" "0042"; do
    echo "$D" | grep -qF -- "$s" && bad "server copy contains '$s'"
  done
  local K; K=$(js "$VAULT.then(t=>{const v=JSON.parse(t);return Object.keys(v).sort().join(',')+' | '+[...new Set(v.items.map(i=>Object.keys(i).sort().join(',')))].join(';')+' | '+v.iterations+' | '+v.items.length})")
  echo "server keys: $K"
  echo "$K" | grep -q "^createdAt,id,items,iterations,rev,salt,updatedAt,verifier | ciphertext,id,iv | 310000 | $1$" && ok "server stores only salt, iterations, verifier and {id, iv, ciphertext} x $1" || bad "server shape: $K"
}
check_server 3
SALT1=$(js "$VAULT.then(t=>JSON.parse(t).salt)")

# Lock, wrong passphrase, unlock.
clickref 'button "Lock"'; sleep 1
[ -n "$(js "document.querySelector('.coffer input[name=coffer-pass]')?'y':''")" ] && ok "Lock button locks" || bad "not locked"
[ -z "$(js "document.querySelector('.coffer').textContent.includes('Bank')?'y':''")" ] && ok "nothing decrypted while locked" || bad "item titles visible while locked"
typein "input[name=coffer-pass]" "wrong horse battery"; $AB press Enter >/dev/null; sleep 1.5
E=$(js "document.querySelector('.coffer .st-field__error, .coffer [role=alert], .coffer .st-error')?.textContent||document.querySelector('.coffer-gate').innerText"); echo "wrong: $E"
echo "$E" | grep -q "does not open" && ok "wrong passphrase: clear message" || bad "no wrong-passphrase message"
[ -z "$(js "document.querySelector('.coffer-toolbar')?'y':''")" ] && ok "wrong passphrase opens nothing" || bad "opened with the wrong passphrase"
shot 07-wrong
$AB fill "input[name=coffer-pass]" "" >/dev/null; typein "input[name=coffer-pass]" "$P1"; $AB press Enter >/dev/null; sleep 2
[ "$(names)" = "Bank,Travel card,Wi-Fi at home" ] && ok "unlock shows the items" || bad "after unlock: $(names)"

# Generator.
clickref 'button "Generator"'; sleep 0.8
G=$(js "document.querySelector('[data-testid=generated]').textContent"); echo "generated: $G"
[ ${#G} -eq 20 ] && ok "generator makes 20 characters by default" || bad "generated length ${#G}"
shot 08-generator
clickref 'radio "Passphrase"'; sleep 0.5
G=$(js "document.querySelector('[data-testid=generated]').textContent"); echo "words: $G"
[ "$(echo "$G" | tr '-' '\n' | wc -l)" = "5" ] && ok "words mode makes 5 words" || bad "words: $G"
clickref 'button "Copy"'; sleep 0.8
shot 09-generator-words
$AB press Escape >/dev/null; sleep 0.5
CB=$(pasted)
[ "$CB" = "$G" ] && ok "generator Copy" || bad "generator copy: $CB"

# Change passphrase.
clickref 'button "Vault"'; sleep 0.5; clickref 'menuitem "Change passphrase'; sleep 0.8
typein "input[name=coffer-cur]" "$P1"
typein "input[name=coffer-next]" "$P2"
typein "input[name=coffer-again]" "$P2"
shot 10-change
$AB press Enter >/dev/null; sleep 3
T=$(js "[...document.querySelectorAll('.st-toast')].map(t=>t.textContent).join(' | ')"); echo "toast: $T"
echo "$T" | grep -q "Passphrase changed" && ok "passphrase changed" || bad "no change toast"
SALT2=$(js "$VAULT.then(t=>JSON.parse(t).salt)")
[ -n "$SALT2" ] && [ "$SALT1" != "$SALT2" ] && ok "new salt after change" || bad "salt unchanged"
check_server 3

# Reload: locked, items there after unlock with the new passphrase only.
$AB open "$BASE/" >/dev/null; sleep 4
[ -n "$(js "document.querySelector('.coffer input[name=coffer-pass]')?'y':''")" ] || { js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1; openCoffer; }
[ -n "$(js "document.querySelector('.coffer input[name=coffer-pass]')?'y':''")" ] && ok "after reload Coffer is locked" || bad "not locked after reload"
typein "input[name=coffer-pass]" "$P1"; $AB press Enter >/dev/null; sleep 1.5
[ -z "$(js "document.querySelector('.coffer-toolbar')?'y':''")" ] && ok "old passphrase no longer opens it" || bad "old passphrase still works"
$AB fill "input[name=coffer-pass]" "" >/dev/null; typein "input[name=coffer-pass]" "$P2"; $AB press Enter >/dev/null; sleep 2
[ "$(names)" = "Bank,Travel card,Wi-Fi at home" ] && ok "items there after reload + unlock" || bad "after reload: $(names)"

# Delete + Undo.
pick "Travel card"
clickref 'button "Delete"'; sleep 1.2
[ "$(names)" = "Bank,Wi-Fi at home" ] && ok "delete removes the item" || bad "after delete: $(names)"
clickref 'button "Undo"'; sleep 1.5
[ "$(names)" = "Bank,Travel card,Wi-Fi at home" ] && ok "Undo brings it back" || bad "after undo: $(names)"
check_server 3

# Favourites and search.
pick "Wi-Fi at home"
clickref 'button "Add to favourites"'; sleep 1.2
[ "$(names)" = "Wi-Fi at home,Bank,Travel card" ] && ok "favourite goes first" || bad "fav order: $(names)"
clickref 'button "Favourites'; sleep 0.5
[ "$(names)" = "Wi-Fi at home" ] && ok "Favourites category" || bad "favourites: $(names)"
clickref 'button "Cards'; sleep 0.5
[ "$(names)" = "Travel card" ] && ok "Cards category" || bad "cards: $(names)"
clickref 'button "All items'; sleep 0.3
typein "input[type=search]" "casa"; sleep 0.5
[ "$(names)" = "Wi-Fi at home" ] && ok "search finds note text" || bad "search: $(names)"
shot 11-search
$AB press Escape >/dev/null; sleep 0.3

# Export to /Documents and import back.
clickref 'button "Vault"'; sleep 0.5; clickref 'menuitem "Export'; sleep 1.2
shot 12-export-dialog
$AB press Enter >/dev/null; sleep 2
F=$(js "fetch('/api/fs/list?path=/Documents',$H).then(r=>r.json()).then(j=>j.entries.map(e=>e.name).filter(n=>n.endsWith('.coffer')).join(','))"); echo "backup: $F"
[ -n "$F" ] && ok "encrypted backup in /Documents" || bad "no .coffer file"
BK=$(js "fetch('/api/fs/read?path='+encodeURIComponent('/Documents/$F'),$H).then(r=>r.text())")
for s in "$PW" "Bank" "verde-oliva" "4111"; do echo "$BK" | grep -qF -- "$s" && bad "backup contains '$s'"; done
echo "$BK" | grep -q 'ciphertext' && ok "backup is still encrypted" || bad "backup content"
pick "Travel card"; clickref 'button "Delete"'; sleep 1.2
clickref 'button "Vault"'; sleep 0.5; clickref 'menuitem "Import'; sleep 1.2
$AB dblclick "text=$F" >/dev/null 2>&1 || { clickref "$F"; $AB press Enter >/dev/null; }
sleep 2.5
T=$(js "[...document.querySelectorAll('.st-toast')].map(t=>t.textContent).join(' | ')"); echo "toast: $T"
[ "$(names)" = "Wi-Fi at home,Bank,Travel card" ] && ok "import brings the card back" || bad "after import: $(names)"
echo "$T" | grep -q "Imported 1 item" && ok "import says 1 item, others already here" || bad "import toast"

# Lamplight theme.
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'lamplight'})}).then(r=>r.status)" >/dev/null; sleep 1.5
pick Bank; clickref 'button "Reveal"'; sleep 0.3
shot 13-lamplight
clickref 'button "Generator"'; sleep 0.6; shot 14-lamplight-generator; $AB press Escape >/dev/null; sleep 0.3
clickref 'button "Lock"'; sleep 0.8; shot 15-lamplight-locked
js "fetch('/api/settings',{method:'PATCH',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({theme:'day'})}).then(r=>r.status)" >/dev/null; sleep 1

# Idle lock after 5 minutes (time jumps forward 6 minutes in the page).
typein "input[name=coffer-pass]" "$P2"; $AB press Enter >/dev/null; sleep 2
js "(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+6*60*1000;return 'ok'})()" >/dev/null; sleep 4
[ -n "$(js "document.querySelector('.coffer input[name=coffer-pass]')?'y':''")" ] && ok "locks itself after 5 minutes idle" || bad "no idle lock"
js "document.querySelector('.coffer-gate__text').textContent"
$AB open "$BASE/" >/dev/null; sleep 4

# Screen lock locks Coffer.
[ -n "$(js "document.querySelector('.coffer input[name=coffer-pass]')?'y':''")" ] || openCoffer
typein "input[name=coffer-pass]" "$P2"; $AB press Enter >/dev/null; sleep 2
[ -n "$(js "document.querySelector('.coffer-toolbar')?'y':''")" ] || bad "could not unlock before the screen lock test"
$AB press Control+Alt+l >/dev/null; sleep 2
LS=$(js "document.querySelector('input[type=password]:not([name^=coffer])')?'y':''")
[ -n "$LS" ] && ok "screen locked" || bad "screen did not lock"
$AB click "input[type=password]" >/dev/null; $AB keyboard type "demo" >/dev/null; $AB press Enter >/dev/null; sleep 3
[ -n "$(js "document.querySelector('.coffer input[name=coffer-pass]')?'y':''")" ] && ok "after the screen lock Coffer is locked" || bad "Coffer still open after screen lock: $(js "document.querySelector('.coffer')?.innerText.slice(0,80)")"

E=$($AB errors 2>/dev/null); [ -z "$(echo "$E" | grep -v '^\s*$')" ] && ok "no page errors (demo)" || bad "page errors: $E"

# A second account sees no vault.
$AB open "$BASE/" >/dev/null; sleep 1
js "fetch('/api/auth/logout',{method:'POST',headers:{'X-Requested-With':'studiolo'}}).then(r=>r.status)" >/dev/null
js "fetch('/api/auth/register',{method:'POST',headers:{'X-Requested-With':'studiolo','Content-Type':'application/json'},body:JSON.stringify({username:'vaultless',password:'vaultless-pass-1',displayName:'Second Person'})}).then(r=>r.status)"
$AB open "$BASE/" >/dev/null; sleep 4
[ -n "$(refof 'button "App Cabinet')" ] || signin vaultless vaultless-pass-1
S=$(js "fetch('/api/data/coffer/vault/main',$H).then(r=>r.status)"); echo "second account vault status: $S"
[ "$S" = "404" ] && ok "second account has no vault on the server" || bad "second account vault status $S"
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
openCoffer
[ -n "$(js "document.querySelector('.coffer input[name=coffer-new]')?'y':''")" ] && ok "second account sees the create screen" || bad "second account screen"
shot 16-second-account
E=$($AB errors 2>/dev/null); [ -z "$(echo "$E" | grep -v '^\s*$')" ] && ok "no page errors" || bad "page errors: $E"
$AB close >/dev/null 2>&1
[ $fail = 0 ] && echo "ALL OK" || echo "SOME CHECKS FAILED"
exit $fail
