// F-065: the slips beside the shown pages (Margin look, Fit spread, a wide window): one for each
// highlight, level with its first line; crowded ones fold into a "+n" button that opens a list.
// The rule is lib/margin-slips.ts; the colours and sizes are in styles.css.
// F-066: the edited highlight's slip is the note editor (note-editor.tsx), in the same place.
//
// Heights: a slip's height is not known before it is laid out, and measuring in turn with writing
// freezes the app on a heavy page. So every slip is in the DOM (a folded or unmeasured one hidden),
// one ResizeObserver reads all heights in its callback (after layout, before paint, no forced
// layout) and commits them at once. A slip's height never depends on its place, so this can't loop.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { firstShownPart, type HighlightRow } from '../../lib/highlight-groups'
import { sortRows } from '../../lib/highlight-order'
import { linkBox } from '../../lib/link-geometry'
import { FOLD_HEIGHT_PX, foldName, placeSlips, slipWords, type SlipPlacement } from '../../lib/margin-slips'
import { NOTE_MARGIN_PX, noteColumnLeft } from '../../lib/note-margins'
import type { PlacedPage } from '../../lib/spread-layout'
import type { ReadingDirection, Side } from '../../lib/spreads'
import type { PdfDocument } from '../../pdf'
import { marginNotesStore, useMarginNotes } from '../../stores/margin-notes-store'
import { highlightsStore, useHighlights } from './app-highlights'
import { rowsOf } from './highlight-rows'
import { NoteEditor } from './note-editor'
import { closeOpenNote, openNote } from './open-note'
import { usePageGeometry } from './use-page-geometry'

/** The slip's top edge above its highlight's first line, so that both first lines are level. */
const ABOVE_LINE_PX = 6
/** The gap between the "+n" button and its list. */
const LIST_GAP_PX = 8
const LIST_ROW_PX = 32
/** The list's padding and border, both sides. */
const LIST_EDGES_PX = 8

type SlipPage = PlacedPage & { side: Side }

export interface MarginSlipsProps {
  doc: PdfDocument
  /** The shown spread's page boxes in content coordinates. */
  pages: readonly SlipPage[]
  direction: ReadingDirection
  labels: readonly string[] | null
  /** The margin of the lower or the higher page number: one before the pages in Tab order, one after. */
  which: 'first' | 'second'
  /** False while the editor's form changes. */
  editor: boolean
}

