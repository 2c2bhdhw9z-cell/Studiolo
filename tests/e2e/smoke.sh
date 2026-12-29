#!/usr/bin/env bash
# Smoke test: tests/e2e/smoke.sh <port>
# Assumes a Studiolo server is already running on 127.0.0.1:<port> with the demo account (demo / demo).
# Signs in as demo, opens every app listed by /api/apps through the App Cabinet (shelf button),
# saves a screenshot of each into tests/artifacts/, and exits non-zero if `agent-browser errors`
# reports anything, an app window shows its error panel, or an app does not open.
# Needs agent-browser on PATH and a writable HOME (in the team sandbox: export HOME=/projects/sandbox/.home).
set -u
# agent-browser needs a writable HOME; in the team sandbox HOME is read-only.
[ -w "${HOME:-/nonexistent}" ] || { [ -d /projects/sandbox/.home ] && export HOME=/projects/sandbox/.home; }
PORT="${1:?usage: tests/e2e/smoke.sh <port>}"
BASE="http://127.0.0.1:$PORT"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/tests/artifacts"
mkdir -p "$OUT"
AB="agent-browser --session smoke-$PORT"
fail=0
say() { printf '%s\n' "$*"; }
bad() { say "FAIL: $*"; fail=1; }
refof() { $AB snapshot -i 2>/dev/null | grep -m1 -- "$1" | grep -o 'ref=e[0-9]*' | cut -d= -f2; }

apps=$(curl -sf "$BASE/api/apps" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{for(const a of JSON.parse(s).apps)console.log(a.id+"\t"+a.name)})') || { say "FAIL: $BASE/api/apps did not answer"; exit 2; }
[ -n "$apps" ] || { say "FAIL: /api/apps lists no apps"; exit 2; }

$AB set viewport 1440 900 >/dev/null 2>&1
$AB open "$BASE/" >/dev/null || { say "FAIL: cannot open $BASE/"; exit 2; }
$AB set viewport 1440 900 >/dev/null
sleep 1
$AB fill "input[name=username]" demo >/dev/null && $AB fill "input[name=password]" demo >/dev/null && $AB click "button[type=submit]" >/dev/null || bad "sign-in form not found"
for i in $(seq 1 30); do [ -n "$(refof 'button "App Cabinet')" ] && break; sleep 1; done
[ -n "$(refof 'button "App Cabinet')" ] || { bad "desktop did not appear after sign-in"; $AB screenshot "$OUT/smoke-signin.png" >/dev/null; $AB close >/dev/null 2>&1; exit 1; }
sleep 3
$AB screenshot "$OUT/smoke-desktop.png" >/dev/null

while IFS=$'\t' read -r id name; do
  [ -z "$id" ] && continue
  # close every open window first
  for i in $(seq 1 10); do r=$(refof 'button "Close"'); [ -z "$r" ] && break; $AB click "@$r" >/dev/null; sleep 0.3; done
  r=$(refof 'button "App Cabinet'); [ -n "$r" ] && $AB click "@$r" >/dev/null; sleep 1
  # Narrow the cabinet to this app so its tile is on screen however many apps there are.
  $AB keyboard type "$name" >/dev/null 2>&1; sleep 0.5
  # App Cabinet tiles are named "<name> <subtitle>"; the shelf button is just "<name>".
  t=$($AB snapshot -i 2>/dev/null | grep -E "button \"$name [^\"]*\"" | tail -1 | grep -o 'ref=e[0-9]*' | cut -d= -f2)
  if [ -z "$t" ]; then bad "$id: no tile named \"$name\" in the App Cabinet"; $AB press Escape >/dev/null; continue; fi
  $AB click "@$t" >/dev/null
  sleep 3
  $AB screenshot "$OUT/smoke-$id.png" >/dev/null
  state=$($AB eval "(()=>{const w=[...document.querySelectorAll('.st-window')].filter(x=>!x.classList.contains('is-hidden'));const err=w.some(x=>x.querySelector('.st-app-error'));return w.length+' '+(err?'error':'ok')})()" | tr -d '"')
  case "$state" in
    0\ *) bad "$id: no window opened" ;;
    *error) bad "$id: the window shows an error panel" ;;
    *) say "ok: $id ($name) opened, screenshot tests/artifacts/smoke-$id.png" ;;
  esac
done <<< "$apps"

errs=$($AB errors 2>&1 | grep -v -E '^\s*$|No (page )?errors' )
if [ -n "$errs" ]; then bad "page errors reported by agent-browser:"; say "$errs"; fi
$AB close >/dev/null 2>&1
[ $fail = 0 ] && say "SMOKE PASS" || say "SMOKE FAIL"
exit $fail
