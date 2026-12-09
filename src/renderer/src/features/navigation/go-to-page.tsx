// Go-to-page (F-004): a small raised panel above the indicator. Enter jumps to a printed label or
// a page number (lib/page-labels.ts); an error keeps it open with the message; Escape closes it.
import { CircleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '../../components/ui/button'
import { Input } from '../../components/ui/input'
import { resolveGoTo } from '../../lib/page-labels'

export interface GoToPageProps {
  pageCount: number
  labels: readonly string[] | null
  /** Changes each time go-to-page is asked for (open, Ctrl+G again): focus and select the text. */
  focusRequest: number
  onGo(page: number): void
  onClose(): void
}

export function GoToPage({
  pageCount,
  labels,
  focusRequest,
  onGo,
  onClose
}: GoToPageProps): React.JSX.Element {
  const [text, setText] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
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

  const onKeyDown = (event: React.KeyboardEvent<HTMLFormElement>): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    onClose()
  }

  return (
    <form
      data-testid="go-to-page"
      onSubmit={submit}
      onKeyDown={onKeyDown}
      className="absolute bottom-12 left-1/2 flex w-72 -translate-x-1/2 flex-col gap-2 rounded-lg bg-surface-raised p-4 shadow-page"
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
