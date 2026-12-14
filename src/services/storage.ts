import type {
  AppData,
  ContainerTarget,
  CreateParent,
  DragPayload,
  NodeKind,
  Notebook,
  Page,
  Section,
  SectionGroup,
  TreeNode,
} from '../types'
import { uid } from '../utils/id'
import { buildTree, findTreeNode } from '../utils/tree'
import { extractTagsFromDoc, rewriteTagToken } from '../utils/tags'
import { db, emptyDoc } from './db'

const now = () => Date.now()

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n))
}

function maxOrder(items: { order: number }[]): number {
  return items.reduce((max, item) => Math.max(max, item.order), -1) + 1
}

function byOrder<T extends { order: number }>(a: T, b: T): number {
  return a.order - b.order
}

function sortedChildren(node: TreeNode): TreeNode[] {
  return [...node.children].sort(byOrder)
}

/** Creates a new node of the given kind inside `parent` and returns its id. */
export async function createNode(kind: NodeKind, parent: CreateParent): Promise<string> {
  const id = uid()
  const t = now()

  await db.transaction('rw', [db.notebooks, db.sectionGroups, db.sections, db.pages], async () => {
    if (kind === 'notebook') {
      const siblings = await db.notebooks.toArray()
      await db.notebooks.add({
        id,
        name: 'Untitled Notebook',
        order: maxOrder(siblings),
        createdAt: t,
        updatedAt: t,
      })
      return
    }

    if (kind === 'sectionGroup' || kind === 'section') {
      if (parent.type !== 'notebook' && parent.type !== 'sectionGroup') return
      const notebookId =
        parent.type === 'notebook' ? parent.id : (await db.sectionGroups.get(parent.id))!.notebookId
      const parentId = parent.type === 'notebook' ? null : parent.id
      const groups = await db.sectionGroups
        .where('notebookId')
        .equals(notebookId)
        .filter((g) => g.parentId === parentId)
        .toArray()
      const sections = await db.sections
        .where('notebookId')
        .equals(notebookId)
        .filter((s) => s.parentId === parentId)
        .toArray()
      const order = maxOrder([...groups, ...sections])
      if (kind === 'sectionGroup') {
        await db.sectionGroups.add({
          id,
          notebookId,
          parentId,
          name: 'Untitled Section Group',
          order,
          createdAt: t,
          updatedAt: t,
        })
      } else {
        await db.sections.add({
          id,
          notebookId,
          parentId,
          name: 'Untitled Section',
          order,
          createdAt: t,
          updatedAt: t,
        })
      }
      return
    }

    // page
    if (parent.type !== 'section' && parent.type !== 'page') return
    const parentPageId = parent.type === 'page' ? parent.id : null
    const sectionId = parent.type === 'page' ? (await db.pages.get(parent.id))!.sectionId : parent.id
    const section = (await db.sections.get(sectionId))!
    const siblings = await db.pages
      .where('sectionId')
      .equals(sectionId)
      .filter((p) => p.parentPageId === parentPageId)
      .toArray()
    await db.pages.add({
      id,
      notebookId: section.notebookId,
      sectionId,
      parentPageId,
      title: 'Untitled page',
      content: emptyDoc(),
      tags: [],
      order: maxOrder(siblings),
      createdAt: t,
      updatedAt: t,
    })
  })

  return id
}

/** Renames a notebook / section group / section (uses the title for pages). */
export async function renameNode(kind: NodeKind, id: string, name: string): Promise<void> {
  const t = now()
  const trimmed = name.trim()
  if (!trimmed) return
  if (kind === 'notebook') await db.notebooks.update(id, { name: trimmed, updatedAt: t })
  else if (kind === 'sectionGroup') await db.sectionGroups.update(id, { name: trimmed, updatedAt: t })
  else if (kind === 'section') await db.sections.update(id, { name: trimmed, updatedAt: t })
  else await db.pages.update(id, { title: trimmed, updatedAt: t })
}

