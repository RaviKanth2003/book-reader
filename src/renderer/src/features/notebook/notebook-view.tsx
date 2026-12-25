// F-050: the Notebook body: the count line, the windowed list (group headers and rows), and the
// loading, empty, failed and quiet last lines. Read-only: a row is plain text (F-051 makes it a button).
//
//   idle/loading ─► nothing for 300 ms, then three shimmer groups
//   failed       ─► "Couldn't read your highlights. <reason>" + Try again
//   ok, no books ─► the empty text · ok ─► count line, list, last lines
//
// The list lives in the Library's scroll area (`scrollRoot`): only the items that touch its view, plus
// a few, are mounted (lib/panel-window notebookWindow).
import { Network, SquareDashed, StickyNote, TriangleAlert } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/button'
import { COLOR_LABELS } from '../../lib/highlight-color'
import { AREA_ROW_TEXT } from '../../lib/highlight-order'
import { NOTEBOOK_HEADER_PX, notebookHeight, notebookOffsets, notebookWindow, ROW_HEIGHT_PX } from '../../lib/panel-window'
import { notebookStore, useNotebook } from './app-notebook'
import { countLine, footerLines, notebookItems, type NotebookItem } from './notebook-rows'

/** The shimmer shows only once a load has taken this long. */
const SHIMMER_AFTER_MS = 300
const SHIMMER_GROUPS = 3

export const NOTEBOOK_EMPTY = 'No highlights yet. Highlights and notes from all your books will be listed here.'

function Shimmer(): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2" aria-hidden="true">
      {Array.from({ length: SHIMMER_GROUPS }, (_, i) => (
        <div key={i} data-testid="notebook-shimmer" className="flex flex-col gap-2 py-2">
          <div className="h-5 w-1/3 animate-pulse rounded-sm bg-surface-raised" />
          <div className="h-4 w-5/6 animate-pulse rounded-sm bg-surface-raised" />
          <div className="h-4 w-2/3 animate-pulse rounded-sm bg-surface-raised" />
        </div>
      ))}
    </div>
  )
}

function GroupHeader({ item, top }: { item: Extract<NotebookItem, { kind: 'header' }>; top: number }): React.JSX.Element {
  return (
    <h3
      data-testid="notebook-group"
      className="absolute inset-x-0 flex items-center gap-3 border-b border-border px-1"
      style={{ top: `${top}px`, height: `${NOTEBOOK_HEADER_PX}px` }}
    >
      <span
        data-testid="notebook-group-title"
        dir="auto"
        title={item.title}
        className="min-w-0 flex-1 truncate text-base font-extrabold text-text"
      >
        {item.title}
      </span>
      <span data-testid="notebook-group-count" data-numbers="" className="shrink-0 text-sm font-normal whitespace-nowrap text-muted">
        {item.countText}
      </span>
      {item.place !== 'ok' && (
        <span
          data-testid="notebook-badge"
          className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-surface-raised px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-warning-text"
        >
          {item.place === 'missing' ? (
            <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          ) : (
            <Network aria-hidden="true" className="size-3.5 shrink-0" />
          )}
          {item.place === 'missing' ? 'Missing' : 'Network drive'}
        </span>
      )}
    </h3>
  )
}

function NotebookRowView({ item, top }: { item: Extract<NotebookItem, { kind: 'row' }>; top: number }): React.JSX.Element {
  const { row, pageText } = item
  return (
    <div
      data-testid="notebook-row"
      className="absolute inset-x-0 border-b border-border"
      style={{ top: `${top}px`, height: `${ROW_HEIGHT_PX}px` }}
    >
      <span
        role="img"
        aria-label={COLOR_LABELS[row.color]}
        data-testid="notebook-row-dot"
        data-color={row.color}
        className="absolute top-2.5 left-1.5 size-3 rounded-pill border border-border"
        style={{ backgroundColor: `var(--highlight-${row.color})` }}
      />
      <div className="flex h-full min-w-0 flex-col justify-start overflow-hidden pt-2 pb-1 pl-5">
        <span data-testid="notebook-row-page" data-numbers="" className="truncate text-xs text-muted tabular-nums">
          {pageText}
        </span>
        {row.kind === 'text' ? (
          <span
            data-testid="notebook-row-text"
            dir="auto"
            className={`${row.note === null ? 'line-clamp-2' : 'line-clamp-1'} text-sm text-text`}
          >
            {row.text}
          </span>
        ) : (
          <span data-testid="notebook-row-text" className="flex items-center gap-1.5 text-sm text-text">
            <SquareDashed aria-hidden="true" className="size-4 shrink-0 text-muted" />
            {AREA_ROW_TEXT}
          </span>
        )}
        {row.note !== null && (
          <span data-testid="notebook-row-note" className="mt-0.5 flex items-start gap-1 text-xs leading-[14px] text-muted">
            <StickyNote aria-hidden="true" className="mt-px size-3 shrink-0" />
            <span dir="auto" className="line-clamp-1 min-w-0">
              {row.note}
            </span>
          </span>
        )}
      </div>
    </div>
  )
}

