# unfurl

Reads every link in a prompt before the model answers, so it stops guessing from the URL and stops falling back to a generic fetcher that returns a login wall.

Handles X posts, threads, and video transcripts, YouTube transcripts, arXiv papers, Reddit posts, Hacker News stories and comment threads, GitHub repositories, issues and pull requests, Hugging Face cards, and ordinary blog posts. An arXiv paper without an HTML version is read from its PDF. A paywalled page that declares its title and description still yields them. It prints Markdown with a citation URL, and it needs no API key.

## Install

```sh
/plugin install unfurl --marketplace jkomyno/plugins
```

Other harnesses:

```sh
codex plugin marketplace add jkomyno/plugins && codex plugin add unfurl@jkomyno
pi install git:github.com/jkomyno/plugins
```

## Requirements

Node.js 24.11 or later, which you already have if you run Claude Code or pi.

Bun is only needed for Codex. Codex copies a plugin without installing its dependencies, and Bun fills that gap by installing missing imports on the fly. Claude Code installs the plugin's dependencies itself, and so does pi when you install from git. Those two run on Node.

`hooks/run.sh` picks the runtime. Bun if present, otherwise Node, with a one-time notice if neither can reach the library.

## How it works

A hook fires when the prompt is submitted, finds every URL in it, extracts each document in parallel with [ritaglio](https://github.com/jkomyno/ritaglio), and adds the result as context. The model never chooses whether to read the link.

- Claude Code and Codex use `UserPromptSubmit`, configured in `hooks/hooks.json`, which calls `hooks/run.sh`.
- pi uses an extension on the `input` event, in `.pi/extensions/unfurl.ts`.
- `skills/unfurl/SKILL.md` is the manual path, for `/unfurl <url>` or where hooks are not trusted. It runs `hooks/run.sh <url>`, which prints the Markdown.

`lib/unfurl.mjs` holds the one copy of URL detection, extraction, caching, and formatting. Both adapters call it.

A skill alone was measured at 2 correct loads in 6 runs when a generic fetch tool is present, which is why the hook does the work.

## Settings

Extraction takes `timeoutMs`, default 20 seconds, and `maxCharsPerDoc`, default 100,000. Results are cached per document for the life of the process. Two spellings of one document, such as an arXiv abstract and its PDF, are read once.

GitHub, Hugging Face, and Reddit work anonymously. Set `GH_TOKEN` or `GITHUB_TOKEN`, `HF_TOKEN`, or `REDDIT_ACCESS_TOKEN` in the environment to raise rate limits.

## Verify

```sh
./verify.sh
```
