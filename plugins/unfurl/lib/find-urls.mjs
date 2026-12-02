// Pure URL detection. Kept apart from extraction so it can be checked with no
// dependencies installed and no network.

const URL_PATTERN = /https?:\/\/[^\s<>"'`)\]]+/g
const TRAILING = /[.,;:!?]+$/

export function findUrls(text) {
  if (typeof text !== 'string') return []

  const found = (text.match(URL_PATTERN) ?? []).map((url) => url.replace(TRAILING, ''))

  return [...new Set(found)]
}
