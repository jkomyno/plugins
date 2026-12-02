import { extract } from 'ritaglio'
import { isRitaglioError } from 'ritaglio/errors'
import { findUrls } from './find-urls.mjs'

const RETRYABLE = new Set(['rateLimited', 'timeout', 'upstreamFailure'])
const CACHE_LIMIT = 64

const cache = new Map()

export { findUrls }

function remember(url, section) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value)
  cache.set(url, section)
}

export async function readUrls(urls, { timeoutMs = 20_000, maxCharsPerDoc = 100_000 } = {}) {
  const sections = await Promise.all(
    urls.map(async (url) => {
      const cached = cache.get(url)
      if (cached) return cached

      try {
        const doc = await extract(url, { env: process.env, timeoutMs })
        const body =
          doc.markdown.length > maxCharsPerDoc
            ? `${doc.markdown.slice(0, maxCharsPerDoc)}\n\n[truncated at ${maxCharsPerDoc} characters]`
            : doc.markdown
        const section = `## ${doc.title}\nSource: ${doc.source}\nCite: ${doc.citationUrl}\n\n${body}`

        remember(url, section)
        return section
      } catch (error) {
        if (!isRitaglioError(error)) throw error

        const hint = RETRYABLE.has(error.code) ? 'Retrying may help.' : 'Retrying will not help.'
        return `## ${url}\nExtraction failed: ${error.code}. ${hint}`
      }
    }),
  )

  return sections.join('\n\n---\n\n')
}

export async function contextFor(text, options) {
  const urls = findUrls(text)
  if (urls.length === 0) return { urls, context: '' }

  return { urls, context: await readUrls(urls, options) }
}
