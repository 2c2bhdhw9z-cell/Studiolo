source "$(dirname "$0")/env.sh"
start_server
H='{"X-Requested-With":"studiolo","Content-Type":"application/json"}'
api() { $1 eval "fetch('$3',{method:'$2',headers:$H${4:+,body:JSON.stringify($4)}}).then(async r=>r.status+' '+(await r.text()).slice(0,160))"; }
lastmid() { $1 eval "[...document.querySelectorAll('.salon-msg')].pop()?.dataset.mid" | tr -d '"'; }
signin "$A" demo demo
api "$A" PATCH /api/settings "{theme:'day'}"
open_salon "$A"
echo "== B signs in"
signin "$B" ana ana-password-42
open_salon "$B"
$B click "[data-room^=r_]"; sleep 1
$B eval "document.querySelector('.salon-head-name')?.textContent"
echo "== A: draft kept per room"
$A click "[data-room^=r_]"; sleep 1.2
$A click ".salon-composer textarea" >/dev/null; $A keyboard type "draft text not sent" >/dev/null
$A click "[data-room=general]" >/dev/null; sleep 1.2
$A eval "'general composer=[' + document.querySelector('.salon-composer textarea').value + ']'"
$A click "[data-room^=r_]" >/dev/null; sleep 1.2
$A eval "'workshop composer=[' + document.querySelector('.salon-composer textarea').value + ']'"
$A screenshot $SHOTS/t20-a-day-draft.png >/dev/null
echo "== A deletes own last message"
M=$($A eval "[...document.querySelectorAll('.salon-msg.is-mine')].pop()?.dataset.mid" | tr -d '"'); echo "mid=$M"
$A hover "[data-mid=\"$M\"]" >/dev/null; $A click "[data-mid=\"$M\"] [aria-label=Delete]" >/dev/null; sleep 0.6
R=$(ref "$A" 'dialog' ); $A snapshot -i | grep -E 'button "(Delete|Cancel)"' | head -3
$A click ".st-dialog-layer .st-btn--danger"; sleep 1
$A eval "'gone on A: ' + !document.querySelector('[data-mid=\"$M\"]')"
$B eval "'gone on B: ' + !document.querySelector('[data-mid=\"$M\"]')"
$A eval "'composer kept: [' + document.querySelector('.salon-composer textarea').value + ']'"
echo "== A: notification opens the message"
R=$(ref "$A" 'button "Notifications'); $A click @$R >/dev/null; sleep 0.8
$A snapshot -i | grep -i -E "mentioned" | head -3
R=$(ref "$A" 'mentioned you'); $A click @$R >/dev/null; sleep 1.5
$A eval "'highlight: ' + (document.querySelector('.salon-msg.is-highlight')?.textContent||'none').slice(0,80)"
$A screenshot $SHOTS/t21-a-notification-open.png >/dev/null
echo "== A: search and jump"
$A click ".salon-side-search input" >/dev/null; $A keyboard type "History line 7" >/dev/null; sleep 1
$A eval "document.querySelectorAll('.salon-hit').length + ' hits'"
$A screenshot $SHOTS/t22-a-search.png >/dev/null
$A click ".salon-hit" >/dev/null; sleep 2
$A eval "'highlight: ' + (document.querySelector('.salon-msg.is-highlight')?.textContent||'none').slice(0,60)"
$A screenshot $SHOTS/t23-a-search-jump.png >/dev/null
echo "== Members panel"
$A click "[data-room=general]" >/dev/null; sleep 1.2
R=$(ref "$A" 'button "Members'); $A click @$R >/dev/null; sleep 0.6
$A screenshot $SHOTS/t24-a-members-day.png >/dev/null
echo "== errors"; echo A:; $A errors; echo B:; $B errors
api "$A" PATCH /api/settings "{theme:'auto'}"
$A close >/dev/null; $B close >/dev/null; kill $PID; date -u
