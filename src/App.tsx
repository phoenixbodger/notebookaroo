import { AppProvider } from './context/AppContext'
import { useApp } from './context/useApp'
import { Header } from './components/Header/Header'
import { Sidebar } from './components/Sidebar/Sidebar'
import { PageEditor } from './components/Editor/PageEditor'
import { EmptyState } from './components/EmptyState'

function Workspace() {
  const { selectedPageId, data } = useApp()
  const page = selectedPageId ? data.pages.find((p) => p.id === selectedPageId) : undefined

  return (
    <div className="app">
      <Header />
      <div className="app-body">
        <Sidebar />
        <main className="main">{page ? <PageEditor key={page.id} page={page} /> : <EmptyState />}</main>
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

