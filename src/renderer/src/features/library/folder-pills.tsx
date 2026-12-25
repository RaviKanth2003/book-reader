// The library folders as pills (F-011): the path (middle-truncated, the full path in the tooltip)
// and an X button "Remove folder" (ADV-04: no question; a toast with Undo follows). A folder that
// can't be opened gets a warning icon and the message below its pill.
import { TriangleAlert, X } from 'lucide-react'
import type { LibraryFolder } from '../../../../shared/ipc'
import { IconButton } from '../../components/ui/icon-button'
import { removeLibraryFolder } from './index'

export const UNREACHABLE_MESSAGE =
  "Can't open this folder. It may have been moved or be on a drive that isn't connected."

/** Paths over 48 characters keep their first 20 and last 24 characters around an ellipsis. */
export function middleTruncate(path: string, max = 48): string {
  if (path.length <= max) return path
  return `${path.slice(0, 20)}…${path.slice(-24)}`
}

export function FolderPills({ folders }: { folders: LibraryFolder[] }): React.JSX.Element | null {
  if (folders.length === 0) return null
  return (
    <ul className="flex flex-wrap items-start gap-3" aria-label="Library folders">
      {folders.map((folder) => (
        <li key={folder.path} className="flex max-w-full flex-col gap-1">
          <div
            data-ui="chip"
            className="flex max-w-full items-center gap-2 rounded-pill bg-surface-raised py-1 pr-1 pl-4 text-sm text-text"
            title={folder.path}
          >
            {folder.status === 'unreachable' && (
              <TriangleAlert aria-hidden="true" className="size-4 shrink-0 text-warning" />
            )}
            <span className="min-w-0 truncate">{middleTruncate(folder.path)}</span>
            <IconButton size="sm" label="Remove folder" onClick={() => void removeLibraryFolder(folder.path)}>
              <X aria-hidden="true" className="size-4" />
            </IconButton>
          </div>
          {folder.status === 'unreachable' && <p className="max-w-md px-4 text-sm text-muted">{UNREACHABLE_MESSAGE}</p>}
        </li>
      ))}
    </ul>
  )
}
