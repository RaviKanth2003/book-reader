// F-013: the panel's rows. A windowed list like F-010's: a spacer as tall as every row, and only
// the rows that touch the scroll view mounted at their fixed offsets. A row is a chevron button
// (only with children) and a row button (jump); an entry that points to no page is aria-disabled.
import { ChevronRight, ExternalLink } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import type { OutlineRow } from '../../lib/outline'

export const ROW_HEIGHT = 36
export const BROKEN_TOOLTIP = "This entry doesn't point to a page"
const INDENT_PX = 16

export interface ContentsRowData extends OutlineRow {
  label: string
  current: boolean
}

interface RowProps {
  row: ContentsRowData
  index: number
  count: number
  onJump(row: ContentsRowData): void
  onToggle(id: string): void
}

function ContentsRowView({ row, index, count, onJump, onToggle }: RowProps): React.JSX.Element {
  const disabled = row.target.kind === 'none'
  return (
    <div
      role="listitem"
      aria-setsize={count}
      aria-posinset={index + 1}
      data-testid="contents-row"
      data-row-index={index}
      className={[
        'absolute inset-x-0 flex items-center transition-colors duration-(--duration-fast) ease-soft',
        'hover:bg-accent-soft focus-within:bg-accent-soft',
        row.current ? 'bg-accent-soft' : ''
      ].join(' ')}
      style={{ top: `${index * ROW_HEIGHT}px`, height: `${ROW_HEIGHT}px`, paddingLeft: `${row.level * INDENT_PX + 4}px` }}
    >
      {row.hasChildren ? (
        <IconButton
          size="sm"
          label={`${row.expanded ? 'Collapse' : 'Expand'} ${row.title}`}
          data-testid="contents-chevron"
          aria-expanded={row.expanded}
          className="bg-transparent"
          onClick={() => onToggle(row.id)}
        >
          <ChevronRight
            aria-hidden="true"
            className={`size-4 text-muted transition-transform duration-(--duration-fast) ease-soft ${row.expanded ? 'rotate-90' : ''}`}
          />
        </IconButton>
      ) : (
        <span aria-hidden="true" className="size-7 shrink-0" />
      )}
      <button
        type="button"
        data-testid="contents-row-button"
        aria-current={row.current ? 'true' : undefined}
        aria-disabled={disabled ? 'true' : undefined}
        title={disabled ? BROKEN_TOOLTIP : row.title}
        className={[
          'flex h-full min-w-0 flex-1 items-center gap-2 pr-3 pl-1 text-left focus-visible:outline-offset-[-2px]',
          disabled ? 'cursor-default text-muted' : 'cursor-pointer text-text'
        ].join(' ')}
        onClick={() => onJump(row)}
      >
        <span data-testid="contents-row-title" dir="auto" className="min-w-0 flex-1 truncate text-sm">
          {row.title}
        </span>
        {row.target.kind === 'web' ? (
          <ExternalLink data-testid="contents-row-external" aria-hidden="true" className="size-4 shrink-0 text-muted" />
        ) : row.label !== '' ? (
          <span data-testid="contents-row-label" data-numbers="" className="shrink-0 text-xs text-muted tabular-nums">
            {row.label}
          </span>
        ) : null}
      </button>
    </div>
  )
}

export interface ContentsRowsProps {
  rows: readonly ContentsRowData[]
  /** The rows to mount (lib/panel-window visibleRange), `end` exclusive. */
  range: { start: number; end: number }
  onJump(row: ContentsRowData): void
  onToggle(id: string): void
}

export function ContentsRows({ rows, range, onJump, onToggle }: ContentsRowsProps): React.JSX.Element {
  return (
    <div role="list" aria-label="Contents" className="relative" style={{ height: `${rows.length * ROW_HEIGHT}px` }}>
      {rows.slice(range.start, range.end).map((row, i) => (
        <ContentsRowView
          key={row.id}
          row={row}
          index={range.start + i}
          count={rows.length}
          onJump={onJump}
          onToggle={onToggle}
        />
      ))}
    </div>
  )
}