async function descendantGroupIds(rootId: string): Promise<string[]> {
  const all = [rootId]
  const queue = [rootId]
  while (queue.length) {
    const pid = queue.shift()!
    const kids = await db.sectionGroups.where('parentId').equals(pid).toArray()
    for (const kid of kids) {
      all.push(kid.id)
      queue.push(kid.id)
    }
  }
  return all
}

async function collectPages(
  sectionId: string,
  parentPageId: string | null,
  out: string[],
): Promise<void> {
  const kids = await db.pages
    .where('sectionId')
    .equals(sectionId)
    .filter((p) => p.parentPageId === parentPageId)
    .toArray()
  for (const kid of kids) {
    out.push(kid.id)
    await collectPages(sectionId, kid.id, out)
  }
}

async function descendantPageIds(rootPageId: string): Promise<string[]> {
  const all = [rootPageId]
  const queue = [rootPageId]
  while (queue.length) {
    const pid = queue.shift()!
    const kids = await db.pages.where('parentPageId').equals(pid).toArray()
    for (const kid of kids) {
      all.push(kid.id)
      queue.push(kid.id)
    }
  }
  return all
}

/** Deletes a node and everything beneath it (cascade delete). */
export async function deleteNode(kind: NodeKind, id: string): Promise<void> {
  await db.transaction('rw', [db.notebooks, db.sectionGroups, db.sections, db.pages], async () => {
    if (kind === 'notebook') {
      const groups = await db.sectionGroups.where('notebookId').equals(id).toArray()
      const sections = await db.sections.where('notebookId').equals(id).toArray()
      const pages = await db.pages.where('notebookId').equals(id).toArray()
      await db.pages.bulkDelete(pages.map((p) => p.id))
      await db.sections.bulkDelete(sections.map((s) => s.id))
      await db.sectionGroups.bulkDelete(groups.map((g) => g.id))
      await db.notebooks.delete(id)
    } else if (kind === 'sectionGroup') {
      const groupIds = await descendantGroupIds(id)
      const sectionIds: string[] = []
      for (const gid of groupIds) {
        const secs = await db.sections.where('parentId').equals(gid).toArray()
        sectionIds.push(...secs.map((s) => s.id))
      }
      const pageIds: string[] = []
      for (const sid of sectionIds) await collectPages(sid, null, pageIds)
      await db.pages.bulkDelete(pageIds)
      await db.sections.bulkDelete(sectionIds)
      await db.sectionGroups.bulkDelete(groupIds)
    } else if (kind === 'section') {
      const pageIds: string[] = []
      await collectPages(id, null, pageIds)
      await db.pages.bulkDelete(pageIds)
      await db.sections.delete(id)
    } else {
      const pageIds = await descendantPageIds(id)
      await db.pages.bulkDelete(pageIds)
    }
  })
}

/** Saves a page's TipTap JSON content, re-deriving its tags from the document. */
export async function savePageContent(id: string, content: string): Promise<void> {
  await db.pages.update(id, { content, tags: extractTagsFromDoc(content), updatedAt: now() })
}

/** Normalizes and validates a tag name supplied by the tag manager. */
export function normalizeTagName(input: string): string {
  const name = input.trim().toLowerCase()
  return /^#?\p{L}[\p{L}\p{N}_-]*$/u.test(name) ? name.replace(/^#/, '') : ''
}

/**
 * Renames a tag on every page that uses it, rewriting the hashtag tokens in the
 * stored content so the page's own tag list stays in sync. Returns the ids of
 * all affected pages.
 */
export async function renameTag(from: string, to: string): Promise<string[]> {
  const source = from.toLowerCase()
  const target = to.toLowerCase()
  if (!source || !target || source === target) return []
  return updateTagOnPages(source, target)
}

/**
 * Deletes a tag from every page, removing its hashtag tokens from the stored
 * content. Returns the ids of all affected pages.
 */
export async function deleteTag(name: string): Promise<string[]> {
  const tag = name.toLowerCase()
  if (!tag) return []
  return updateTagOnPages(tag, null)
}

