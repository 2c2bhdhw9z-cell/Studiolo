source "$(dirname "$0")/env.sh"
start_server
H='{"X-Requested-With":"studiolo","Content-Type":"application/json"}'
signin "$A" demo demo
open_salon "$A"
signin "$B" ana ana-password-42
$A click "[data-salon-room=general]" >/dev/null; sleep 1
echo "== shrink the window by dragging its corner"
read X Y < <($A eval "(()=>{const w=document.querySelector('.salon').closest('[class*=window]');const r=w.getBoundingClientRect();return Math.round(r.right-2)+' '+Math.round(r.bottom-2)})()" | tr -d '"')
echo "corner $X $Y"
$A mouse move $X $Y >/dev/null; $A mouse down >/dev/null; $A mouse move $((X-200)) $((Y-60)) >/dev/null; $A mouse move $((X-420)) $((Y-120)) >/dev/null; $A mouse up >/dev/null; sleep 0.5
R=$(ref "$A" 'button "Members'); $A click @$R >/dev/null; sleep 0.6
$A eval "(()=>{const w=document.querySelector('.salon').getBoundingClientRect().width, s=document.querySelector('.salon-side').getBoundingClientRect().width, m=document.querySelector('.salon-members'); return 'salon '+Math.round(w)+' side '+Math.round(s)+' members '+(m?getComputedStyle(m).position:'none')})()"
$A screenshot $SHOTS/t61-a-narrow-window.png >/dev/null
R=$(ref "$A" 'button "Members'); $A click @$R >/dev/null; sleep 0.3
echo "== server restart: A catches up"
$A click ".salon-composer textarea" >/dev/null; $A keyboard type "typed before the restart" >/dev/null
kill $PID; sleep 1.5
start_server
$B eval "fetch('/api/chat/rooms/general/messages',{method:'POST',headers:$H,body:JSON.stringify({text:'Posted right after the restart'})}).then(r=>r.status)"
sleep 4
$A eval "'last: ' + [...document.querySelectorAll('.salon-text')].pop().textContent + ' | composer: ' + document.querySelector('.salon-composer textarea').value + ' | focus: ' + document.activeElement.className"
$A screenshot $SHOTS/t62-a-after-restart.png >/dev/null
echo "errors A:"; $A errors; echo "errors B:"; $B errors
$A close >/dev/null; $B close >/dev/null; kill $PID; date -u
