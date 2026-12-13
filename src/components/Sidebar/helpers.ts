import { BookOpen, Bookmark, FileText, Folder } from 'lucide-react'
import type { ComponentType } from 'react'
import type { ContainerTarget, NodeKind, TreeNode } from '../../types'
import type { SidebarDrag } from './context'

const PALETTE = ['#2f6fd0', '#e06c3a', '#2f9e6e', '#a855f7', '#d83a56', '#0e9aa7', '#c99a2e', '#3b82a0']

export function colorForId(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return PALETTE[hash % PALETTE.length]
}

export const NODE_ICONS: Record<NodeKind, ComponentType<{ size?: number | string; strokeWidth?: number | string }>> = {
  notebook: BookOpen,
  sectionGroup: Folder,
  section: Bookmark,
  page: FileText,
}

export function containerOf(node: TreeNode): ContainerTarget {
  return { type: node.kind, id: node.id }
}

/** Whether a dragged node may be dropped into the given container (reorder/move). */
export function canDropInContainer(drag: SidebarDrag, container: ContainerTarget): boolean {
  if (container.type === 'notebooks-root') return drag.kind === 'notebook'
  if (drag.id === container.id || drag.descendants.has(container.id)) return false
  if (container.type === 'notebook' || container.type === 'sectionGroup') {
    return drag.kind === 'sectionGroup' || drag.kind === 'section'
  }
  if (container.type === 'section' || container.type === 'page') {
    return drag.kind === 'page'
  }
  return false
}

/** Whether a dragged node may be dropped directly onto this node row (become its child). */
export function canDropOnNode(drag: SidebarDrag, node: TreeNode): boolean {
  if (drag.id === node.id || drag.descendants.has(node.id)) return false
  if (node.kind === 'notebook' || node.kind === 'sectionGroup') {
    return drag.kind === 'sectionGroup' || drag.kind === 'section'
  }
  return drag.kind === 'page'
}

/**
 * Whether a node may be moved or copied into the given container. For moves,
 * targeting the node itself or one of its descendants is forbidden; copies may
 * legally land inside their own descendants.
 */
export function canActOnContainer(
  kind: NodeKind,
  id: string,
  descendants: Set<string>,
  container: ContainerTarget,
  isCopy: boolean,
): boolean {
  if (container.type === 'notebooks-root') return kind === 'notebook'
  if (!isCopy && (id === container.id || descendants.has(container.id))) return false
  if (container.type === 'notebook' || container.type === 'sectionGroup') {
    return kind === 'sectionGroup' || kind === 'section'
  }
  if (container.type === 'section' || container.type === 'page') {
    return kind === 'page'
  }
  return false
}
