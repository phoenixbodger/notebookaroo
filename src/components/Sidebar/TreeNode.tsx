import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { useApp } from '../../context/useApp'
import type { CreateParent, NodeKind, TreeNode as TreeNodeType } from '../../types'
import { collectDescendantIds } from '../../utils/tree'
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
  const { expandedIds, toggleExpanded, expandNode, selectNode, selectedNode, createNode, renameNode, moveNode } = app
  const { drag, startDrag, endDrag, editing, setEditing, openMenu } = sidebar

  const [dragOver, setDragOver] = useState(false)
  const [name, setName] = useState(node.name)
  const inputRef = useRef<HTMLInputElement>(null)
  const cancelRef = useRef(false)

  const expanded = expandedIds.has(node.id)
  const hasChildren = node.children.length > 0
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

  const handleAdd = useCallback(
    async (e: React.MouseEvent) => {
      e.stopPropagation()
      if (node.kind === 'notebook' || node.kind === 'sectionGroup') expandNode(node.id)
      const kind: NodeKind = node.kind === 'section' || node.kind === 'page' ? 'page' : 'section'
      const parent: CreateParent =
        node.kind === 'page'
          ? { type: 'page', id: node.id }
          : node.kind === 'section'
            ? { type: 'section', id: node.id }
            : node.kind === 'sectionGroup'
              ? { type: 'sectionGroup', id: node.id }
              : { type: 'notebook', id: node.id }
      const id = await createNode(kind, parent)
      setEditing({ kind, id })
    },
    [node.kind, node.id, createNode, setEditing, expandNode],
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

  const childLabel =
    node.kind === 'notebook' || node.kind === 'sectionGroup'
      ? 'Section'
      : node.kind === 'section'
        ? 'Page'
        : 'Sub-page'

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
            {node.name}
          </span>
        )}
        <button
          type="button"
          className="add-btn"
          title={`New ${childLabel}`}
          onClick={(e) => void handleAdd(e)}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <Plus size={13} />
        </button>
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

