# Source me: starts the server on 18111 and defines helpers.
cd /projects/sandbox/wt/os-frontend-6
export HOME=/projects/sandbox/.home
export DATA=/projects/sandbox/ops/data-os-frontend-6
SHOTS=/projects/sandbox/ops/shots/os-frontend-6
mkdir -p $SHOTS
start_server() {
  DATA_DIR=$DATA PORT=18111 node server/index.js > /projects/sandbox/ops/os-frontend-6.log 2>&1 &
  PID=$!
  for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://127.0.0.1:18111/api/health && break; sleep 0.3; done
}
A="agent-browser --session os-frontend-6"
B="agent-browser --session os-frontend-6-b"
C="agent-browser --session os-frontend-6-c"
signin() { # $1=ab-cmd-var-name  $2=user $3=pass
  local X="$1"
  $X set viewport 1440 900 >/dev/null
  $X open http://127.0.0.1:18111/ >/dev/null
  $X fill "input[name=username]" "$2" >/dev/null; $X fill "input[name=password]" "$3" >/dev/null; $X click "button[type=submit]" >/dev/null
  sleep 1.5
}
ref() { # $1=ab cmd, $2=grep pattern -> first ref
  $1 snapshot -i | grep -E "$2" | head -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2
}
open_salon() {
  local R=$(ref "$1" 'button.*"Salon')
  [ -z "$R" ] && R=$(ref "$1" '[Ss]alon')
  $1 click @$R >/dev/null
  sleep 2
}
open_salon() {
  for i in 1 2 3 4; do
    local R=$(ref "$1" 'button "Salon')
    $1 click @$R >/dev/null
    sleep 1.5
    $1 snapshot -i | grep -q 'Salon, 1 open' && break
  done
  sleep 1
}
