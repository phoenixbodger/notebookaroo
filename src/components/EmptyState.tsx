import { Plus } from 'lucide-react'
import { useApp } from '../context/useApp'
import { findTreeNode } from '../utils/tree'

export function EmptyState() {
  const { tree, data, selectedNode, createNode, navigateToPage, setEditingNode } = useApp()

  if (tree.length === 0) {
    return (
      <div className="empty-state">
        <h2>Create your first notebook</h2>
        <p>Notebooks hold section groups, sections and pages — just like OneNote.</p>
        <button
          type="button"
          className="btn-primary"
          onClick={() => {
            void createNode('notebook', { type: 'root' }).then((id) => {
              setEditingNode({ kind: 'notebook', id })
            })
          }}
        >
          <Plus size={16} />
          New Notebook
        </button>
      </div>
    )
  }

  const selected = selectedNode ? findTreeNode(tree, selectedNode.id) : null

  if (selected && selected.kind !== 'page') {
    const createPage = async () => {
      if (selected.kind === 'section') {
        const pageId = await createNode('page', { type: 'section', id: selected.id })
        navigateToPage(pageId)
      } else {
        const sectionId = await createNode('section', { type: selected.kind, id: selected.id })
        const pageId = await createNode('page', { type: 'section', id: sectionId })
        navigateToPage(pageId)
      }
    }
    return (
      <div className="empty-state">
        <h2>{selected.name}</h2>
        <p>This {selected.kind} doesn't have a page selected yet.</p>
        <button type="button" className="btn-primary" onClick={() => void createPage()}>
          <Plus size={16} />
          {selected.kind === 'section' ? 'New Page' : 'New Section + Page'}
        </button>
      </div>
    )
  }

  const firstPage = data.pages.length > 0 ? data.pages[0] : null

  return (
    <div className="empty-state">
      <h2>Welcome to Notebookaroo</h2>
      <p>Pick a page from the sidebar or open the first page to start writing.</p>
      {firstPage && (
        <button type="button" className="btn-primary" onClick={() => navigateToPage(firstPage.id)}>
          Open your notes
        </button>
      )}
    </div>
  )
}
