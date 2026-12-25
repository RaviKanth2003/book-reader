// Go-to-page (F-004): a small raised panel above the indicator. Enter jumps to a printed label or
// a page number (lib/page-labels.ts); an error keeps it open with the message; Escape closes it.
import { CircleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { resolveGoTo } from '../../lib/page-labels'
import type { SetOffsetOutcome } from './set-page-offset'

export interface GoToPageProps {
  pageCount: number
  labels: readonly string[] | null
  /** Changes each time go-to-page is asked for (open, Ctrl+G again): focus and select the text. */
  focusRequest: number
  /** F-040: the lower PDF page of the spread shown. */
  pdfPage: number
  /** F-040: the PDF has real labels, so no offset is offered. */
  hasPdfLabels: boolean
  /** F-040: the saved offset (0 = none). */
  pageOffset: number
  /** F-040: a typed printed number, or null to clear; resolves with the outcome. */
  onSetOffset(input: string | null): Promise<SetOffsetOutcome>
  onGo(page: number): void
  onClose(): void
  /** Where the panel stands; by default centred above the indicator. */
  className?: string
}

export function GoToPage({
  pageCount,
  labels,
  focusRequest,
  pdfPage,
  hasPdfLabels,
  pageOffset,
  onSetOffset,
  onGo,
  onClose,
  className = 'bottom-12 left-1/2 -translate-x-1/2'
}: GoToPageProps): React.JSX.Element {
  const [text, setText] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [rowOpen, setRowOpen] = useState(false)
  const [printed, setPrinted] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const printedRef = useRef<HTMLInputElement>(null)
  const id = useId()

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusRequest])

  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const result = resolveGoTo(text, pageCount, labels)
    if (result.ok) onGo(result.page)
    else setMessage(result.message)
  }

  const openRow = (): void => {
    setMessage(null)
    setPrinted('')
    setRowOpen(true)
  }
  useEffect(() => {
    if (rowOpen) printedRef.current?.focus()
  }, [rowOpen])

  const closeRow = (): void => {
    setMessage(null)
    setRowOpen(false)
    inputRef.current?.focus()
  }

  /** A refusal keeps the row open with the message and focus in it; success closes the panel. */
  const setOffset = async (input: string | null): Promise<void> => {
    const outcome = await onSetOffset(input)
    if (outcome.ok) {
      onClose()
      return
    }
    setMessage(outcome.message)
    printedRef.current?.focus()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLFormElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    if (rowOpen) closeRow()
    else onClose()
  }

  return (
    <form
      data-testid="go-to-page"
      onSubmit={submit}
      onKeyDown={onKeyDown}
      data-ui="float"
      className={`absolute flex w-72 flex-col gap-2 rounded-lg bg-surface-raised p-4 shadow-page ${className}`}
    >
      <label htmlFor={`${id}-input`} className="text-sm font-semibold text-text">
        Go to page
      </label>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id={`${id}-input`}
          aria-label="Go to page"
          aria-invalid={message !== null}
          aria-describedby={message === null ? undefined : `${id}-message`}
          autoComplete="off"
          spellCheck={false}
          placeholder={labels === null ? `1–${pageCount}` : 'Printed page or number'}
          value={text}
          onChange={(event) => setText(event.target.value)}
          className="flex-1"
        />
        <Button type="submit" variant="primary">
          Go
        </Button>
      </div>
      {!hasPdfLabels &&
        (rowOpen ? (
          <div className="flex items-center gap-2">
            <label htmlFor={`${id}-printed`} className="text-sm text-text">
              PDF page {pdfPage} is printed page
            </label>
            <Input
              ref={printedRef}
              id={`${id}-printed`}
              inputMode="numeric"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={message !== null}
              aria-describedby={message === null ? undefined : `${id}-message`}
              value={printed}
              onChange={(event) => setPrinted(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                void setOffset(printed)
              }}
              className="w-16"
            />
            <Button type="button" variant="primary" onClick={() => void setOffset(printed)}>
              Set
            </Button>
            <Button type="button" variant="secondary" onClick={closeRow}>
              Cancel
            </Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-1">
            {pageOffset > 0 && (
              <p className="text-sm text-text-muted">Page numbers start at PDF page {pageOffset + 1}</p>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={openRow}>
                Set printed page number…
              </Button>
              {pageOffset > 0 && (
                <Button type="button" variant="ghost" onClick={() => void setOffset(null)}>
                  Use PDF page numbers
                </Button>
              )}
            </div>
          </div>
        ))}
      {message !== null && (
        <p
          id={`${id}-message`}
          role="alert"
          data-testid="go-to-message"
          className="flex items-center gap-1.5 text-sm text-text"
        >
          <CircleAlert aria-hidden="true" className="size-4 shrink-0 text-danger" />
          {message}
        </p>
      )}
    </form>
  )
}
