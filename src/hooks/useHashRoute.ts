import { useCallback, useEffect, useState } from 'react'

function parseHash(): string | null {
  const match = window.location.hash.match(/^#\/p\/([^/]+)/)
  return match ? decodeURIComponent(match[1]) : null
}

/**
 * Tiny hash-based router. The selected page is kept in sync with the URL
 * fragment (e.g. `#/p/<pageId>`) so it survives refreshes and can be shared.
 */
export function useHashRoute(): {
  pageId: string | null
  navigateToPage: (id: string | null) => void
} {
  const [pageId, setPageId] = useState<string | null>(() => parseHash())

  useEffect(() => {
    const onChange = () => setPageId(parseHash())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])

  const navigateToPage = useCallback((id: string | null) => {
    const target = id ? `#/p/${encodeURIComponent(id)}` : '#'
    if (window.location.hash !== target) {
      window.location.hash = target
    }
    setPageId(id)
  }, [])

  return { pageId, navigateToPage }
}
