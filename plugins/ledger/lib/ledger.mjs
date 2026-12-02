// The rules of a citation ledger, with no filesystem and no network, so they can be
// checked directly. An adapter only reads files and prints what these functions return.

export const DECISIONS = ['support', 'rewrite', 'accept', 'reject']

// Built per call: a shared /g regex carries `lastIndex` between drafts, so the second
// check would start reading from where the first stopped.
const citePattern = () => /\\(nocite|cite[a-zA-Z]*)\*?/g

const isEscaped = (text, index) => {
  let backslashes = 0

  for (let i = index - 1; i >= 0 && text[i] === '\\'; i--) backslashes++

  return backslashes % 2 === 1
}

/** Drop TeX comments, so a cite that is commented out is not read as a claim. */
export function stripComments(tex) {
  return tex
    .split('\n')
    .map((line) => {
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '%' && !isEscaped(line, i)) return line.slice(0, i)
      }

      return line
    })
    .join('\n')
}

const pairEnd = (text, start, open, close) => {
  let depth = 0

  for (let i = start; i < text.length; i++) {
    if (text[i] === '\\') {
      i++
      continue
    }

    if (text[i] === open) depth++
    else if (text[i] === close && --depth === 0) return i
  }

  return -1
}

const addKeys = (group, target) => {
  for (const key of group.split(',')) {
    const trimmed = key.trim().replace(/\s+/g, '')

    if (trimmed && trimmed !== '*') target.add(trimmed)
  }
}

/**
 * Every key the draft cites. Reads optional arguments, multi-argument `\cites`, and
 * star variants, because a key the reader cannot see is a key the check cannot see.
 */
export function parseCitations(tex) {
  const source = stripComments(tex)
  const cited = new Set()
  const nocited = new Set()
  const pattern = citePattern()

  for (const match of source.matchAll(pattern)) {
    const target = match[1] === 'nocite' ? nocited : cited
    let index = match.index + match[0].length

    // Optional notes come first, then one or more key groups (`\cites` repeats them).
    for (;;) {
      while (index < source.length && /\s/.test(source[index])) index++

      const open = source[index]

      if (open !== '[' && open !== '{') break

      const end = pairEnd(source, index, open, open === '[' ? ']' : '}')

      if (end < 0) break

      if (open === '{') addKeys(source.slice(index + 1, end), target)

      index = end + 1
    }

    pattern.lastIndex = Math.max(pattern.lastIndex, index)
  }

  return { cited: [...cited].sort(), nocited: [...nocited].sort() }
}

/** Bibliography keys, in the order a `.bib` file declares them. */
export function parseBibliographyKeys(bib) {
  const keys = new Set()

  for (const match of stripComments(bib).matchAll(/@(\w+)\s*[{(]\s*([^,\s]+)\s*,/g)) {
    if (/^(comment|string|preamble)$/i.test(match[1])) continue

    keys.add(match[2])
  }

  return [...keys].sort()
}

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value) => (typeof value === 'string' ? value.trim() : '')

/**
 * Shape problems are input errors, not findings: a malformed ledger cannot be checked,
 * and reporting it as a citation problem would invite editing the draft to satisfy it.
 */
export function validateLedger(document) {
  if (!isRecord(document)) return { entries: [], problems: ['the ledger must be a JSON object'] }

  if (!Array.isArray(document.entries))
    return { entries: [], problems: ['the ledger needs an "entries" array'] }

  const entries = []
  const problems = []

  document.entries.forEach((entry, position) => {
    const where = `entries[${position}]`

    if (!isRecord(entry)) {
      problems.push(`${where} must be an object`)
      return
    }

    const key = text(entry.key)
    const decision = text(entry.decision)

    if (!key) problems.push(`${where} has no "key"`)
    if (!DECISIONS.includes(decision))
      problems.push(`${where} decision is ${JSON.stringify(decision)}, expected one of ${DECISIONS.join(', ')}`)

    if (key && DECISIONS.includes(decision)) {
      entries.push({
        key,
        decision,
        quote: text(entry.quote),
        locator: text(entry.locator),
        reason: text(entry.reason),
        sourceHash: text(entry.sourceHash),
      })
    }
  })

  return { entries, problems }
}

const finding = (severity, code, key, message) => ({ severity, code, key, message })

/**
 * Compare what the draft cites with what the ledger records. A key may be cited only if
 * the ledger holds the quote that was read and where it was read.
 */
export function checkLedger({ cited, nocited = [], entries, bibKeys, includeNocite = false }) {
  const claimed = includeNocite ? [...new Set([...cited, ...nocited])].sort() : cited
  const findings = []
  const byKey = new Map()

  for (const entry of entries) {
    if (byKey.has(entry.key)) {
      findings.push(
        finding('error', 'duplicate-entry', entry.key, `recorded twice in the ledger, keep one entry per key`),
      )
      continue
    }

    byKey.set(entry.key, entry)
  }

  for (const key of claimed) {
    const entry = byKey.get(key)

    if (!entry) {
      findings.push(
        finding(
          'error',
          'missing-entry',
          key,
          'cited in the draft but not recorded in the ledger',
        ),
      )
      continue
    }

    if (entry.decision === 'reject') {
      findings.push(
        finding(
          'error',
          'rejected-cited',
          key,
          'recorded as rejected but still cited in the draft',
        ),
      )
      continue
    }

    if (!entry.quote)
      findings.push(
        finding('error', 'missing-quote', key, 'recorded without the quote that supports the claim'),
      )

    if (!entry.locator)
      findings.push(
        finding('error', 'missing-locator', key, 'recorded without a locator (page, section or URL)'),
      )
  }

  if (bibKeys) {
    const known = new Set(bibKeys)

    for (const entry of byKey.values())
      if (!known.has(entry.key))
        findings.push(
          finding('error', 'unknown-key', entry.key, 'recorded in the ledger but absent from the bibliography'),
        )

    for (const key of claimed)
      if (!known.has(key))
        findings.push(
          finding('error', 'undefined-citation', key, 'cited in the draft but absent from the bibliography'),
        )
  }

  const citedSet = new Set(claimed)

  for (const entry of byKey.values())
    if (!citedSet.has(entry.key))
      findings.push(
        finding(
          'warning',
          'unused-entry',
          entry.key,
          'recorded in the ledger but no longer cited, keep it only if the work was rejected for a reason worth keeping',
        ),
      )

  return findings.sort(
    (left, right) =>
      (left.severity === right.severity ? 0 : left.severity === 'error' ? -1 : 1) ||
      left.code.localeCompare(right.code) ||
      left.key.localeCompare(right.key),
  )
}

export const errorsOf = (findings) => findings.filter((item) => item.severity === 'error')

export function formatFindings(findings, { ledgerPath } = {}) {
  const where = ledgerPath ? ` ${ledgerPath}` : ' the ledger'

  return findings
    .map((item) => `${item.code} ${item.key}: ${item.message}`)
    .concat(`\n${errorsOf(findings).length} error(s) against${where}.`)
}
