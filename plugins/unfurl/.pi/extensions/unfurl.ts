import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent'

const runner = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'hooks', 'run.sh')
const HAS_URL = /https?:\/\//

export default function (pi: ExtensionAPI) {
  pi.on('input', async (event) => {
    // Skip extension-injected messages, then skip anything without a link, which is
    // most prompts. The check keeps the common path free of a process spawn.
    if (event.source === 'extension' || !HAS_URL.test(event.text)) return { action: 'continue' as const }

    let context = ''

    try {
      const payload = JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt: event.text })
      const out = execFileSync('sh', [runner], { input: payload, encoding: 'utf8', timeout: 30_000 })
      context = JSON.parse(out || '{}')?.hookSpecificOutput?.additionalContext ?? ''
    } catch {
      // A failing hook must never block the prompt.
      return { action: 'continue' as const }
    }

    if (!context) return { action: 'continue' as const }

    return {
      action: 'transform' as const,
      text: `${context}\n\n---\n\nThe user's message, with the pasted link(s) above already read:\n\n${event.text}`,
    }
  })
}
