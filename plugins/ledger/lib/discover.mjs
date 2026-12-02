// Where a repository keeps its ledger and its draft. Kept apart from the rules so a
// harness adapter and the command line find the same files with the same precedence.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** First match wins, so a repository can override the default by naming a file. */
const LEDGER_CANDIDATES = [
  'citations.json',
  'ledger.json',
  '.citations/ledger.json',
  'results/literature/ledger.json',
  'paper/ledger.json',
  'papers/ledger.json',
]

const SKIP_DIRECTORIES = new Set([
  '.git',
  '.hg',
  '.lake',
  '.venv',
  '.citations',
  'build',
  'coverage',
  'experiments',
  'node_modules',
  'proofs',
  'results',
  'target',
])

const MAX_DEPTH = 4
const MAX_MANUSCRIPTS = 200
const MAX_BYTES = 4_000_000

export function findLedger(root) {
  const declared = (process.env.LEDGER_FILE ?? '').trim()

  if (declared) return existsSync(resolve(root, declared)) ? resolve(root, declared) : undefined

  for (const candidate of LEDGER_CANDIDATES) {
    const path = join(root, candidate)

    if (existsSync(path) && statSync(path).isFile()) return path
  }

  return undefined
}

const walk = (directory, depth, found) => {
  if (depth > MAX_DEPTH || found.length >= MAX_MANUSCRIPTS) return

  let entries

  try {
    entries = readdirSync(directory, { withFileTypes: true })
  } catch {
    return
  }

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const path = join(directory, entry.name)

    if (entry.isDirectory()) {
      if (!SKIP_DIRECTORIES.has(entry.name) && !entry.name.startsWith('.')) walk(path, depth + 1, found)
      continue
    }

    if (!entry.name.endsWith('.tex')) continue

    try {
      if (statSync(path).size > MAX_BYTES) continue
    } catch {
      continue
    }

    found.push(path)

    if (found.length >= MAX_MANUSCRIPTS) return
  }
}

/** Every TeX file a user would call a draft, in a stable order. */
export function findManuscripts(root) {
  const declared = (process.env.LEDGER_MANUSCRIPT ?? '').trim()

  if (declared)
    return declared
      .split(':')
      .map((entry) => resolve(root, entry))
      .filter((path) => existsSync(path))

  const found = []
  walk(root, 0, found)

  return found.sort()
}
