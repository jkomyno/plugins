---
name: unfurl
description: Read a link on demand. Extracts X posts, threads, and video transcripts, blog posts, arXiv papers with a PDF fallback when no HTML exists, YouTube transcripts, Reddit posts, Hacker News stories and comment threads, GitHub repositories, issues and pull requests, and Hugging Face cards into clean Markdown with a citation URL. A paywalled page that declares its title and description still yields them. Use for `/unfurl <url>`, or when pasted links arrive without the hook.
---

# Unfurl a link

Read the link instead of guessing from its URL.

```sh
sh <plugin root>/hooks/run.sh <url> [<url>...]
```

The plugin root is two directories above this SKILL.md. In Claude Code it is `${CLAUDE_PLUGIN_ROOT}`. The command prints `## title`, `Source:`, `Cite:`, then the document as Markdown.

- Answer from that output, not from the URL text or your memory of it.
- Quote `Cite:` when you refer to the link.
- Pass every URL in one call.
- Report an error code as given. Retrying helps only when it says so.
- Do not fall back to WebFetch, curl, or a browser for these sources. They return a login wall for X, page chrome for YouTube, and only the abstract page for arXiv.
