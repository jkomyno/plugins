#!/usr/bin/env bash
# Reruns every check that proves this plugin works. The extraction checks hit the network.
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

run_hook() { printf '%s' "$1" | sh hooks/run.sh; }

# A PATH with node but without bun, used to prove the Node fallback.
node_bin=$(dirname "$(readlink -f "$(command -v node)")")
no_bun_path="$node_bin:/usr/bin:/bin"

# 1. A prompt with a URL gets context injected.
out=$(run_hook '{"hook_event_name":"UserPromptSubmit","prompt":"read https://arxiv.org/abs/1706.03762"}')
case "$out" in
  *'"hookSpecificOutput"'*'"additionalContext"'*'Cite:'*) check 'injects context for a pasted URL' 1 ;;
  *) check 'injects context for a pasted URL' 0 ;;
esac

# 2. A prompt without a URL produces no output at all.
out=$(run_hook '{"hook_event_name":"UserPromptSubmit","prompt":"no links here"}')
[ -z "$out" ] && check 'stays silent without a URL' 1 || check 'stays silent without a URL' 0

# 3. Trailing sentence punctuation is not part of the URL.
node -e '
import("./lib/find-urls.mjs").then(({ findUrls }) => {
  const got = findUrls("see https://x.com/a/status/123, and https://example.com/p?q=1. done")
  const want = ["https://x.com/a/status/123", "https://example.com/p?q=1"]
  process.exit(JSON.stringify(got) === JSON.stringify(want) ? 0 : 1)
})' && check 'strips trailing punctuation and dedupes' 1 || check 'strips trailing punctuation and dedupes' 0

# 4. Malformed stdin never blocks the prompt.
out=$(printf 'not json' | sh hooks/run.sh); code=$?
[ -z "$out" ] && [ "$code" = "0" ] && check 'exits 0 on malformed input' 1 || check 'exits 0 on malformed input' 0

# 5. The skill keeps the frontmatter every harness requires.
[ "$(head -1 skills/unfurl/SKILL.md)" = "---" ] &&
  grep -q '^name: unfurl$' skills/unfurl/SKILL.md &&
  grep -q '^description: ' skills/unfurl/SKILL.md &&
  check 'skill frontmatter has name and description' 1 || check 'skill frontmatter has name and description' 0

# 6. The hook exits as soon as extraction finishes. A pending timeout timer once held
#    every call open for the full deadline, so this measures wall time, not output.
start=$(python3 -c 'import time; print(time.time())')
run_hook '{"hook_event_name":"UserPromptSubmit","prompt":"https://example.com"}' >/dev/null 2>&1
elapsed=$(python3 -c "import time; print(round(time.time() - $start, 1))")
under=$(python3 -c "print(1 if $elapsed < 5 else 0)")
[ "$under" = "1" ] && check "hook exits promptly (${elapsed}s)" 1 || check "hook exits promptly (${elapsed}s, expected under 5)" 0

# 7. Every pi resource path the repo root declares resolves.
node verify-pi-paths.mjs && check 'pi resource paths resolve' 1 || check 'pi resource paths resolve' 0

# 8. Claude Code only installs dependencies when the plugin ships both a package.json
#    and a lockfile it supports. Without these, the Node path has nothing to resolve.
[ -f package.json ] && [ -f package-lock.json ] &&
  check 'ships package.json and lockfile for Claude Code' 1 ||
  check 'ships package.json and lockfile for Claude Code' 0

# 9. The Node fallback works with bun out of the way, given installed dependencies.
if [ ! -d node_modules ]; then
  npm install --no-audit --no-fund >/dev/null 2>&1
fi
out=$(printf '%s' '{"prompt":"https://example.com"}' | env -u BUN_INSTALL PATH="$no_bun_path" sh hooks/run.sh 2>/dev/null)
case "$out" in
  *'"additionalContext"'*) check 'Node fallback works without bun' 1 ;;
  *) check 'Node fallback works without bun' 0 ;;
esac

# 10. With neither runtime able to reach ritaglio, the hook explains itself instead of
#     crashing, and still exits 0 so the prompt is not blocked.
mv node_modules node_modules.off
err=$(printf '%s' '{"prompt":"https://example.com"}' | env -u BUN_INSTALL PATH="$no_bun_path" sh hooks/run.sh 2>&1); code=$?
mv node_modules.off node_modules
case "$err" in
  *'install bun'*) [ "$code" = "0" ] && check 'explains a missing runtime and exits 0' 1 || check 'explains a missing runtime and exits 0' 0 ;;
  *) check 'explains a missing runtime and exits 0' 0 ;;
esac

# 11. Given URL arguments, the hook entry prints Markdown for the manual path.
out=$(sh hooks/run.sh 'https://news.ycombinator.com/item?id=8863' 2>/dev/null)
case "$out" in
  *'Source: hackernews'*'Cite:'*) check 'prints Markdown for URL arguments' 1 ;;
  *) check 'prints Markdown for URL arguments' 0 ;;
esac

# 12. Two spellings of one document are read once.
node -e '
import("./lib/unfurl.mjs").then(async ({ readUrls }) => {
  const out = await readUrls(["https://example.com/?utm_source=x", "https://example.com/"])
  process.exit(out.match(/^## /gm)?.length === 1 ? 0 : 1)
})' && check 'reads two spellings of one document once' 1 || check 'reads two spellings of one document once' 0

echo
echo "$pass passed, $fail failed"
[ "$fail" = "0" ]
