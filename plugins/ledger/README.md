# ledger

Nothing is cited until it is recorded.

A citation claims you read a source and it supports the sentence. This plugin keeps the
evidence for that claim in one file, and refuses to end a turn while the draft cites
something the ledger has not recorded.

## The file

`citations.json` at the repository root, or the first of `ledger.json`,
`.citations/ledger.json`, `results/literature/ledger.json`, `paper/ledger.json`,
`papers/ledger.json`. `LEDGER_FILE` names another.

```json
{
  "entries": [
    {
      "key": "vaswani2017",
      "decision": "support",
      "quote": "We propose a new simple network architecture, the Transformer, based solely on attention mechanisms",
      "locator": "Abstract, page 1"
    }
  ]
}
```

| Decision | Meaning |
| --- | --- |
| `support` | The source says what the sentence claims. |
| `rewrite` | It nearly does, and the sentence was narrowed to match. |
| `accept` | The overlap is legitimate: a definition, a quotation, shared boilerplate. |
| `reject` | It does not support the claim. It may not be cited, and `reason` says why. |

## What it checks

- A key the draft cites with no entry.
- An entry with no `quote`, or with no `locator`.
- A key recorded as `reject` that the draft still cites.
- One key recorded twice.
- With `--bib`, an entry missing from the bibliography, or a citation missing from it.

A ledger entry that is no longer cited is a warning, because remembering why a paper was
rejected is the point.

## How it runs

| Harness | Mechanism |
| --- | --- |
| Claude Code, Codex | `Stop` hook in `hooks/hooks.json`, which blocks once with the missing keys. |
| pi | `agent_before_settle` extension, which appends the same message and continues once. |
| Any | `node bin/ledger.mjs check`, and the [`ledger` skill](./skills/ledger/SKILL.md). |

```sh
node bin/ledger.mjs check              # exit 0 clean, 1 findings, 2 unreadable ledger
node bin/ledger.mjs check --json
node bin/ledger.mjs check --bib refs.bib --manuscript paper/main.tex
```

A repository with no ledger is left alone: the hook prints nothing and exits `0`. That
keeps the plugin from warning in every repository you open.

Both hooks block once. `stop_hook_active` and a per-session flag stop the second pass, so
a draft that ignores the message still finishes instead of looping.

## Requirements

Node 20 or later, or Bun. No dependencies, no network, no install step.

## Verify

```sh
./verify.sh
```
