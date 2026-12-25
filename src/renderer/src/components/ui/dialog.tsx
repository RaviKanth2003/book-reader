// The app's modal dialog shell (ui-design skill): a native <dialog> opened with showModal() while
// `open` is true, with the scrim token behind it. Callers pass the width (className), the first
// focus (initialFocusRef), their own close handling (onClose), the shared modalOpen flag and focus
// return.
import { useEffect, useRef } from 'react'

export interface DialogProps extends Omit<React.DialogHTMLAttributes<HTMLDialogElement>, 'open'> {
  ref?: React.Ref<HTMLDialogElement>
  open: boolean
  initialFocusRef?: React.RefObject<HTMLElement | null>
}

export function Dialog({
  ref,
  open,
  initialFocusRef,
  className,
  ...props
}: DialogProps): React.JSX.Element {
  const innerRef = useRef<HTMLDialogElement | null>(null)

  useEffect(() => {
    const dialog = innerRef.current
    if (dialog === null) return
    if (open && !dialog.open) {
      dialog.showModal()
      initialFocusRef?.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open, initialFocusRef])

  const classes = ['m-auto rounded-lg border border-border bg-surface-raised p-6 text-text backdrop:bg-scrim', className]
  return (
    <dialog
      data-ui="slip"
      ref={(node) => {
        innerRef.current = node
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }}
      className={classes.filter(Boolean).join(' ')}
      {...props}
    />
  )
}
