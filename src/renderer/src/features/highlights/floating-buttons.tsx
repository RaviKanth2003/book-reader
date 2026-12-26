// F-008: the floating "Highlight" and "Delete highlight" pills, in the book view's content box
// (so they scroll with the pages), and the highlight input (keys, clicks, selection). The
// "Highlight" pill sits 8 px above the selection's first line (below its last line only when there
// is no room above, so it never covers the next line); "Delete highlight" sits below the selected
// highlight, or above it when there is no room. Both keep the page's selection
// when pressed (no mousedown default) and are reachable with Tab.
// F-029: the selected highlight is its whole row (a cross-page highlight's two parts): the pill and
// the note editor anchor to its first shown part and show the row's colour and note.
import { Highlighter, StickyNote, Trash2 } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '../../components/ui/button'
import { firstShownPart, needsRecolor, type HighlightRow } from '../../lib/highlight-groups'
import { linkBox, type Box } from '../../lib/link-geometry'
import type { PdfDocument, Size } from '../../pdf'
import type { HighlightSelection } from '../../stores/highlights-store'
import type { Highlight, HighlightColor } from '../../../../shared/ipc'
import { MeaningPillButton, MeaningPopup, meaning, meaningTextOf, useMeaning } from '../meaning'
import { useSettings } from '../themes'
import { SearchPillButton, searchTextOf } from '../web-search'
import { highlightAction, highlightDeleter, highlightsStore, useHighlights } from './app-highlights'
import { ColorSwatches } from './color-swatches'
import { rowsOf } from './highlight-rows'
import { NoteEditor } from './note-editor'
import { openNote } from './open-note'
import { useHighlightInput } from './use-highlight-input'
import { knownGeometry } from './use-page-geometry'

/** A shown page box in the content box (CSS px). */
export interface PlacedPageBox {
  page: number
  x: number
  y: number
  width: number
  height: number
}

export const READ_ONLY_TITLE = "Highlights for this book can't be changed"
/** The gap between the line and the pill. */
const GAP_PX = 8
/** The pill's real height: its 36 px buttons and a 1 px border each side. */
const PILL_HEIGHT_PX = 38
/** Room kept for the pill's width when it is moved in from the right edge. */
const HIGHLIGHT_PILL_ROOM_PX = 520
/** The same for the selected-highlight pill (swatches, note button, delete). */
const SELECTED_PILL_ROOM_PX = 540

/** A line's box in content coordinates; null when its page isn't shown or measured yet. */
function lineBox(pages: readonly PlacedPageBox[], page: number, box: (shown: Size) => Box | null): Box | null {
  const placed = pages.find((p) => p.page === page)
  if (placed === undefined) return null
  const inPage = box({ width: placed.width, height: placed.height })
  if (inPage === null) return null
  return { x: placed.x + inPage.x, y: placed.y + inPage.y, width: inPage.width, height: inPage.height }
}

function rectsBox(
  doc: PdfDocument,
  page: number,
  rects: Highlight['rects'],
  shown: Size,
  which: 'first' | 'last' = 'last'
): Box | null {
  const geometry = knownGeometry(doc, page)
  const rect = which === 'first' ? rects[0] : rects[rects.length - 1]
  if (geometry === undefined || rect === undefined) return null
  return linkBox(rect, geometry, shown)
}

/** The selection's first and last line boxes (the same box for an area). */
function selectionAnchors(
  doc: PdfDocument,
  pages: readonly PlacedPageBox[],
  selection: HighlightSelection
): { first: Box; last: Box } | null {
  if (selection.kind === 'area') {
    const box = lineBox(pages, selection.page, () => selection.box)
    return box === null ? null : { first: box, last: box }
  }
  const head = selection.pages[0]
  const tail = selection.pages[selection.pages.length - 1]
  if (head === undefined || tail === undefined) return null
  const first = lineBox(pages, head.page, (shown) => rectsBox(doc, head.page, head.rects, shown, 'first'))
  const last = lineBox(pages, tail.page, (shown) => rectsBox(doc, tail.page, tail.rects, shown))
  return first === null || last === null ? null : { first, last }
}

/** The room across for the pills and the note editor, in content coordinates. */
export interface Bounds {
  left: number
  right: number
}

/** Above the first line, or below the last one when there is no room above; kept inside the box. */
function abovePillPosition(anchors: { first: Box; last: Box }, content: Size, bounds: Bounds, room: number): React.CSSProperties {
  const above = anchors.first.y - GAP_PX - PILL_HEIGHT_PX
  if (above >= 0) {
    const left = Math.max(bounds.left, Math.min(anchors.first.x, bounds.right - room))
    return { top: `${above}px`, left: `${left}px` }
  }
  return pillPosition(anchors.last, content, bounds, room)
}

/** Below the line, or above it when the pill wouldn't fit below; kept inside the content box. */
function pillPosition(anchor: Box, content: Size, bounds: Bounds, room: number): React.CSSProperties {
  const below = anchor.y + anchor.height + GAP_PX
  const top = below + PILL_HEIGHT_PX <= content.height ? below : Math.max(0, anchor.y - GAP_PX - PILL_HEIGHT_PX)
  const left = Math.max(bounds.left, Math.min(anchor.x, bounds.right - room))
  return { top: `${top}px`, left: `${left}px` }
}

const PILL_CLASS = 'absolute z-10 flex items-center rounded-pill bg-surface-raised shadow-page'

/** Keeps the page's text selection and focus where they are when a pill is pressed. */
const keepSelection = (event: React.MouseEvent): void => event.preventDefault()

