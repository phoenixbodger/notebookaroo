import { useRef, useState } from 'react'
import { Download, Menu, NotebookPen, Upload, X } from 'lucide-react'
import { useApp } from '../../context/useApp'
import { exportAll, importAll, type BackupPayload } from '../../services/storage'

function download(filename: string, text: string): void {
  const blob = new Blob([text], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

export function Header() {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const { sidebarOpen, setSidebarOpen } = useApp()

  const handleExport = async () => {
    setBusy(true)
    try {
      const json = await exportAll()
      const stamp = new Date().toISOString().slice(0, 10)
      download(`notebookaroo-backup-${stamp}.json`, json)
    } finally {
      setBusy(false)
    }
  }

  const handleImportFile = async (file: File) => {
    setBusy(true)
    try {
      const text = await file.text()
      const payload = JSON.parse(text) as BackupPayload
      if (!Array.isArray(payload.notebooks) && !Array.isArray(payload.pages)) {
        throw new Error('Not a valid Notebookaroo backup file')
      }
      if (!window.confirm('Importing a backup replaces all current notebooks. Continue?')) return
      await importAll(payload)
    } catch (err) {
      window.alert(`Import failed: ${err instanceof Error ? err.message : 'invalid file'}`)
    } finally {
      setBusy(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  return (
    <header className="header">
      <div className="header-brand">
        <button
          type="button"
          className="header-menu-btn"
          title={sidebarOpen ? 'Close navigation' : 'Open navigation'}
          aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={sidebarOpen}
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
        <NotebookPen size={20} strokeWidth={2} />
        <span className="header-title">Notebookaroo</span>
      </div>
      <div className="header-actions">
        <button className="header-btn" type="button" onClick={handleExport} disabled={busy} title="Export all data as a JSON backup">
          <Download size={16} />
          <span>Export</span>
        </button>
        <button
          className="header-btn"
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={busy}
          title="Import a JSON backup (replaces current data)"
        >
          <Upload size={16} />
          <span>Import</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void handleImportFile(file)
          }}
        />
      </div>
    </header>
  )
}
