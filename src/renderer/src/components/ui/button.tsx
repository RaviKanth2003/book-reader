// The app's button (ui-design skill). Features use it instead of restyling a plain <button>.

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'selected' | 'raised'
export type ButtonSize = 'sm' | 'md' | 'lg'
export type ButtonShape = 'rounded' | 'pill'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary: the one main action of a view; secondary: toolbar actions; ghost: quiet text actions;
   * selected: the chosen option of a toggle group (pair it with `aria-pressed`); raised: a
   * control floating over the reading area, like the page indicator.
   */
  variant?: ButtonVariant
  size?: ButtonSize
  /** rounded: the usual button corners; pill: fully round ends (the page indicator, badges). */
  shape?: ButtonShape
  ref?: React.Ref<HTMLButtonElement>
}

/** The soft hover fade of the variants that change color on hover. */
const HOVER_FADE = 'transition-colors duration-(--duration-fast) ease-soft'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: `bg-accent text-accent-contrast hover:bg-accent-hover ${HOVER_FADE}`,
  secondary: `border border-border bg-surface text-text hover:bg-accent-soft ${HOVER_FADE}`,
  ghost: `bg-transparent text-text hover:bg-accent-soft ${HOVER_FADE}`,
  // The pressed accent on the soft accent: at least 5.3:1 in every theme (plain --accent is
  // 4.3:1 on --accent-soft in Light and Sepia). No hover change, so no fade: the state shows at
  // once and follows a theme change at once.
  selected: 'bg-accent-soft text-accent-hover',
  raised: `bg-surface-raised text-text hover:bg-accent-soft ${HOVER_FADE}`
}

/** Height and text size. The side padding depends on the shape too, see PADDING. */
const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 text-sm',
  md: 'h-10 text-base',
  lg: 'h-12 text-lg'
}

const SHAPES: Record<ButtonShape, string> = {
  rounded: 'rounded-md',
  pill: 'rounded-pill'
}

// A pill's round ends take room from the sides, so it gets 4 px more padding per side. One table
// (rather than a pill class added on top of px-3) keeps a single padding class per button: two
// classes for the same property would leave the winner to the order of Tailwind's CSS.
const PADDING: Record<ButtonShape, Record<ButtonSize, string>> = {
  rounded: { sm: 'px-3', md: 'px-4', lg: 'px-6' },
  pill: { sm: 'px-4', md: 'px-5', lg: 'px-7' }
}

/** The focus ring comes from the global :focus-visible style. */
export function Button({
  variant = 'secondary',
  size = 'md',
  shape = 'rounded',
  type = 'button',
  className,
  ...props
}: ButtonProps): React.JSX.Element {
  const classes = [
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 font-semibold',
    'disabled:cursor-default disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    SHAPES[shape],
    PADDING[shape][size],
    className
  ]
  return (
    <button
      type={type}
      data-ui="button"
      data-variant={variant}
      data-size={size}
      className={classes.filter(Boolean).join(' ')}
      {...props}
    />
  )
}
