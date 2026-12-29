#!/usr/bin/env bash
# Rubrica browser test: tests/e2e/rubrica.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo) and its seeded contacts.
# With real clicks and keys: seeded contacts (favourites first), upcoming birthdays, add, edit, delete + Undo,
# groups, "Write a letter" (Letters composing to a resident), "Message" (Salon DM), vCard export of one
# contact, delete it, import it back, export all; both themes; no page errors.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/rubrica.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session rubrica-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/rubrica-$1.png" >/dev/null 2>&1; }
H="{headers:{'X-Requested-With':'studiolo'}}"
CONTACTS="fetch('/api/data/rubrica/contacts',$H).then(r=>r.json()).then(j=>j.items.map(c=>c.name).sort().join(','))"
contact() { js "fetch('/api/data/rubrica/contacts',$H).then(r=>r.json()).then(j=>JSON.stringify(j.items.filter(c=>c.name==='$1').map(c=>[c.emails.map(e=>e.value).join('+'),c.phones.map(p=>p.value).join('+'),c.birthday,(c.groups||[]).join('+')])))"; }
names() { js "[...document.querySelectorAll('.rb-list .rb-item__name')].map(x=>x.textContent).join(',')"; }
openRubrica() {
  clickref 'button "App Cabinet'; sleep 1
  local t; t=$($AB snapshot -i 2>/dev/null | grep -E 'button "Rubrica' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
  [ -n "$t" ] || { bad "no Rubrica tile in the App Cabinet"; return 1; }
  $AB click "@$t" >/dev/null; sleep 2
}

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 3
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
openRubrica || { $AB close >/dev/null 2>&1; exit 1; }
N=$(names); echo "list: $N"
echo "$N" | grep -q "^Isabella d'Este,Leonardo da Vinci," && ok "favourites first (Isabella, Leonardo)" || bad "order: $N"
[ "$(echo "$N" | tr ',' '\n' | wc -l)" = "8" ] && ok "8 seeded contacts" || bad "seeded count"
shot 01-list

# Upcoming birthdays.
$AB click ".rb-nav:nth-child(3)" >/dev/null; sleep 0.5
B=$(js "[...document.querySelectorAll('.rb-bday')].map(x=>x.innerText.replace(/\\n/g,' ')).join(' | ')"); echo "birthdays: $B"
echo "$B" | grep -q "Caterina Sforza.*Tomorrow" && echo "$B" | grep -q "Isabella d'Este.*In 5 days" && ok "upcoming birthdays: Caterina tomorrow, Isabella in 5 days" || bad "birthdays view"
echo "$B" | grep -q "Marsilio" && bad "Marsilio (120 days) should not be listed" || ok "birthdays beyond 60 days are left out"
shot 02-birthdays

# Add a contact with the form (Enter submits).
clickref 'button "New contact'; sleep 0.5
$AB fill ".rb-edit__name input" "Giulia Farnese" >/dev/null
$AB fill ".rb-row input[type=email]" "giulia@palazzo-farnese.example" >/dev/null
$AB fill ".rb-row input[type=tel]" "+39 06 6889 1474" >/dev/null
$AB click ".rb-edit textarea" >/dev/null; $AB press Tab >/dev/null; for k in 0 4 2 1 1 4 7 4; do $AB press $k >/dev/null; done
js "document.querySelector('.rb-edit .st-tags__input').scrollIntoView({block:'center'})" >/dev/null; $AB click ".rb-edit .st-tags__input" >/dev/null; $AB keyboard type "Rome" >/dev/null; $AB press Enter >/dev/null
clickref 'button "Add contact'; sleep 1
C=$(contact "Giulia Farnese"); echo "giulia: $C"
echo "$C" | grep -q "giulia@palazzo-farnese.example" && ok "added Giulia Farnese with an email" || bad "add failed: $C"
echo "$C" | grep -q "Rome" && ok "group Rome saved" || bad "group not saved"
echo "$C" | grep -q "1474-04-21" && ok "birthday saved" || bad "birthday not saved"
shot 03-added

# Edit the phone.
clickref 'button "Edit'; sleep 0.5
$AB fill ".rb-row input[type=tel]" "+39 06 1111 2222" >/dev/null
clickref 'button "Save'; sleep 1
contact "Giulia Farnese" | grep -q "+39 06 1111 2222" && ok "edit saved the new phone" || bad "edit: $(contact 'Giulia Farnese')"

# Delete with Undo.
clickref 'button "More'; sleep 0.3; clickref 'menuitem "Delete'; sleep 0.8
js "$CONTACTS" | grep -q "Giulia" && bad "still on the server after delete" || ok "deleted on the server"
shot 04-deleted-toast
clickref 'button "Undo'; sleep 1
js "$CONTACTS" | grep -q "Giulia" && ok "Undo restored Giulia" || bad "Undo did not restore"

# Groups in the sidebar.
G=$($AB snapshot -i 2>/dev/null | grep -m1 'button "Painters' | grep -o 'ref=e[0-9]*' | cut -d= -f2); $AB click "@$G" >/dev/null; sleep 0.5
N=$(names); [ "$N" = "Leonardo da Vinci,Sandro Botticelli,Sofonisba Anguissola" ] && ok "group Painters: $N" || bad "group Painters: $N"
shot 05-group

# People on this Studiolo: write a letter and open a DM.
$AB click ".rb-nav:nth-child(4)" >/dev/null; sleep 0.8
P=$(js "[...document.querySelectorAll('.rb-person .rb-item__name')].map(x=>x.textContent).join(',')"); echo "people: $P"
echo "$P" | grep -q "Lorenzo Ghiberti" && ok "residents listed" || bad "no residents"
shot 06-people
L=$(js "[...document.querySelectorAll('.rb-person')].findIndex(li=>li.innerText.includes('Lorenzo Ghiberti'))")
$AB click ".rb-person:nth-child($((L+1))) .rb-person__actions button:nth-child(1)" >/dev/null; sleep 2.5
W=$(js "[...document.querySelectorAll('.st-window')].map(w=>w.innerText.split('\\n')[0]).join(' / ')"); echo "windows: $W"
D=$(js "fetch('/api/mail/messages?folder=drafts',$H).then(r=>r.json()).then(j=>JSON.stringify((j.messages||j.items||[]).map(m=>m.to)))"); echo "drafts to: $D"
js "document.body.innerText" | grep -q "Lorenzo Ghiberti" && echo "$W" | grep -qi "letters" && ok "Letters opened composing to Lorenzo" || bad "Letters compose: $W"
shot 07-letter
openRubrica
$AB click ".rb-nav:nth-child(4)" >/dev/null; sleep 0.5
BI=$(js "[...document.querySelectorAll('.rb-person')].findIndex(li=>li.innerText.includes('Bianca'))")
$AB click ".rb-person:nth-child($((BI+1))) .rb-person__actions button:nth-child(2)" >/dev/null; sleep 2.5
W=$(js "[...document.querySelectorAll('.st-window')].map(w=>w.innerText.split('\\n')[0]).join(' / ')"); echo "windows: $W"
echo "$W" | grep -qi "salon.*bianca" && ok "Salon opened the DM with Bianca" || bad "Salon DM: $W"
shot 08-dm

# vCard: export Giulia, delete her (no undo), import the file back.
openRubrica
$AB click ".rb-nav:nth-child(1)" >/dev/null; sleep 0.5
GI=$(js "[...document.querySelectorAll('.rb-list .rb-item')].findIndex(b=>b.innerText.includes('Giulia'))"); $AB click ".rb-list li:nth-child($((GI+1))) .rb-item" >/dev/null; sleep 0.5
clickref 'button "More'; sleep 0.3; clickref 'menuitem "Export as vCard'; sleep 1.2
shot 09-export-dialog
$AB press Enter >/dev/null; sleep 1.2
V=$(js "fetch('/api/fs/read?path='+encodeURIComponent('/Documents/Giulia Farnese.vcf'),$H).then(r=>r.ok?r.text():'missing')"); echo "vcf: $(echo "$V" | head -c 300)"
echo "$V" | grep -q "FN:Giulia Farnese" && ok "exported /Documents/Giulia Farnese.vcf" || bad "vcf export"
clickref 'button "More'; sleep 0.3; clickref 'menuitem "Delete'; sleep 1
js "$CONTACTS" | grep -q "Giulia" && bad "Giulia not deleted" || ok "Giulia deleted before import"
$AB click ".rb-side .rb-navs:last-child .rb-nav:nth-child(1)" >/dev/null; sleep 1.2
F=$($AB snapshot -i 2>/dev/null | grep -m1 'Giulia Farnese.vcf' | grep -o 'ref=e[0-9]*' | cut -d= -f2)
[ -n "$F" ] && $AB dblclick "@$F" >/dev/null || bad "file not in the open dialog"
sleep 1.5
C=$(contact "Giulia Farnese"); echo "imported: $C"
echo "$C" | grep -q "giulia@palazzo-farnese.example" && echo "$C" | grep -q "1111 2222" && echo "$C" | grep -q "1474-04-21" && echo "$C" | grep -q "Rome" && ok "vCard import brought Giulia back with email, phone, birthday, group" || bad "import: $C"
shot 10-imported

# Export all.
$AB click ".rb-side .rb-navs:last-child .rb-nav:nth-child(2)" >/dev/null; sleep 1.2; $AB press Enter >/dev/null; sleep 1.2
V=$(js "fetch('/api/fs/read?path='+encodeURIComponent('/Documents/Contacts.vcf'),$H).then(r=>r.ok?r.text():'missing')")
NV=$(echo "$V" | grep -o "BEGIN:VCARD" | wc -l); [ "$NV" = "9" ] && ok "Export all wrote 9 vCards to /Documents/Contacts.vcf" || bad "export all: $NV cards"

# Lamplight and day.
js "document.documentElement.dataset.theme='lamplight'" >/dev/null; sleep 0.4; shot 11-lamplight
js "document.documentElement.dataset.theme='day'" >/dev/null; sleep 0.4; shot 12-day
ERR=$($AB errors 2>&1); [ -z "$(echo "$ERR" | grep -v '^\s*$' | grep -vi 'no errors')" ] && ok "no page errors" || bad "page errors: $ERR"
$AB close >/dev/null 2>&1
[ "$fail" = 0 ] && echo "ALL RUBRICA CHECKS PASSED" || echo "SOME RUBRICA CHECKS FAILED"
exit $fail
