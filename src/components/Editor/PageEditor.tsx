import { useEffect, useMemo, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import { useApp } from '../../context/useApp'
import type { Page } from '../../types'
import { createDebouncer } from '../../utils/debounce'
import { emptyDoc } from '../../services/db'
import { buildExtensions } from './extensions'
import { Toolbar } from './Toolbar'

interface PageEditorProps {
  page: Page
}

/** A single page editor. Remounts via a `key` when the user switches pages. */
export function PageEditor({ page }: PageEditorProps) {
  const { savePageContent, renameNode, openTag } = useApp()
  const [title, setTitle] = useState(page.title)

  const debouncedSave = useMemo(
    () => createDebouncer((id: string, content: string) => void savePageContent(id, content), 400),
    [savePageContent],
  )

  useEffect(() => {
    const flush = () => debouncedSave.flush()
    window.addEventListener('beforeunload', flush)
    return () => {
      flush()
      window.removeEventListener('beforeunload', flush)
    }
  }, [debouncedSave])

  const editor = useEditor({
    extensions: buildExtensions(),
    content: parseContent(page.content),
    onUpdate: ({ editor: ed }) => {
      debouncedSave(page.id, JSON.stringify(ed.getJSON()))
    },
    editorProps: {
      attributes: { class: 'tiptap-editor' },
      handleClick: (_view, _pos, event) => {
        const target = (event.target as HTMLElement | null)?.closest?.('.hashtag') as HTMLElement | null
        const tag = target?.dataset?.tag
        if (tag) {
          openTag(tag)
          return true
        }
        return false
      },
    },
  })

  const commitTitle = () => {
    const trimmed = title.trim()
    if (trimmed && trimmed !== page.title) void renameNode('page', page.id, trimmed)
    else if (!trimmed) setTitle(page.title)
  }

  return (
    <div className="editor-wrap">
      <Toolbar editor={editor} />
      <div className="editor-scroll">
        <div className="editor-page">
          <input
            className="page-title-input"
            value={title}
            placeholder="Page title"
            onChange={(e) => setTitle(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                e.currentTarget.blur()
              }
            }}
          />
          <div className="editor-body">
            <EditorContent editor={editor} />
          </div>
        </div>
      </div>
    </div>
  )
}

function parseContent(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as { type?: string }
    if (parsed && parsed.type === 'doc') return parsed as unknown as Record<string, unknown>
  } catch {
    // fall through to an empty document
  }
  return JSON.parse(emptyDoc()) as Record<string, unknown>
}
