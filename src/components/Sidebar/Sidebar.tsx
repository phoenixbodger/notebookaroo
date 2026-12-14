import { Fragment, useCallback, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useApp } from '../../context/useApp'
import type { DragPayload, TreeNode as TreeNodeType } from '../../types'
import { ContextMenu } from './ContextMenu'
import { MoveDialog } from './MoveDialog'
import { SidebarContext, type MenuState, type MoveDialogState, type SidebarDrag } from './context'
import { DropZone } from './DropZone'
import { TreeNode } from './TreeNode'
import { TreeFilter } from './TreeFilter'
import { filterTree } from '../../utils/tree'

export function Sidebar() {
  const { tree, createNode, editingNode, setEditingNode, sidebarOpen, setSidebarOpen } = useApp()
  const [filter, setFilter] = useState('')
  const [drag, setDrag] = useState<SidebarDrag | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [moveDialog, setMoveDialog] = useState<MoveDialogState | null>(null)
  const openEventRef = useRef<MouseEvent | null>(null)

  const visibleTree = useMemo(() => filterTree(tree, filter), [tree, filter])
  const isFiltering = filter.trim().length > 0

  const startDrag = useCallback((payload: DragPayload, descendants: Set<string>) => {
    setDrag({ ...payload, descendants })
  }, [])

  const endDrag = useCallback(() => setDrag(null), [])

  const openMenu = useCallback((x: number, y: number, node: TreeNodeType, nativeEvent: MouseEvent) => {
    openEventRef.current = nativeEvent
    setMenu({ x, y, node, mode: 'context' })
  }, [])

  const openAddMenu = useCallback((x: number, y: number, node: TreeNodeType, nativeEvent: MouseEvent) => {
    openEventRef.current = nativeEvent
    setMenu({ x, y, node, mode: 'add' })
  }, [])

  const closeMenu = useCallback(() => {
    openEventRef.current = null
    setMenu(null)
  }, [])

  const openMoveDialog = useCallback((node: TreeNodeType, mode: 'move' | 'copy') => {
    setMenu(null)
    setMoveDialog({ node, mode })
  }, [])

  const closeMoveDialog = useCallback(() => setMoveDialog(null), [])

  const handleNewNotebook = useCallback(async () => {
    const id = await createNode('notebook', { type: 'root' })
    setEditingNode({ kind: 'notebook', id })
    setSidebarOpen(false)
  }, [createNode, setEditingNode, setSidebarOpen])

  const value = useMemo(
    () => ({
      drag,
      startDrag,
      endDrag,
      editing: editingNode,
      setEditing: setEditingNode,
      menu,
      openMenu,
      openAddMenu,
      closeMenu,
      moveDialog,
      openMoveDialog,
      closeMoveDialog,
      openEventRef,
      filter,
    }),
    [
      drag,
      startDrag,
      endDrag,
      editingNode,
      setEditingNode,
      menu,
      openMenu,
      openAddMenu,
      closeMenu,
      moveDialog,
      openMoveDialog,
      closeMoveDialog,
      openEventRef,
      filter,
    ],
  )

  return (
    <SidebarContext.Provider value={value}>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar${sidebarOpen ? ' open' : ''}`}>
        <div className="sidebar-header">
          <span className="sidebar-title">Notebooks</span>
          <button type="button" className="icon-btn" title="New notebook" onClick={() => void handleNewNotebook()}>
            <Plus size={16} />
          </button>
        </div>
        <TreeFilter value={filter} onChange={setFilter} />
        <div className="sidebar-scroll">
          {tree.length === 0 ? (
            <div className="sidebar-empty">
              <p>No notebooks yet.</p>
              <button type="button" className="btn-primary" onClick={() => void handleNewNotebook()}>
                Create a notebook
              </button>
            </div>
          ) : isFiltering && visibleTree.length === 0 ? (
            <div className="sidebar-empty">
              <p>No items match “{filter.trim()}”.</p>
            </div>
          ) : (
            visibleTree.map((nb, i) => (
              <Fragment key={nb.id}>
                <DropZone container={{ type: 'notebooks-root' }} index={i} />
                <TreeNode node={nb} depth={0} />
              </Fragment>
            ))
          )}
          {visibleTree.length > 0 && <DropZone container={{ type: 'notebooks-root' }} index={visibleTree.length} />}
        </div>
      </aside>
      <ContextMenu />
      {moveDialog && <MoveDialog node={moveDialog.node} mode={moveDialog.mode} />}
    </SidebarContext.Provider>
  )
}