/** Removes a single tag from one page, stripping its tokens from the content. */
export async function removeTagFromPage(pageId: string, tag: string): Promise<void> {
  const page = await db.pages.get(pageId)
  if (!page) return
  const updated = rewriteTagToken(page.content, tag.toLowerCase(), null)
  await db.pages.update(pageId, {
    content: updated,
    tags: extractTagsFromDoc(updated),
    updatedAt: now(),
  })
}

async function updateTagOnPages(from: string, to: string | null): Promise<string[]> {
  const t = now()
  const pageIds: string[] = []
  const pages = await db.pages.where('tags').equals(from).toArray()
  const updates: Page[] = []
  for (const page of pages) {
    const updatedContent = rewriteTagToken(page.content, from, to)
    if (updatedContent === page.content) continue
    updates.push({
      ...page,
      content: updatedContent,
      tags: extractTagsFromDoc(updatedContent),
      updatedAt: t,
    })
    pageIds.push(page.id)
  }
  if (updates.length) await db.pages.bulkPut(updates)
  return pageIds
}

/**
 * Moves a node into `container` at the given 0-based index.
 * Used by drag & drop for both reordering and moving between parents.
 */
export async function moveNode(
  source: DragPayload,
  container: ContainerTarget,
  index: number,
): Promise<void> {
  await db.transaction('rw', [db.notebooks, db.sectionGroups, db.sections, db.pages], async () => {
    if (source.kind === 'notebook') {
      if (container.type !== 'notebooks-root') return
      const list = await db.notebooks.orderBy('order').toArray()
      const record = list.find((n) => n.id === source.id)
      if (!record) return
      const rest = list.filter((n) => n.id !== source.id)
      const pos = clamp(index, 0, rest.length)
      const reordered = [...rest.slice(0, pos), record, ...rest.slice(pos)]
      const t = now()
      reordered.forEach((nb, i) => {
        nb.order = i
        nb.updatedAt = t
      })
      await db.notebooks.bulkPut(reordered)
      return
    }

    if (source.kind === 'sectionGroup' || source.kind === 'section') {
      if (container.type !== 'notebook' && container.type !== 'sectionGroup') return

      let notebookId: string
      let parentId: string | null
      if (container.type === 'notebook') {
        notebookId = container.id
        parentId = null
      } else {
        const group = await db.sectionGroups.get(container.id)
        if (!group) return
        notebookId = group.notebookId
        parentId = container.id
      }

      const groups = await db.sectionGroups
        .where('notebookId')
        .equals(notebookId)
        .filter((g) => g.parentId === parentId)
        .toArray()
      const sections = await db.sections
        .where('notebookId')
        .equals(notebookId)
        .filter((s) => s.parentId === parentId)
        .toArray()

      type Mixed = { kind: 'sectionGroup' | 'section'; rec: SectionGroup | Section }
      const merged: Mixed[] = [
        ...groups.map((g): Mixed => ({ kind: 'sectionGroup', rec: g })),
        ...sections.map((s): Mixed => ({ kind: 'section', rec: s })),
      ].sort((a, b) => a.rec.order - b.rec.order)

      let sourceItem: Mixed | null = merged.find((m) => m.rec.id === source.id) ?? null
      if (!sourceItem) {
        if (source.kind === 'sectionGroup') {
          const rec = await db.sectionGroups.get(source.id)
          if (!rec) return
          sourceItem = { kind: 'sectionGroup', rec }
        } else {
          const rec = await db.sections.get(source.id)
          if (!rec) return
          sourceItem = { kind: 'section', rec }
        }
      }

      const rest = merged.filter((m) => m.rec.id !== source.id)
      const pos = clamp(index, 0, rest.length)
      const reordered = [...rest.slice(0, pos), sourceItem, ...rest.slice(pos)]

      const t = now()
      const groupsToPut: SectionGroup[] = []
      const sectionsToPut: Section[] = []
      reordered.forEach((item, i) => {
        item.rec.order = i
        item.rec.updatedAt = t
        if (item.kind === 'sectionGroup') groupsToPut.push(item.rec as SectionGroup)
        else sectionsToPut.push(item.rec as Section)
      })

      const sourceRec = sourceItem.rec
      sourceRec.parentId = parentId
      sourceRec.notebookId = notebookId
      sourceRec.updatedAt = t

      await db.sectionGroups.bulkPut(groupsToPut)
      await db.sections.bulkPut(sectionsToPut)

      // Re-parented the subtree but the destination may be in another notebook.
      // Keep every descendant's notebookId in sync so the subtree doesn't end
      // up referencing its old notebook.
      if (source.kind === 'sectionGroup') {
        const groupIds = await descendantGroupIds(source.id)
        const sectionsToFix: Section[] = []
        for (const gid of groupIds) {
          const secs = await db.sections.where('parentId').equals(gid).toArray()
          sectionsToFix.push(...secs)
        }
        const groupsToFix = await db.sectionGroups.where('id').anyOf(groupIds).toArray()
        const pageIds: string[] = []
        for (const s of sectionsToFix) await collectPages(s.id, null, pageIds)
        const pagesToFix = await db.pages.where('id').anyOf(pageIds).toArray()
        groupsToFix.forEach((g) => {
          g.notebookId = notebookId
          g.updatedAt = t
        })
        sectionsToFix.forEach((s) => {
          s.notebookId = notebookId
          s.updatedAt = t
        })
        pagesToFix.forEach((p) => {
          p.notebookId = notebookId
          p.updatedAt = t
        })
        await db.sectionGroups.bulkPut(groupsToFix)
        await db.sections.bulkPut(sectionsToFix)
        await db.pages.bulkPut(pagesToFix)
      } else if (source.kind === 'section') {
        const pageIds: string[] = []
        await collectPages(source.id, null, pageIds)
        const pagesToFix = await db.pages.where('id').anyOf(pageIds).toArray()
        pagesToFix.forEach((p) => {
          p.notebookId = notebookId
          p.updatedAt = t
        })
        await db.pages.bulkPut(pagesToFix)
      }
      return
    }

    // pages
    if (container.type !== 'section' && container.type !== 'page') return

    let sectionId: string
    let notebookId: string
    let parentPageId: string | null
    if (container.type === 'section') {
      const section = await db.sections.get(container.id)
      if (!section) return
      sectionId = section.id
      notebookId = section.notebookId
      parentPageId = null
    } else {
      const page = await db.pages.get(container.id)
      if (!page) return
      sectionId = page.sectionId
      notebookId = page.notebookId
      parentPageId = page.id
    }

    const siblings = await db.pages
      .where('sectionId')
      .equals(sectionId)
      .filter((p) => p.parentPageId === parentPageId)
      .toArray()
    let sourceRec = siblings.find((p) => p.id === source.id) ?? null
    if (!sourceRec) {
      sourceRec = (await db.pages.get(source.id)) ?? null
      if (!sourceRec) return
    }

    const rest = siblings.filter((p) => p.id !== source.id)
    const pos = clamp(index, 0, rest.length)
    const reordered = [...rest.slice(0, pos), sourceRec, ...rest.slice(pos)]

    const t = now()
    reordered.forEach((p, i) => {
      p.order = i
      p.updatedAt = t
    })
    sourceRec.sectionId = sectionId
    sourceRec.parentPageId = parentPageId
    sourceRec.notebookId = notebookId
    sourceRec.updatedAt = t

    await db.pages.bulkPut(reordered)

    // If the page (and its sub-pages) landed in another notebook, sync every
    // descendant page's notebookId.
    const pageIds = await descendantPageIds(source.id)
    const pagesToFix = (await db.pages.where('id').anyOf(pageIds).toArray()).filter(
      (p) => p.id !== source.id,
    )
    pagesToFix.forEach((p) => {
      p.notebookId = notebookId
      p.updatedAt = t
    })
    if (pagesToFix.length) await db.pages.bulkPut(pagesToFix)
  })
}

