import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import {
  checkLedger,
  parseBibliographyKeys,
  parseCitations,
  validateLedger,
} from '../lib/ledger.mjs'
import { checkRepository } from '../lib/run.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = (name) => join(here, 'fixtures', name)
const codes = (findings) => findings.map((item) => `${item.code}:${item.key}`)

const entry = (key, decision = 'support', quote = 'q', locator = 'p. 1') => ({
  key,
  decision,
  quote,
  locator,
  reason: '',
  sourceHash: '',
})

test('reads cites with optional arguments, repeated groups and star variants', () => {
  const tex = String.raw`
    \citep[see][p.~3]{a,b}
    \cites{c}{d}
    \citet*{e}
    \citeauthor{f}
    \nocite{g}
    % \citep{commented}
    fifty \% of \cite{h}
  `
  assert.deepEqual(parseCitations(tex), {
    cited: ['a', 'b', 'c', 'd', 'e', 'f', 'h'],
    nocited: ['g'],
  })
})

test('ignores a commented citation but keeps one after an escaped percent', () => {
  assert.deepEqual(parseCitations('% \\cite{gone}\n100\\% \\cite{kept}').cited, ['kept'])
})

test('reads bibliography keys and skips comment, string and preamble blocks', () => {
  const bib = `
    @comment{ignored: true}
    @string{jan = "January"}
    @preamble{"x"}
    @article{alpha,title={A}}
    @inproceedings(beta, title={B})
  `
  assert.deepEqual(parseBibliographyKeys(bib), ['alpha', 'beta'])
})

test('a ledger without entries is invalid input, not a finding', () => {
  assert.deepEqual(validateLedger({ version: 1 }).problems, ['the ledger needs an "entries" array'])
  assert.deepEqual(validateLedger([]).problems, ['the ledger must be a JSON object'])
})

test('a malformed decision and a missing key are reported with their position', () => {
  const { entries, problems } = validateLedger({
    entries: [{ key: 'a', decision: 'supports' }, { decision: 'support' }],
  })

  assert.deepEqual(entries, [])
  assert.equal(problems.length, 2)
  assert.match(problems[0], /^entries\[0\] decision is "supports"/)
  assert.deepEqual(problems[1], 'entries[1] has no "key"')
})

test('a cited key with no entry is an error', () => {
  const findings = checkLedger({ cited: ['a', 'b'], entries: [entry('a')] })

  assert.deepEqual(codes(findings), ['missing-entry:b'])
  assert.equal(findings[0].severity, 'error')
})

test('an entry without a quote or a locator cannot support a citation', () => {
  const findings = checkLedger({
    cited: ['a'],
    entries: [entry('a', 'support', '', '')],
  })

  assert.deepEqual(codes(findings), ['missing-locator:a', 'missing-quote:a'])
})

test('a rejected key may not be cited, and needs no quote', () => {
  const findings = checkLedger({
    cited: ['a'],
    entries: [{ key: 'a', decision: 'reject', quote: '', locator: '', reason: 'does not support' }],
  })

  assert.deepEqual(codes(findings), ['rejected-cited:a'])
})

test('a duplicate entry is one error regardless of which copy is read', () => {
  const findings = checkLedger({
    cited: ['a'],
    entries: [entry('a'), entry('a')],
  })

  assert.deepEqual(codes(findings), ['duplicate-entry:a'])
})

test('the bibliography catches unknown and undefined keys', () => {
  const findings = checkLedger({
    cited: ['a', 'ghost'],
    entries: [entry('a'), entry('stranger')],
    bibKeys: ['a'],
  })

  assert.deepEqual(codes(findings), [
    'missing-entry:ghost',
    'undefined-citation:ghost',
    'unknown-key:stranger',
    'unused-entry:stranger',
  ])
})

test('an unused entry is a warning, so it does not fail the check', () => {
  const findings = checkLedger({ cited: ['a'], entries: [entry('a'), entry('old')] })

  assert.deepEqual(codes(findings), ['unused-entry:old'])
  assert.equal(findings[0].severity, 'warning')
})

test('nocite keys are excluded unless asked for', () => {
  const entries = [entry('a')]
  const without = checkLedger({ cited: ['a'], nocited: ['n'], entries })
  const withNocite = checkLedger({ cited: ['a'], nocited: ['n'], entries, includeNocite: true })

  assert.deepEqual(without, [])
  assert.deepEqual(codes(withNocite), ['missing-entry:n'])
})

test('a repository with no ledger is skipped rather than checked', () => {
  const result = checkRepository(fixture('none'))

  assert.equal(result.skip, true)
})

test('a clean fixture passes and a rejected nocite stays a rejection', () => {
  const result = checkRepository(fixture('clean'), { bibPath: 'refs.bib' })

  assert.deepEqual(result.errors, [])
  assert.deepEqual(result.cited, ['kaplan2020', 'vaswani2017'])
})

test('the incomplete fixture reports the bare entry and the rejected citation', () => {
  const result = checkRepository(fixture('incomplete'))

  assert.deepEqual(codes(result.errors), [
    'missing-locator:kaplan2020',
    'missing-quote:kaplan2020',
    'rejected-cited:chen2021',
  ])
})

test('the command line exits 0, 1 and 2 for clean, findings and invalid input', () => {
  const bin = join(here, '..', 'bin', 'ledger.mjs')
  const run = (cwd) => {
    try {
      return { status: 0, out: execFileSync(process.execPath, [bin, 'check'], { cwd, encoding: 'utf8' }) }
    } catch (error) {
      return { status: error.status, out: String(error.stdout ?? ''), err: String(error.stderr ?? '') }
    }
  }

  assert.equal(run(fixture('clean')).status, 0)
  assert.equal(run(fixture('incomplete')).status, 1)
  assert.equal(run(fixture('invalid')).status, 2)
  assert.equal(run(fixture('none')).status, 0)
  assert.match(run(fixture('incomplete')).err, /rejected-cited chen2021/)
})
