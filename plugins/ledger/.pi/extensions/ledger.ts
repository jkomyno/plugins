import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

const runner = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'hooks', 'run.sh')

export default function (pi: ExtensionAPI) {
  // One refusal per session. `agent_before_settle` can fire again after the continuation
  // it requests, and a repeated block would keep the agent from ever finishing.
  let reported = false

  pi.on('agent_before_settle', async (event) => {
    if (reported) return

    let reason = ''

    try {
      const payload = JSON.stringify({ cwd: process.cwd() })
      const out = execFileSync('sh', [runner], { input: payload, encoding: 'utf8', timeout: 20_000 })
      reason = JSON.parse(out || '{}')?.reason ?? ''
    } catch {
      // A failing hook must never keep a turn open.
      return
    }

    if (!reason) return

    reported = true

    return {
      entries: [
        ...event.entries,
        {
          type: 'custom_message' as const,
          customType: 'citation-ledger',
          content: reason,
          display: false,
        },
      ],
      continue: true,
    }
  })
}
