import { useEffect, useRef, useState } from 'react'
import { ArrowRightLeft, Copy, FilePlus, FolderPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useApp } from '../../context/useApp'
import type { CreateParent, NodeKind, TreeNode } from '../../types'
import { useSidebar } from './context'

interface MenuItem {
  label: string
  icon: React.ReactNode
  danger?: boolean
  onSelect: () => void
}

export function ContextMenu() {
  const { menu, closeMenu, openEventRef } = useSidebar()
  const { createNode, renameNode, deleteNode, expandNode, navigateToPage } = useApp()
  const { setEditing, openMoveDialog } = useSidebar()
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })

  useEffect(() => {
    if (!menu) return
    const onClose = (e: Event) => {
      // Ignore the exact contextmenu event that opened the menu (still bubbling).
      if (e === openEventRef.current) return
      closeMenu()
    }
    window.addEventListener('click', onClose)
    window.addEventListener('scroll', onClose, true)
    window.addEventListener('contextmenu', onClose)
    window.addEventListener('resize', onClose)
    return () => {
      window.removeEventListener('click', onClose)
      window.removeEventListener('scroll', onClose, true)
      window.removeEventListener('contextmenu', onClose)
      window.removeEventListener('resize', onClose)
    }
  }, [menu, closeMenu, openEventRef])

  useEffect(() => {
    if (!menu || !ref.current) return
    const rect = ref.current.getBoundingClientRect()
    // oxlint-disable-next-line react/set-state-in-effect -- clamp the menu to the viewport after measuring
    setPos({
      x: Math.max(8, Math.min(menu.x, window.innerWidth - rect.width - 8)),
      y: Math.max(8, Math.min(menu.y, window.innerHeight - rect.height - 8)),
    })
  }, [menu])

  if (!menu) return null

  const node = menu.node
  const actions = {
    createNode,
    renameNode,
    deleteNode,
    expandNode,
    setEditing,
    navigateToPage,
    openMoveDialog,
  }
  const items = menu.mode === 'add' ? buildAddItems(node, actions) : buildItems(node, actions)

  return (
    <div
      ref={ref}
      className="context-menu"
      style={{ left: pos.x, top: pos.y }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {items.map((item, i) =>
        item === null ? (
          <div key={`sep-${i}`} className="context-menu-sep" />
        ) : (
          <button
            key={item.label}
            type="button"
            className={`context-menu-item${item.danger ? ' danger' : ''}`}
            onClick={() => {
              item.onSelect()
              closeMenu()
            }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ),
      )}
    </div>
  )
}

interface MenuActions {
  createNode: (kind: NodeKind, parent: CreateParent) => Promise<string>
  renameNode: (kind: NodeKind, id: string, name: string) => Promise<void>
  deleteNode: (kind: NodeKind, id: string) => Promise<void>
  expandNode: (id: string) => void
  setEditing: (edit: { kind: NodeKind; id: string } | null) => void
  navigateToPage: (id: string | null) => void
  openMoveDialog: (node: TreeNode, mode: 'move' | 'copy') => void
}

type ChildParent = { type: NodeKind; id: string }

/**
 * Returns an `addChild(kind, parent, label, icon)` helper bound to the given
 * item list. Items create a child, expand its new parent and either open the
 * page in the editor (pages) or start an inline rename (everything else).
 */
function makeAddChild(actions: MenuActions, items: (MenuItem | null)[]) {
  const { createNode, expandNode, setEditing, navigateToPage } = actions
  return (kind: NodeKind, parent: ChildParent, label: string, icon: React.ReactNode) => {
    items.push({
      label,
      icon,
      onSelect: () => {
        void (async () => {
          const id = await createNode(kind, parent)
          expandNode(parent.id)
          // Pages open in the editor immediately; other node kinds start an inline rename.
          if (kind === 'page') navigateToPage(id)
          else setEditing({ kind, id })
        })()
      },
    })
  }
}

/** Items shown by the "+" button: only the add-child options for this node. */
function buildAddItems(node: TreeNode, actions: MenuActions): MenuItem[] {
  const items: MenuItem[] = []
  const addChild = makeAddChild(actions, items)

  if (node.kind === 'notebook' || node.kind === 'sectionGroup') {
    addChild('section', { type: node.kind, id: node.id }, 'New Section', <Plus size={14} />)
    addChild('sectionGroup', { type: node.kind, id: node.id }, 'New Section Group', <FolderPlus size={14} />)
  } else if (node.kind === 'section') {
    addChild('page', { type: 'section', id: node.id }, 'New Page', <FilePlus size={14} />)
  } else {
    addChild('page', { type: 'page', id: node.id }, 'New Sub-page', <FilePlus size={14} />)
  }
  return items
}

function buildItems(node: TreeNode, actions: MenuActions): (MenuItem | null)[] {
  const items: (MenuItem | null)[] = []
  const { setEditing } = actions
  const addChild = makeAddChild(actions, items)

  if (node.kind === 'notebook' || node.kind === 'sectionGroup') {
    addChild('section', { type: node.kind, id: node.id }, 'New Section', <Plus size={14} />)
    addChild('sectionGroup', { type: node.kind, id: node.id }, 'New Section Group', <FolderPlus size={14} />)
  } else if (node.kind === 'section') {
    addChild('page', { type: 'section', id: node.id }, 'New Page', <FilePlus size={14} />)
  } else {
    addChild('page', { type: 'page', id: node.id }, 'New Sub-page', <FilePlus size={14} />)
  }

  items.push(null)
  items.push({
    label: 'Move…',
    icon: <ArrowRightLeft size={14} />,
    onSelect: () => actions.openMoveDialog(node, 'move'),
  })
  items.push({
    label: 'Copy…',
    icon: <Copy size={14} />,
    onSelect: () => actions.openMoveDialog(node, 'copy'),
  })
  items.push(null)
  items.push({
    label: 'Rename',
    icon: <Pencil size={14} />,
    onSelect: () => setEditing({ kind: node.kind, id: node.id }),
  })
  items.push({
    label: 'Delete',
    icon: <Trash2 size={14} />,
    danger: true,
    onSelect: () => {
      if (window.confirm(`Delete "${node.name}" and everything inside it?`)) {
        void actions.deleteNode(node.kind, node.id)
      }
    },
  })
  return items
}