/** Clones a section group and its whole subtree (nested groups + sections + pages). */
async function cloneSectionGroup(
  node: TreeNode,
  notebookId: string,
  parentId: string | null,
  order: number,
  name: string,
  t: number,
): Promise<string> {
  const id = uid()
  await db.sectionGroups.add({ id, notebookId, parentId, name, order, createdAt: t, updatedAt: t })
  const children = sortedChildren(node)
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (child.kind === 'sectionGroup') await cloneSectionGroup(child, notebookId, id, i, child.name, t)
    else await cloneSection(child, notebookId, id, i, child.name, t)
  }
  return id
}

/** Clones a section and all of its pages (with their sub-pages). */
async function cloneSection(
  node: TreeNode,
  notebookId: string,
  parentId: string | null,
  order: number,
  name: string,
  t: number,
): Promise<string> {
  const id = uid()
  await db.sections.add({ id, notebookId, parentId, name, order, createdAt: t, updatedAt: t })
  const children = sortedChildren(node)
  for (let i = 0; i < children.length; i++) {
    await clonePage(children[i], id, null, i, children[i].name, notebookId, t)
  }
  return id
}

/** Clones a page and its sub-pages, re-parenting into the given context. */
async function clonePage(
  node: TreeNode,
  sectionId: string,
  parentPageId: string | null,
  order: number,
  title: string,
  notebookId: string,
  t: number,
): Promise<string> {
  const original = (await db.pages.get(node.id))!
  const id = uid()
  await db.pages.add({
    id,
    notebookId,
    sectionId,
    parentPageId,
    title,
    content: original.content,
    tags: [...(original.tags ?? [])],
    order,
    createdAt: t,
    updatedAt: t,
  })
  const children = sortedChildren(node)
  for (let i = 0; i < children.length; i++) {
    await clonePage(children[i], sectionId, id, i, children[i].name, notebookId, t)
  }
  return id
}

