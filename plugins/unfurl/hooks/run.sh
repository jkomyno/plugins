#!/bin/sh
# Picks a runtime, then runs the hook. URL arguments make it print their Markdown instead.
#
# Bun comes first because Codex copies a plugin without installing its
# dependencies, and Bun auto-installs missing imports. Node is the fallback,
# which works wherever the harness already installed the plugin's dependencies:
# Claude Code does that from package.json and a lockfile, and pi does it for git
# installs. Needs no environment beyond PATH.
set -u

here=$(cd "$(dirname "$0")" && pwd)
cd "$here" || exit 0

if command -v bun >/dev/null 2>&1; then
  exec bun "$here/unfurl.mjs" "$@"
fi

if node -e "import('ritaglio')" >/dev/null 2>&1; then
  exec node "$here/unfurl.mjs" "$@"
fi

# Neither runtime can reach ritaglio. Say so once, then let the prompt through.
echo "unfurl: install bun, or run npm install in $here" >&2
exit 0
