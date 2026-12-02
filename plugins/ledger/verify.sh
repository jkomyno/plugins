#!/usr/bin/env bash
# Reruns every check that proves this plugin works. Everything here is offline: the
# ledger is file logic, so a fixture is enough.
set -uo pipefail
cd "$(dirname "$0")"
here=$(pwd)

pass=0
fail=0

check() {
  if [ "$2" = "1" ]; then
    echo "ok   $1"
    pass=$((pass + 1))
  else
    echo "FAIL $1"
    fail=$((fail + 1))
  fi
}

run_cli() { ( cd "test/fixtures/$1" && node "$here/bin/ledger.mjs" check "${@:2}" ); }
run_hook() { printf '%s' "$2" | ( cd "test/fixtures/$1" && sh "$here/hooks/run.sh" ); }

# 1. The rules hold.
node --test test/ >/dev/null 2>&1 && check 'unit tests pass' 1 || check 'unit tests pass' 0

# 2. A recorded draft passes, with the count it checked.
out=$(run_cli clean --bib refs.bib 2>&1); code=$?
case "$out" in
  *'2 citation(s) recorded'*) [ "$code" = "0" ] && check 'a recorded draft passes' 1 || check 'a recorded draft passes' 0 ;;
  *) check 'a recorded draft passes' 0 ;;
esac

# 3. An incomplete draft fails, and each finding names its key.
out=$(run_cli incomplete 2>&1); code=$?
case "$out" in
  *'missing-quote kaplan2020'*'rejected-cited chen2021'*)
    [ "$code" = "1" ] && check 'an incomplete draft fails with keyed findings' 1 || check 'an incomplete draft fails with keyed findings' 0 ;;
  *) check 'an incomplete draft fails with keyed findings' 0 ;;
esac

# 4. An unreadable ledger is input error, not a citation problem.
out=$(run_cli invalid 2>&1); code=$?
[ "$code" = "2" ] && check 'a malformed ledger exits 2' 1 || check 'a malformed ledger exits 2' 0

# 5. A repository with no ledger says so once and passes, rather than failing.
out=$(run_cli none 2>&1); code=$?
case "$out" in
  'No ledger in this repository, nothing to check.') [ "$code" = "0" ] && check 'no ledger passes with one notice' 1 || check 'no ledger passes with one notice' 0 ;;
  *) check 'no ledger passes with one notice' 0 ;;
esac

# 6. Machine output carries the findings, so CI can read it.
out=$(run_cli incomplete --json 2>/dev/null)
echo "$out" | node -e '
let raw = ""
process.stdin.on("data", (d) => (raw += d)).on("end", () => {
  const parsed = JSON.parse(raw)
  const codes = parsed.findings.map((f) => f.code)
  process.exit(codes.includes("missing-quote") && codes.includes("rejected-cited") ? 0 : 1)
})' && check 'json output carries the findings' 1 || check 'json output carries the findings' 0

# 7. The Stop hook blocks a draft whose citations are not recorded.
out=$(run_hook incomplete '{"hook_event_name":"Stop","stop_hook_active":false}')
case "$out" in
  *'"decision":"block"'*'missing-quote kaplan2020'*'Nothing is cited until it is recorded'*)
    check 'stop hook blocks an unrecorded citation' 1 ;;
  *) check 'stop hook blocks an unrecorded citation' 0 ;;
esac

# 8. The block message is valid JSON, because the harness parses it.
echo "$out" | node -e '
let raw = ""
process.stdin.on("data", (d) => (raw += d)).on("end", () => {
  const parsed = JSON.parse(raw)
  process.exit(parsed.decision === "block" && typeof parsed.reason === "string" ? 0 : 1)
})' 2>/dev/null && check 'the block message parses as json' 1 || check 'the block message parses as json' 0

# 9. Once the harness has continued because of the hook, it must not block again.
out=$(run_hook incomplete '{"hook_event_name":"Stop","stop_hook_active":true}')
[ -z "$out" ] && check 'does not block twice in one stop' 1 || check 'does not block twice in one stop' 0

# 10. A recorded draft produces no output at all.
out=$(run_hook clean '{"hook_event_name":"Stop"}')
[ -z "$out" ] && check 'stays silent when every citation is recorded' 1 || check 'stays silent when every citation is recorded' 0

# 11. A repository without a ledger is not a reason to interfere.
out=$(run_hook none '{"hook_event_name":"Stop"}')
[ -z "$out" ] && check 'stays silent without a ledger' 1 || check 'stays silent without a ledger' 0

# 12. Malformed input never traps the turn.
out=$(printf 'not json' | ( cd test/fixtures/incomplete && sh "$here/hooks/run.sh" )); code=$?
[ -z "$out" ] && [ "$code" = "0" ] && check 'exits 0 on malformed input' 1 || check 'exits 0 on malformed input' 0

# 13. Bun runs the same hook, for hosts that ship Bun and no Node.
if command -v bun >/dev/null 2>&1; then
  out=$(printf '%s' '{"hook_event_name":"Stop"}' | ( cd test/fixtures/incomplete && bun "$here/hooks/stop.mjs" ))
  case "$out" in
    *'"decision":"block"'*) check 'bun runs the same hook' 1 ;;
    *) check 'bun runs the same hook' 0 ;;
  esac
else
  check 'bun runs the same hook (skipped, no bun)' 1
fi

# 14. The manifest declares a Stop hook that exists, which is how both hook clients find it.
node -e '
const { existsSync, readFileSync } = require("node:fs")
const manifest = JSON.parse(readFileSync(".claude-plugin/plugin.json", "utf8"))
const hooks = JSON.parse(readFileSync(manifest.hooks, "utf8"))
const command = hooks.hooks.Stop?.[0]?.hooks?.[0]?.command ?? ""
process.exit(command.includes("hooks/run.sh") && existsSync("hooks/run.sh") ? 0 : 1)
' && check 'manifest declares the stop hook' 1 || check 'manifest declares the stop hook' 0

# 15. The skill keeps the frontmatter every harness requires.
[ "$(head -1 skills/ledger/SKILL.md)" = "---" ] &&
  grep -q '^name: ledger$' skills/ledger/SKILL.md &&
  grep -q '^description: ' skills/ledger/SKILL.md &&
  check 'skill frontmatter has name and description' 1 || check 'skill frontmatter has name and description' 0

# 16. The pi adapter resolves, and the repo root declares it with a literal path.
node -e '
const { existsSync, readFileSync } = require("node:fs")
const root = JSON.parse(readFileSync("../../package.json", "utf8"))
const declared = (root.pi?.extensions ?? []).includes("./plugins/ledger/.pi/extensions/ledger.ts")
process.exit(declared && existsSync(".pi/extensions/ledger.ts") ? 0 : 1)
' && check 'pi extension is declared and resolves' 1 || check 'pi extension is declared and resolves' 0

echo
echo "$pass passed, $fail failed"
[ "$fail" = "0" ]
