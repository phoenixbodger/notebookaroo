import type { TreeNode } from '../types'

/**
 * Resolves each page id to its "Notebook › Section" style breadcrumb trail.
 * Shared by the tag manager and the global search panel.
 */
export function buildPagePaths(tree: TreeNode[]): Map<string, string> {
  const map = new Map<string, string>()
  const walk = (nodes: TreeNode[], trail: string[]) => {
    for (const node of nodes) {
      if (node.kind === 'page') map.set(node.id, trail.join(' › '))
      walk(node.children, [...trail, node.name])
    }
  }
  walk(tree, [])
  return map
}