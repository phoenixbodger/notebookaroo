/* Data-layer smoke test: exercises seeding, CRUD, moves and cascade deletes
 * against a fake IndexedDB. Run with `npm run test:smoke`. */
import 'fake-indexeddb/auto'
import { db, seedIfEmpty } from '../src/services/db'
import type { AppData } from '../src/types'
import { buildPagePaths } from '../src/utils/paths'
import { searchPages } from '../src/utils/search'
import { buildTree, filterTree } from '../src/utils/tree'
import {
  copyNode,
  createNode,
  deleteNode,
  deleteTag,
  exportAll,
  importAll,
  moveNode,
  removeTagFromPage,
  renameNode,
  renameTag,
  savePageContent,
} from '../src/services/storage'

let failures = 0

function assert(cond: boolean, msg: string): void {
  if (cond) console.log(`  ✓ ${msg}`)
  else {
    failures++
    console.error(`  ✗ ${msg}`)
  }
}

async function run(): Promise<void> {
  await db.delete()
  await db.open()
  await seedIfEmpty()

  const notebooks = await db.notebooks.toArray()
  assert(notebooks.length === 1, 'seed created 1 notebook')

  const seededPages = await db.pages.toArray()
  assert(seededPages.length === 4, `seed created 4 pages (got ${seededPages.length})`)

  const allSections = await db.sections.toArray()
  const welcome = allSections.find((s) => s.name === 'Welcome')
  assert(Boolean(welcome), 'seed created Welcome section')

  const meeting = allSections.find((s) => s.name === 'Meeting Notes')
  assert(Boolean(meeting), 'seed created Meeting Notes section under a group')

  // Create + save + rename a page
  const pageId = await createNode('page', { type: 'section', id: welcome.id })
  assert(Boolean(pageId), 'createNode(page) returns an id')
  await savePageContent(pageId, JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] }))
  assert((await db.pages.get(pageId))?.content.includes('paragraph'), 'savePageContent persisted')
  await renameNode('page', pageId, 'My Test Page')
  assert((await db.pages.get(pageId))?.title === 'My Test Page', 'renameNode updated the page title')

  // --- #hashtags & tag manager -------------------------------------------
  const seededWelcome = (await db.pages.toArray()).find((p) => p.title === 'Welcome to Notebookaroo')
  assert(
    seededWelcome && seededWelcome.tags.includes('ideas') && seededWelcome.tags.includes('priority'),
    'seed welcome page carries derived tags',
  )

  const tagPageId = await createNode('page', { type: 'section', id: welcome.id })
  const tagDoc = JSON.stringify({
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Plan #alpha and #beta now #Alpha.' }] },
    ],
  })
  await savePageContent(tagPageId, tagDoc)
  let tagPage = await db.pages.get(tagPageId)
  assert(
    tagPage && tagPage.tags.join(',') === 'alpha,beta',
    `savePageContent derives lower-cased, deduped tags from content (got ${tagPage?.tags.join(',')})`,
  )

  // Rename a tag: content tokens and the page's tag list both update.
  const renamedAffected = await renameTag('alpha', 'gamma')
  assert(renamedAffected.includes(tagPageId), 'renameTag returns the affected page ids')
  tagPage = await db.pages.get(tagPageId)
  assert(
    tagPage && tagPage.tags.join(',') === 'beta,gamma',
    `renameTag updates the page tag list (got ${tagPage?.tags.join(',')})`,
  )
  assert(
    tagPage && tagPage.content.includes('#gamma') && !tagPage.content.includes('#Alpha'),
    'renameTag rewrites content tokens (case-insensitive)',
  )

  // Delete a tag everywhere removes its tokens and tag-list entry.
  const deleteAffected = await deleteTag('beta')
  assert(deleteAffected.includes(tagPageId), 'deleteTag returns the affected page ids')
  tagPage = await db.pages.get(tagPageId)
  assert(
    tagPage && tagPage.tags.join(',') === 'gamma' && !tagPage.content.includes('#beta'),
    'deleteTag strips tokens and the tag-list entry',
  )

  // Remove a tag from one page.
  await removeTagFromPage(tagPageId, 'gamma')
  tagPage = await db.pages.get(tagPageId)
  assert(tagPage && tagPage.tags.length === 0, 'removeTagFromPage clears the tag from the page')

  // --- Global search + sidebar filter helpers ----------------------------  */
  const appData: AppData = {
    notebooks: await db.notebooks.toArray(),
    sectionGroups: await db.sectionGroups.toArray(),
    sections: await db.sections.toArray(),
    pages: await db.pages.toArray(),
  }
  const searchTree = buildTree(appData)
  const searchPaths = buildPagePaths(searchTree)
  const welcomed = appData.pages.find((p) => p.title === 'Welcome to Notebookaroo')

  // Title / body / tag searches all rank and return the matching page.
  const byTitle = searchPages('How to organize', appData.pages, searchPaths)
  assert(byTitle.length === 1 && byTitle[0].kind === 'title', 'searchPages finds a title match (ranked first)')
  const byBody = searchPages('keep things tidy', appData.pages, searchPaths)
  assert(byBody.length === 1 && byBody[0].kind === 'body' && byBody[0].snippet.length > 0, 'searchPages finds a body match with a snippet')
  if (welcomed) {
    const byTag = searchPages('ideas', appData.pages, searchPaths)
    assert(
      byTag.some((r) => r.page.id === welcomed.id && r.kind === 'tag'),
      'searchPages finds a tag match',
    )
  }
  assert(typeof searchPaths.get(welcomed?.id ?? '') === 'string', 'buildPagePaths provides a breadcrumb for a page')

  // filterTree keeps matching nodes plus their ancestors.
  const filtered = filterTree(searchTree, 'Meeting')
  const filteredIds = (() => {
    const ids: string[] = []
    const walk = (nodes: import('../src/types').TreeNode[]) =>
      nodes.forEach((n) => {
        ids.push(n.id)
        walk(n.children)
      })
    walk(filtered)
    return ids
  })()
  const templateGroup = appData.sectionGroups.find((g) => g.name === 'Templates')
  const meetingSection = appData.sections.find((s) => s.name === 'Meeting Notes')
  assert(
    templateGroup && filteredIds.includes(templateGroup.id) && meetingSection && filteredIds.includes(meetingSection.id),
    'filterTree keeps an ancestor (Templates group) alongside a matching section',
  )
  assert(
    !appData.sections.some((s) => s.name === 'Welcome' && filteredIds.includes(s.id)),
    'filterTree prunes non-matching branches',
  )

  // Create a section group and a sub-page
  const notebook = notebooks[0]
  const groupId = await createNode('sectionGroup', { type: 'notebook', id: notebook.id })
  assert(Boolean(groupId), 'createNode(sectionGroup) works')
  const subPageId = await createNode('page', { type: 'page', id: seededPages[0].id })
  const subPage = await db.pages.get(subPageId)
  assert(subPage?.parentPageId === seededPages[0].id, 'sub-page is parented correctly')

  // Move a page into another section, then reorder it to the end
  await moveNode({ kind: 'page', id: pageId }, { type: 'section', id: meeting.id }, 0)
  assert((await db.pages.get(pageId))?.sectionId === meeting.id, 'moveNode moved page to another section')
  await moveNode({ kind: 'page', id: pageId }, { type: 'section', id: meeting.id }, 5)
  const ordered = await db.pages.where('sectionId').equals(meeting.id).sortBy('order')
  assert(ordered[ordered.length - 1]?.id === pageId, 'moveNode reordered page to the end')

  // Delete page cascades to its sub-page
  await deleteNode('page', seededPages[0].id)
  assert(!(await db.pages.get(subPageId)), 'deleteNode(page) removed the sub-page too')

  // Delete notebook cascades everything beneath it
  await deleteNode('notebook', notebook.id)
  assert((await db.notebooks.count()) === 0, 'deleteNode(notebook) removed the notebook')
  assert((await db.sections.count()) === 0, 'deleteNode(notebook) removed sections')
  assert((await db.sectionGroups.count()) === 0, 'deleteNode(notebook) removed groups')
  assert((await db.pages.count()) === 0, 'deleteNode(notebook) removed pages')

  // Export / import round-trip
  await seedIfEmpty()
  const json = await exportAll()
  await deleteNode('notebook', (await db.notebooks.toArray())[0].id)
  await importAll(JSON.parse(json) as Parameters<typeof importAll>[0])
  assert((await db.notebooks.count()) === 1, 'importAll restored the notebook')
  assert((await db.pages.count()) === 4, 'importAll restored the pages')
  const importedTags = (await db.pages.toArray()).find((p) => p.title === 'Welcome to Notebookaroo')?.tags
  assert(importedTags?.includes('ideas'), 'importAll round-trips page tags')

  // --- Copy / move via the destination picker layer ------------------
  const nb2 = (await db.notebooks.toArray())[0]
  const secsAfterImport = await db.sections.toArray()
  const welcome2 = secsAfterImport.find((s) => s.name === 'Welcome')
  assert(Boolean(welcome2), 'Welcome section available after re-seed')
  const tmpl2 = (await db.sectionGroups.toArray()).find((g) => g.name === 'Templates')
  assert(Boolean(tmpl2), 'Templates group available after re-seed')
  const meeting2 = secsAfterImport.find((s) => s.name === 'Meeting Notes')
  assert(Boolean(meeting2), 'Meeting Notes section available after re-seed')

  // Copy a section (with all its pages) to the notebook root.
  const copiedSecId = await copyNode('section', welcome2.id, { type: 'notebook', id: nb2.id })
  const copiedSec = await db.sections.get(copiedSecId)
  assert(copiedSec?.name === 'Welcome (copy)', 'copyNode(section) created "<name> (copy)"')
  assert(copiedSec && copiedSec.parentId === null, 'copied section sits at the notebook root')
  const origPages2 = await db.pages.where('sectionId').equals(welcome2.id).toArray()
  const copPages2 = await db.pages.where('sectionId').equals(copiedSecId).toArray()
  assert(
    origPages2.length > 0 && copPages2.length === origPages2.length,
    'copyNode(section) duplicated every page inside it',
  )
  assert(
    copPages2.every((p) => p.notebookId === nb2.id && p.sectionId === copiedSecId),
    'copied pages point at the copied section and destination notebook',
  )
  assert(
    copPages2.some((p) => p.content === origPages2[0].content),
    'copied page content is preserved',
  )

  // Copy a section group that contains a section with a sub-page.
  const copiedGroupId = await copyNode('sectionGroup', tmpl2.id, { type: 'notebook', id: nb2.id })
  const copiedGroup = await db.sectionGroups.get(copiedGroupId)
  assert(copiedGroup?.name === 'Templates (copy)', 'copyNode(sectionGroup) created "<name> (copy)"')
  const copiedMeeting = (await db.sections.toArray()).find(
    (s) => s.parentId === copiedGroupId,
  )
  assert(Boolean(copiedMeeting), 'copied group contains its nested section')
  const copiedSubPages = copiedMeeting
    ? await db.pages.where('sectionId').equals(copiedMeeting.id).filter((p) => p.parentPageId !== null).toArray()
    : []
  assert(copiedSubPages.length === 1, 'copied group deep-copied the section sub-page too')

  // Copy a whole notebook with all descendants.
  const nbCountBefore = await db.notebooks.count()
  await copyNode('notebook', nb2.id, { type: 'notebooks-root' })
  const nbsAfter = await db.notebooks.toArray()
  assert(nbsAfter.length === nbCountBefore + 1, 'copyNode(notebook) duplicated the notebook')
  const copiedNb = nbsAfter.find((n) => n.name === `${nb2.name} (copy)`)
  assert(Boolean(copiedNb), 'copied notebook is named "<name> (copy)"')
  if (copiedNb) {
    const origNbPages = await db.pages.where('notebookId').equals(nb2.id).toArray()
    const copyNbPages = await db.pages.where('notebookId').equals(copiedNb.id).toArray()
    assert(
      copyNbPages.length === origNbPages.length && copyNbPages.every((p) => p.notebookId === copiedNb.id),
      'copied notebook contains the same number of pages, all pointing at the copy',
    )
  }

  // Cross-notebook move must sync descendant notebookIds (shouldn't even
  // be visible, but this guards the subtree fix).
  const nbC = await createNode('notebook', { type: 'root' })
  const welcomeNow = (await db.sections.toArray()).find((s) => s.name === 'Welcome')
  assert(Boolean(welcomeNow), 'original Welcome section still present for the move test')
  const welcomePagesBefore = welcomeNow
    ? await db.pages.where('sectionId').equals(welcomeNow.id).toArray()
    : []
  await moveNode({ kind: 'section', id: welcomeNow.id }, { type: 'notebook', id: nbC }, 0)
  const movedSec = await db.sections.get(welcomeNow.id)
  assert(movedSec?.notebookId === nbC, 'moveNode to another notebook updates the section notebookId')
  const movedPages = await db.pages.where('sectionId').equals(welcomeNow.id).toArray()
  assert(
    movedPages.length === welcomePagesBefore.length && movedPages.every((p) => p.notebookId === nbC),
    'moveNode across notebooks updates every descendant page notebookId',
  )

  console.log(failures === 0 ? '\nALL TESTS PASSED ✓' : `\n${failures} TEST(S) FAILED ✗`)
  process.exit(failures === 0 ? 0 : 1)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
