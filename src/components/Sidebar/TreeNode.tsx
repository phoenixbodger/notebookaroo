import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, MoreHorizontal } from 'lucide-react'
import { useApp } from '../../context/useApp'
import type { TreeNode as TreeNodeType } from '../../types'
import { collectDescendantIds } from '../../utils/tree'
import { highlightText } from '../../utils/search'
import { useSidebar } from './context'
import { DropZone } from './DropZone'
import { NODE_ICONS, canDropOnNode, colorForId, containerOf } from './helpers'

interface TreeNodeProps {
  node: TreeNodeType
  depth: number
}

export function TreeNode({ node, depth }: TreeNodeProps) {
  const app = useApp()
  const sidebar = useSidebar()
  const { expandedIds, toggleExpanded, expandNode, selectNode, selectedNode, renameNode, moveNode } = app
  const { drag, startDrag, endDrag, editing, setEditing, openMenu, filter } = sidebar

  const [dragOver, setDragOver] = useState(false)
  const [name, setName] = useState(node.name)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef(false)

  const isFiltering = filter.trim().length > 0
  const hasChildren = node.children.length > 0
  const expanded = isFiltering ? hasChildren : expandedIds.has(node.id)
  const isEditing = editing?.kind === node.kind && editing.id === node.id
  const isSelected = selectedNode?.kind === node.kind && selectedNode.id === node.id
  const Icon = NODE_ICONS[node.kind]

  useEffect(() => {
    if (isEditing) {
      // oxlint-disable-next-line react/set-state-in-effect -- prepare the input for inline rename
      setName(node.name)
      cancelRef.current = false
      const raf = requestAnimationFrame(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      })
      return () => cancelAnimationFrame(raf)
    }
  }, [isEditing, node.name])

  const handleClick = useCallback(() => {
    selectNode(node.kind, node.id)
  }, [node, selectNode])

  const handleOpenMenu = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation()
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
      openMenu(rect.right - 4, rect.bottom + 2, node, e.nativeEvent)
    },
    [node, openMenu],
  )

  const handleDragStart = useCallback(
    (e: React.DragEvent) => {
      if (isEditing) {
        e.preventDefault()
        return
      }
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: node.kind, id: node.id }))
      e.dataTransfer.effectAllowed = 'move'
      startDrag({ kind: node.kind, id: node.id }, collectDescendantIds(node))
    },
    [node, isEditing, startDrag],
  )

  const handleDragOver = useCallback(
    (e: React.DragEvent) => {
      if (!drag || !canDropOnNode(drag, node)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setDragOver(true)
    },
    [drag, node],
  )

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      setDragOver(false)
      if (!drag || !canDropOnNode(drag, node)) return
      void moveNode({ kind: drag.kind, id: drag.id }, containerOf(node), node.children.length)
      expandNode(node.id)
      endDrag()
    },
    [drag, node, moveNode, expandNode, endDrag],
  )

  const commitName = useCallback(() => {
    if (!isEditing || cancelRef.current) return
    const trimmed = name.trim()
    if (trimmed && trimmed !== node.name) void renameNode(node.kind, node.id, trimmed)
    setEditing(null)
  }, [isEditing, name, node, renameNode, setEditing])

  return (
    <>
      <div
        className={`tree-node${isSelected ? ' selected' : ''}${dragOver ? ' drop-target' : ''}`}
        style={{ '--indent': depth } as React.CSSProperties}
        draggable={!isEditing}
        onDragStart={handleDragStart}
        onDragEnd={endDrag}
        onDragOver={handleDragOver}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={handleClick}
        onDoubleClick={() => {
          if (hasChildren) toggleExpanded(node.id)
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          openMenu(e.clientX, e.clientY, node, e.nativeEvent)
        }}
      >
        {hasChildren ? (
          <button
            type="button"
            className="chevron"
            title={expanded ? 'Collapse' : 'Expand'}
            onClick={(e) => {
              e.stopPropagation()
              toggleExpanded(node.id)
            }}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <span className="chevron-spacer" />
        )}
        <span className="node-icon" style={node.kind === 'notebook' ? { color: colorForId(node.id) } : undefined}>
          <Icon size={15} />
        </span>
        {isEditing ? (
          <input
            ref={inputRef}
            className="node-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                commitName()
              } else if (e.key === 'Escape') {
                cancelRef.current = true
                setEditing(null)
              }
            }}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span className="node-name" title={node.name}>
            {isFiltering ? (
              highlightText(node.name, filter.trim()).map((part, i) =>
                part.match ? (
                  <mark key={i} className="tree-hit">
                    {part.text}
                  </mark>
                ) : (
                  <span key={i}>{part.text}</span>
                ),
              )
            ) : (
              node.name
            )}
          </span>
        )}
        {!isEditing && (
          <span
            className="node-actions"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="node-action"
              title="More options"
              aria-label="More options"
              aria-haspopup="menu"
              onClick={handleOpenMenu}
            >
              <MoreHorizontal size={14} />
            </button>
          </span>
        )}
      </div>
      {expanded && hasChildren && (
        <div className="tree-children">
          {node.children.map((child, i) => (
            <div className="tree-child" key={child.id}>
              <DropZone container={containerOf(node)} index={i} />
              <TreeNode node={child} depth={depth + 1} />
            </div>
          ))}
          <DropZone container={containerOf(node)} index={node.children.length} />
        </div>
      )}
    </>
  )
}

