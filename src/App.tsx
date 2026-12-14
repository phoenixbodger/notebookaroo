import { AppProvider } from './context/AppContext'
import { useApp } from './context/useApp'
import { Header } from './components/Header/Header'
import { Sidebar } from './components/Sidebar/Sidebar'
import { PageEditor } from './components/Editor/PageEditor'
import { TagManager } from './components/TagManager/TagManager'
import { EmptyState } from './components/EmptyState'

function Workspace() {
  const { route, data, tagEditEpoch } = useApp()

  let content: React.ReactNode
  if (route.route === 'page') {
    const page = data.pages.find((p) => p.id === route.pageId)
    content = page ? <PageEditor key={`${page.id}:${tagEditEpoch}`} page={page} /> : <EmptyState />
  } else if (route.route === 'tags') {
    content = <TagManager />
  } else {
    content = <EmptyState />
  }

  return (
    <div className="app">
      <Header />
      <div className="app-body">
        <Sidebar />
        <main className="main">{content}</main>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AppProvider>
      <Workspace />
    </AppProvider>
  )
}

