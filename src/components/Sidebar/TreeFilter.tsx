import { Search, X } from 'lucide-react'

interface TreeFilterProps {
  value: string
  onChange: (value: string) => void
}

/** The live filter input shown at the top of the sidebar. */
export function TreeFilter({ value, onChange }: TreeFilterProps) {
  const hasQuery = value.length > 0
  return (
    <div className="tree-filter">
      <Search size={14} className="tree-filter-icon" />
      <input
        type="text"
        className="tree-filter-input"
        placeholder="Filter notebooks, sections, pages…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {hasQuery && (
        <button
          type="button"
          className="tree-filter-clear"
          title="Clear filter"
          aria-label="Clear filter"
          onClick={() => onChange('')}
        >
          <X size={14} />
        </button>
      )}
    </div>
  )
}