/** The windowed list inside the Library's scroll area. */
function NotebookList({ items, scrollRoot }: { items: NotebookItem[]; scrollRoot: HTMLElement | null }): React.JSX.Element {
  const listRef = useRef<HTMLDivElement>(null)
  const kinds = useMemo(() => items.map((item) => item.kind), [items])
  const offsets = useMemo(() => notebookOffsets(kinds), [kinds])
  const height = useMemo(() => notebookHeight(kinds), [kinds])
  const [range, setRange] = useState(() => notebookWindow(0, 800, kinds))

  useLayoutEffect(() => {
    const list = listRef.current
    const update = (): void => {
      if (scrollRoot === null || list === null) return
      // How far the list's top is above the scroll area's top = the scroll position inside the list.
      const inList = scrollRoot.getBoundingClientRect().top - list.getBoundingClientRect().top
      const next = notebookWindow(inList, scrollRoot.clientHeight, kinds)
      setRange((old) => (old.start === next.start && old.end === next.end ? old : next))
    }
    update()
    if (scrollRoot === null) return
    scrollRoot.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(scrollRoot)
    return () => {
      scrollRoot.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [scrollRoot, kinds])

  const end = Math.min(range.end, items.length)
  const mounted: React.ReactNode[] = []
  for (let index = Math.min(range.start, end); index < end; index += 1) {
    const item = items[index] as NotebookItem
    const top = offsets[index] as number
    mounted.push(
      item.kind === 'header' ? (
        <GroupHeader key={item.key} item={item} top={top} />
      ) : (
        <NotebookRowView key={item.key} item={item} top={top} />
      )
    )
  }
  return (
    <div ref={listRef} className="relative" style={{ height: `${height}px` }}>
      {mounted}
    </div>
  )
}

/** True once the current load has run for 300 ms. */
function useSlowLoad(loading: boolean): boolean {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!loading) return
    const timer = window.setTimeout(() => setSlow(true), SHIMMER_AFTER_MS)
    return () => {
      window.clearTimeout(timer)
      setSlow(false)
    }
  }, [loading])
  return loading && slow
}

export function NotebookView({ scrollRoot }: { scrollRoot: HTMLElement | null }): React.JSX.Element {
  const status = useNotebook((state) => state.status)
  const result = useNotebook((state) => state.result)
  const error = useNotebook((state) => state.error)
  const shimmer = useSlowLoad(status === 'loading')
  const items = useMemo(() => (result === null ? [] : notebookItems(result)), [result])

  let body: React.ReactNode = null
  if (status === 'loading') {
    body = shimmer ? <Shimmer /> : null
  } else if (status === 'failed') {
    body = (
      <div data-testid="notebook-failed" className="flex flex-col items-start gap-3">
        <p className="text-text">{`Couldn't read your highlights. ${error ?? ''}`.trim()}</p>
        <Button variant="secondary" size="sm" onClick={() => void notebookStore.getState().load()}>
          Try again
        </Button>
      </div>
    )
  } else if (status === 'ok' && result !== null) {
    const lines = footerLines(result)
    body = (
      <>
        {result.books.length === 0 ? (
          <p data-testid="notebook-empty" className="text-muted">
            {NOTEBOOK_EMPTY}
          </p>
        ) : (
          <>
            <p data-testid="notebook-count" className="text-sm text-muted">
              {countLine(result)}
            </p>
            <NotebookList items={items} scrollRoot={scrollRoot} />
          </>
        )}
        {lines.map((line) => (
          <p key={line} data-testid="notebook-footer" className="text-xs text-muted">
            {line}
          </p>
        ))}
      </>
    )
  }

  return (
    <div data-testid="notebook" className="mx-auto flex w-full max-w-[720px] flex-col gap-3" aria-busy={status === 'loading'}>
      {body}
    </div>
  )
}