/**
 * Copies a node and its entire subtree (deep copy with fresh ids) into
 * `container`, appended at the end of the destination's children. Returns the
 * id of the newly created root copy.
 */
export async function copyNode(
  kind: NodeKind,
  id: string,
  container: ContainerTarget,
): Promise<string> {
  const [notebooks, sectionGroups, sections, pages] = await Promise.all([
    db.notebooks.toArray(),
    db.sectionGroups.toArray(),
    db.sections.toArray(),
    db.pages.toArray(),
  ])
  const data: AppData = { notebooks, sectionGroups, sections, pages }
  const source = findTreeNode(buildTree(data), id)
  if (!source) return ''

  const t = now()
  const rootName = `${source.name} (copy)`

  return db.transaction('rw', [db.notebooks, db.sectionGroups, db.sections, db.pages], async () => {
    if (kind === 'notebook') {
      if (container.type !== 'notebooks-root') return ''
      const notebookId = uid()
      await db.notebooks.add({
        id: notebookId,
        name: rootName,
        order: maxOrder(notebooks),
        createdAt: t,
        updatedAt: t,
      })
      const children = sortedChildren(source)
      for (let i = 0; i < children.length; i++) {
        const child = children[i]
        if (child.kind === 'sectionGroup') await cloneSectionGroup(child, notebookId, null, i, child.name, t)
        else await cloneSection(child, notebookId, null, i, child.name, t)
      }
      return notebookId
    }

    if (kind === 'sectionGroup' || kind === 'section') {
      if (container.type !== 'notebook' && container.type !== 'sectionGroup') return ''

      let notebookId: string
      let parentId: string | null
      if (container.type === 'notebook') {
        notebookId = container.id
        parentId = null
      } else {
        const group = await db.sectionGroups.get(container.id)
        if (!group) return ''
        notebookId = group.notebookId
        parentId = container.id
      }

      const groups = await db.sectionGroups
        .where('notebookId')
        .equals(notebookId)
        .filter((g) => g.parentId === parentId)
        .toArray()
      const siblingSections = await db.sections
        .where('notebookId')
        .equals(notebookId)
        .filter((s) => s.parentId === parentId)
        .toArray()
      const order = maxOrder([...groups, ...siblingSections])

      const children = sortedChildren(source)
      if (kind === 'sectionGroup') {
        const gid = uid()
        await db.sectionGroups.add({ id: gid, notebookId, parentId, name: rootName, order, createdAt: t, updatedAt: t })
        for (let i = 0; i < children.length; i++) {
          const child = children[i]
          if (child.kind === 'sectionGroup') await cloneSectionGroup(child, notebookId, gid, i, child.name, t)
          else await cloneSection(child, notebookId, gid, i, child.name, t)
        }
        return gid
      }

      const sid = uid()
      await db.sections.add({ id: sid, notebookId, parentId, name: rootName, order, createdAt: t, updatedAt: t })
      for (let i = 0; i < children.length; i++) {
        await clonePage(children[i], sid, null, i, children[i].name, notebookId, t)
      }
      return sid
    }

    // page
    if (container.type !== 'section' && container.type !== 'page') return ''
    return copyPageInto(id, container, source, t, rootName)
  })
}