/** Mounted once per margin of the shown spread (keyed by it), so a page turn closes an open list. */
export function MarginSlips({ doc, pages, direction, labels, which, editor }: MarginSlipsProps): React.JSX.Element | null {
  const status = useHighlights((state) => state.status)
  const listOpen = useMarginNotes((state) => state.openFold !== null)

  useEffect(
    () => () => {
      marginNotesStore.getState().closeList()
      marginNotesStore.getState().point(null)
    },
    []
  )
  useEffect(() => {
    if (!listOpen) return
    const onPointerDown = (event: PointerEvent): void => {
      const inside = event.target instanceof Element && event.target.closest('[data-slip-fold]') !== null
      if (!inside) marginNotesStore.getState().closeList()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [listOpen])

  if (status !== 'ok') return null
  const shownPages = [...pages].map((p) => p.page).sort((a, b) => a - b)
  const page = [...pages].sort((a, b) => a.page - b.page)[which === 'first' ? 0 : 1]
  if (page === undefined) return null
  return (
    <PageSlips
      key={page.page}
      doc={doc}
      page={page}
      shownKey={shownPages.join(',')}
      left={noteColumnLeft(page, page.side, direction)}
      labels={labels}
      editor={editor}
    />
  )
}

interface PageSlipsProps {
  doc: PdfDocument
  page: SlipPage
  /** The shown pages, comma separated (one value, so a render with the same pages keeps the rows). */
  shownKey: string
  left: number
  labels: readonly string[] | null
  editor: boolean
}

/** One page's slips, in its 180 px column. */
function PageSlips({ doc, page, shownKey, left, labels, editor }: PageSlipsProps): React.JSX.Element | null {
  const geometry = usePageGeometry(doc, page.page)
  const highlights = useHighlights((state) => state.highlights)
  const selectedId = useHighlights((state) => state.selectedId)
  const editingNoteId = useHighlights((state) => state.editingNoteId)
  const readOnly = useHighlights((state) => state.readOnly)
  const bookKey = useHighlights((state) => state.book?.bookKey ?? null)
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map())
  const rootRef = useRef<HTMLDivElement>(null)
  /** A slip chosen in the list: it takes the focus once it stands in the margin. */
  const focusNext = useRef<string | null>(null)

  /** The rows standing on this page with their wanted tops, top to bottom. */
  const wanted = useMemo(() => {
    if (geometry === null) return []
    const shownPages = shownKey.split(',').map(Number)
    const shown = { width: page.width, height: page.height }
    const here = rowsOf(highlights).rows.filter((row) => firstShownPart(row, shownPages).page === page.page)
    return sortRows(here, new Map([[page.page, geometry]]))
      .map((row) => {
        const rect = firstShownPart(row, shownPages).rects[0]
        return { row, top: rect === undefined ? 0 : Math.round(linkBox(rect, geometry, shown).y - ABOVE_LINE_PX) }
      })
      .sort((a, b) => a.top - b.top)
  }, [geometry, highlights, shownKey, page.page, page.width, page.height])

  const ids = wanted.map(({ row }) => row.id).join(' ')
  const edited =
    !editor || editingNoteId === null || bookKey === null
      ? undefined
      : wanted.find(({ row }) => row.ids.includes(editingNoteId))
  const editedId = edited?.row.id ?? null
  useLayoutEffect(() => {
    const root = rootRef.current
    if (root === null || ids === '') return
    const observer = new ResizeObserver((entries) => {
      const read = entries.map((entry): [string, number] => [
        (entry.target as HTMLElement).dataset.highlightId ?? '',
        entry.borderBoxSize[0]?.blockSize ?? 0
      ])
      flushSync(() =>
        setHeights((previous) =>
          read.every(([id, height]) => previous.get(id) === height) ? previous : new Map([...previous, ...read])
        )
      )
    })
    for (const slip of root.querySelectorAll('[data-slip], [data-slip-editor]')) observer.observe(slip)
    return () => observer.disconnect()
  }, [ids, editedId])

  const selected = selectedId === null ? null : (wanted.find(({ row }) => row.ids.includes(selectedId))?.row.id ?? null)
  const words = new Map(wanted.map(({ row }) => [row.id, slipWords(row, labels?.[page.page - 1] ?? String(page.page))]))
  const placement: SlipPlacement = placeSlips(
    wanted.flatMap(({ row, top }) => {
      const height = heights.get(row.id)
      const pinned = row.id === editedId
      return height === undefined ? [] : [{ id: row.id, top, height, kind: words.get(row.id)!.kind, pinned }]
    }),
    // The editor has the selected slip's rights, also when a failed save left another selected.
    editedId ?? selected,
    page.height
  )
  const tops = new Map(placement.slips.map((slip) => [slip.id, slip.top]))

  useLayoutEffect(() => {
    const id = focusNext.current
    if (id === null) return
    const slip = rootRef.current?.querySelector<HTMLElement>(`[data-testid="margin-slip"][data-highlight-id="${id}"]`)
    focusNext.current = null
    slip?.focus({ preventScroll: true })
  })

  // A wheel over a long note or list scrolls it, never the book; Ctrl + wheel still reaches the zoom.
  const empty = wanted.length === 0
  useEffect(() => {
    const root = rootRef.current
    if (root === null) return
    const onWheel = (event: WheelEvent): void => {
      if (event.ctrlKey || !(event.target instanceof Element)) return
      // The editor's box never turns the page, with something to scroll or without.
      if (event.target.closest('[data-slip-editor] textarea') !== null) {
        event.stopPropagation()
        return
      }
      const scroller =
        event.target.closest('[data-slip-list]') ??
        event.target.closest('[data-slip][aria-current]')?.querySelector('[data-slip-text]')
      if (scroller != null && scroller.scrollHeight > scroller.clientHeight) event.stopPropagation()
    }
    root.addEventListener('wheel', onWheel)
    return () => root.removeEventListener('wheel', onWheel)
  }, [empty])

  if (empty) return null
  const rows = new Map(wanted.map(({ row }) => [row.id, row]))

  const choose = (id: string): void => {
    focusNext.current = id
    marginNotesStore.getState().closeList()
    highlightsStore.getState().select(id)
  }
  /** An open editor saves and closes first; when that fails it stays and nothing is selected. */
  const chooseFolded = (id: string): void => {
    if (editingNoteId === null) return choose(id)
    void closeOpenNote().then((closed) => {
      if (closed) choose(id)
      else marginNotesStore.getState().closeList()
    })
  }

  // Each "+n" stands in the DOM after the slip above it (its place in the Tab order). It is put
  // into that row's fragment: the rows themselves are never moved, which would blur the editor.
  const foldsAfter = new Map<number, React.JSX.Element[]>()
  for (const fold of placement.folds) {
    let after = -1
    wanted.forEach(({ row }, i) => {
      const top = tops.get(row.id)
      if (top !== undefined && top < fold.top) after = i
    })
    const element = (
      <Fold
        key={fold.ids[0]}
        top={fold.top}
        room={page.height}
        rows={fold.ids.map((id) => ({ row: rows.get(id)!, words: words.get(id)! }))}
        onChoose={chooseFolded}
      />
    )
    foldsAfter.set(after, [...(foldsAfter.get(after) ?? []), element])
  }

  return (
    <div
      ref={rootRef}
      data-margin-slips=""
      data-page={page.page}
      className="absolute"
      style={{ left: `${left}px`, top: `${page.y}px`, width: `${NOTE_MARGIN_PX}px`, height: `${page.height}px` }}
    >
      {wanted.map(({ row, top }, i) => (
        <Fragment key={row.id}>
          {i === 0 && foldsAfter.get(-1)}
          {row.id === editedId ? (
            <NoteEditor
              key={row.id}
              form="slip"
              bookKey={bookKey!}
              id={editingNoteId!}
              initial={row.note}
              readOnly={readOnly}
              row={row}
              label={labels?.[page.page - 1] ?? String(page.page)}
              top={tops.get(row.id) ?? Math.max(0, top)}
              room={page.height}
              onDone={() => {
                focusNext.current = row.id
              }}
            />
          ) : (
            <Slip row={row} words={words.get(row.id)!} top={tops.get(row.id)} selected={row.id === selected} />
          )}
          {foldsAfter.get(i)}
        </Fragment>
      ))}
    </div>
  )
}

type Words = ReturnType<typeof slipWords>

function Mark({ row }: { row: HighlightRow }): React.JSX.Element {
  return <span aria-hidden="true" data-slip-mark="" style={{ backgroundColor: `var(--mark-${row.color})` }} />
}

interface SlipProps {
  row: HighlightRow
  words: Words
  /** undefined: folded, or not measured yet; laid out but not seen. */
  top: number | undefined
  selected: boolean
}

function Slip({ row, words, top, selected }: SlipProps): React.JSX.Element {
  const { point } = marginNotesStore.getState()
  const textRef = useRef<HTMLSpanElement>(null)
  // A long note scrolls only while selected; cut to 4 lines again, it shows its first ones.
  useLayoutEffect(() => {
    if (!selected && textRef.current !== null) textRef.current.scrollTop = 0
  }, [selected])
  return (
    <button
      type="button"
      data-testid={top === undefined ? 'margin-slip-folded' : 'margin-slip'}
      data-highlight-id={row.id}
      data-slip={words.kind}
      aria-current={selected ? 'true' : undefined}
      style={{ top: `${top ?? 0}px`, visibility: top === undefined ? 'hidden' : undefined }}
      onPointerEnter={() => point(row.id)}
      onPointerLeave={() => point(null)}
      onFocus={() => point(row.id)}
      onBlur={() => point(null)}
      onClick={(event) => {
        highlightsStore.getState().select(row.id)
        // A click opens the editor; Enter and Space (detail 0) only select.
        if (event.detail > 0) void openNote(row.id)
      }}
    >
      <Mark row={row} />
      <span data-slip-body="">
        {words.heading !== null && <span data-slip-heading="">{words.heading}</span>}
        {words.text !== null && (
          <span ref={textRef} data-slip-text="" dir="auto">
            {words.text}
          </span>
        )}
      </span>
    </button>
  )
}

interface FoldProps {
  top: number
  /** The margin's height. */
  room: number
  rows: ReadonlyArray<{ row: HighlightRow; words: Words }>
  onChoose(id: string): void
}

/** The "+n" button, and the list of its folded slips under it (above it when there is more room). */
function Fold({ top, room, rows, onChoose }: FoldProps): React.JSX.Element {
  const first = rows[0]!.row.id
  const open = useMarginNotes((state) => state.openFold === first)
  const listRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    listRef.current?.querySelector('button')?.focus({ preventScroll: true })
    // The fold is gone, or begins with another slip: its list goes with it.
    return () => {
      if (marginNotesStore.getState().openFold === first) marginNotesStore.getState().closeList()
    }
  }, [open, first])

  const below = room - (top + FOLD_HEIGHT_PX + LIST_GAP_PX)
  const above = top - LIST_GAP_PX
  const needed = rows.length * LIST_ROW_PX + LIST_EDGES_PX
  const place: React.CSSProperties =
    needed <= below || below >= above
      ? { top: `${top + FOLD_HEIGHT_PX + LIST_GAP_PX}px`, maxHeight: `${below}px` }
      : { bottom: `${room - top + LIST_GAP_PX}px`, maxHeight: `${above}px` }
  return (
    <div data-slip-fold="">
      <button
        type="button"
        data-testid="slip-fold"
        aria-label={foldName(rows.length)}
        aria-expanded={open}
        style={{ top: `${top}px`, height: `${FOLD_HEIGHT_PX}px` }}
        onClick={() => {
          const { openList, closeList } = marginNotesStore.getState()
          if (open) closeList()
          else openList(first)
        }}
      >
        {`+${rows.length}`}
      </button>
      {open && (
        <div ref={listRef} role="group" aria-label={foldName(rows.length)} data-testid="slip-fold-list" data-slip-list="" style={place}>
          {rows.map(({ row, words }) => (
            <button
              key={row.id}
              type="button"
              data-testid="slip-fold-row"
              data-highlight-id={row.id}
              onClick={() => onChoose(row.id)}
            >
              <Mark row={row} />
              <span dir="auto">{words.text ?? words.heading}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
