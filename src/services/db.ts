import Dexie, { type Table } from 'dexie'
import type { Notebook, Page, Section, SectionGroup } from '../types'
import { uid } from '../utils/id'

export class NotebookarooDB extends Dexie {
  notebooks!: Table<Notebook, string>
  sectionGroups!: Table<SectionGroup, string>
  sections!: Table<Section, string>
  pages!: Table<Page, string>

  constructor() {
    super('notebookaroo')
    this.version(1).stores({
      notebooks: 'id, order, createdAt, updatedAt',
      sectionGroups: 'id, notebookId, parentId, order',
      sections: 'id, notebookId, parentId, order',
      pages: 'id, notebookId, sectionId, parentPageId, order, updatedAt',
    })
    this.version(2)
      .stores({
        notebooks: 'id, order, createdAt, updatedAt',
        sectionGroups: 'id, notebookId, parentId, order',
        sections: 'id, notebookId, parentId, order',
        pages: 'id, notebookId, sectionId, parentPageId, order, updatedAt, *tags',
      })
      .upgrade(async (tx) => {
        // Existing (v1) rows have no `tags`; default them to an empty list.
        const pages = await tx.table<Page>('pages').toArray()
        await tx
          .table<Page>('pages')
          .bulkPut(pages.map((p): Page => ({ ...p, tags: Array.isArray(p.tags) ? p.tags : [] })))
      })
  }
}

export const db = new NotebookarooDB()

export function emptyDoc(): string {
  return JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })
}

/** Inserts a small "getting started" notebook when the database is empty. */
export async function seedIfEmpty(): Promise<void> {
  const count = await db.notebooks.count()
  if (count > 0) return

  const t = Date.now()
  const nbId = uid()
  const sectionId = uid()
  const templateGroupId = uid()
  const meetingSectionId = uid()

  const welcomePage = uid()
  const organizePage = uid()
  const meetingPage = uid()
  const subPage = uid()

  await db.transaction(
    'rw',
    [db.notebooks, db.sectionGroups, db.sections, db.pages],
    async () => {
      await db.notebooks.add({
        id: nbId,
        name: 'Getting Started',
        order: 0,
        createdAt: t,
        updatedAt: t,
      })

      await db.sectionGroups.add({
        id: templateGroupId,
        notebookId: nbId,
        parentId: null,
        name: 'Templates',
        order: 1,
        createdAt: t,
        updatedAt: t,
      })

      await db.sections.bulkAdd([
        {
          id: sectionId,
          notebookId: nbId,
          parentId: null,
          name: 'Welcome',
          order: 0,
          createdAt: t,
          updatedAt: t,
        },
        {
          id: meetingSectionId,
          notebookId: nbId,
          parentId: templateGroupId,
          name: 'Meeting Notes',
          order: 0,
          createdAt: t,
          updatedAt: t,
        },
      ])

      await seedPages({
        nbId,
        sectionId,
        meetingSectionId,
        meetingPage,
        welcomePage,
        organizePage,
        subPage,
        t,
      })
    },
  )
}

interface SeedPageContext {
  nbId: string
  sectionId: string
  meetingSectionId: string
  meetingPage: string
  welcomePage: string
  organizePage: string
  subPage: string
  t: number
}

