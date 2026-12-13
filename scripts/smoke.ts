/* Data-layer smoke test: exercises seeding, CRUD, moves and cascade deletes
 * against a fake IndexedDB. Run with `npm run test:smoke`. */
import 'fake-indexeddb/auto'
import { db, seedIfEmpty } from '../src/services/db'
import {
  createNode,
  deleteNode,
  exportAll,
  importAll,
  moveNode,
  renameNode,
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

  console.log(failures === 0 ? '\nALL TESTS PASSED ✓' : `\n${failures} TEST(S) FAILED ✗`)
  process.exit(failures === 0 ? 0 : 1)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
