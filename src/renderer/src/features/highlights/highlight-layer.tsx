// F-008: one page's highlights, drawn over its canvas. Mounted on every page of F-024's render
// window (a hidden neighbour too, so a page turn shows its highlights at once). A sibling of the
// canvas, so F-005's page filter never applies to it; the layer itself blends with the drawn page
// (--highlight-blend, --highlight-opacity per theme). The selected highlight's outline is drawn
// outside the blended layer, so it keeps its own colour. Lets every click through, except on the
// note badges (F-016), which are siblings of the layer too.
//
// F-029: each item is drawn as part of its row (lib/highlight-groups): a cross-page highlight's
// parts share the first part's colour, and both get the selected outline when either is selected.
import { firstShownPart } from '../../lib/highlight-groups'
import { linkBox } from '../../lib/link-geometry'
import type { PdfDocument, Size } from '../../pdf'
import { useMarginNotes } from '../../stores/margin-notes-store'
import { useHighlights } from './app-highlights'
import { rowsOf } from './highlight-rows'
import { NoteBadges } from './note-badge'
import { usePageGeometry } from './use-page-geometry'

export interface HighlightLayerProps {
  doc: PdfDocument
  /** 1-based. */
  page: number
  /** The page box's size in CSS px. */
  shown: Size
  /** F-029: the pages shown now (a note badge sits on a highlight's first shown part). */
  shownPages: readonly number[]
  /** F-065: slips stand beside the pages: no note badges, and the slip pointed at outlines its boxes. */
  slips?: boolean
}

const boxStyle = (box: { x: number; y: number; width: number; height: number }): React.CSSProperties => ({
  left: `${box.x}px`,
  top: `${box.y}px`,
  width: `${box.width}px`,
  height: `${box.height}px`
})

export function HighlightLayer({ doc, page, shown, shownPages, slips = false }: HighlightLayerProps): React.JSX.Element | null {
  const geometry = usePageGeometry(doc, page)
  const status = useHighlights((state) => state.status)
  const highlights = useHighlights((state) => state.highlights)
  const selectedId = useHighlights((state) => state.selectedId)
  const pointedId = useMarginNotes((state) => (slips ? state.pointedId : null))
  // Drawn only once the highlights are 'ok' ('changed' hides the old ones until a new one is made).
  if (geometry === null || status !== 'ok') return null
  const onPage = highlights.filter((highlight) => highlight.page === page)
  if (onPage.length === 0) return null
  const { byId } = rowsOf(highlights)
  const rowOf = (id: string) => byId.get(id)
  const colorOf = (id: string): string => rowOf(id)?.color ?? 'sunny'
  // Every part on this page of the selected row (one item, or this page's half of a pair).
  const selectedRow = selectedId === null ? undefined : rowOf(selectedId)
  const selected = selectedRow === undefined ? [] : onPage.filter((highlight) => selectedRow.ids.includes(highlight.id))
  // Every part on this page of the pointed slip's row; the selected one has its outline already.
  const pointedRow = pointedId === null ? undefined : rowOf(pointedId)
  const pointed =
    pointedRow === undefined || pointedRow === selectedRow
      ? []
      : onPage.filter((highlight) => pointedRow.ids.includes(highlight.id))
  // A note badge on the row's first shown part only, with the row's note.
  const noted = onPage.flatMap((highlight) => {
    const row = rowOf(highlight.id)
    if (row === undefined || row.note === null || firstShownPart(row, shownPages).id !== highlight.id) return []
    return [{ highlight, note: row.note }]
  })
  return (
    <>
      <div data-testid="highlight-layer" data-page={page} className="highlight-layer pointer-events-none absolute inset-0">
        {onPage.flatMap((highlight) =>
          highlight.rects.map((rect, i) => (
            <div
              key={`${highlight.id}:${i}`}
              data-testid="highlight-rect"
              data-highlight-id={highlight.id}
              data-highlight-color={colorOf(highlight.id)}
              className="highlight-rect absolute motion-safe:animate-fade-in"
              style={{
                ...boxStyle(linkBox(rect, geometry, shown)),
                backgroundColor: `var(--highlight-${colorOf(highlight.id)})`
              }}
            />
          ))
        )}
      </div>
      {!slips && <NoteBadges noted={noted} geometry={geometry} shown={shown} />}
      {selected.flatMap((highlight) =>
        highlight.rects.map((rect, i) => (
          <div
            key={`${highlight.id}:${i}`}
            data-testid="highlight-outline"
            className="highlight-outline pointer-events-none absolute"
            style={boxStyle(linkBox(rect, geometry, shown))}
          />
        ))
      )}
      {pointed.flatMap((highlight) =>
        highlight.rects.map((rect, i) => (
          <div
            key={`${highlight.id}:${i}`}
            data-testid="highlight-pointed"
            className="highlight-pointed pointer-events-none absolute"
            style={boxStyle(linkBox(rect, geometry, shown))}
          />
        ))
      )}
    </>
  )
}
