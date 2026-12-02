# plugins

Agent plugins for pi, Codex, and Claude Code. Each one removes a sentence you keep typing.

Every link you paste into a prompt is, by default, read by a generic fetcher. That fetcher returns a login wall for X, page chrome for YouTube, and only the abstract page for arXiv. These plugins read the link properly before the model answers.

## Install

```sh
claude plugin marketplace add jkomyno/plugins && claude plugin install unfurl@jkomyno
codex plugin marketplace add jkomyno/plugins && codex plugin add unfurl@jkomyno
pi install git:github.com/jkomyno/plugins
npx skills add jkomyno/plugins --skill unfurl
```

Add `ledger` in the same way (`claude plugin install ledger@jkomyno`, `codex plugin add ledger@jkomyno`, `npx skills add jkomyno/plugins --skill ledger`).

Codex refuses hooks it has not reviewed. Run `/hooks` once, or pass `--dangerously-bypass-hook-trust` for a one-off command.

Codex also needs Bun installed, because it does not install a plugin's dependencies. `unfurl` uses Bun there and Node everywhere else, which Claude Code and pi supply themselves.

## Plugins

### [unfurl](./plugins/unfurl)

Paste a tweet, a blog post, an arXiv paper, a YouTube video, a Reddit thread, a GitHub issue, or a Hugging Face card. The plugin extracts the document, puts it in front of the model with a citation URL, and the model answers from the real text.

It covers what a generic fetcher cannot. Measured on a real run: a YouTube question answered from the transcript instead of a web search, at 5,801 tokens instead of 21,454.

### [ledger](./plugins/ledger)

Nothing is cited until it is recorded. Each cited work gets an entry with the quote you read and where you read it, and the draft cannot cite a key the ledger does not hold.

A `Stop` hook (Claude Code, Codex) and an `agent_before_settle` extension (pi) block once with the missing keys. A repository with no ledger is left alone, so nothing changes until you adopt it. No dependencies, no network.

## Layout

`plugins/<name>/` is a self-contained plugin. It holds its own manifest, hook, skill, and dependencies, so all three harnesses install it from the same directory.

`.claude-plugin/marketplace.json` serves Claude Code. Codex reads the same file and also accepts `.agents/plugins/marketplace.json`. `package.json` at the root makes the repo one pi package.

Adding a plugin means adding a directory and one catalog entry. No build step, no code generation.

## Verify

```sh
cd plugins/unfurl && ./verify.sh
cd plugins/ledger && ./verify.sh
```

## License

MIT