/** Copies a single page (with its sub-pages) into the given section/page container. */
async function copyPageInto(
  id: string,
  container: ContainerTarget,
  source: TreeNode,
  t: number,
  rootName: string,
): Promise<string> {
  let sectionId: string
  let parentPageId: string | null
  let notebookId: string
  if (container.type === 'section') {
    const section = await db.sections.get(container.id)
    if (!section) return ''
    sectionId = section.id
    notebookId = section.notebookId
    parentPageId = null
  } else if (container.type === 'page') {
    const page = await db.pages.get(container.id)
    if (!page) return ''
    sectionId = page.sectionId
    notebookId = page.notebookId
    parentPageId = page.id
  } else {
    return ''
  }

  const siblings = await db.pages
    .where('sectionId')
    .equals(sectionId)
    .filter((p) => p.parentPageId === parentPageId)
    .toArray()
  const order = maxOrder(siblings)
  const original = (await db.pages.get(id))!
  const pid = uid()
  await db.pages.add({
    id: pid,
    notebookId,
    sectionId,
    parentPageId,
    title: rootName,
    content: original.content,
    tags: [...(original.tags ?? [])],
    order,
    createdAt: t,
    updatedAt: t,
  })
  const children = sortedChildren(source)
  for (let i = 0; i < children.length; i++) {
    await clonePage(children[i], sectionId, pid, i, children[i].name, notebookId, t)
  }
  return pid
}

/** Exports the entire database as a JSON payload. */
export async function exportAll(): Promise<string> {
  const [notebooks, sectionGroups, sections, pages] = await Promise.all([
    db.notebooks.toArray(),
    db.sectionGroups.toArray(),
    db.sections.toArray(),
    db.pages.toArray(),
  ])
  return JSON.stringify(
    { app: 'notebookaroo', version: 1, notebooks, sectionGroups, sections, pages },
    null,
    2,
  )
}

export interface BackupPayload {
  app?: string
  version?: number
  notebooks?: Notebook[]
  sectionGroups?: SectionGroup[]
  sections?: Section[]
  pages?: Page[]
}

/** Replaces the database contents with the given backup payload. */
export async function importAll(payload: BackupPayload): Promise<void> {
  await db.transaction('rw', [db.notebooks, db.sectionGroups, db.sections, db.pages], async () => {
    await Promise.all([
      db.notebooks.clear(),
      db.sectionGroups.clear(),
      db.sections.clear(),
      db.pages.clear(),
    ])
    if (payload.notebooks?.length) await db.notebooks.bulkPut(payload.notebooks)
    if (payload.sectionGroups?.length) await db.sectionGroups.bulkPut(payload.sectionGroups)
    if (payload.sections?.length) await db.sections.bulkPut(payload.sections)
    if (payload.pages?.length) await db.pages.bulkPut(payload.pages)
  })
}