export interface FloatingButtonsProps {
  doc: PdfDocument
  /** The shown spread's page boxes in content coordinates. */
  pages: readonly PlacedPageBox[]
  /** The content box's size. */
  content: Size
  /** F-065: the room between the note margins; without it, the whole content box. */
  bounds?: Bounds
  /** F-066: false while the note margins show (the slip is the editor) or the form changes. */
  popover: boolean
}

export function FloatingButtons({ doc, pages, content, bounds: room, popover }: FloatingButtonsProps): React.JSX.Element | null {
  const bounds = room ?? { left: 0, right: content.width }
  useHighlightInput(doc)
  const status = useHighlights((state) => state.status)
  const readOnly = useHighlights((state) => state.readOnly)
  const selection = useHighlights((state) => state.selection)
  const selectedId = useHighlights((state) => state.selectedId)
  const highlights = useHighlights((state) => state.highlights)
  const editingNoteId = useHighlights((state) => state.editingNoteId)
  const bookKey = useHighlights((state) => state.book?.bookKey ?? null)
  const currentColor = useSettings((state) => state.settings.highlightColor)

  // The popup belongs to a text selection: when there is none any more, it goes too.
  const meaningOpen = useMeaning((state) => state.open)
  useEffect(() => {
    if (meaningOpen && (selection === null || selection.kind !== 'text')) meaning.close()
  }, [meaningOpen, selection])

  // Hidden while the highlights are loading or none.
  if (status !== 'ok' && status !== 'changed') return null

  if (selection !== null) {
    const anchors = selectionAnchors(doc, pages, selection)
    if (anchors === null) return null
    const pick = (color?: HighlightColor): void => {
      // A failure was explained by the store (toast or log); the selection stays.
      highlightAction.highlight(color).catch(() => undefined)
    }
    return (
      <>
      <div data-ui="float" className={PILL_CLASS} style={abovePillPosition(anchors, content, bounds, HIGHLIGHT_PILL_ROOM_PX)}>
        <Button
          variant="ghost"
          size="sm"
          shape="pill"
          disabled={readOnly}
          title={readOnly ? READ_ONLY_TITLE : 'Highlight (H)'}
          onMouseDown={keepSelection}
          onClick={() => pick()}
        >
          <Highlighter aria-hidden="true" className="size-4 shrink-0" />
          Highlight
        </Button>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
        <ColorSwatches
          mode="create"
          current={currentColor}
          disabled={readOnly}
          disabledTitle={READ_ONLY_TITLE}
          onPick={pick}
        />
        <SearchPillButton text={searchTextOf(selection, undefined)} />
        <MeaningPillButton text={meaningTextOf(selection)} />
      </div>
      <MeaningPopup />
      </>
    )
  }

  const { byId } = rowsOf(highlights)
  const selected = selectedId === null ? undefined : byId.get(selectedId)
  const editing = editingNoteId === null ? undefined : byId.get(editingNoteId)
  const shownPages = pages.map((p) => p.page)
  const anchorOf = (row: HighlightRow): Box | null => {
    const part = firstShownPart(row, shownPages)
    return lineBox(pages, part.page, (shown) => rectsBox(doc, part.page, part.rects, shown))
  }

  const editor = (() => {
    if (!popover || editing === undefined || editingNoteId === null || status !== 'ok' || bookKey === null) return null
    const anchor = anchorOf(editing)
    if (anchor === null) return null
    return (
      <NoteEditor
        key={editing.id}
        form="popover"
        bookKey={bookKey}
        id={editingNoteId}
        initial={editing.note}
        readOnly={readOnly}
        anchor={anchor}
        content={content}
        bounds={bounds}
      />
    )
  })()

  // The note editor takes the pill's place while it is open.
  const pill = (() => {
    if (selected === undefined || selectedId === null || status !== 'ok') return null
    if (editingNoteId !== null && selected.ids.includes(editingNoteId)) return null
    const anchor = anchorOf(selected)
    if (anchor === null) return null
    const hasNote = selected.note !== null
    return (
      <div data-ui="float" className={PILL_CLASS} style={pillPosition(anchor, content, bounds, SELECTED_PILL_ROOM_PX)}>
        <ColorSwatches
          mode="recolor"
          current={selected.color}
          disabled={readOnly}
          disabledTitle={READ_ONLY_TITLE}
          onPick={(color) => {
            if (needsRecolor(selected, color)) {
              highlightsStore.getState().update(selectedId, { color }).catch(() => undefined)
            }
          }}
        />
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
        <Button
          variant="ghost"
          size="sm"
          shape="pill"
          aria-label={hasNote ? 'Edit note' : 'Add note'}
          disabled={readOnly}
          title={readOnly ? READ_ONLY_TITLE : hasNote ? 'Edit note (N)' : 'Add note (N)'}
          onMouseDown={keepSelection}
          onClick={() => void openNote(selectedId)}
        >
          <StickyNote aria-hidden="true" className="size-4 shrink-0" />
          {hasNote ? 'Edit note' : 'Add note'}
        </Button>
        <SearchPillButton text={searchTextOf(null, selected)} />
        <Button
          variant="ghost"
          size="sm"
          shape="pill"
          aria-label="Delete highlight"
          disabled={readOnly}
          title={readOnly ? READ_ONLY_TITLE : 'Delete highlight (Delete)'}
          onMouseDown={keepSelection}
          onClick={() => {
            highlightDeleter.deleteHighlight(selectedId).catch(() => undefined)
          }}
        >
          <Trash2 aria-hidden="true" className="size-4 shrink-0 text-danger" />
          Delete
        </Button>
      </div>
    )
  })()

  if (pill === null && editor === null) return null
  return (
    <>
      {pill}
      {editor}
    </>
  )
}
