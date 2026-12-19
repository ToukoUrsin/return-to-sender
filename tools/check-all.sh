#!/bin/sh
# Every node check, one line each; exit 1 if any fails. Usage: sh tools/check-all.sh [bot-duels]
# This is what "checks pass" means for a pull request (the forge runs no CI here).
cd "$(dirname "$0")/.." || exit 1
ok=0
for f in src/*.js; do node --check "$f" || { echo "FAIL node --check $f"; ok=1; }; done
echo "node --check src/*.js: done"
for c in static-check orbit-check intro-check camera-check levels-check run-check trick-check crew-check music-check motion-check aim-check drag-check perf-check ring-check film-check ui-check; do
  out=$(node tools/$c.mjs 2>&1); rc=$?
  echo "$c: $(echo "$out" | tail -1) (exit $rc)"
  [ $rc -ne 0 ] && { echo "$out" | grep FAIL; ok=1; }
done
out=$(node tools/bot-check.mjs "${1:-2}" 2>&1); rc=$?
echo "$out" | grep "idle *:\|overall" | sed 's/, aim max.*//'
echo "bot-check: $(echo "$out" | tail -1) (exit $rc)"
[ $rc -ne 0 ] && { echo "$out" | grep FAIL; ok=1; }
exit $ok
