// The app's round icon-only button (ui-design skill): an `aria-label` and a tooltip with the same
// text plus the shortcut. 40 px; the page arrows use the 56 px size.

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'title'> {
  /** The accessible name; also the tooltip. */
  label: string
  /** Shown in the tooltip after the label, e.g. "Next spread (→)". */
  shortcut?: string
  /** F-010: a tooltip other than the label (e.g. why the button is disabled). */
  tooltip?: string
  /** sm: 28 px (inside a pill, F-011's folder pills); md: 40 px; lg: 56 px (page arrows). */
  size?: 'sm' | 'md' | 'lg'
  ref?: React.Ref<HTMLButtonElement>
}

const SIZES = { sm: 'size-7', md: 'size-10', lg: 'size-14' } as const

/** The focus ring comes from the global :focus-visible style. Pass the icon as the child. */
export function IconButton({
  label,
  shortcut,
  tooltip,
  size = 'md',
  type = 'button',
  className,
  ...props
}: IconButtonProps): React.JSX.Element {
  const classes = [
    'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-pill',
    'bg-surface-raised text-text enabled:hover:bg-accent-soft',
    'transition-[background-color,opacity] duration-(--duration-fast) ease-soft',
    'disabled:cursor-default',
    SIZES[size],
    className
  ]
  return (
    <button
      type={type}
      data-ui="icon-button"
      data-size={size}
      aria-label={label}
      title={tooltip ?? (shortcut === undefined ? label : `${label} (${shortcut})`)}
      className={classes.filter(Boolean).join(' ')}
      {...props}
    />
  )
}
