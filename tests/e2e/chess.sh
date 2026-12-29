#!/usr/bin/env bash
# Scacchi browser test: tests/e2e/chess.sh <port> [shots-dir]
# Assumes a fresh Studiolo server on 127.0.0.1:<port> with the demo account (demo / demo).
# With real mouse clicks and drags at 1440x900: plays e2-e4 and sees the computer answer, reloads
# mid-game and continues, undoes, plays Fool's mate in a friend game, castles, promotes (choosing a
# knight), exports a PGN into /Documents, opens it from Cabinet, checks both themes and page errors.
set -u
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/chess.sh <port> [shots-dir]}"
SHOTS="${2:-$(dirname "$0")/../artifacts}"
mkdir -p "$SHOTS"
BASE="http://127.0.0.1:$PORT"
AB="agent-browser --session chess-$PORT-$$"
fail=0
bad() { echo "FAIL: $*"; fail=1; }
ok() { echo "ok: $*"; }
js() { $AB eval "$1" 2>/dev/null | sed -e 's/^"//' -e 's/"$//'; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }
clickref() { local r; r=$(refof "$1"); [ -n "$r" ] && $AB click "@$r" >/dev/null || bad "no element matching $1"; }
shot() { $AB screenshot "$SHOTS/chess-$1.png" >/dev/null 2>&1; }
TITLES="[...document.querySelectorAll('.st-window')].map(w=>w.innerText.split('\\n')[0]).join(' / ')"
MOVES="[...document.querySelectorAll('.chess-mv:not(.is-empty)')].map(b=>b.textContent).join(' ')"
STATUS="(document.querySelector('.chess-status-text')||{}).textContent"
# Screen centre of a square (board not flipped): "x y".
sq() { js "(()=>{const r=document.querySelector('.chess-board').getBoundingClientRect();const f='abcdefgh'.indexOf('$1'[0]),k=+'$1'[1];return Math.round(r.left+(f+0.5)*r.width/8)+' '+Math.round(r.top+(8-k+0.5)*r.height/8)})()"; }
press() { $AB mouse move $(sq "$1") >/dev/null; $AB mouse down >/dev/null; $AB mouse up >/dev/null; }
mv() { press "$1"; press "$2"; sleep 0.25; }               # click-click
dragmv() { local a b; a=$(sq "$1"); b=$(sq "$2"); $AB mouse move $a >/dev/null; $AB mouse down >/dev/null; $AB mouse move $(( ${a% *} + 10 )) ${a#* } >/dev/null; $AB mouse move $b >/dev/null; $AB mouse up >/dev/null; sleep 0.25; }
waitmoves() { for i in $(seq 1 30); do [ "$(js "document.querySelectorAll('.chess-mv:not(.is-empty)').length")" = "$1" ] && return 0; sleep 0.25; done; return 1; }
newgame() { clickref 'button "New game"'; sleep 0.5; clickref "$1"; sleep 0.2; clickref 'button "Start"'; sleep 0.6; }

$AB open "$BASE/" >/dev/null && $AB set viewport 1440 900 >/dev/null; sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 0.5; done
sleep 2
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1

# Open Scacchi from the command bar (Ctrl+K).
$AB press Control+k >/dev/null; sleep 0.6; $AB keyboard type "Scacchi" >/dev/null; sleep 0.8; $AB press Enter >/dev/null
for i in $(seq 1 20); do [ -n "$(js "document.querySelector('.chess-board') ? 'y' : ''")" ] && break; sleep 0.5; done
case "$(js "$TITLES")" in *SCACCHI*|*Scacchi*) ok "Scacchi opens from the command bar" ;; *) bad "windows: $(js "$TITLES")" ;; esac
[ "$(js "$STATUS")" = "White to move" ] && ok "status: White to move" || bad "status: $(js "$STATUS")"

# 1. e2-e4 against the computer (default: you play White, Journeyman).
mv e2 e4
if waitmoves 2; then ok "the computer answers e4: $(js "$MOVES")"; else bad "no reply: $(js "$MOVES")"; fi
shot 01-e4
# An illegal move is refused with a note.
mv d2 d5
case "$(js "(document.querySelector('.chess-note')||{}).textContent")" in *"cannot move there"*) ok "illegal d2-d5 refused: $(js "(document.querySelector('.chess-note')||{}).textContent")" ;; *) bad "no refusal note" ;; esac
[ "$(js "document.querySelectorAll('.chess-mv:not(.is-empty)').length")" = 2 ] && ok "illegal move not played" || bad "moves: $(js "$MOVES")"

