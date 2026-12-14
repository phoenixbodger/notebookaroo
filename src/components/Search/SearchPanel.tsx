import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, Hash, Search, SearchX, X } from 'lucide-react'
import { useApp } from '../../context/useApp'
import { createDebouncer } from '../../utils/debounce'
import { buildPagePaths } from '../../utils/paths'
import { highlightText, searchPages } from '../../utils/search'
import type { SearchResult } from '../../utils/search'

const KIND_LABEL: Record<SearchResult['kind'], string> = {
  title: 'Title',
  tag: 'Tag',
  body: 'Content',
}

interface SearchPanelProps {
  open: boolean
  onClose: () => void
}

/** Highlights each matching part of a string with <mark> around the query. */
function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlightText(text, query).map((part, i) =>
        part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>,
      )}
    </>
  )
}

export function SearchPanel({ open, onClose }: SearchPanelProps) {
  const { data, tree, navigateToPage } = useApp()
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  const debouncedSet = useMemo(
    () => createDebouncer((value: string) => setDebounced(value), 120),
    [],
  )

  const paths = useMemo(() => buildPagePaths(tree), [tree])
  const results = useMemo(
    () => searchPages(debounced, data.pages, paths),
    [debounced, data.pages, paths],
  )

  // Reset highlighted navigation whenever the active query changes.
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- re-anchor the active row on a new query
    setActiveIndex(0)
  }, [debounced])

  // Focus the input and clear stale state whenever the panel opens.
  useEffect(() => {
    if (open) {
      // oxlint-disable-next-line react/set-state-in-effect -- reset state each time the panel reopens
      setQuery('')
      debouncedSet.cancel()
      setDebounced('')
      requestAnimationFrame(() => inputRef.current?.focus())
    }
  }, [open, debouncedSet])

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      // The button that toggles this panel lives in the same wrapper as the
      // panel, so use the wrapper as the "inside" boundary to avoid the toggle's
      // pointerdown being mistaken for an outside click.
      const container = panelRef.current?.parentElement ?? panelRef.current
      if (container && !container.contains(e.target as Node)) onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  // Keep the highlighted result scrolled into view as the user navigates.
  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [activeIndex])

  if (!open) return null

  const q = query.trim()
  const input = debounced.trim()
  const shown = query.trim() === debounced.trim() ? results : []

  const openResult = (result: SearchResult) => {
    navigateToPage(result.page.id)
    onClose()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      if (shown[activeIndex]) {
        e.preventDefault()
        openResult(shown[activeIndex])
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((i) => Math.min(i + 1, Math.max(shown.length - 1, 0)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((i) => Math.max(i - 1, 0))
    }
  }

  const hasQuery = q.length > 0
  const isLoaded = query.trim() === debounced.trim()

  return (
    <div className="search-panel" ref={panelRef}>
      <div className="search-input-row">
        <Search size={16} className="search-input-icon" />
        <input
          ref={inputRef}
          className="search-input"
          type="text"
          placeholder="Search pages, notes and tags…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            debouncedSet(e.target.value)
          }}
          onKeyDown={onKeyDown}
        />
        {q && (
          <button type="button" className="search-clear" title="Clear" onClick={() => setQuery('')}>
            <X size={15} />
          </button>
        )}
      </div>

      <div className="search-results-wrap">
        {!hasQuery ? (
          <div className="search-empty">
            <Search size={26} />
            <p>Type to search across every notebook, section, page and tag.</p>
          </div>
        ) : !isLoaded ? (
          <div className="search-empty">
            <p>Searching…</p>
          </div>
        ) : shown.length === 0 ? (
          <div className="search-empty">
            <SearchX size={26} />
            <p>
              No pages match <strong>“{q}”</strong>.
            </p>
          </div>
        ) : (
          <ul className="search-results" ref={listRef} role="listbox">
            {shown.map((result, i) => (
              <li key={result.page.id}>
                <button
                  type="button"
                  className={`search-result${i === activeIndex ? ' active' : ''}`}
                  data-active={i === activeIndex}
                  onMouseEnter={() => setActiveIndex(i)}
                  onClick={() => openResult(result)}
                >
                  <span className="search-result-icon">
                    <FileText size={16} />
                  </span>
                  <span className="search-result-main">
                    <span className="search-result-title">
                      <Marked text={result.page.title || 'Untitled page'} query={input} />
                    </span>
                    <span className="search-result-meta">
                      {result.path && <span className="search-result-path">{result.path}</span>}
                      <span className={`search-result-kind kind-${result.kind}`}>
                        <Hash size={11} /> {KIND_LABEL[result.kind]}
                      </span>
                    </span>
                    {result.snippet && (
                      <span className="search-result-snippet">
                        <Marked text={result.snippet} query={input} />
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}