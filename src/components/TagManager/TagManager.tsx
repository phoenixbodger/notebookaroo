import { useMemo, useState } from 'react'
import { Hash, Pencil, Search, Trash2, X } from 'lucide-react'
import { useApp } from '../../context/useApp'
import { normalizeTagName } from '../../services/storage'
import { buildPagePaths } from '../../utils/paths'

interface TagRow {
  name: string
  count: number
}

export function TagManager() {
  const {
    data,
    tree,
    route,
    navigateToPage,
    openTag,
    renameTag,
    deleteTag,
    removeTagFromPage,
  } = useApp()
  const [query, setQuery] = useState('')

  const selectedTag = route.route === 'tags' ? route.tag : null

  const allTags = useMemo<TagRow[]>(() => {
    const counts = new Map<string, number>()
    for (const page of data.pages) {
      for (const tag of page.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }, [data.pages])

  const paths = useMemo(() => buildPagePaths(tree), [tree])

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allTags
    return allTags.filter((t) => t.name.includes(q))
  }, [allTags, query])

  const selectedExists = selectedTag ? allTags.some((t) => t.name === selectedTag) : false
  const activeTag = selectedExists ? selectedTag : null

  const pagesWithTag = useMemo(() => {
    if (!activeTag) return []
    return data.pages
      .filter((p) => p.tags.includes(activeTag))
      .sort((a, b) => a.title.localeCompare(b.title))
  }, [data.pages, activeTag])

  const handleRename = (from: string) => {
    const input = window.prompt(`Rename #${from} to:`, from)
    if (input === null) return
    const to = normalizeTagName(input)
    if (!to) {
      window.alert('Tag names must start with a letter and may contain letters, numbers, _ and -.')
      return
    }
    if (to === from) return
    void renameTag(from, to).then(() => openTag(to))
  }

  const handleDelete = (name: string) => {
    if (!window.confirm(`Delete the tag #${name} from every note?`)) return
    void deleteTag(name).then(() => {
      if (selectedTag === name) openTag(null)
    })
  }

  const handleRemoveFromPage = (pageId: string, tag: string) => {
    void removeTagFromPage(pageId, tag)
  }

  return (
    <div className="tag-manager">
      <div className="tag-manager-side">
        <div className="tag-manager-title">
          <Hash size={15} />
          Tags
        </div>
        <div className="tag-search">
          <Search size={14} />
          <input
            type="text"
            placeholder="Filter tags…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="tag-list">
          {filteredTags.length === 0 ? (
            <p className="tag-list-empty">
              {query ? 'No matching tags.' : 'No tags yet. Type a #hashtag in any note to create one.'}
            </p>
          ) : (
            filteredTags.map((tag) => (
              <div
                key={tag.name}
                className={`tag-row${tag.name === activeTag ? ' active' : ''}`}
                onClick={() => openTag(tag.name)}
              >
                <span className="tag-pill">#{tag.name}</span>
                <span className="tag-count">{tag.count}</span>
                <span className="tag-actions" onClick={(e) => e.stopPropagation()}>
                  <button type="button" title="Rename tag" aria-label={`Rename #${tag.name}`} onClick={() => handleRename(tag.name)}>
                    <Pencil size={13} />
                  </button>
                  <button
                    type="button"
                    className="danger"
                    title="Delete tag from every note"
                    aria-label={`Delete #${tag.name}`}
                    onClick={() => handleDelete(tag.name)}
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="tag-manager-main">
        {activeTag ? (
          <>
            <div className="tag-manager-heading">
              <span className="tag-pill tag-pill-big">#{activeTag}</span>
              <span className="tag-result-count">
                {pagesWithTag.length} {pagesWithTag.length === 1 ? 'page' : 'pages'}
              </span>
            </div>
            {pagesWithTag.length === 0 ? (
              <p className="tag-list-empty">No pages use this tag yet.</p>
            ) : (
              <div className="tag-page-list">
                {pagesWithTag.map((page) => (
                  <div key={page.id} className="tag-page-row">
                    <button type="button" className="tag-page-open" onClick={() => navigateToPage(page.id)}>
                      <span className="tag-page-title">{page.title || 'Untitled page'}</span>
                      {paths.get(page.id) && <span className="tag-page-path">{paths.get(page.id)}</span>}
                    </button>
                    <button
                      type="button"
                      className="tag-page-remove"
                      title={`Remove #${activeTag} from this page`}
                      aria-label={`Remove #${activeTag} from ${page.title}`}
                      onClick={() => handleRemoveFromPage(page.id, activeTag)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="tag-manager-empty">
            <Hash size={28} />
            <p>Select a tag to view its pages, or type a <code>#hashtag</code> in any note to create a new one.</p>
          </div>
        )}
      </div>
    </div>
  )
}

