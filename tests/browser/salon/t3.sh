source "$(dirname "$0")/env.sh"
start_server
H='{"X-Requested-With":"studiolo","Content-Type":"application/json"}'
api() { $1 eval "fetch('$3',{method:'$2',headers:$H${4:+,body:JSON.stringify($4)}}).then(async r=>r.status+' '+(await r.text()).slice(0,160))"; }
signin "$A" demo demo
api "$A" PATCH /api/settings "{theme:'day'}"
open_salon "$A"
echo "== search and jump to an older hit in another room"
$A click "[data-room=general]" >/dev/null; sleep 1
$A click ".salon-side-search input" >/dev/null; $A keyboard type "History line 12" >/dev/null; sleep 1
$A eval "[...document.querySelectorAll('.salon-hit')].map(h=>h.textContent).slice(0,3).join(' | ')"
$A click ".salon-hit:last-child" >/dev/null; sleep 1.2
$A eval "'highlight: ' + (document.querySelector('.salon-msg.is-highlight')?.textContent||'none').slice(0,60)"
$A screenshot $SHOTS/t30-a-search-jump-day.png >/dev/null
echo "== members panel (day)"
$A click ".salon-side-search button" >/dev/null 2>&1; sleep 0.3
$A eval "document.querySelectorAll('[data-room]').length + ' rooms listed'"
$A click "[data-room=general]" >/dev/null; sleep 1.2
R=$(ref "$A" 'button "Members'); $A click @$R >/dev/null; sleep 0.6
$A screenshot $SHOTS/t31-a-members-day.png >/dev/null
echo "== notification with Salon closed"
B2="agent-browser --session os-frontend-6-b"
signin "$B" ana ana-password-42
$B eval "(async()=>{const r=await fetch('/api/chat/rooms/general/messages',{method:'POST',headers:$H,body:JSON.stringify({text:'@demo could you look at the **General** notes?'})});return r.status})()"
R=$(ref "$A" 'button "Close"'); $A snapshot -i | grep -E 'button "Close"' | head -3
$A eval "document.querySelectorAll('.salon').length + ' salon open'"
$A click ".st-window:has(.salon) [aria-label=Close], [data-app=salon] [aria-label=Close]" >/dev/null 2>&1; sleep 0.8
$A eval "document.querySelectorAll('.salon').length + ' salon open after close'"
R=$(ref "$A" 'button "Notifications'); $A click @$R >/dev/null; sleep 0.8
R=$(ref "$A" 'mentioned you in #General'); echo "notif ref $R"; $A click @$R >/dev/null; sleep 2.5
$A eval "'highlight: ' + (document.querySelector('.salon-msg.is-highlight')?.textContent||'none').slice(0,70)"
$A screenshot $SHOTS/t32-a-notif-closed.png >/dev/null
echo "== errors"; echo A:; $A errors; echo B:; $B errors
api "$A" PATCH /api/settings "{theme:'auto'}"
$A close >/dev/null; $B close >/dev/null; kill $PID; date -u
