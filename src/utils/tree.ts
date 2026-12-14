import type { AppData, NodeKind, Page, Section, SectionGroup, TreeNode } from '../types'

function byOrder<T extends { order: number }>(a: T, b: T): number {
  return a.order - b.order
}

function sortByOrder<T extends { order: number }>(items: T[]): T[] {
  return [...items].sort(byOrder)
}

function sectionToNode(section: Section): TreeNode {
  return {
    kind: 'section',
    id: section.id,
    name: section.name,
    parentId: section.parentId,
    notebookId: section.notebookId,
    sectionId: section.id,
    order: section.order,
    children: [],
  }
}

function groupToNode(group: SectionGroup): TreeNode {
  return {
    kind: 'sectionGroup',
    id: group.id,
    name: group.name,
    parentId: group.parentId,
    notebookId: group.notebookId,
    sectionId: null,
    order: group.order,
    children: [],
  }
}

function pageToNode(page: Page): TreeNode {
  return {
    kind: 'page',
    id: page.id,
    name: page.title || 'Untitled page',
    parentId: page.parentPageId,
    notebookId: page.notebookId,
    sectionId: page.sectionId,
    order: page.order,
    children: [],
  }
}

/** Builds the full notebook → section group → section → page tree from flat tables. */
export function buildTree(data: AppData): TreeNode[] {
  const { notebooks, sectionGroups, sections, pages } = data

  const groupsByParent = new Map<string | null, SectionGroup[]>()
  for (const g of sectionGroups) {
    const arr = groupsByParent.get(g.parentId) ?? []
    arr.push(g)
    groupsByParent.set(g.parentId, arr)
  }

  const sectionsByParent = new Map<string | null, Section[]>()
  for (const s of sections) {
    const arr = sectionsByParent.get(s.parentId) ?? []
    arr.push(s)
    sectionsByParent.set(s.parentId, arr)
  }

  const pagesByContainer = new Map<string, Page[]>()
  for (const p of pages) {
    const key = `${p.sectionId}::${p.parentPageId ?? ''}`
    const arr = pagesByContainer.get(key) ?? []
    arr.push(p)
    pagesByContainer.set(key, arr)
  }

  const buildPage = (page: Page): TreeNode => {
    const node = pageToNode(page)
    const subpages = pagesByContainer.get(`${page.sectionId}::${page.id}`) ?? []
    node.children = sortByOrder(subpages.map(buildPage))
    return node
  }

  const buildSection = (section: Section): TreeNode => {
    const node = sectionToNode(section)
    const topLevel = pagesByContainer.get(`${section.id}::`) ?? []
    node.children = sortByOrder(topLevel.map(buildPage))
    return node
  }

  const buildGroup = (group: SectionGroup): TreeNode => {
    const node = groupToNode(group)
    const nestedGroups = groupsByParent.get(group.id) ?? []
    const nestedSections = sectionsByParent.get(group.id) ?? []
    node.children = sortByOrder([
      ...nestedGroups.map(buildGroup),
      ...nestedSections.map(buildSection),
    ])
    return node
  }

  const trees: TreeNode[] = []
  for (const nb of sortByOrder(notebooks)) {
    const rootGroups = (groupsByParent.get(null) ?? []).filter((g) => g.notebookId === nb.id)
    const rootSections = (sectionsByParent.get(null) ?? []).filter((s) => s.notebookId === nb.id)
    trees.push({
      kind: 'notebook',
      id: nb.id,
      name: nb.name,
      parentId: null,
      notebookId: nb.id,
      sectionId: null,
      order: nb.order,
      children: sortByOrder([...rootGroups.map(buildGroup), ...rootSections.map(buildSection)]),
    })
  }

  return trees
}

/** Walks the tree and returns the ids of all ancestors of `nodeId` (excluding the node itself). */
export function getAncestorIds(tree: TreeNode[], nodeId: string): string[] {
  const ancestors: string[] = []

  const walk = (nodes: TreeNode[], trail: string[]): boolean => {
    for (const node of nodes) {
      if (node.id === nodeId) {
        ancestors.push(...trail)
        return true
      }
      if (walk(node.children, [...trail, node.id])) return true
    }
    return false
  }

  walk(tree, [])
  return ancestors
}

/** Returns the ids of `node` and all of its descendants. */
export function collectDescendantIds(node: TreeNode): Set<string> {
  const ids = new Set<string>()
  const walk = (n: TreeNode) => {
    ids.add(n.id)
    for (const child of n.children) walk(child)
  }
  walk(node)
  return ids
}

/** Finds a tree node by id. */
export function findTreeNode(tree: TreeNode[], nodeId: string): TreeNode | null {
  for (const node of tree) {
    if (node.id === nodeId) return node
    const found = findTreeNode(node.children, nodeId)
    if (found) return found
  }
  return null
}

/** Finds the id of the parent node of the given node id. */
export function getParentId(tree: TreeNode[], nodeId: string): string | null {
  for (const node of tree) {
    if (node.id === nodeId) return node.parentId
    const found = getParentId(node.children, nodeId)
    if (found !== null) return found
  }
  return null
}

export interface NodeInfo {
  kind: NodeKind
  id: string
  parentId: string | null
  notebookId: string
}

/**
 * Returns a pruned copy of `tree` containing only nodes whose `name` matches
 * `query` (case-insensitive) plus every ancestor along their path, so matching
 * notebooks/sections/pages keep their context. When `query` is empty the
 * original tree is returned unchanged.
 */
export function filterTree(tree: TreeNode[], query: string): TreeNode[] {
  const q = query.trim().toLowerCase()
  if (!q) return tree

  const keep = (node: TreeNode): TreeNode | null => {
    const selfMatch = node.name.toLowerCase().includes(q)
    let hasMatch = selfMatch
    const children: TreeNode[] = []
    for (const child of node.children) {
      const kept = keep(child)
      if (kept) {
        children.push(kept)
        hasMatch = true
      }
    }
    if (!hasMatch) return null
    return { ...node, children }
  }

  const result: TreeNode[] = []
  for (const nb of tree) {
    const kept = keep(nb)
    if (kept) result.push(kept)
  }
  return result
}

/** Resolves a node id to its kind, parent and notebook ids. */
export function findNodeInfo(tree: TreeNode[], nodeId: string): NodeInfo | null {
  for (const node of tree) {
    if (node.id === nodeId) {
      return {
        kind: node.kind,
        id: node.id,
        parentId: node.parentId,
        notebookId: node.notebookId,
      }
    }
    const found = findNodeInfo(node.children, nodeId)
    if (found) return found
  }
  return null
}
