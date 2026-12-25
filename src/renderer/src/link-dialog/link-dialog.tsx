// F-028: the link question, drawn in the app's own look inside its own locked-down view (D15).
// Main holds the address; this page only shows it and sends the reader's answer. "Cancel" has
// focus first, so Enter never opens a link unless the reader moved focus to "Open" (learner,
// 2026-11-26). Main ignores an "Open" in the first 300 ms after this page loaded.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/button'
import type { LinkChoice, LinkQuestionApi, LinkQuestionData } from '../../../shared/ipc'

export const LINK_DIALOG_TITLE = 'Open this link in your browser?'
const PLAIN_WORDS = 'This opens in your normal browser. Book Reader itself stays offline.'

export interface LinkDialogProps {
  api: LinkQuestionApi
  question: LinkQuestionData
}

export function LinkDialog({ api, question }: LinkDialogProps): React.JSX.Element {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const openRef = useRef<HTMLButtonElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  /** An answer is on its way to main: no second one is sent. */
  const answering = useRef(false)
  const [closing, setClosing] = useState(false)

  const answer = useCallback(
    (choice: LinkChoice): void => {
      if (answering.current) return
      answering.current = true
      api.answerLinkQuestion(choice).then(
        (accepted) => {
          // Accepted: main removes this view after the 150 ms fade. Ignored (an early "Open"): stay.
          if (accepted) setClosing(true)
          else answering.current = false
        },
        () => {
          answering.current = false
        }
      )
    },
    [api]
  )

  // "Cancel" has focus first; the dialog is then ready for input (`data-ready`, read by main's test hook).
  useEffect(() => {
    cancelRef.current?.focus()
    dialogRef.current?.setAttribute('data-ready', 'true')
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Tab') {
        // Two buttons: Tab and Shift+Tab both go to the other one (focus stays in the dialog).
        event.preventDefault()
        const next = document.activeElement === cancelRef.current ? openRef.current : cancelRef.current
        next?.focus()
      } else if (event.key === 'Escape') {
        event.preventDefault()
        answer('cancel')
      } else if (event.key === 'Enter') {
        // Enter activates the focused button only: "Cancel" unless the reader moved to "Open".
        event.preventDefault()
        const focused = document.activeElement
        if (focused === cancelRef.current || focused === openRef.current) (focused as HTMLButtonElement).click()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [answer])

  /** A press on the dimmed backdrop, outside the dialog, cancels. */
  const onBackdropMouseDown = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (event.target === event.currentTarget) answer('cancel')
  }

  return (
    <div
      data-testid="link-backdrop"
      onMouseDown={onBackdropMouseDown}
      className={`fixed inset-0 flex items-center justify-center bg-scrim p-4 ${closing ? 'animate-fade-out' : 'animate-fade-in'}`}
    >
      <div
        data-testid="link-dialog"
        data-ui="slip question"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="link-dialog-title"
        aria-describedby="link-dialog-words"
        className="flex max-h-full w-[min(32rem,calc(100vw-2rem))] flex-col gap-4 rounded-lg border border-border bg-surface-raised p-6 text-text shadow-(--page-shadow)"
      >
        <h2 id="link-dialog-title" className="m-0 text-lg font-extrabold text-text">
          {LINK_DIALOG_TITLE}
        </h2>
        <p id="link-dialog-words" className="m-0 text-sm text-muted">
          {PLAIN_WORDS}
        </p>
        {/* React writes the address as a text node (textContent), never as HTML. A URL reads
            left to right; a long one wraps anywhere and scrolls inside the box after 6 lines. */}
        <div
          data-testid="link-address"
          data-ui="field"
          dir="ltr"
          className="max-h-[calc(6lh+1rem+2px)] overflow-y-auto rounded-sm border border-border bg-surface px-3 py-2 text-sm text-text [overflow-wrap:anywhere]"
        >
          {question.url}
        </div>
        <div className="flex justify-end gap-3">
          <Button ref={cancelRef} variant="secondary" data-choice="cancel" onClick={() => answer('cancel')}>
            Cancel
          </Button>
          <Button ref={openRef} variant="primary" data-choice="open" onClick={() => answer('open')}>
            Open
          </Button>
        </div>
      </div>
    </div>
  )
}
