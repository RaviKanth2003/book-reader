// F-010: the panel's rows. A windowed list (AC-6): a spacer as tall as every row, and only the
// rows that touch the scroll view (lib/panel-window) mounted at their fixed offsets, so 5,000
// highlights mount a dozen rows. F-048: chapter headers sit between the rows. Each row is a button (jump, AC-2) and a Trash button (delete,
// AC-3), both always in the Tab order; the Trash shows on hover and focus (opacity only).
import { SquareDashed, StickyNote, Trash2 } from 'lucide-react'
import { IconButton } from '../../components/ui/icon-button'
import { COLOR_LABELS } from '../../lib/highlight-color'
import type { PanelItem, PanelRowData } from '../../lib/highlight-order'
import { HIGHLIGHT_HEADER_PX, ROW_HEIGHT_PX } from '../../lib/panel-window'

export const READ_ONLY_TOOLTIP = "Highlights for this book can't be changed"
export const DELETE_LABEL = 'Delete highlight'

interface PanelRowProps {
  row: PanelRowData
  index: number
  count: number
  top: number
  selected: boolean
  readOnly: boolean
  onJump(id: string): void
  onDelete(id: string): void
}

function PanelRow({ row, index, count, top, selected, readOnly, onJump, onDelete }: PanelRowProps): React.JSX.Element {
  return (
    <div
      role="listitem"
      aria-setsize={count}
      aria-posinset={index + 1}
      data-testid="panel-row"
      data-row-index={index}
      data-highlight-id={row.id}
      className={[
        'group absolute inset-x-0 flex items-center gap-1 border-b border-border pr-2',
        'transition-colors duration-(--duration-fast) ease-soft hover:bg-accent-soft focus-within:bg-accent-soft',
        selected ? 'bg-accent-soft' : ''
      ].join(' ')}
      style={{ top: `${top}px`, height: `${ROW_HEIGHT_PX}px` }}
    >
      {/* F-016: the color dot, before the page text; outside the button so its name stays the same. */}
      <span
        role="img"
        aria-label={COLOR_LABELS[row.color]}
        data-testid="panel-row-dot"
        className="absolute top-2.5 left-1.5 size-3 rounded-pill border border-border"
        style={{ backgroundColor: `var(--highlight-${row.color})` }}
      />
      <button
        type="button"
        data-testid="panel-row-button"
        data-kind={row.kind}
        aria-current={selected ? 'true' : undefined}
        className="flex h-full min-w-0 flex-1 cursor-pointer flex-col justify-start overflow-hidden pt-2 pb-1 pl-5 text-left focus-visible:outline-offset-[-2px]"
        onClick={() => onJump(row.id)}
      >
        <span data-testid="panel-row-label" data-numbers="" className="truncate text-xs text-muted tabular-nums">
          {row.label}
        </span>
        {row.kind === 'text' ? (
          <span
            data-testid="panel-row-text"
            dir="auto"
            className={`${row.note === null ? 'line-clamp-2' : 'line-clamp-1'} text-sm text-text`}
          >
            {row.text}
          </span>
        ) : (
          <span data-testid="panel-row-text" className="flex items-center gap-1.5 text-sm text-text">
            <SquareDashed aria-hidden="true" className="size-4 shrink-0 text-muted" />
            {row.text}
          </span>
        )}
        {row.note !== null && (
          <span data-testid="panel-row-note" className="mt-0.5 flex items-start gap-1 text-xs leading-[14px] text-muted">
            <StickyNote aria-hidden="true" className="mt-px size-3 shrink-0" />
            <span dir="auto" className="line-clamp-2 min-w-0 whitespace-pre-line">
              {row.note}
            </span>
          </span>
        )}
      </button>
      <IconButton
        data-testid="panel-delete"
        label={DELETE_LABEL}
        tooltip={readOnly ? READ_ONLY_TOOLTIP : undefined}
        disabled={readOnly}
        className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100 disabled:text-muted"
        onClick={() => onDelete(row.id)}
      >
        <Trash2 aria-hidden="true" className="size-4" />
      </IconButton>
    </div>
  )
}

function PanelHeader({ title, count, top }: { title: string; count: number; top: number }): React.JSX.Element {
  return (
    <div role="listitem" className="absolute inset-x-0" style={{ top: `${top}px`, height: `${HIGHLIGHT_HEADER_PX}px` }}>
      <div
        role="heading"
        aria-level={3}
        title={title}
        data-testid="panel-header"
        className="flex h-full items-center gap-2 px-4 text-xs text-muted"
      >
        <span dir="auto" className="min-w-0 flex-1 truncate">
          {title}
        </span>{' '}
        <span data-numbers="" className="shrink-0 tabular-nums">· {count}</span>
      </div>
    </div>
  )
}

export interface PanelRowsProps {
  items: readonly PanelItem[]
  /** Each item's top and the list's full height (lib/panel-window highlightsOffsets). */
  tops: readonly number[]
  height: number
  /** The items to mount (lib/panel-window highlightsWindow), `end` exclusive. */
  range: { start: number; end: number }
  /** The number of rows (headers not counted). */
  rowCount: number
  selectedId: string | null
  readOnly: boolean
  onJump(id: string): void
  onDelete(id: string): void
}

/** The spacer and the mounted headers and rows. The scroll container is the panel's list. */
export function PanelRows({
  items,
  tops,
  height,
  range,
  rowCount,
  selectedId,
  readOnly,
  onJump,
  onDelete
}: PanelRowsProps): React.JSX.Element {
  // A row's index counts rows only, so the arrow keys never land on a header.
  let index = 0
  for (let i = 0; i < range.start; i += 1) if (items[i]?.kind === 'row') index += 1
  return (
    <div role="list" aria-label="Highlights" className="relative" style={{ height: `${height}px` }}>
      {items.slice(range.start, range.end).map((item, i) => {
        const top = tops[range.start + i] ?? 0
        if (item.kind === 'header') {
          return <PanelHeader key={`header-${range.start + i}`} title={item.title} count={item.count} top={top} />
        }
        const { row } = item
        return (
          <PanelRow
            key={row.id}
            row={row}
            index={index++}
            count={rowCount}
            top={top}
            selected={selectedId !== null && row.ids.includes(selectedId)}
            readOnly={readOnly}
            onJump={onJump}
            onDelete={onDelete}
          />
        )
      })}
    </div>
  )
}
