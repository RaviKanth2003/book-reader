// F-050: the Notebook body: the count line, the windowed list (group headers and rows), and the
// loading, empty, failed and quiet last lines. Read-only.
// F-051: a filter box under the count line, and a row is a button that opens its book at the
// highlight.
//
//   idle/loading ─► nothing for 300 ms, then three shimmer groups
//   failed       ─► "Couldn't read your highlights. <reason>" + Try again
//   ok, no books ─► the empty text · ok ─► count line, list, last lines
//
// The list lives in the Library's scroll area (`scrollRoot`): only the items that touch its view, plus
// a few, are mounted (lib/panel-window notebookWindowAt).
import { Network, SquareDashed, StickyNote, TriangleAlert } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/ui/button'
import { COLOR_LABELS } from '../../lib/highlight-color'
import { AREA_ROW_TEXT } from '../../lib/highlight-order'
import {
  notebookHeight,
  notebookOffsets,
  notebookWindowAt,
  type NotebookItemKind
} from '../../lib/panel-window'
import { filterNotebook } from '../../lib/notebook-filter'
import { noMatchMessage } from '../../lib/notebook-messages'
import { notebookStore, useNotebook } from './app-notebook'
import { rowOpener } from './app-open-row'
import { clearNotebookFilter, FilterBox } from './filter-box'
import { countLine, countText, footerLines, notebookItems, type NotebookItem } from './notebook-rows'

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

/** F-064: the badge of a book that is missing or on a network drive . */
function PlaceBadge({ place }: { place: 'missing' | 'network' }): React.JSX.Element {
  return (
    <span
      data-testid="notebook-badge"
      className="inline-flex shrink-0 items-center gap-1 rounded-pill bg-surface-raised px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-warning-text"
    >
      {place === 'missing' ? (
        <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      ) : (
        <Network aria-hidden="true" className="size-3.5 shrink-0" />
      )}
      {place === 'missing' ? 'Missing' : 'Network drive'}
    </span>
  )
}

// F-064: the Margin drawing (styles.css lays it out). Items lie in the flow with their real heights.
function MarginHeader({ item }: { item: Extract<NotebookItem, { kind: 'header' }> }): React.JSX.Element {
  return (
    <div data-testid="notebook-group" data-notebook-head="">
      <span
        aria-hidden="true"
        data-notebook-cloth=""
        data-light={item.cloth.light || undefined}
        style={{ '--cloth': item.cloth.cloth, '--cloth-dark': item.cloth.darkCloth } as React.CSSProperties}
      />
      <h2 data-testid="notebook-group-title" dir="auto" title={item.title}>
        {item.title}
      </h2>
      <span data-testid="notebook-group-count">
        {item.countText}
      </span>
      {item.place !== 'ok' && <PlaceBadge place={item.place} />}
    </div>
  )
}

const ROW_SELECTOR = '[data-testid="notebook-row"]'
const NAME_CHARS = 80

/** F-051: up and down move between the rows, across the books' headings. */
function moveRowFocus(event: React.KeyboardEvent<HTMLElement>): void {
  const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
  if (step === 0 || event.ctrlKey || event.altKey || event.shiftKey || event.metaKey) return
  event.preventDefault()
  const rows = Array.from(event.currentTarget.parentElement?.querySelectorAll<HTMLElement>(ROW_SELECTOR) ?? [])
  rows[rows.indexOf(event.currentTarget) + step]?.focus()
}

function openItem(item: Extract<NotebookItem, { kind: 'row' }>): void {
  notebookStore.getState().setLastOpened(item.key)
  void rowOpener.openRow({ ...item.book, highlightId: item.row.id })
}

function MarginRow({ item }: { item: Extract<NotebookItem, { kind: 'row' }> }): React.JSX.Element {
  const { row, pageText, bookTitle } = item
  const shownText = row.kind === 'text' ? Array.from(row.text ?? '').slice(0, NAME_CHARS).join('') : AREA_ROW_TEXT
  return (
    <button
      type="button"
      data-testid="notebook-row"
      data-notebook-line=""
      data-row-key={item.key}
      aria-label={`${bookTitle}, ${pageText}: ${shownText}`}
      onClick={() => openItem(item)}
      onKeyDown={moveRowFocus}
    >
      <span
        role="img"
        aria-label={COLOR_LABELS[row.color]}
        data-testid="notebook-row-dot"
        data-color={row.color}
        style={{ backgroundColor: `var(--highlight-${row.color})` }}
      />
      <span data-notebook-body="">
        {row.kind === 'text' ? (
          <span data-testid="notebook-row-text" dir="auto" className={row.note === null ? 'line-clamp-2' : 'line-clamp-1'}>
            {row.text}
          </span>
        ) : (
          <span data-testid="notebook-row-text" className="flex items-center gap-1.5">
            <SquareDashed aria-hidden="true" className="size-4 shrink-0 text-muted" />
            {AREA_ROW_TEXT}
          </span>
        )}
        {row.note !== null && (
          <span data-testid="notebook-row-note">
            <StickyNote aria-hidden="true" className="size-3.5 shrink-0" />
            <span dir="auto" className="line-clamp-1 min-w-0">
              {row.note}
            </span>
          </span>
        )}
      </span>
      <span data-testid="notebook-row-page" data-numbers="">
        {pageText}
      </span>
    </button>
  )
}

const marginKind = (item: NotebookItem): NotebookItemKind =>
  item.kind === 'header' ? 'margin-header' : item.row.note === null ? 'margin-row' : 'margin-note-row'

/**
 * F-064: the Margin list: the mounted items in the flow between two spacers. A mounted item's height
 * is measured and kept, so the spacers stand for exactly what was there and nothing jumps.
 */
