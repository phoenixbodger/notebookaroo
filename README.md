# Notebookaroo 📓

A OneNote-style note-taking app that runs **entirely in your browser** and can be deployed to **GitHub Pages** for free. No server, no account, no tracking — your notes are stored offline in **IndexedDB**.

## Features

- **Full hierarchy**: Notebooks → Section Groups → Sections → Pages → Sub-pages
- **Rich text editing** powered by [TipTap](https://tiptap.dev): headings, bold/italic/underline, lists & task lists, tables, highlighted code blocks, images, links, blockquotes and more
- **Drag & drop** to reorder or re-parent anything in the sidebar
- **Right-click context menus** to create, rename, and delete (with cascade delete)
- **Inline renaming** — just click ✏️ Rename or start typing after creating an item
- **Auto-save** with debouncing; content is flushed before the page unloads
- **Offline-first persistence** via IndexedDB (hundreds of MB of note space)
- **Deep linking** — the current page is encoded in the URL hash (`#/p/<pageId>`) so refreshes keep your place
- **#hashtags & tag manager** — type `#word` in any note and it becomes a clickable tag chip; the Tags panel in the header lets you browse every tag and its pages, and rename, remove, or delete tags (`#/tags`)
- **Export / Import** — download or restore a full JSON backup at any time
- **Sample content** — a "Getting Started" notebook is created on first launch

## Tech Stack

| Area | Choice |
| --- | --- |
| Framework | React 19 + Vite 8 + TypeScript |
| Storage | Dexie (IndexedDB) + `dexie-react-hooks` live queries |
| Editor | TipTap v3 (ProseMirror) with StarterKit, Tables, Tasks, CodeBlockLowlight |
| Icons | lucide-react |
| Linter | Oxlint |

## Getting Started

```bash
npm install
npm run dev      # start the dev server
npm run build    # type-check + production build into dist/
npm run preview  # preview the production build locally
npm run lint     # run oxlint
```

## Deploying to GitHub Pages

1. Push this repository to GitHub.
2. Open **Settings → Pages** in the repo and set **Source** to **GitHub Actions**.
3. Push to `main` (or run the **Deploy to GitHub Pages** workflow manually).
4. Your app will be live at `https://<your-username>.github.io/<repo-name>/`.

The workflow in [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) builds the app and
publishes the `dist` folder. The Vite `base` is set to `'./'` so assets resolve under any repo path.
The workflow pins **Node 24 (npm 11)** so CI matches the npm version that generated `package-lock.json`
(newer npm lockfiles cause `npm ci` to fail on older npm 10 with "Missing: … from lock file").

> **Note**: Data lives in your browser's IndexedDB per origin. Export a backup before clearing
> browser data, and use the Import button to restore it on another device/browser.

## Keyboard & Interaction Tips

- **Right-click** any sidebar item → create children, rename, or delete
- **Drag** sidebar items → drop between siblings to reorder, or onto a container to move inside it
- **Double-click** a section/group/notebook to expand or collapse
- Press **Enter** in an inline editor to commit, **Esc** to cancel
- **Click a `#tag`** inside the editor to jump to the tag manager filtered to that tag
- Formatting keyboard shortcuts (Ctrl/Cmd+B, Ctrl/Cmd+I, …) work inside the editor

## Project Structure

```
src/
├── components/
│   ├── Editor/        # TipTap editor, toolbar, extensions (incl. hashtag chips)
│   ├── TagManager/    # Browse & manage #hashtags, list pages per tag
│   ├── Header/        # App header with Tags, export/import
│   ├── Sidebar/       # Tree view, drag & drop, context menu
│   └── EmptyState.tsx
├── context/           # Global app state (live queries, selection, expansion)
├── hooks/             # Hash routing
├── services/          # Dexie schema, CRUD storage, seeding
├── styles/            # Global CSS
├── types/             # TypeScript models
└── utils/             # Tree building, ids, debounce
```

## Roadmap Ideas

- [ ] Full-text search across pages (MiniSearch / FlexSearch)
- [ ] Page templates
- [ ] Dark mode
- [ ] Print / export individual pages to Markdown or HTML
- [ ] Real-time collaboration (Yjs + WebRTC)

