#!/usr/bin/env node
// Command line: `ledger check` in a paper repository, or in CI.
import { checkRepository } from '../lib/run.mjs'
import { formatFindings } from '../lib/ledger.mjs'

const USAGE = `usage: ledger [check] [--ledger FILE] [--manuscript FILE]... [--bib FILE]
              [--include-nocite] [--json]

Checks that every key the draft cites is recorded in the ledger with a quote and a
locator. Exits 0 when clean or absent, 1 for findings, 2 for unreadable input.`

function parseArguments(argv) {
  const options = { manuscriptPaths: [] }

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]
    const value = () => {
      const next = argv[++index]

      if (next === undefined) fail(`${argument} needs a value`)

      return next
    }

    if (argument === '--help' || argument === '-h') options.help = true
    else if (argument === '--json') options.json = true
    else if (argument === '--include-nocite') options.includeNocite = true
    else if (argument === '--ledger') options.ledgerPath = value()
    else if (argument === '--bib') options.bibPath = value()
    else if (argument === '--manuscript') options.manuscriptPaths.push(value())
    else if (argument === 'check') continue
    else fail(`unknown argument ${argument}`)
  }

  return options
}

function fail(message) {
  process.stderr.write(`${message}\n\n${USAGE}\n`)
  process.exit(2)
}

const options = parseArguments(process.argv.slice(2))

if (options.help) {
  process.stdout.write(`${USAGE}\n`)
  process.exit(0)
}

const root = process.cwd()
const result = checkRepository(root, options)

if (result.skip) {
  if (options.json) process.stdout.write('{"skip":true}\n')
  else process.stdout.write('No ledger in this repository, nothing to check.\n')

  process.exit(0)
}

if (result.invalid) {
  const problems = result.invalid.map((problem) => `- ${problem}`).join('\n')

  if (options.json) process.stdout.write(`${JSON.stringify({ invalid: result.invalid })}\n`)
  else process.stderr.write(`The ledger is not valid, so it cannot be checked:\n${problems}\n`)

  process.exit(2)
}

if (options.json) {
  process.stdout.write(
    `${JSON.stringify({
      ledgerPath: result.ledgerPath,
      manuscripts: result.manuscripts,
      cited: result.cited,
      findings: result.findings,
    })}\n`,
  )
} else {
  const warnings = result.findings.filter((item) => item.severity === 'warning')

  for (const item of warnings) process.stdout.write(`warning ${item.code} ${item.key}: ${item.message}\n`)

  if (result.errors.length) process.stderr.write(`${formatFindings(result.errors, { ledgerPath: result.ledgerPath }).join('\n')}\n`)
  else
    process.stdout.write(
      `${result.cited.length} citation(s) recorded in ${result.ledgerPath}, every one with a quote and a locator.\n`,
    )
}

process.exit(result.errors.length ? 1 : 0)
