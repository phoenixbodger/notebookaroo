import { useCallback, useEffect, useState } from 'react'

export type Route =
  | { route: 'page'; pageId: string }
  | { route: 'tags'; tag: string | null }
  | { route: 'none' }

export interface Navigation {
  /** destination page id, or null to clear the page */
  page?: string | null
  /** non-null opens the tag index filtered to `tag`; null opens the bare index */
  tag?: string | null
}

function decodePart(encoded: string): string {
  try {
    return decodeURIComponent(encoded)
  } catch {
    return encoded
  }
}

function parseHash(): Route {
  const hash = window.location.hash
  const pageMatch = hash.match(/^#\/p\/([^/]+)/)
  if (pageMatch) {
    return { route: 'page', pageId: decodePart(pageMatch[1]) }
  }
  const tagMatch = hash.match(/^#\/tags(?:\/([^/]*))?/)
  if (tagMatch) {
    const tag = tagMatch[1] !== undefined ? decodePart(tagMatch[1]) || null : null
    return { route: 'tags', tag }
  }
  return { route: 'none' }
}

/**
 * Tiny hash-based router. The selected page and the tag-manager view are kept
 * in sync with the URL fragment (`#/p/<pageId>` and `#/tags/<tag>`) so they
 * survive refreshes and can be shared.
 */
export function useHashRoute(): {
  route: Route
  navigate: (nav: Navigation) => void
} {
  const [route, setRoute] = useState<Route>(() => parseHash())

  useEffect(() => {
    const onChange = () => setRoute(parseHash())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigate = useCallback((nav: Navigation) => {
    let target = '#'
    if (nav.tag !== undefined) {
      target = nav.tag ? `#/tags/${encodeURIComponent(nav.tag)}` : '#/tags'
    } else if (nav.page !== undefined) {
      target = nav.page ? `#/p/${encodeURIComponent(nav.page)}` : '#'
    }
    if (window.location.hash !== target) {
      window.location.hash = target
    }
    setRoute(parseHash())
  }, [])

  return { route, navigate }
}
