// F-016: the note editor, a popover beside the selected highlight (a thin view over note-draft.ts).
// F-066: while the note margins show, the same editor is the highlight's slip (form 'slip',
// styled in styles.css). One draft from opening to closing, in either form.
// It holds no `modalOpen`: outside the text box page keys still work. Its own keys stay inside it
// (H, 1-5, N, Delete and the arrows type or move the cursor and change nothing else); Escape and
// "Done" save and close it, and so does a click outside it (the badge excepted: it reopens it; a
// slip or "+n" excepted: openNote and the list close it, once it has saved).
// Unmounting (page change, book change) saves what is not saved yet.
import { CircleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import { Button } from '../../components/ui/button'
import { MAX_NOTE_LENGTH } from '../../lib/highlight-color'
import type { HighlightRow } from '../../lib/highlight-groups'
import type { Box } from '../../lib/link-geometry'
import { slipWords } from '../../lib/margin-slips'
import type { Size } from '../../pdf'
import { marginNotesStore } from '../../stores/margin-notes-store'
import { highlightsStore } from './app-highlights'
import { createNoteDraft, type NoteDraft } from './note-draft'

const WIDTH_PX = 320
const GAP_PX = 8
/** Narrow windows: the editor keeps this much room at the edges. */
const EDGE_PX = 8
/** A guess of the editor's height, to decide between below and above the highlight. */
const HEIGHT_GUESS_PX = 230
/** The count shows from here on. */
const COUNT_FROM = 1800

export type NoteEditorProps = {
  /** The book the editor was opened for: its saves go there even if another book opens. */
  bookKey: string
  id: string
  /** The note as saved when the editor opened. */
  initial: string | null
  readOnly: boolean
} & (PopoverForm | SlipForm)

interface PopoverForm {
  form: 'popover'
  /** The highlight's last line in content coordinates. */
  anchor: Box
  content: Size
  /** The room across (F-065: between the note margins). */
  bounds: { left: number; right: number }
}

interface SlipForm {
  form: 'slip'
  row: HighlightRow
  /** The page's label, for an area highlight's heading. */
  label: string
  /** The top in the page's margin, and the margin's height. */
  top: number
  room: number
  /** Closed by "Done" or Escape: the focus goes to the slip. */
  onDone(): void
}

/** The mounted editor, if any. close() resolves true when saved and closed, false when the save failed. */
export interface OpenNoteEditor {
  id: string
  close(): Promise<boolean>
}

let mounted: OpenNoteEditor | null = null

export function openNoteCloser(): OpenNoteEditor | null {
  return mounted
}

/** Below the highlight, or above it when there is no room; inside `bounds`. */
function placement(anchor: Box, content: Size, bounds: PopoverForm['bounds']): React.CSSProperties {
  const width = Math.min(WIDTH_PX, Math.max(0, bounds.right - bounds.left - 2 * EDGE_PX))
  const left = Math.max(bounds.left + EDGE_PX, Math.min(anchor.x, bounds.right - width - EDGE_PX))
  const below = anchor.y + anchor.height + GAP_PX
  if (below + HEIGHT_GUESS_PX <= content.height || anchor.y - GAP_PX < HEIGHT_GUESS_PX) {
    return { top: `${below}px`, left: `${left}px`, width: `${width}px` }
  }
  return { bottom: `${content.height - anchor.y + GAP_PX}px`, left: `${left}px`, width: `${width}px` }
}

export function NoteEditor(props: NoteEditorProps): React.JSX.Element {
  const { bookKey, id, initial, readOnly } = props
  const [state, setState] = useState({ text: initial ?? '', notSaved: false })
  const rootRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const draftRef = useRef<NoteDraft | null>(null)
  /** The close on its way, so that every asker gets the same answer. */
  const pending = useRef<Promise<boolean> | null>(null)
  /** "Done" or Escape asked: the slip form hands the focus to the slip. */
  const focusBack = useRef(false)
  const onDoneRef = useRef<(() => void) | null>(null)
  useLayoutEffect(() => {
    onDoneRef.current = props.form === 'slip' ? props.onDone : null
  })

  useEffect(() => {
    const draft = createNoteDraft({
      bookKey,
      id,
      initial,
      save: (key, highlightId, changes) => highlightsStore.getState().update(highlightId, changes, key),
      saveSync: (key, highlightId, changes) =>
        window.bookReader.updateHighlightSync(key, highlightId, changes).ok,
      setTimer: (fn, ms) => window.setTimeout(fn, ms),
      clearTimer: (handle) => window.clearTimeout(handle as number),
      onChange: setState
    })
    draftRef.current = draft
    // Closing the window doesn't unmount React: a draft still waiting for its 1 s timer is sent
    // here, synchronously (as F-026 does for the page).
    const onUnload = (): void => draft.flushSync()
    window.addEventListener('beforeunload', onUnload)
    // Unmounting (a page or book change) saves what is not saved yet; a failure was explained by
    // main's toast.
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      draftRef.current = null
      draft.close().catch(() => undefined)
    }
    // The editor is keyed by the highlight: its book, id and first text never change while mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const box = boxRef.current
    if (box === null) return
    // A slip is focused before it has its measured place: scrolling to it would move the book.
    box.focus(props.form === 'slip' ? { preventScroll: true } : undefined)
    box.setSelectionRange(box.value.length, box.value.length)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** Saves, then closes; a failed save keeps the editor open with the text and "Not saved yet". */
  const saveAndClose = useCallback((): Promise<boolean> => {
    if (pending.current !== null) return pending.current
    const draft = draftRef.current
    if (draft === null) return Promise.resolve(true)
    const closing = draft.close().then(
      () => {
        // A late answer must never close the next editor.
        if (draftRef.current === draft) {
          if (focusBack.current) onDoneRef.current?.()
          highlightsStore.getState().closeNoteEditor()
        }
        return true
      },
      () => {
        pending.current = null
        focusBack.current = false
        return false
      }
    )
    pending.current = closing
    return closing
  }, [])

  /** "Done" and Escape. */
  const done = useCallback((): void => {
    focusBack.current = true
    void saveAndClose()
  }, [saveAndClose])

  useLayoutEffect(() => {
    const self: OpenNoteEditor = { id, close: saveAndClose }
    mounted = self
    return () => {
      if (mounted === self) mounted = null
    }
  }, [id, saveAndClose])

  // The slip form points at its highlight as the slip did; the outline goes with the editor.
  const rowId = props.form === 'slip' ? props.row.id : null
  useLayoutEffect(
    () => () => {
      if (rowId !== null && marginNotesStore.getState().pointedId === rowId) marginNotesStore.getState().point(null)
    },
    [rowId]
  )

  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (rootRef.current?.contains(target) === true) return
      if (target.closest('[data-testid="note-badge"], [data-slip], [data-slip-fold]') !== null) return
      void saveAndClose()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [saveAndClose])

  const onKeyDown = (event: React.KeyboardEvent): void => {
    // Ctrl/Alt/Meta shortcuts (Settings, Library, panels) still reach the app.
    if (!event.ctrlKey && !event.altKey && !event.metaKey) event.stopPropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      done()
    }
  }

  const length = state.text.length
  const status = state.notSaved ? (
    <span className="flex items-center gap-1 text-danger">
      <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
      Not saved yet
    </span>
  ) : length >= COUNT_FROM ? (
    <span className="text-muted">{`${length.toLocaleString('en-US')} / ${MAX_NOTE_LENGTH.toLocaleString('en-US')}`}</span>
  ) : null

  if (props.form === 'slip') {
    const { row, label, top, room } = props
    const words = slipWords({ ...row, note: null }, label)
    const { point } = marginNotesStore.getState()
    return (
      <div
        ref={rootRef}
        role="group"
        aria-label="Note editor"
        data-testid="note-editor"
        data-slip-editor=""
        data-highlight-id={row.id}
        data-line={status === null ? undefined : ''}
        style={{ top: `${top}px`, '--room': `${room}px` } as React.CSSProperties}
        onKeyDown={onKeyDown}
        onPointerEnter={() => point(row.id)}
        onPointerLeave={() => point(null)}
        onFocus={() => point(row.id)}
      >
        <div data-slip-editor-head="">
          <span aria-hidden="true" data-slip-mark="" style={{ backgroundColor: `var(--mark-${row.color})` }} />
          <span data-slip-editor-words="" dir="auto">
            {words.heading ?? words.text}
          </span>
        </div>
        <span data-slip-editor-label="">Note</span>
        <textarea
          ref={boxRef}
          aria-label="Note"
          dir="auto"
          maxLength={MAX_NOTE_LENGTH}
          readOnly={readOnly}
          value={state.text}
          onChange={(event) => draftRef.current?.setText(event.target.value)}
        />
        {status !== null && <span data-slip-editor-line="">{status}</span>}
        <Button size="sm" variant="primary" onClick={done}>
          Done
        </Button>
      </div>
    )
  }

  const { anchor, content, bounds } = props
  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Note editor"
      data-testid="note-editor"
      className="absolute z-20 flex flex-col gap-2 rounded-md border border-border bg-surface-raised p-3 shadow-page motion-safe:animate-fade-in"
      style={placement(anchor, content, bounds)}
      onKeyDown={onKeyDown}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-text">Note</span>
        <IconButton label="Close note" size="sm" onClick={done}>
          <X aria-hidden="true" className="size-4" />
        </IconButton>
      </div>
      <textarea
        ref={boxRef}
        aria-label="Note"
        dir="auto"
        rows={4}
        maxLength={MAX_NOTE_LENGTH}
        readOnly={readOnly}
        value={state.text}
        className="field-sizing-content max-h-64 min-h-28 w-full resize-none rounded-sm border border-border bg-surface px-3 py-2 text-base text-text"
        onChange={(event) => draftRef.current?.setText(event.target.value)}
      />
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 text-xs">{status}</span>
        <Button size="sm" variant="secondary" onClick={done}>
          Done
        </Button>
      </div>
    </div>
  )
}
