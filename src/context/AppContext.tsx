import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import type { AppData, ContainerTarget, CreateParent, DragPayload, NodeKind, TreeNode } from '../types'
import { db, seedIfEmpty } from '../services/db'
import {
  copyNode as copyNodeService,
  createNode as createNodeService,
  deleteNode as deleteNodeService,
  deleteTag as deleteTagService,
  moveNode as moveNodeService,
  removeTagFromPage as removeTagFromPageService,
  renameNode as renameNodeService,
  renameTag as renameTagService,
  savePageContent as savePageContentService,
} from '../services/storage'
import { buildTree, getAncestorIds } from '../utils/tree'
import { useHashRoute } from '../hooks/useHashRoute'
import { AppContext, type AppContextValue } from './context'

export function AppProvider({ children }: { children: ReactNode }) {
  const notebooks = useLiveQuery(() => db.notebooks.toArray(), [])
  const sectionGroups = useLiveQuery(() => db.sectionGroups.toArray(), [])
  const sections = useLiveQuery(() => db.sections.toArray(), [])
  const pages = useLiveQuery(() => db.pages.toArray(), [])

  const seededRef = useRef(false)
  useEffect(() => {
    if (notebooks && notebooks.length === 0 && !seededRef.current) {
      seededRef.current = true
      void seedIfEmpty()
    }
  }, [notebooks])

  const data = useMemo<AppData | null>(() => {
    if (!notebooks || !sectionGroups || !sections || !pages) return null
    return { notebooks, sectionGroups, sections, pages }
  }, [notebooks, sectionGroups, sections, pages])

  const tree = useMemo(() => (data ? buildTree(data) : []), [data])

  const [sidebarOpen, setSidebarOpen] = useState(false)

  const { route, navigate } = useHashRoute()
  // The currently-routed page id (only meaningful on the page route).
  const pageId = route.route === 'page' ? route.pageId : null

  // Ids we have navigated to but that may not be in the live-query data yet
  // (e.g. a page created through the sidebar moments before its row reached us).
  const pendingNavPagesRef = useRef<Set<string>>(new Set())

  // Wrap the router so any navigation also closes the mobile drawer (so the
  // chosen page is immediately visible full-width on phones). Newly created
  // pages are also remembered until their row reaches a data snapshot, so the
  // "routed page no longer exists" cleanup below does not race the creation.
  const navigateToPage = useCallback(
    (id: string | null) => {
      if (id) pendingNavPagesRef.current.add(id)
      navigate({ page: id })
      setSidebarOpen(false)
    },
    [navigate, setSidebarOpen],
  )

  const openTag = useCallback(
    (tag: string | null) => {
      navigate({ tag })
      setSidebarOpen(false)
    },
    [navigate, setSidebarOpen],
  )

  const openTagManager = useCallback(() => openTag(null), [openTag])

  const [selected, setSelected] = useState<{ kind: NodeKind; id: string } | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [editingNode, setEditingNode] = useState<{ kind: NodeKind; id: string } | null>(null)
  const [tagEditEpoch, setTagEditEpoch] = useState(0)
  const initializedRef = useRef(false)

  // If the viewport grows back to desktop size, the drawer is no longer needed.
  useEffect(() => {
    if (!window.matchMedia) return
    const mq = window.matchMedia('(min-width: 721px)')
    const onChange = () => {
      if (mq.matches) setSidebarOpen(false)
    }
    mq.addEventListener('change', onChange)
    onChange()
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (tree.length > 0 && !initializedRef.current) {
      initializedRef.current = true
      const ids = new Set<string>()
      const walk = (nodes: TreeNode[]) => {
        for (const node of nodes) {
          if (node.kind === 'notebook' || node.kind === 'sectionGroup') ids.add(node.id)
          walk(node.children)
        }
      }
      walk(tree)
      // oxlint-disable-next-line react/set-state-in-effect -- one-time default expansion
      setExpandedIds(ids)
    }
  }, [tree])

  const toggleExpanded = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const expandNode = useCallback((id: string) => {
    setExpandedIds((prev) => new Set(prev).add(id))
  }, [])

  const expandPath = useCallback(
    (id: string) => {
      const ancestors = getAncestorIds(tree, id)
      if (ancestors.length) {
        setExpandedIds((prev) => new Set([...prev, ...ancestors]))
      }
    },
    [tree],
  )

  // The routed page always wins over any locally-selected node.
  const selectedNode = useMemo(
    () => (pageId ? { kind: 'page' as const, id: pageId } : selected),
    [pageId, selected],
  )

  // Keep the tree expanded down to the routed page (syncs with the URL hash).
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- keep tree expanded along the routed page
    if (pageId) expandPath(pageId)
  }, [pageId, expandPath])

  const selectNode = useCallback(
    (kind: NodeKind, id: string) => {
      if (kind === 'page') {
        navigateToPage(id)
      } else {
        setSelected({ kind, id })
        navigateToPage(null)
      }
    },
    [navigateToPage],
  )

  // Drop pending-page tracking once the id has been confirmed by a data
  // snapshot, so deletion of a viewed page is still detected by the effect
  // just below.
  useEffect(() => {
    if (!data) return
    for (const id of pendingNavPagesRef.current) {
      if (data.pages.some((p) => p.id === id)) pendingNavPagesRef.current.delete(id)
    }
  }, [data])

  // If the routed page no longer exists (e.g. deleted), clear the route.
  useEffect(() => {
    if (pageId && data && !data.pages.some((p) => p.id === pageId) && !pendingNavPagesRef.current.has(pageId)) {
      navigateToPage(null)
    }
  }, [pageId, data, navigateToPage])

  const createNode = useCallback((kind: NodeKind, parent: CreateParent) => createNodeService(kind, parent), [])
  const renameNode = useCallback((kind: NodeKind, id: string, name: string) => renameNodeService(kind, id, name), [])
  const deleteNode = useCallback((kind: NodeKind, id: string) => deleteNodeService(kind, id), [])
  const moveNode = useCallback(
    (source: DragPayload, container: ContainerTarget, index: number) => moveNodeService(source, container, index),
    [],
  )
  const copyNode = useCallback(
    (kind: NodeKind, id: string, container: ContainerTarget) => copyNodeService(kind, id, container),
    [],
  )
  const savePageContent = useCallback((id: string, content: string) => savePageContentService(id, content), [])

  // Tag edits rewrite a page's stored content underneath it, so any editor
  // still mounted on an affected page must remount to pick up the fresh doc.
  const bumpForTagEdit = useCallback(
    (ids: string[]) => {
      if (pageId && ids.includes(pageId)) setTagEditEpoch((e) => e + 1)
    },
    [pageId],
  )

  const renameTag = useCallback(
    async (from: string, to: string) => {
      const affected = await renameTagService(from, to)
      bumpForTagEdit(affected)
      return affected
    },
    [bumpForTagEdit],
  )

  const deleteTag = useCallback(
    async (name: string) => {
      const affected = await deleteTagService(name)
      bumpForTagEdit(affected)
      return affected
    },
    [bumpForTagEdit],
  )

  const removeTagFromPage = useCallback(
    async (id: string, tag: string) => {
      await removeTagFromPageService(id, tag)
      if (id === pageId) setTagEditEpoch((e) => e + 1)
    },
    [pageId],
  )

  const value = useMemo<AppContextValue | null>(() => {
    if (!data) return null
    return {
      route,
      data,
      tree,
      selectedPageId: pageId,
      selectedNode,
      selectNode,
      navigateToPage,
      openTag,
      openTagManager,
      tagEditEpoch,
      expandedIds,
      toggleExpanded,
      expandNode,
      editingNode,
      setEditingNode,
      createNode,
      renameNode,
      deleteNode,
      moveNode,
      copyNode,
      savePageContent,
      renameTag,
      deleteTag,
      removeTagFromPage,
      sidebarOpen,
      setSidebarOpen,
    }
  }, [
    route,
    data,
    tree,
    pageId,
    selectedNode,
    selectNode,
    navigateToPage,
    openTag,
    openTagManager,
    tagEditEpoch,
    expandedIds,
    toggleExpanded,
    expandNode,
    editingNode,
    setEditingNode,
    createNode,
    renameNode,
    deleteNode,
    moveNode,
    copyNode,
    savePageContent,
    renameTag,
    deleteTag,
    removeTagFromPage,
    sidebarOpen,
    setSidebarOpen,
  ])

  if (!value) {
    return <div className="app-loading">Loading your notebooks…</div>
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}
