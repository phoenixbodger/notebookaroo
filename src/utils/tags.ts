/** A hashtag token: `#` followed by a leading letter, then letters/digits/underscore/hyphen. */
const HASHTAG_SOURCE = '#\\p{L}[\\p{L}\\p{N}_-]*'

const HASHTAG_RE = new RegExp(`(?<![\\p{L}\\p{N}#])(${HASHTAG_SOURCE})`, 'gu')

interface TextNodeLike {
  type?: string
  text?: string
  [key: string]: unknown
}

/**
 * Extracts every plain-text string from a TipTap document JSON tree so that
 * hashtags anywhere (headings, paragraphs, task items, table cells, …) are
 * detected, not just top-level paragraphs.
 */
export function extractDocText(json: unknown): string {
  const parts: string[] = []
  const walk = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      for (const child of node) walk(child)
      return
    }
    const obj = node as TextNodeLike
    if (typeof obj.text === 'string') parts.push(obj.text)
    if (Array.isArray(obj.content)) walk(obj.content)
  }
  walk(json)
  return parts.join(' ')
}

/**
 * Finds unique, normalized (lower-cased, sorted) hashtag names in a body of
 * text. Pure-number-and-symbol runs are never accepted because the regex
 * requires a leading letter.
 */
export function extractHashtags(text: string): string[] {
  if (!text.includes('#')) return []
  const found = new Set<string>()
  let match: RegExpExecArray | null
  HASHTAG_RE.lastIndex = 0
  while ((match = HASHTAG_RE.exec(text)) !== null) {
    found.add(match[1].slice(1).toLowerCase())
    if (match.index === HASHTAG_RE.lastIndex) HASHTAG_RE.lastIndex++
  }
  return [...found].sort()
}

/** Extracts normalized hashtags directly from a TipTap document JSON string. */
export function extractTagsFromDoc(raw: string): string[] {
  try {
    return extractHashtags(extractDocText(JSON.parse(raw)))
  } catch {
    return []
  }
}

function isTagToken(text: string, start: number, word: string): boolean {
  // Ensure the token is a standalone `#word` (hashtag) rather than part of a
  // longer identifier or preceding digit.
  const before = start > 0 ? text[start - 1] : ''
  if (/[\p{L}\p{N}#]/u.test(before)) return false
  return word.length > 1
}

/**
 * Rewrites (or removes) every occurrence of `#from` as a standalone hashtag
 * within a TipTap document JSON string. Used by the tag manager to rename and
 * delete tags while keeping content in sync. Returns the updated JSON string.
 */
export function rewriteTagToken(raw: string, from: string, to: string | null): string {
  try {
    const doc = JSON.parse(raw) as TextNodeLike
    // Case-insensitive so `#Alpha` is renamed along with `#alpha`.
    const fromRe = new RegExp(`#${encodePattern(from)}(?![\\p{L}\\p{N}_-])`, 'giu')

    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) {
        for (const child of node) walk(child)
        return
      }
      const obj = node as TextNodeLike
      if (typeof obj.text === 'string') {
        const text = obj.text
        if (text.includes('#')) {
          obj.text = text.replace(fromRe, (word, _offset: number, _str: string) => {
            const start = _offset
            if (!isTagToken(text, start, word)) return word
            return to === null ? '' : `#${to}`
          })
        }
      }
      if (Array.isArray(obj.content)) walk(obj.content)
    }

    walk(doc)
    return JSON.stringify(doc)
  } catch {
    return raw
  }
}

function encodePattern(name: string): string {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
