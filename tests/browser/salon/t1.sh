source "$(dirname "$0")/env.sh"
rm -rf $DATA; start_server
H='{"X-Requested-With":"studiolo","Content-Type":"application/json"}'
api() { # $1 ab, $2 method, $3 url, $4 json body
  $1 eval "fetch('$3',{method:'$2',headers:$H${4:+,body:JSON.stringify($4)}}).then(async r=>r.status+' '+(await r.text()).slice(0,160))"
}
lastmid() { $1 eval "[...document.querySelectorAll('.salon-msg')].pop()?.dataset.mid" | tr -d '"'; }
echo "== A demo: General and Bianca's DM"
signin "$A" demo demo
open_salon "$A"
$A screenshot $SHOTS/t01-a-general.png >/dev/null
$A click "[data-salon-room^=d_]" >/dev/null 2>&1 || $A click "button.salon-room:nth-of-type(2)"; sleep 1.2
$A screenshot $SHOTS/t02-a-bianca-dm.png >/dev/null
echo "== B: register ana"
$B set viewport 1440 900 >/dev/null; $B open http://127.0.0.1:18111/ >/dev/null; sleep 1
api "$B" POST /api/auth/register "{username:'ana',password:'ana-password-42',displayName:'Ana Ferrara'}"
$B open http://127.0.0.1:18111/ >/dev/null; sleep 2
open_salon "$B"
echo "== A: New room Workshop"
$A click "[data-action=new-room]" >/dev/null; sleep 0.6
$A keyboard type "Workshop" >/dev/null; $A press Tab >/dev/null; $A keyboard type "Chisels and glue" >/dev/null
$A screenshot $SHOTS/t03-a-newroom.png >/dev/null
$A press Enter >/dev/null; sleep 1.5
$A screenshot $SHOTS/t04-a-workshop.png >/dev/null
echo "== B: Browse rooms, join Workshop"
$B click "[data-action=browse]" >/dev/null; sleep 1
$B screenshot $SHOTS/t05-b-browse.png >/dev/null
R=$(ref "$B" 'button "Join"'); $B click @$R >/dev/null; sleep 1.5
echo "== A types, B sees typing"
$A click ".salon-composer textarea" >/dev/null
$A keyboard type "Hello Ana, this is **our** workshop. See https://example.com/tools" >/dev/null; sleep 0.8
$B screenshot $SHOTS/t06-b-typing.png >/dev/null
$B eval "document.querySelector('.salon-typing').textContent"
$A press Enter >/dev/null; sleep 1
$B eval "[...document.querySelectorAll('.salon-text')].pop().textContent"
echo "== B replies with a mention"
M=$(lastmid "$B"); echo "mid=$M"
$B hover "[data-mid=\"$M\"]" >/dev/null; $B click "[data-mid=\"$M\"] [aria-label=Reply]" >/dev/null; sleep 0.4
$B keyboard type "Thanks @de" >/dev/null; sleep 0.5
$B screenshot $SHOTS/t07-b-mention-picker.png >/dev/null
$B press Enter >/dev/null; $B keyboard type "glad to be here, *really*" >/dev/null
$A eval "document.querySelector('.salon-typing').textContent"
$B press Enter >/dev/null; sleep 1.2
$A screenshot $SHOTS/t08-a-reply-mention.png >/dev/null
$A eval "[...document.querySelectorAll('.salon-msg')].pop().className"
api "$A" GET /api/notifications
echo "== A reacts to B's message"
M=$(lastmid "$A"); $A hover "[data-mid=\"$M\"]" >/dev/null; $A click "[data-mid=\"$M\"] [aria-label=\"React with 👍\"]" >/dev/null; sleep 1
$B eval "document.querySelector('[data-mid=\"$M\"] .salon-react')?.getAttribute('aria-label')"
echo "== A edits with Up arrow"
$A click ".salon-composer textarea" >/dev/null; $A press ArrowUp >/dev/null; sleep 0.4
$A press End >/dev/null; $A keyboard type " (and glue)" >/dev/null; $A press Enter >/dev/null; sleep 1
$B screenshot $SHOTS/t09-b-react-edit.png >/dev/null
$B eval "[...document.querySelectorAll('.salon-edited')].length"
echo "== A sends then deletes"
$A click ".salon-composer textarea" >/dev/null; $A keyboard type "oops, wrong room" >/dev/null; $A press Enter >/dev/null; sleep 1
M=$(lastmid "$A"); $A hover "[data-mid=\"$M\"]" >/dev/null; $A click "[data-mid=\"$M\"] [aria-label=Delete]" >/dev/null; sleep 0.6
$A screenshot $SHOTS/t10-a-delete-confirm.png >/dev/null
$A click ".st-dialog-layer .st-btn--danger" >/dev/null; sleep 1
$B eval "'deleted message still on B: ' + !!document.querySelector('[data-mid=\"$M\"]')"
echo "== B opens a DM with demo"
$B click "[data-action=new-dm]" >/dev/null; sleep 0.8
$B keyboard type "demo" >/dev/null; $B press Enter >/dev/null; sleep 1.2
$B click ".salon-composer textarea" >/dev/null; $B keyboard type "Ciao Demo, a private word" >/dev/null; sleep 0.5; $B press Enter >/dev/null; sleep 1
$A screenshot $SHOTS/t11-a-dm-unread.png >/dev/null
$A eval "[...document.querySelectorAll('.salon-room')].map(b=>b.textContent.replace(/\s+/g,' ')).join(' | ')"
echo "== history: B posts 90 messages in Workshop"
$B click "[data-salon-room]:not([data-salon-room^=d_]):not([data-salon-room=general])" >/dev/null 2>&1; sleep 1
WID=$($B eval "location.href && document.querySelector('.salon-room.is-active')?.dataset.salonRoom" | tr -d '"'); echo "workshop=$WID"
$B eval "(async()=>{for(let i=1;i<=90;i++){await fetch('/api/chat/rooms/$WID/messages',{method:'POST',headers:$H,body:JSON.stringify({text:'History line '+i})})}return 'ok'})()"
sleep 1
$A click "[data-salon-room=\"$WID\"]" >/dev/null; sleep 1.5
$A eval "document.querySelectorAll('.salon-msg').length"
$A scroll up 4000 --selector .salon-list >/dev/null 2>&1 || $A eval "document.querySelector('.salon-list').scrollTop=0"
sleep 1.5
$A eval "document.querySelectorAll('.salon-msg').length + ' msgs, top=' + Math.round(document.querySelector('.salon-list').scrollTop)"
$B eval "(async()=>{for(let i=1;i<=3;i++){await fetch('/api/chat/rooms/$WID/messages',{method:'POST',headers:$H,body:JSON.stringify({text:'Live line '+i})})}return 'ok'})()"
sleep 1.2
$A eval "'top=' + Math.round(document.querySelector('.salon-list').scrollTop) + ' jump=' + (document.querySelector('.salon-jump')?.textContent||'none')"
$A screenshot $SHOTS/t12-a-history-jump.png >/dev/null
$A click ".salon-jump" >/dev/null; sleep 0.6
$A eval "'atBottom=' + (()=>{const l=document.querySelector('.salon-list');return l.scrollHeight-l.scrollTop-l.clientHeight<48})()"
echo "== reload A"
$A open http://127.0.0.1:18111/ >/dev/null; sleep 3
$A screenshot $SHOTS/t13-a-reload.png >/dev/null
$A eval "document.querySelector('.salon-head-name')?.textContent + ' / ' + document.querySelectorAll('.salon-msg').length"
echo "== C: third account cannot read the DM"
DMID=$($B eval "document.querySelector('[data-salon-room^=d_]')?.dataset.salonRoom" | tr -d '"'); echo "dm=$DMID"
$C set viewport 1440 900 >/dev/null; $C open http://127.0.0.1:18111/ >/dev/null; sleep 1
api "$C" POST /api/auth/register "{username:'vito',password:'vito-password-42',displayName:'Vito Bianchi'}"
api "$C" GET "/api/chat/rooms/$DMID/messages"
api "$C" GET "/api/chat/search?q=private"
echo "== errors"; echo "A:"; $A errors; echo "B:"; $B errors; echo "C:"; $C errors
$A close >/dev/null; $B close >/dev/null; $C close >/dev/null; kill $PID; date -u
