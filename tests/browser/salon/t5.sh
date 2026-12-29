source "$(dirname "$0")/env.sh"
start_server
H='{"X-Requested-With":"studiolo","Content-Type":"application/json"}'
signin "$A" demo demo
open_salon "$A"
signin "$B" ana ana-password-42
open_salon "$B"
echo "== A in DM with Ana: Shift+Enter, code, Seen"
$A click "[data-salon-room^=d_]" >/dev/null; sleep 1.2
$A eval "document.querySelector('.salon-head-name').textContent"
$A click ".salon-composer textarea" >/dev/null
$A keyboard type "First line with \`code\`" >/dev/null; $A press Shift+Enter >/dev/null; $A keyboard type "second _line_ ~~old~~" >/dev/null
$A eval "JSON.stringify(document.querySelector('.salon-composer textarea').value)"
$A press Enter >/dev/null; sleep 0.8
$B click "[data-salon-room^=d_]" >/dev/null; sleep 1.5
$A eval "document.querySelector('.salon-seen')?.textContent || 'no seen'"
$A eval "document.querySelector('.salon-msg:last-of-type .salon-text, .salon-text:last-child') && [...document.querySelectorAll('.salon-text')].pop().innerHTML.slice(0,200)"
$A screenshot $SHOTS/t50-a-dm-seen.png >/dev/null
echo "== Escape cancels an edit and keeps the message"
$A click ".salon-composer textarea" >/dev/null; $A press ArrowUp >/dev/null; sleep 0.3; $A keyboard type "XYZ" >/dev/null; $A press Escape >/dev/null; sleep 0.3
$A eval "'editing open: ' + !!document.querySelector('.salon-edit') + ', text: ' + [...document.querySelectorAll('.salon-text')].pop().textContent.slice(0,40) + ', focus: ' + document.activeElement.className"
echo "== topic, rename, leave in Workshop"
$A click "[data-salon-room^=r_]" >/dev/null; sleep 1.2
R=$(ref "$A" 'button "Room"'); $A click @$R >/dev/null; sleep 0.4
R=$(ref "$A" 'Change topic'); $A click @$R >/dev/null; sleep 0.5
$A press Control+a >/dev/null; $A keyboard type "Chisels, glue and oak" >/dev/null; $A press Enter >/dev/null; sleep 1
$B click "[data-salon-room^=r_]" >/dev/null; sleep 1
$B eval "'B sees topic: ' + document.querySelector('.salon-head-topic').textContent"
R=$(ref "$A" 'button "Room"'); $A click @$R >/dev/null; sleep 0.4
R=$(ref "$A" 'Rename room'); $A click @$R >/dev/null; sleep 0.5
$A press Control+a >/dev/null; $A keyboard type "Bottega" >/dev/null; $A press Enter >/dev/null; sleep 1.2
$B eval "'B sees name: ' + document.querySelector('.salon-head-name').textContent + ' / title ' + document.querySelector('.salon-room.is-active .salon-room-name').textContent"
$B screenshot $SHOTS/t51-b-renamed.png >/dev/null
R=$(ref "$B" 'button "Room"'); $B click @$R >/dev/null; sleep 0.4
R=$(ref "$B" 'Leave room'); $B click @$R >/dev/null; sleep 0.5
$B click ".st-dialog-layer .st-btn--primary, .st-dialog-layer .st-btn--danger" >/dev/null; sleep 1.5
$B eval "'B now in: ' + document.querySelector('.salon-head-name')?.textContent + ' rooms: ' + [...document.querySelectorAll('[data-salon-room]')].map(b=>b.dataset.salonRoom.slice(0,2)).join(',')"
$A eval "'A members: ' + document.querySelector('.salon-head-actions')?.textContent"
echo "== errors"; echo A:; $A errors; echo B:; $B errors
$A close >/dev/null; $B close >/dev/null; kill $PID; date -u
