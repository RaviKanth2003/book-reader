// The app's menu (F-061; F-055 reuses it): a button that opens a panel of controls. Escape, a click
// outside or the button again closes it and focus returns to the button; arrows and Tab move inside.
// The parent holds `open`; a control that closes the menu itself just sets it (no focus return).
import { useEffect, useLayoutEffect, useRef } from 'react'
import { menuKeyAction, returnsFocus, type MenuClose } from '../../lib/menu'

export function Menu({
  label,
  open,
  onOpenChange,
  button,
  panelTestId,
  panelClassName,
  children
}: {
  label: string
  open: boolean
  onOpenChange(open: boolean, reason?: MenuClose): void
  button(props: {
    ref: React.Ref<HTMLButtonElement>
    'aria-expanded': boolean
    onClick(event: React.MouseEvent): void
  }): React.ReactNode
  panelTestId?: string
  panelClassName?: string
  children: React.ReactNode
}): React.JSX.Element {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  /** Opened by a key: the first control gets the focus. */
  const byKey = useRef(false)
  const change = useRef(onOpenChange)
  useLayoutEffect(() => {
    change.current = onOpenChange
  })

  useEffect(() => {
    if (!open) return
    const controls = (): HTMLElement[] =>
      Array.from(panelRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])
    if (byKey.current) controls()[0]?.focus()

    const close = (reason: MenuClose): void => {
      change.current(false, reason)
      const back = (): void => {
        const active = document.activeElement
        if (returnsFocus(reason, active === null || active === document.body)) buttonRef.current?.focus()
      }
      // A click outside: after the browser has moved the focus to what was clicked.
      if (reason === 'outside') window.setTimeout(back, 0)
      else back()
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.ctrlKey || event.altKey || event.metaKey) return
      const items = controls()
      const index = items.indexOf(document.activeElement as HTMLElement)
      const action = menuKeyAction(event.key, event.shiftKey, index, items.length)
      if (action === null) return
      event.preventDefault()
      event.stopPropagation()
      if (action.kind === 'close') close('escape')
      else items[action.index]?.focus()
    }
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node
      if (panelRef.current?.contains(target) === true || buttonRef.current?.contains(target) === true) return
      close('outside')
    }
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [open])

  return (
    <>
      {button({
        ref: buttonRef,
        'aria-expanded': open,
        onClick: (event) => {
          byKey.current = event.detail === 0
          if (!open) onOpenChange(true)
          else {
            onOpenChange(false, 'button')
            buttonRef.current?.focus()
          }
        }
      })}
      {open && (
        <div ref={panelRef} role="group" aria-label={label} data-testid={panelTestId} className={panelClassName}>
          {children}
        </div>
      )}
    </>
  )
}
