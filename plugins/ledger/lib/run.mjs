// One way to run the check, so the command line and every harness adapter agree.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { findLedger, findManuscripts } from './discover.mjs'
import {
  checkLedger,
  errorsOf,
  parseBibliographyKeys,
  parseCitations,
  validateLedger,
} from './ledger.mjs'

const read = (path) => readFileSync(path, 'utf8')

/**
 * Checks a repository against its ledger. Returns `skip` when the repository keeps no
 * ledger, which is the common case and must stay silent rather than warn every turn.
 */
export function checkRepository(root, options = {}) {
  const ledgerPath = options.ledgerPath ? resolve(root, options.ledgerPath) : findLedger(root)

  if (!ledgerPath) return { skip: true, cwd: root }

  const manuscripts = options.manuscriptPaths?.length
    ? options.manuscriptPaths.map((path) => resolve(root, path))
    : findManuscripts(root)

  let document

  try {
    document = JSON.parse(read(ledgerPath))
  } catch (error) {
    return { cwd: root, ledgerPath, manuscripts, invalid: [`cannot read ${ledgerPath}: ${error.message}`] }
  }

  const { entries, problems } = validateLedger(document)

  if (problems.length) return { cwd: root, ledgerPath, manuscripts, invalid: problems }

  const cited = new Set()
  const nocited = new Set()

  for (const manuscript of manuscripts) {
    const parsed = parseCitations(read(manuscript))

    for (const key of parsed.cited) cited.add(key)
    for (const key of parsed.nocited) nocited.add(key)
  }

  const bibPath = options.bibPath ? resolve(root, options.bibPath) : undefined
  const bibKeys = bibPath ? parseBibliographyKeys(read(bibPath)) : undefined

  const findings = checkLedger({
    cited: [...cited].sort(),
    nocited: [...nocited].sort(),
    entries,
    bibKeys,
    includeNocite: options.includeNocite === true,
  })

  return {
    cwd: root,
    ledgerPath,
    manuscripts,
    cited: [...cited].sort(),
    findings,
    errors: errorsOf(findings),
  }
}

/** The message a harness shows when it refuses to finish, with the JSON shape to add. */
export function blockingReason(result) {
  const lines = result.errors.map((item) => `- ${item.code} ${item.key}: ${item.message}`)
  const example = JSON.stringify(
    {
      entries: [
        {
          key: result.errors[0].key,
          decision: 'support',
          quote: 'the sentence you relied on, copied from the source',
          locator: 'page, section or URL',
        },
      ],
    },
    undefined,
    2,
  )

  return [
    `ledger: ${result.errors.length} citation(s) are not recorded in ${result.ledgerPath}.`,
    ...lines,
    '',
    'Nothing is cited until it is recorded. Read the source, then add one entry per key, for example:',
    example,
  ].join('\n')
}
