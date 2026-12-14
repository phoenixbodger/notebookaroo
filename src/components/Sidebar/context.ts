import { createContext, useContext } from 'react'
import type { MutableRefObject } from 'react'
import type { DragPayload, NodeKind, TreeNode } from '../../types'

export interface SidebarDrag extends DragPayload {
  /** ids of the dragged node and all of its descendants (used to reject invalid drops) */
  descendants: Set<string>
}

export interface MenuState {
  x: number
  y: number
  node: TreeNode
  /** 'context' = full right-click menu; 'add' = the "+" options menu */
  mode: 'context' | 'add'
}

export interface MoveDialogState {
  node: TreeNode
  mode: 'move' | 'copy'
}

export interface SidebarContextValue {
  drag: SidebarDrag | null
  startDrag: (payload: DragPayload, descendants: Set<string>) => void
  endDrag: () => void
  editing: { kind: NodeKind; id: string } | null
  setEditing: (edit: { kind: NodeKind; id: string } | null) => void
  menu: MenuState | null
  openMenu: (x: number, y: number, node: TreeNode, nativeEvent: MouseEvent) => void
  /** Opens the "+" options menu (what can be added under `node`). */
  openAddMenu: (x: number, y: number, node: TreeNode, nativeEvent: MouseEvent) => void
  closeMenu: () => void
  /** The currently-open move/copy destination picker, if any. */
  moveDialog: MoveDialogState | null
  openMoveDialog: (node: TreeNode, mode: 'move' | 'copy') => void
  closeMoveDialog: () => void
  /** the native event that opened the current context menu (to ignore on close) */
  openEventRef: MutableRefObject<MouseEvent | null>
  /** the live sidebar tree-filter query ('' when inactive) */
  filter: string
}

export const SidebarContext = createContext<SidebarContextValue | null>(null)

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext)
  if (!ctx) throw new Error('useSidebar must be used within the Sidebar')
  return ctx
}
