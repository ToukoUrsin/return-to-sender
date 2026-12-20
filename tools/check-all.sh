#!/bin/sh
# Every node check, one line each; exit 1 if any fails. Usage: sh tools/check-all.sh [--write] [bot-duels]
# This is what "checks pass" means for a pull request (the forge runs no CI here).
# --write (#64): also writes CHECKS.md, this summary and every check's whole output, with the
# code's fingerprint; docs-check then holds README.md and SUBMISSION.md to its numbers.
cd "$(dirname "$0")/.." || exit 1
write=0
[ "$1" = "--write" ] && { write=1; shift; }
sum=$(mktemp) full=$(mktemp)
say() { echo "$1"; echo "$1" >> "$sum"; }
keep() { [ $write -eq 1 ] && printf '## %s\n\n```text\n%s\n```\n\n' "$1" "$2" >> "$full"; return 0; }
ok=0
for f in src/*.js; do node --check "$f" || { say "FAIL node --check $f"; ok=1; }; done
say "node --check src/*.js: done"
for c in static-check orbit-check intro-check camera-check levels-check run-check trick-check crew-check music-check motion-check aim-check drag-check perf-check ring-check film-check ui-check; do
  out=$(node tools/$c.mjs 2>&1); rc=$?
  say "$c: $(echo "$out" | tail -1) (exit $rc)"
  keep "$c" "$out"
  [ $rc -ne 0 ] && { echo "$out" | grep FAIL; echo "$out" | grep FAIL >> "$sum"; ok=1; }
done
out=$(node tools/bot-check.mjs "${1:-2}" 2>&1); rc=$?
lines=$(echo "$out" | grep "idle *:\|overall" | sed 's/, aim max.*//')
say "$lines"
say "bot-check: $(echo "$out" | tail -1) (exit $rc)"
keep "bot-check" "$out"
[ $rc -ne 0 ] && { echo "$out" | grep FAIL; echo "$out" | grep FAIL >> "$sum"; ok=1; }
if [ $write -eq 1 ]; then
  say "docs-check: not run (it reads the CHECKS.md being written)"
else
  out=$(node tools/docs-check.mjs 2>&1); rc=$?
  say "docs-check: $(echo "$out" | tail -1) (exit $rc)"
  [ $rc -ne 0 ] && { echo "$out" | grep FAIL; ok=1; }
fi
if [ $ok -eq 0 ]; then say "all checks passed"; else say "FAIL: some checks failed"; fi
if [ $write -eq 1 ]; then
  {
    echo "# Checks"
    echo
    echo "The output of \`sh tools/check-all.sh --write\` (written by it: don't edit). Every number in"
    echo "README.md and SUBMISSION.md is in here (tools/docs-check.mjs holds them to it)."
    echo
    echo "code: $(node tools/docs-check.mjs --print)"
    echo
    echo "## Summary"
    echo
    echo '```text'
    cat "$sum"
    echo '```'
    echo
    cat "$full"
  } > CHECKS.md
  echo "wrote CHECKS.md"
fi
rm -f "$sum" "$full"
exit $ok
