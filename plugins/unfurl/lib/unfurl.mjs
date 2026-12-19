import { classify, extract } from 'ritaglio'
import { isRitaglioError } from 'ritaglio/errors'
import { findUrls } from './find-urls.mjs'

const RETRYABLE = new Set(['rateLimited', 'timeout', 'upstreamFailure'])
const CACHE_LIMIT = 64

const cache = new Map()

export { findUrls }

function remember(key, section) {
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value)
  cache.set(key, section)
}

function failure(url, error) {
  const hint = RETRYABLE.has(error.code) ? 'Retrying may help.' : 'Retrying will not help.'
  const lines = [`## ${url}`, `Extraction failed: ${error.code}. ${hint}`, error.message]
  if (error.retryAfterMs !== undefined) lines.push(`Retry after ${Math.ceil(error.retryAfterMs / 1000)} seconds.`)
  if (error.contentType) lines.push(`Media type: ${error.contentType}`)

  const page = 'page' in error && error.page
  if (page?.title) lines.push(`Page title: ${page.title}`)
  if (page?.description) lines.push(`Page description: ${page.description}`)

  return lines.join('\n')
}

export async function readUrls(urls, { timeoutMs = 20_000, maxCharsPerDoc = 100_000 } = {}) {
  const documents = new Map()
  for (const url of urls) {
    const key = classify(url)?.key ?? url
    if (!documents.has(key)) documents.set(key, url)
  }

  const sections = await Promise.all(
    [...documents].map(async ([key, url]) => {
      const cached = cache.get(key)
      if (cached) return cached

      try {
        const doc = await extract(url, { env: process.env, timeoutMs })
        const body =
          doc.markdown.length > maxCharsPerDoc
            ? `${doc.markdown.slice(0, maxCharsPerDoc)}\n\n[truncated at ${maxCharsPerDoc} characters]`
            : doc.markdown
        const section = `## ${doc.title}\nSource: ${doc.source}\nCite: ${doc.citationUrl}\n\n${body}`

        remember(key, section)
        return section
      } catch (error) {
        if (!isRitaglioError(error)) throw error

        return failure(url, error)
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
