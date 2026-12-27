#!/bin/sh
# Runs every test, side by side, with the JavaScript engine built into macOS.
cd "$(dirname "$0")/.." || exit 1
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc

# Everything the page loads has to be in the offline copy, and has to exist.
offline() {
  [ -f index.html ] && [ -f sw.js ] || { echo "FAIL the page is missing"; return 1; }
  for f in $(grep -ohE '(src|href)"?[:=] ?"[^"]+"' index.html manifest.json | sed -E 's/.*"(.*)"/\1/' | sort -u); do
    grep -q "'$f'" sw.js || { echo "FAIL $f is missing from sw.js"; return 1; }
  done
  for f in $(grep -oE "'[a-z0-9/_-]+\.(html|css|js|json|png)'" sw.js | tr -d "'"); do
    [ -f "$f" ] || { echo "FAIL sw.js lists $f, which does not exist"; return 1; }
  done
  echo "offline: every file is listed"
}

pids=""
run() { "$@" & pids="$pids $!"; }
run offline
run "$JSC" js/engine.js js/personal.js js/party.js tests/rules.js
run "$JSC" js/engine.js tests/random.js
for d in 1 3; do run "$JSC" js/engine.js js/deals.js tests/hints.js -- $d; done
for p in 0 1 2 3; do run "$JSC" js/engine.js js/deals.js tools/solve.js tests/deals.js -- $p 4; done

status=0
for p in $pids; do wait "$p" || status=1; done
[ $status = 0 ] && echo "ALL PASSED" || echo "SOMETHING FAILED"
exit $status
