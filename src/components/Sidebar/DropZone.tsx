import { useCallback, useState } from 'react'
import type { DragEvent } from 'react'
import { useApp } from '../../context/useApp'
import type { ContainerTarget } from '../../types'
import { useSidebar } from './context'
import { canDropInContainer } from './helpers'

interface DropZoneProps {
  container: ContainerTarget
  index: number
}

/**
 * An invisible vertical strip between siblings. While a drag is active it grows
 * into a visible drop target that reorders / moves the dragged node at `index`.
 */
export function DropZone({ container, index }: DropZoneProps) {
  const { drag, endDrag } = useSidebar()
  const { moveNode, expandNode } = useApp()
  const [over, setOver] = useState(false)

  const valid = drag ? canDropInContainer(drag, container) : false

  const handleDragOver = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      if (!valid) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setOver(true)
    },
    [valid],
  )

  const handleDrop = useCallback(
    (e: DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setOver(false)
      if (!drag || !valid) return
      void moveNode({ kind: drag.kind, id: drag.id }, container, index)
      if (container.type !== 'notebooks-root') expandNode(container.id)
      endDrag()
    },
    [drag, valid, container, index, moveNode, expandNode, endDrag],
  )

  const active = Boolean(drag)

  return (
    <div
      className={`drop-zone${active ? ' drop-zone-active' : ''}${over ? ' drop-zone-over' : ''}`}
      onDragOver={handleDragOver}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
    />
  )
}