async function seedPages(ctx: SeedPageContext): Promise<void> {
  const { nbId, sectionId, meetingSectionId, meetingPage, welcomePage, organizePage, subPage, t } =
    ctx

  await db.pages.bulkAdd([
    {
      id: welcomePage,
      notebookId: nbId,
      sectionId,
      parentPageId: null,
      title: 'Welcome to Notebookaroo',
      order: 0,
      createdAt: t,
      updatedAt: t,
      content: JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 1 },
            content: [{ type: 'text', text: 'Welcome to Notebookaroo 🎉' }],
          },
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'This is a OneNote-style notebook app that runs entirely in your browser. All of your notes are stored offline in IndexedDB — nothing is ever sent to a server.',
              },
            ],
          },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'Organize your notes in ' },
              { type: 'text', marks: [{ type: 'bold' }], text: 'notebooks' },
              { type: 'text', text: ', ' },
              { type: 'text', marks: [{ type: 'bold' }], text: 'section groups' },
              { type: 'text', text: ', ' },
              { type: 'text', marks: [{ type: 'bold' }], text: 'sections' },
              { type: 'text', text: ' and ' },
              { type: 'text', marks: [{ type: 'bold' }], text: 'pages' },
              { type: 'text', text: '. Use the toolbar above to style this text.' },
            ],
          },
          {
            type: 'paragraph',
            content: [
              { type: 'text', text: 'You can ' },
              { type: 'text', marks: [{ type: 'bold' }], text: 'tag' },
              { type: 'text', text: ' any note with ' },
              { type: 'text', marks: [{ type: 'code' }], text: '#hashtags' },
              {
                type: 'text',
                text: ' like so: start typing a word after ',
              },
              { type: 'text', marks: [{ type: 'code' }], text: '#' },
              { type: 'text', text: ' (e.g. ' },
              { type: 'text', marks: [{ type: 'code' }], text: '#ideas' },
              { type: 'text', text: ', ' },
              { type: 'text', marks: [{ type: 'code' }], text: '#priority' },
              { type: 'text', text: ' or ' },
              { type: 'text', marks: [{ type: 'code' }], text: '#archive' },
              {
                type: 'text',
                text: '). Open the Tags panel in the header to view, filter and manage them across all your notes.',
              },
            ],
          },
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Try it now' }],
          },
          {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Type ' }, { type: 'text', marks: [{ type: 'code' }], text: '#meeting' }, { type: 'text', text: ' or ' }, { type: 'text', marks: [{ type: 'code' }], text: '#todo' }, { type: 'text', text: ' in this page to add a tag.' }],
          },
          {
            type: 'bulletList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bold, italic, underline' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Headings, lists and task lists' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Tables and highlighted code blocks' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Images and links' }] }] },
            ],
          },
        ],
      }),
      tags: ['archive', 'hashtags', 'ideas', 'meeting', 'priority', 'todo'],
    },
    {
      id: organizePage,
      notebookId: nbId,
      sectionId,
      parentPageId: null,
      title: 'How to organize your notes',
      order: 1,
      createdAt: t,
      updatedAt: t,
      content: JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Keep things tidy' }],
          },
          {
            type: 'orderedList',
            content: [
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Create a notebook for each major topic or project.' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Use sections to separate categories within a notebook.' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Group related sections together with section groups.' }] }] },
              { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Nest sub-pages under a page for detailed notes.' }] }] },
            ],
          },
          {
            type: 'blockquote',
            content: [
              {
                type: 'paragraph',
                content: [
                  { type: 'text', text: 'Tip: right-click any item in the sidebar to rename it, add children, or delete it. You can also drag items to reorder them.' },
                ],
              },
            ],
          },
        ],
      }),
      tags: [],
    },
    {
      id: meetingPage,
      notebookId: nbId,
      sectionId: meetingSectionId,
      parentPageId: null,
      title: 'Meeting Notes Template',
      order: 0,
      createdAt: t,
      updatedAt: t,
      content: JSON.stringify({
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Date: ' }] },
          { type: 'paragraph', content: [{ type: 'text', text: 'Attendees: ' }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Agenda' }] },
          { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Notes' }] },
          { type: 'paragraph' },
          { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Action items' }] },
          { type: 'taskList', content: [{ type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph' }] }] },
        ],
      }),
      tags: [],
    },
    {
      id: subPage,
      notebookId: nbId,
      sectionId: meetingSectionId,
      parentPageId: meetingPage,
      title: 'Sub-page example',
      order: 0,
      createdAt: t,
      updatedAt: t,
      content: JSON.stringify({
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: 'This is a sub-page. You can nest pages under other pages — perfect for splitting long notes into chapters.',
              },
            ],
          },
          {
            type: 'codeBlock',
            attrs: { language: 'typescript' },
            content: [
              {
                type: 'text',
                text: '// Sub-pages are fully supported\nfunction love() {\n  return "Notebookaroo!";\n}',
              },
            ],
          },
        ],
      }),
      tags: [],
    },
  ])
}

