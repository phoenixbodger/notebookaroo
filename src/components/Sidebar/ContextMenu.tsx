import { useEffect, useRef, useState } from 'react'
import { FilePlus, FolderPlus, Pencil, Plus, Trash2 } from 'lucide-react'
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
  const { createNode, renameNode, deleteNode, expandNode } = useApp()
  const { setEditing } = useSidebar()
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
  const items = buildItems(node, {
    createNode,
    renameNode,
    deleteNode,
    expandNode,
    setEditing,
  })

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
}

type ChildParent = { type: NodeKind; id: string }

function buildItems(node: TreeNode, actions: MenuActions): (MenuItem | null)[] {
  const items: (MenuItem | null)[] = []
  const { createNode, expandNode, setEditing } = actions

  const addChild = (kind: NodeKind, parent: ChildParent, label: string, icon: React.ReactNode) => {
    items.push({
      label,
      icon,
      onSelect: () => {
        void (async () => {
          const id = await createNode(kind, parent)
          expandNode(parent.id)
          setEditing({ kind, id })
        })()
      },
    })
  }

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
