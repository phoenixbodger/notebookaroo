import { createContext } from 'react'
import type { AppData, ContainerTarget, CreateParent, DragPayload, NodeKind, TreeNode } from '../types'

export interface AppContextValue {
  data: AppData
  tree: TreeNode[]
  selectedPageId: string | null
  selectedNode: { kind: NodeKind; id: string } | null
  selectNode: (kind: NodeKind, id: string) => void
  navigateToPage: (id: string | null) => void
  expandedIds: Set<string>
  toggleExpanded: (id: string) => void
  expandNode: (id: string) => void
  editingNode: { kind: NodeKind; id: string } | null
  setEditingNode: (edit: { kind: NodeKind; id: string } | null) => void
  createNode: (kind: NodeKind, parent: CreateParent) => Promise<string>
  renameNode: (kind: NodeKind, id: string, name: string) => Promise<void>
  deleteNode: (kind: NodeKind, id: string) => Promise<void>
  moveNode: (source: DragPayload, container: ContainerTarget, index: number) => Promise<void>
  copyNode: (kind: NodeKind, id: string, container: ContainerTarget) => Promise<string>
  savePageContent: (id: string, content: string) => Promise<void>
  /** whether the mobile off-canvas sidebar drawer is open */
  sidebarOpen: boolean
  setSidebarOpen: (open: boolean) => void
}

export const AppContext = createContext<AppContextValue | null>(null)
