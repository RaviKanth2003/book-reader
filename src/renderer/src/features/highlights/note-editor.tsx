// F-016: the note editor, a popover beside the selected highlight (a thin view over note-draft.ts).
// It holds no `modalOpen`: outside the text box page keys still work. Its own keys stay inside it
// (H, 1-5, N, Delete and the arrows type or move the cursor and change nothing else); Escape and
// "Done" save and close it, and so does a click outside it (the badge excepted: it reopens it).
// Unmounting (page change, book change) saves what is not saved yet.
import { CircleAlert, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { IconButton } from '../../components/ui/icon-button'
import { Button } from '../../components/ui/button'
import { MAX_NOTE_LENGTH } from '../../lib/highlight-color'
import type { Box } from '../../lib/link-geometry'
import type { Size } from '../../pdf'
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

export interface NoteEditorProps {
  /** The book the editor was opened for: its saves go there even if another book opens. */
  bookKey: string
  id: string
  /** The note as saved when the editor opened. */
  initial: string | null
  readOnly: boolean
  /** The highlight's last line in content coordinates. */
  anchor: Box
  content: Size
}

/** Below the highlight, or above it when there is no room; inside the reading area. */
function placement(anchor: Box, content: Size): React.CSSProperties {
  const width = Math.min(WIDTH_PX, Math.max(0, content.width - 2 * EDGE_PX))
  const left = Math.max(EDGE_PX, Math.min(anchor.x, content.width - width - EDGE_PX))
  const below = anchor.y + anchor.height + GAP_PX
  if (below + HEIGHT_GUESS_PX <= content.height || anchor.y - GAP_PX < HEIGHT_GUESS_PX) {
    return { top: `${below}px`, left: `${left}px`, width: `${width}px` }
  }
  return { bottom: `${content.height - anchor.y + GAP_PX}px`, left: `${left}px`, width: `${width}px` }
}

export function NoteEditor({ bookKey, id, initial, readOnly, anchor, content }: NoteEditorProps): React.JSX.Element {
  const [state, setState] = useState({ text: initial ?? '', notSaved: false })
  const rootRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const draftRef = useRef<NoteDraft | null>(null)
  const closing = useRef(false)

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
    box.focus()
    box.setSelectionRange(box.value.length, box.value.length)
  }, [])

  /** Saves, then closes; a failed save keeps the editor open with the text and "Not saved yet". */
  const saveAndClose = useCallback((): void => {
    const draft = draftRef.current
    if (draft === null || closing.current) return
    closing.current = true
    draft.close().then(
      () => highlightsStore.getState().closeNoteEditor(),
      () => {
        closing.current = false
      }
    )
  }, [])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (rootRef.current?.contains(target) === true) return
      if (target.closest('[data-testid="note-badge"]') !== null) return
      saveAndClose()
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
      saveAndClose()
    }
  }

  const length = state.text.length
  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Note editor"
      data-testid="note-editor"
      className="absolute z-20 flex flex-col gap-2 rounded-md border border-border bg-surface-raised p-3 shadow-page motion-safe:animate-fade-in"
      style={placement(anchor, content)}
      onKeyDown={onKeyDown}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-text">Note</span>
        <IconButton label="Close note" size="sm" onClick={saveAndClose}>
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
        <span className="min-w-0 text-xs">
          {state.notSaved ? (
            <span className="flex items-center gap-1 text-danger">
              <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
              Not saved yet
            </span>
          ) : length >= COUNT_FROM ? (
            <span className="text-muted">{`${length.toLocaleString('en-US')} / ${MAX_NOTE_LENGTH.toLocaleString('en-US')}`}</span>
          ) : null}
        </span>
        <Button size="sm" variant="secondary" onClick={saveAndClose}>
          Done
        </Button>
      </div>
    </div>
  )
}
