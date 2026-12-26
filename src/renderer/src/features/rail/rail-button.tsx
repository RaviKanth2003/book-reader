// F-061: a button of the Margin rail, with its name in a label beside it on hover and focus.
import type { LucideIcon } from 'lucide-react'

export interface RailButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  name: string
  shortcut?: string
  /** F-065: words for the label in place of the name (why the button shows nothing now). */
  hint?: string
  Icon: LucideIcon
  ref?: React.Ref<HTMLButtonElement>
}

export function RailButton({ name, shortcut, hint, Icon, ...props }: RailButtonProps): React.JSX.Element {
  return (
    <div data-rail-item="">
      <button type="button" aria-label={name} aria-description={hint} {...props}>
        <Icon aria-hidden="true" className="size-6" />
      </button>
      <span data-rail-label="" aria-hidden="true">
        {hint ?? (shortcut === undefined ? name : `${name} (${shortcut})`)}
      </span>
    </div>
  )
}
