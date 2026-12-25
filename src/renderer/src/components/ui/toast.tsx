// One toast (ui-design skill): a message that stays until the reader dismisses it. F-008: an
// `info` tone and an optional action button ("Undo"); the store closes timed toasts.
import { CircleAlert, Info, TriangleAlert, X } from 'lucide-react'
import { Button } from './button'

export interface ToastProps {
  /** error: something the reader tried failed; storage: the storage layer had to step in; info: something the reader did (F-008). */
  tone: 'error' | 'storage' | 'info'
  message: string
  /** F-008: a text button in --accent before "Dismiss", such as "Undo". */
  action?: { label: string; run(): void }
  onDismiss(): void
  /** Hovered or focused: the toast's timeout pauses. */
  onHold?(): void
  onRelease?(): void
}

const ICONS = { error: CircleAlert, storage: TriangleAlert, info: Info } as const
const ICON_COLORS = { error: 'text-danger', storage: 'text-warning', info: 'text-muted' } as const

export function Toast({ tone, message, action, onDismiss, onHold, onRelease }: ToastProps): React.JSX.Element {
  const Icon = ICONS[tone]
  return (
    <div
      data-testid="toast"
      data-ui="slip"
      data-tone={tone}
      role={tone === 'error' ? 'alert' : 'status'}
      onMouseEnter={onHold}
      onMouseLeave={onRelease}
      onFocus={onHold}
      onBlur={onRelease}
      className="pointer-events-auto flex w-96 max-w-[calc(100vw-2rem)] items-start gap-3 rounded-md border border-border bg-surface-raised p-3 shadow-page"
    >
      <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${ICON_COLORS[tone]}`} />
      <p className="min-w-0 flex-1 self-center text-sm break-words text-text">{message}</p>
      {action !== undefined && (
        <Button variant="ghost" size="sm" className="text-accent!" onClick={() => action.run()}>
          {action.label}
        </Button>
      )}
      {/* F-058: Margin shows the X and hides the word, which stays the button's name. */}
      <Button variant="ghost" size="sm" title="Dismiss" data-dismiss="" onClick={onDismiss}>
        <span data-dismiss-word="">Dismiss</span>
        <X aria-hidden="true" data-dismiss-icon="" className="hidden size-5 shrink-0" />
      </Button>
    </div>
  )
}
