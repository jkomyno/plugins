#!/usr/bin/env node
// Hook adapter for Claude Code and Codex: hook payload on stdin, hook JSON on stdout.
// Always exits 0 so extraction trouble never blocks the prompt.
// Given URL arguments instead, it prints their Markdown, for the skill's manual path.
import { contextFor, readUrls } from '../lib/unfurl.mjs'

const DEADLINE_MS = 20_000

const args = process.argv.slice(2)
if (args.length > 0) {
  const markdown = await readUrls(args)
  await new Promise((resolve) => process.stdout.write(`${markdown}\n`, resolve))
  process.exit(0)
}

function readStdin() {
  if (process.stdin.isTTY) return Promise.resolve('')

  return new Promise((resolve, reject) => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', (chunk) => (data += chunk))
    process.stdin.on('end', () => resolve(data))
    process.stdin.on('error', reject)
  })
}

let payload = {}

try {
  const raw = await readStdin()
  payload = raw.trim() ? JSON.parse(raw) : {}
} catch {
  process.exit(0)
}

const prompt = typeof payload.prompt === 'string' ? payload.prompt : ''

let result = { urls: [], context: '' }
let timer

try {
  result = await Promise.race([
    contextFor(prompt, { timeoutMs: DEADLINE_MS }),
    new Promise((resolve) => {
      timer = setTimeout(() => resolve({ urls: [], context: '' }), DEADLINE_MS)
    }),
  ])
} catch {
  // A hook that fails must never block the prompt.
  process.exit(0)
} finally {
  // Without this the pending timer holds the process open for the full deadline
  // after extraction has already finished.
  clearTimeout(timer)
}

if (!result.context) process.exit(0)

process.stdout.write(
  JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: `The user pasted ${result.urls.length} link(s). Read what follows instead of fetching those URLs again.\n\n${result.context}`,
    },
  }),
)
