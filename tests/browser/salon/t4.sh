source "$(dirname "$0")/env.sh"
start_server
H='{"X-Requested-With":"studiolo","Content-Type":"application/json"}'
api() { $1 eval "fetch('$3',{method:'$2',headers:$H${4:+,body:JSON.stringify($4)}}).then(async r=>r.status+' '+(await r.text()).slice(0,${5:-160}))"; }
unread() { $1 eval "fetch('/api/chat/rooms',{headers:$H}).then(r=>r.json()).then(j=>j.rooms.map(r=>r.name+':'+r.unread).join(', '))"; }
signin "$A" demo demo
open_salon "$A"
$A click "[data-salon-room^=r_]" >/dev/null; sleep 1
signin "$B" ana ana-password-42
$B eval "(async()=>{for(let i=1;i<=30;i++){await fetch('/api/chat/rooms/general/messages',{method:'POST',headers:$H,body:JSON.stringify({text:'General news item '+i+(i===12?' for @demo':'')})})}return 'ok'})()"
sleep 1
echo "before open:"; unread "$A"
$A click "[data-salon-room=general]" >/dev/null; sleep 2
echo "after open (New line in view):"; unread "$A"
$A eval "'newline visible: ' + (()=>{const l=document.querySelector('.salon-list'),n=document.querySelector('.salon-newline');if(!n)return 'no line';const a=n.getBoundingClientRect(),b=l.getBoundingClientRect();return a.top>=b.top&&a.bottom<=b.bottom})()"
$A screenshot $SHOTS/t40-a-newline.png >/dev/null
$A click ".salon-jump" >/dev/null; sleep 1.2
echo "after Jump to latest:"; unread "$A"
echo "== same notification twice"
R=$(ref "$A" 'button "Notifications'); $A click @$R >/dev/null; sleep 0.8
R=$(ref "$A" 'mentioned you in #General Ana Ferrara|mentioned you in #General General news'); [ -z "$R" ] && R=$(ref "$A" 'mentioned you in #General'); $A click @$R >/dev/null; sleep 1.2
$A eval "'1st: ' + (document.querySelector('.salon-msg.is-highlight')?.textContent||'none').slice(0,50)"
$A eval "document.querySelector('.salon-list').scrollTop = 1e6"; sleep 4.5
R=$(ref "$A" 'button "Notifications'); $A click @$R >/dev/null; sleep 0.8
R=$(ref "$A" 'mentioned you in #General Ana Ferrara|mentioned you in #General General news'); [ -z "$R" ] && R=$(ref "$A" 'mentioned you in #General'); $A click @$R >/dev/null; sleep 1.2
$A eval "'2nd: ' + (document.querySelector('.salon-msg.is-highlight')?.textContent||'none').slice(0,50)"
$A screenshot $SHOTS/t41-a-notif-again.png >/dev/null
echo "== errors"; echo A:; $A errors; echo B:; $B errors
$A close >/dev/null; $B close >/dev/null; kill $PID; date -u
