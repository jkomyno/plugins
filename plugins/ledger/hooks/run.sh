#!/bin/sh
# Runs the Stop hook on whichever runtime is available. The plugin has no dependencies,
# so Node is enough and Bun is only an alternative for hosts that do not ship Node.
set -u

here=$(cd "$(dirname "$0")" && pwd)

if command -v node >/dev/null 2>&1; then
  exec node "$here/stop.mjs"
fi

if command -v bun >/dev/null 2>&1; then
  exec bun "$here/stop.mjs"
fi

# No runtime at all: pass the turn through rather than blocking a prompt we cannot check.
echo "ledger: install Node or Bun to check citations" >&2
exit 0
