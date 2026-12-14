export type NodeKind = 'notebook' | 'sectionGroup' | 'section' | 'page'

export interface Notebook {
  id: string
  name: string
  order: number
  createdAt: number
  updatedAt: number
}

export interface SectionGroup {
  id: string
  notebookId: string
  /** id of the parent section group, or null when the group lives directly inside a notebook */
  parentId: string | null
  name: string
  order: number
  createdAt: number
  updatedAt: number
}

export interface Section {
  id: string
  notebookId: string
  /** id of the parent section group, or null when the section lives directly inside a notebook */
  parentId: string | null
  name: string
  order: number
  createdAt: number
  updatedAt: number
}

export interface Page {
  id: string
  notebookId: string
  sectionId: string
  /** id of the parent page for sub-pages, or null for top-level pages in a section */
  parentPageId: string | null
  title: string
  /** TipTap document as a JSON string */
  content: string
  /** Derived from the content's `#hashtag`s. Normalized to lower-case, unique, sorted. */
  tags: string[]
  order: number
  createdAt: number
  updatedAt: number
}

export interface AppData {
  notebooks: Notebook[]
  sectionGroups: SectionGroup[]
  sections: Section[]
  pages: Page[]
}

/** A flattened, render-ready node of the navigation tree. */
export interface TreeNode {
  kind: NodeKind
  id: string
  name: string
  /** id of the parent tree node; notebooks have null */
  parentId: string | null
  notebookId: string
  /** only populated for pages */
  sectionId: string | null
  order: number
  children: TreeNode[]
}

/** Describes where a new node should be created. */
export type CreateParent =
  | { type: 'root' }
  | { type: 'notebook' | 'sectionGroup'; id: string }
  | { type: 'section' | 'page'; id: string }

/** Describes the container a dragged node is being dropped into. */
export type ContainerTarget =
  | { type: 'notebooks-root' }
  | { type: 'notebook' | 'sectionGroup' | 'section' | 'page'; id: string }

/** Payload attached to a drag operation. */
export interface DragPayload {
  kind: NodeKind
  id: string
}