# 2. Reload mid-game and continue (drag this time).
sleep 1.2
$AB reload >/dev/null; sleep 4
if waitmoves 2; then ok "after reload the game is back: $(js "$MOVES")"; else bad "after reload: $(js "$MOVES")"; fi
dragmv d2 d4
if waitmoves 4; then ok "drag d2-d4 and the computer answers: $(js "$MOVES")"; else bad "after drag: $(js "$MOVES")"; fi
shot 02-after-reload

# 3. Undo takes back the computer's reply too.
clickref 'button "Undo"'; sleep 0.5
[ "$(js "document.querySelectorAll('.chess-mv:not(.is-empty)').length")" = 2 ] && ok "Undo takes back two plies: $(js "$MOVES")" || bad "after undo: $(js "$MOVES")"
# Clicking an earlier move shows that position.
js "document.querySelector('.chess-mv').click()" >/dev/null; sleep 0.3
case "$(js "(document.querySelector('.chess-status')||{}).textContent")" in *"Reviewing move 1"*) ok "clicking move 1 reviews it" ;; *) bad "review: $(js "(document.querySelector('.chess-status')||{}).textContent")" ;; esac
$AB press End >/dev/null; sleep 0.3

# 4. Fool's mate in a friend game.
newgame 'A friend here'
mv f2 f3; mv e7 e5; mv g2 g4; mv d8 h4
[ "$(js "$MOVES")" = "f3 e5 g4 Qh4#" ] && ok "moves: f3 e5 g4 Qh4#" || bad "moves: $(js "$MOVES")"
[ "$(js "$STATUS")" = "Checkmate — Black wins" ] && ok "status: Checkmate — Black wins" || bad "status: $(js "$STATUS")"
shot 03-fools-mate

# 5. Castling king side.
newgame 'A friend here'
mv e2 e4; mv e7 e5; mv g1 f3; mv b8 c6; mv f1 c4; mv f8 c5; mv e1 g1
case "$(js "$MOVES")" in *"O-O"*) ok "castled: $(js "$MOVES")" ;; *) bad "castle: $(js "$MOVES")" ;; esac
shot 04-castled

# 6. Promotion, choosing a knight.
newgame 'A friend here'
mv h2 h4; mv g7 g5; mv h4 g5; mv a7 a6; mv g5 g6; mv a6 a5; mv g6 h7; mv a5 a4; mv h7 g8
sleep 0.3
[ -n "$(js "document.querySelector('.chess-promo') ? 'y' : ''")" ] && ok "the promotion chooser opens" || bad "no promotion chooser"
shot 05-promotion
clickref 'button "Knight"'; sleep 0.4
case "$(js "$MOVES")" in *"hxg8=N"*) ok "promoted: $(js "$MOVES")" ;; *) bad "promotion: $(js "$MOVES")" ;; esac

# 7. Export the game as PGN into /Documents, then open it from Cabinet.
clickref 'button "Export PGN"'; sleep 1
$AB press Enter >/dev/null; sleep 1.5
PGN=$(js "fetch('/api/fs/list?path=/Documents').then(r=>r.json()).then(d=>d.entries.filter(e=>e.name.startsWith('Demo vs')&&e.name.endsWith('.pgn')).map(e=>e.name).join(','))")
[ -n "$PGN" ] && ok "exported: /Documents/$PGN" || bad "no .pgn in /Documents"
js "fetch('/api/fs/read?path='+encodeURIComponent('/Documents/$PGN')).then(r=>r.text())" | head -c 400; echo
SEED=$(js "fetch('/api/fs/list?path=/Documents').then(r=>r.json()).then(d=>d.entries.some(e=>e.name==='Opera game (Morphy, 1858).pgn')?'y':'')")
[ -n "$SEED" ] && ok "the sample Opera game is in /Documents" || bad "no sample PGN"
clickref 'button "Cabinet"'; sleep 2
R=$(refof "$PGN")
[ -n "$R" ] || { clickref 'Documents'; sleep 1.5; R=$(refof "$PGN"); }
[ -n "$R" ] && $AB dblclick "@$R" >/dev/null || bad "no $PGN row in Cabinet"
sleep 2.5
case "$(js "$TITLES")" in *"$PGN"*) ok "Cabinet opens $PGN in Scacchi" ;; *) bad "windows: $(js "$TITLES")" ;; esac
case "$(js "$MOVES")" in *"hxg8=N"*) ok "the replay shows the moves" ;; *) bad "replay moves: $(js "$MOVES")" ;; esac
shot 06-opened-from-cabinet

