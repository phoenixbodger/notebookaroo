import { useCallback, useEffect, useMemo } from 'react'
import { ArrowRightLeft, Copy, X } from 'lucide-react'
import { useApp } from '../../context/useApp'
import type { ContainerTarget, TreeNode } from '../../types'
import { collectDescendantIds } from '../../utils/tree'
import { canActOnContainer, containerOf } from './helpers'
import { useSidebar } from './context'

interface Destination {
  container: ContainerTarget
  name: string
  depth: number
}

interface MoveDialogProps {
  node: TreeNode
  mode: 'move' | 'copy'
}

export function MoveDialog({ node, mode }: MoveDialogProps) {
  const { tree, moveNode, copyNode, expandNode } = useApp()
  const { closeMoveDialog } = useSidebar()

  const descendants = useMemo(() => collectDescendantIds(node), [node])

  const destinations = useMemo<Destination[]>(() => {
    const rows: Destination[] = []
    const isCopy = mode === 'copy'
    if (canActOnContainer(node.kind, node.id, descendants, { type: 'notebooks-root' }, isCopy)) {
      rows.push({ container: { type: 'notebooks-root' }, name: 'Top level (notebooks)', depth: 0 })
    }
    const walk = (nodes: TreeNode[], depth: number) => {
      for (const nb of nodes) {
        const c = containerOf(nb)
        if (canActOnContainer(node.kind, node.id, descendants, c, isCopy)) {
          rows.push({ container: c, name: nb.name, depth })
        }
        walk(nb.children, depth + 1)
      }
    }
    walk(tree, 0)
    return rows
  }, [tree, node, descendants, mode])

  // Close on Escape.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMoveDialog()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeMoveDialog])

  const handlePick = useCallback(
    (dest: Destination) => {
      const source = { kind: node.kind, id: node.id }
      if (mode === 'move') {
        void moveNode(source, dest.container, Number.MAX_SAFE_INTEGER)
        if (dest.container.type !== 'notebooks-root') expandNode(dest.container.id)
      } else {
        void copyNode(source.kind, source.id, dest.container)
        if (dest.container.type !== 'notebooks-root') expandNode(dest.container.id)
      }
      closeMoveDialog()
    },
    [node, mode, moveNode, copyNode, expandNode, closeMoveDialog],
  )

  const Icon = mode === 'move' ? ArrowRightLeft : Copy

  return (
    <div className="move-dialog-overlay" onClick={closeMoveDialog}>
      <div className="move-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="move-dialog-header">
          <span className="move-dialog-title">
            <Icon size={15} />
            {mode === 'move' ? `Move "${node.name}" to…` : `Copy "${node.name}" to…`}
          </span>
          <button
            type="button"
            className="icon-btn"
            title="Close"
            aria-label="Close"
            onClick={closeMoveDialog}
          >
            <X size={16} />
          </button>
        </div>
        {destinations.length === 0 ? (
          <p className="move-dialog-empty">No valid destinations.</p>
        ) : (
          <div className="move-dialog-list">
            {destinations.map((dest) => (
              <button
                key={
                  dest.container.type === 'notebooks-root'
                    ? 'notebooks-root'
                    : `${dest.container.type}:${dest.container.id}`
                }
                type="button"
                className="move-dialog-item"
                style={{ '--dl-indent': dest.depth } as React.CSSProperties}
                onClick={() => handlePick(dest)}
              >
                <span className="move-dialog-item-name">{dest.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}