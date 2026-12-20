#!/bin/sh
# Every node check, one line each; exit 1 if any fails. Usage: sh tools/check-all.sh [--write] [bot-duels]
# This is what "checks pass" means for a pull request (the forge runs no CI here).
# --write (#64): also writes CHECKS.md, this summary and every check's whole output, with the
# code's fingerprint; docs-check then holds README.md and SUBMISSION.md to its numbers.
# #74: with --write, docs-check runs on the CHECKS.md just written (it read the old one, or
# said "not run"), its lines go into CHECKS.md's summary, and if it fails the whole run fails.
cd "$(dirname "$0")/.." || exit 1
write=0
[ "$1" = "--write" ] && { write=1; shift; }
sum=$(mktemp) full=$(mktemp)
say() { echo "$1"; echo "$1" >> "$sum"; }
keep() { [ $write -eq 1 ] && printf '## %s\n\n```text\n%s\n```\n\n' "$1" "$2" >> "$full"; return 0; }
ok=0
for f in src/*.js; do node --check "$f" || { say "FAIL node --check $f"; ok=1; }; done
say "node --check src/*.js: done"
for c in static-check orbit-check intro-check camera-check levels-check run-check trick-check crew-check music-check motion-check aim-check drag-check perf-check ring-check film-check ui-check storm-check versus-check; do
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

# CHECKS.md: the summary so far, a verdict line, and every check's whole output.
writeChecks() {   # $1: the verdict line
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
    [ -n "$1" ] && echo "$1"
    echo '```'
    echo
    cat "$full"
  } > CHECKS.md
}
verdict() { if [ $ok -eq 0 ]; then echo "all checks passed"; else echo "FAIL: some checks failed"; fi; }

# docs-check reads CHECKS.md: with --write, the one written here from this run (its verdict as
# it stands before docs-check), then again with docs-check's own lines in it.
[ $write -eq 1 ] && writeChecks "$(verdict)"
out=$(node tools/docs-check.mjs 2>&1); rc=$?
say "docs-check: $(echo "$out" | tail -1) (exit $rc)"
keep "docs-check" "$out"
[ $rc -ne 0 ] && { echo "$out" | grep FAIL; echo "$out" | grep FAIL >> "$sum"; ok=1; }
say "$(verdict)"
if [ $write -eq 1 ]; then
  writeChecks ""      # (the verdict is the summary's last line now)
  echo "wrote CHECKS.md"
fi
rm -f "$sum" "$full"
exit $ok
