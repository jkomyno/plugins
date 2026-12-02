---
name: unfurl
description: Read a link on demand. Extracts X posts and threads, blog posts, arXiv papers, YouTube transcripts, Reddit posts, GitHub repositories, issues and pull requests, and Hugging Face cards into clean Markdown with a citation URL. Use for `/unfurl <url>`, or when pasted links arrive without the hook.
---

# Unfurl a link

Read the link instead of guessing from its URL.

```sh
npx -y ritaglio@latest <url> [<url>...]
```

Resolve the command from the plugin root when the package is already installed in `node_modules`. It prints `# title`, `Source:`, `Cite:`, then the document as Markdown.

- Answer from that output, not from the URL text or your memory of it.
- Quote `Cite:` when you refer to the link.
- Pass every URL in one call.
- Report an error code as given. Retrying helps only when it says so.
- Do not fall back to WebFetch, curl, or a browser for these sources. They return a login wall for X, page chrome for YouTube, and only the abstract page for arXiv.
