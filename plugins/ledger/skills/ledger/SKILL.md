---
name: ledger
description: Record a citation before making it. Adds or checks ledger entries that pair each cited work with the quote relied on and its locator, and reports citations the draft makes without an entry. Use when adding a citation, quoting a source, checking a draft against its sources, or running `/ledger`.
---

# Record before citing

Nothing is cited until it is recorded. A citation is a claim that you read a source and
it supports the sentence, so the ledger holds the evidence and the draft holds the claim.

The ledger is `citations.json` at the repository root, or the first of
`ledger.json`, `.citations/ledger.json`, `results/literature/ledger.json`,
`paper/ledger.json`, `papers/ledger.json` that exists. Set `LEDGER_FILE` to name another.
Each entry is one key:

```json
{
  "entries": [
    {
      "key": "vaswani2017",
      "decision": "support",
      "quote": "We propose a new simple network architecture, the Transformer",
      "locator": "Section 3.1, page 3",
      "sourceHash": "optional content hash, when a manifest records one"
    }
  ]
}
```

`decision` is one of four:

| Decision | Meaning |
| --- | --- |
| `support` | The source says what the sentence claims. The quote is the evidence. |
| `rewrite` | It nearly does, and the sentence was narrowed to match. The quote shows the limit. |
| `accept` | The overlap is legitimate: a definition, a quotation, or shared boilerplate. |
| `reject` | It does not support the claim. The key may not be cited, and `reason` says why. |

A `reject` entry needs `reason` instead of `quote` and `locator`.

## Check

```sh
node <plugin>/bin/ledger.mjs check            # or: node bin/ledger.mjs check
node <plugin>/bin/ledger.mjs check --json
node <plugin>/bin/ledger.mjs check --bib refs.bib --manuscript paper/main.tex
```

Exit `0` is clean or no ledger, `1` is findings, `2` is a ledger that cannot be read.
The Stop hook runs the same check when a turn ends, so a draft cannot finish with an
unrecorded citation. The command is the manual path.

## Reading a finding

| Code | Fix |
| --- | --- |
| `missing-entry` | Read the source, then add the entry with the quote and the locator. |
| `missing-quote` | Copy the sentence you relied on, verbatim, into the entry. |
| `missing-locator` | Name the page, section, or URL the quote came from. |
| `rejected-cited` | Stop citing the key, or change the decision if the source does support it. |
| `duplicate-entry` | Keep one entry per key. |
| `undefined-citation` | The key is not in the bibliography. Fix the key or add the work. |
| `unused-entry` | A warning. Keep it when the rejection is worth remembering. |

A quote you cannot locate is not evidence, so do not fill the locator from the URL you
happen to have. Read the source again.
