// Drag-and-drop of files onto the window (F-001 AC-3, AC-4).
import { useEffect, useState } from 'react'

const hasFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') ?? false

/**
 * Listens on `window` for drags that carry files: `dragover` and `drop` call preventDefault (so
 * the drop is allowed and the window never navigates to the file), and `onDrop` gets the drop's
 * DataTransfer. Returns true while files are dragged over the window. A drag without files
 * (text, links) is ignored.
 *
 * `dragenter` and `dragleave` fire for every element the pointer crosses, so a counter tells
 * when the drag has really left the window. `dragleave` isn't checked for files: when the pointer
 * leaves the window the drag data may already be gone, and the zone must still hide.
 *
 * `onDrop` runs inside the drop event, so it can still read `dataTransfer.items`; keep it stable
 * (useCallback) or the listeners are added again on every render.
 */
export function useFileDrop(onDrop: (data: DataTransfer) => void): boolean {
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    let depth = 0
    const reset = (): void => {
      depth = 0
      setDragging(false)
    }
    const onDragEnter = (event: DragEvent): void => {
      if (!hasFiles(event)) return
      depth += 1
      setDragging(true)
    }
    const onDragOver = (event: DragEvent): void => {
      if (!hasFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer !== null) event.dataTransfer.dropEffect = 'copy'
    }
    const onDragLeave = (): void => {
      if (depth === 0) return
      depth -= 1
      if (depth === 0) setDragging(false)
    }
    const onDropEvent = (event: DragEvent): void => {
      if (!hasFiles(event)) return
      event.preventDefault()
      reset()
      if (event.dataTransfer !== null) onDrop(event.dataTransfer)
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDropEvent)
    window.addEventListener('dragend', reset)
    return () => {
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDropEvent)
      window.removeEventListener('dragend', reset)
    }
  }, [onDrop])

  return dragging
}