function MarginList({
  items,
  scrollRoot,
  returnedRef
}: {
  items: NotebookItem[]
  scrollRoot: HTMLElement | null
  /** F-051: set once this visit has gone back to the opened row. */
  returnedRef: React.RefObject<boolean>
}): React.JSX.Element {
  const listRef = useRef<HTMLDivElement>(null)
  const estimates = useMemo(() => notebookOffsets(items.map(marginKind)), [items])
  const fullEstimate = useMemo(() => notebookHeight(items.map(marginKind)), [items])
  const [measured, setMeasured] = useState<ReadonlyMap<string, number>>(() => new Map())
  const { tops, height } = useMemo(() => {
    const next = new Array<number>(items.length)
    let top = 0
    for (let i = 0; i < items.length; i += 1) {
      next[i] = top
      const estimate = ((i + 1 < items.length ? estimates[i + 1] : fullEstimate) as number) - (estimates[i] as number)
      top += measured.get((items[i] as NotebookItem).key) ?? estimate
    }
    return { tops: next, height: top }
  }, [items, estimates, fullEstimate, measured])
  const [range, setRange] = useState(() => notebookWindowAt(estimates, 0, 800))

  useLayoutEffect(() => {
    const list = listRef.current
    if (scrollRoot === null || list === null) return
    const update = (): void => {
      const inList = scrollRoot.getBoundingClientRect().top - list.getBoundingClientRect().top
      const next = notebookWindowAt(tops, inList, scrollRoot.clientHeight)
      setRange((old) => (old.start === next.start && old.end === next.end ? old : next))
    }
    update()
    scrollRoot.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(scrollRoot)
    return () => {
      scrollRoot.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [scrollRoot, tops])

  // F-051: coming back to the Notebook, the row opened last is brought into view: first to its
  // estimated place (so it is mounted), then exactly. A row that is gone is left alone.
  useLayoutEffect(() => {
    const list = listRef.current
    if (returnedRef.current || scrollRoot === null || list === null) return
    returnedRef.current = true
    const key = notebookStore.getState().lastOpenedRowId
    const index = key === null ? -1 : items.findIndex((item) => item.key === key)
    if (index < 0) return
    const listTop = list.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top + scrollRoot.scrollTop
    scrollRoot.scrollTo({ top: listTop + (tops[index] as number) })
    // The scroll's own event mounts the row before the next frame but one.
    window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() => {
        list.querySelector(`[data-row-key="${CSS.escape(key as string)}"]`)?.scrollIntoView({ block: 'nearest' })
      })
    )
  }, [scrollRoot, items, tops, returnedRef])

  const end = Math.min(range.end, items.length)
  const start = Math.min(range.start, end)

  // After every draw: the heights of what is mounted (a child per item, between the two spacers).
  // No dependency list on purpose (a resize re-wraps rows too); it sets state only on a change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const children = listRef.current?.children
    if (children === undefined) return
    let changed: Map<string, number> | null = null
    for (let i = start; i < end; i += 1) {
      const real = children[i - start + 1]?.getBoundingClientRect().height ?? 0
      const key = (items[i] as NotebookItem).key
      if (real > 0 && measured.get(key) !== real) {
        changed ??= new Map(measured)
        changed.set(key, real)
      }
    }
    if (changed !== null) setMeasured(changed)
  })

  const below = height - (end < items.length ? (tops[end] as number) : height)
  return (
    <div ref={listRef}>
      <div aria-hidden="true" data-notebook-spacer="" style={{ height: `${tops[start] ?? 0}px` }} />
      {items.slice(start, end).map((item) =>
        item.kind === 'header' ? <MarginHeader key={item.key} item={item} /> : <MarginRow key={item.key} item={item} />
      )}
      <div aria-hidden="true" data-notebook-spacer="" style={{ height: `${below}px` }} />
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
  const applied = useNotebook((state) => state.applied)
  const returned = useRef(false)
  const listBox = useRef<HTMLDivElement>(null)
  const filtered = useMemo(() => (result === null ? null : filterNotebook(result.books, applied)), [result, applied])
  const totals = useMemo(() => new Map(result?.books.map((book) => [book.key, book.rows.length])), [result])
  const items = useMemo(
    () => (filtered === null ? [] : notebookItems(filtered, filtered.active ? totals : undefined)),
    [filtered, totals]
  )
  const hasBooks = status === 'ok' && result !== null && result.books.length > 0
  // The box is there while the list loads, so what is typed then filters it on arrival.
  const boxShown = status === 'loading' || hasBooks

  /** ArrowDown in the box: the list's first row, mounted again first if it was scrolled far away. */
  const focusFirstRow = (): void => {
    scrollRoot?.scrollTo({ top: 0 })
    window.requestAnimationFrame(() => listBox.current?.querySelector<HTMLElement>(ROW_SELECTOR)?.focus())
  }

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
        ) : filtered?.active === true && filtered.shown === 0 ? (
          <div data-notebook-nomatch="">
            <p dir="auto">{noMatchMessage(applied)}</p>
            <Button variant="secondary" size="sm" onClick={clearNotebookFilter}>
              Clear
            </Button>
          </div>
        ) : (
          <div ref={listBox}>
            <MarginList items={items} scrollRoot={scrollRoot} returnedRef={returned} />
          </div>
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
      {hasBooks && (
        <p data-testid="notebook-count" aria-live="polite" className="text-sm text-muted">
          {filtered?.active === true ? countText(filtered.shown, filtered.total) : countLine(result)}
        </p>
      )}
      {boxShown && <FilterBox onArrowDown={focusFirstRow} />}
      {body}
    </div>
  )
}