# 8. Back to the current game in a fresh window; play Black against the computer; draw offer; resign; Games list.
js "import('/os/shell/store.js').then(m=>{for(const w of m.desk.get().wins)m.closeNow(w.id);return 'ok'})" >/dev/null; sleep 1
$AB press Control+k >/dev/null; sleep 0.6; $AB keyboard type "Scacchi" >/dev/null; sleep 0.8; $AB press Enter >/dev/null
for i in $(seq 1 20); do [ -n "$(js "document.querySelector('.chess-board') ? 'y' : ''")" ] && break; sleep 0.5; done
case "$(js "$MOVES")" in *"hxg8=N"*) ok "a new window resumes the current game" ;; *) bad "resume: $(js "$MOVES")" ;; esac
clickref 'button "New game"'; sleep 0.5; clickref 'radio "The computer"'; sleep 0.2; clickref 'radio "Black"'; sleep 0.2; clickref 'button "Start"'; sleep 0.5
if waitmoves 1; then ok "as Black, the computer opens: $(js "$MOVES")"; else bad "computer did not open: $(js "$MOVES")"; fi
[ "$(js "document.querySelectorAll('.chess-coord')[1].textContent")" = "1" ] && ok "the board is flipped for Black" || bad "not flipped"
shot 07-as-black
clickref 'button "Offer a draw"'; sleep 1.5
case "$(js "(document.querySelector('.chess-note')||{}).textContent")" in *"declines"*) ok "draw offer at the start is declined" ;; *) bad "draw: $(js "(document.querySelector('.chess-note')||{}).textContent")" ;; esac
clickref 'button "Resign"'; sleep 0.6; clickref 'button "Resign"' ; sleep 0.2
R=$($AB snapshot -i 2>/dev/null | grep 'button "Resign"' | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2); [ -n "$R" ] && $AB click "@$R" >/dev/null 2>&1; sleep 0.8
[ "$(js "$STATUS")" = "Black resigned — White wins" ] && ok "status: Black resigned — White wins" || bad "status after resign: $(js "$STATUS")"
clickref 'button "Games"'; sleep 1
GL=$(js "[...document.querySelectorAll('.chess-game-sub')].map(e=>e.textContent).join(' | ')")
case "$GL" in *"resigned"*"checkmate"*|*"checkmate"*"resigned"*) ok "Games lists finished games: $GL" ;; *) bad "games list: $GL" ;; esac
shot 08-games
$AB press Escape >/dev/null; sleep 0.4

# 9. A puzzle: Philidor's smothered mate.
clickref 'button "Puzzles"'; sleep 0.8; clickref 'smothered'; sleep 0.8
mv d5 g8; sleep 1.2
mv h6 f7; sleep 0.6
case "$(js "$STATUS")" in *"Solved"*|*"Checkmate"*) ok "puzzle solved: $(js "$MOVES") / $(js "$STATUS")" ;; *) bad "puzzle: $(js "$MOVES") / $(js "$STATUS")" ;; esac
shot 09-puzzle

# 10. Both themes.
js "import('/os/sdk.js').then(()=>fetch('/api/settings',{method:'PATCH',headers:{'Content-Type':'application/json','X-Requested-With':'studiolo'},body:JSON.stringify({theme:'lamplight'})})).then(r=>r.status)" >/dev/null; sleep 1.5
shot 07-lamplight
js "fetch('/api/settings',{method:'PATCH',headers:{'Content-Type':'application/json','X-Requested-With':'studiolo'},body:JSON.stringify({theme:'day'})}).then(r=>r.status)" >/dev/null; sleep 1

ERR=$($AB errors 2>&1)
[ -z "$ERR" ] && ok "no page errors" || bad "page errors: $ERR"
$AB close >/dev/null 2>&1
[ $fail = 0 ] && echo "ALL OK" || echo "SOME CHECKS FAILED"
exit $fail
