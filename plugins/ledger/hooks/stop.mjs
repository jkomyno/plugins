#!/usr/bin/env node
// Stop hook for Claude Code and Codex: refuse to finish while the draft cites something
// the ledger has not recorded. Always reaches a decision, so a broken ledger cannot trap
// the user in a turn that never ends.
import { blockingReason, checkRepository } from '../lib/run.mjs'

const readStdin = () => {
  if (process.stdin.isTTY) return Promise.resolve('')

  return new Promise((resolve, reject) => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => (data += chunk))
    process.stdin.on('end', () => resolve(data))
    process.stdin.on('error', reject)
  })
}

const raw = await readStdin().catch(() => '')
let payload = {}

try {
  payload = raw.trim() ? JSON.parse(raw) : {}
} catch {
  process.exit(0)
}

// The harness sets this while it is already continuing because of a stop hook. Blocking
// again would loop forever, so this is the one case that must pass.
if (payload.stop_hook_active === true) process.exit(0)

const root = typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd()
const result = checkRepository(root)

if (result.skip) process.exit(0)

if (result.invalid) {
  process.stderr.write(`ledger: cannot check ${result.ledgerPath}\n${result.invalid.map((problem) => `- ${problem}`).join('\n')}\n`)
  process.exit(0)
}

if (result.errors.length === 0) process.exit(0)

process.stdout.write(JSON.stringify({ decision: 'block', reason: blockingReason(result) }))
