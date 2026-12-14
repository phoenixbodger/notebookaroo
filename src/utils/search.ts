import type { Page } from '../types'
import { extractDocText } from './tags'

/** A single page-level search result, ranked for display. */
export interface SearchResult {
  page: Page
  /** Which part of the page the query matched: title, tag or body text. */
  kind: 'title' | 'tag' | 'body'
  /** Breadcrumb path (e.g. "Getting Started › Meeting Notes"), if available. */
  path: string
  /** A short excerpt of body text centered on the first match (body matches only). */
  snippet: string
}

export interface HighlightMatch {
  text: string
  match: boolean
}

/**
 * Splits `text` into parts, marking the case-insensitive occurrences of `query`
 * so callers can render a <mark> around each. Returns the original text (single
 * part) when there is no query or no match.
 */
export function highlightText(text: string, query: string): HighlightMatch[] {
  const q = query.trim()
  if (!q) return [{ text, match: false }]
  const lower = text.toLowerCase()
  const needle = q.toLowerCase()
  const parts: HighlightMatch[] = []
  let from = 0
  let idx = lower.indexOf(needle, from)
  if (idx === -1) return [{ text, match: false }]
  while (idx !== -1) {
    if (idx > from) parts.push({ text: text.slice(from, idx), match: false })
    parts.push({ text: text.slice(idx, idx + q.length), match: true })
    from = idx + q.length
    idx = lower.indexOf(needle, from)
  }
  if (from < text.length) parts.push({ text: text.slice(from), match: false })
  return parts
}

/** Builds a ~80 character snippet around the first case-insensitive match. */
export function buildSnippet(body: string, query: string, windowSize = 80): string {
  const q = query.trim()
  if (!q) return ''
  const lower = body.toLowerCase()
  const idx = lower.indexOf(q.toLowerCase())
  const start = Math.max(0, idx - Math.floor(windowSize / 3))
  const end = Math.min(body.length, start + windowSize)
  return `${start > 0 ? '…' : ''}${body.slice(start, end).trim()}${end < body.length ? '…' : ''}`
}

/**
 * Searches every page for `query`, matching titles, tags and body text
 * (case-insensitive substring). Results are ranked with title matches first,
 * then tag matches, then body matches — most recently updated within each tier.
 */
export function searchPages(query: string, pages: Page[], paths: Map<string, string>): SearchResult[] {
  const q = query.trim().toLowerCase()
  if (!q) return []

  const results: SearchResult[] = []

  for (const page of pages) {
    const titleMatch = page.title.toLowerCase().includes(q)
    const tagMatch = page.tags.some((tag) => tag.toLowerCase().includes(q))

    if (titleMatch) {
      results.push({ page, kind: 'title', path: paths.get(page.id) ?? '', snippet: '' })
      continue
    }
    if (tagMatch) {
      results.push({ page, kind: 'tag', path: paths.get(page.id) ?? '', snippet: '' })
      continue
    }

    let body = ''
    try {
      body = extractDocText(JSON.parse(page.content))
    } catch {
      body = ''
    }
    if (body.toLowerCase().includes(q)) {
      results.push({
        page,
        kind: 'body',
        path: paths.get(page.id) ?? '',
        snippet: buildSnippet(body, q),
      })
    }
  }

  const recency = (a: SearchResult, b: SearchResult) => b.page.updatedAt - a.page.updatedAt
  const title = results.filter((r) => r.kind === 'title').sort(recency)
  const tags = results.filter((r) => r.kind === 'tag').sort(recency)
  const body = results.filter((r) => r.kind === 'body').sort(recency)
  return [...title, ...tags, ...body]
}

export type { HighlightMatch as Highlight }