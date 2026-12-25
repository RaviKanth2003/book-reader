// The app's text input (ui-design skill). Features use it instead of restyling a plain <input>.

export type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  ref?: React.Ref<HTMLInputElement>
}

/** The focus ring comes from the global :focus-visible style. */
export function Input({ type = 'text', className, ...props }: InputProps): React.JSX.Element {
  const classes = [
    'h-10 min-w-0 rounded-sm border border-border bg-surface px-3 text-base text-text',
    'placeholder:text-muted',
    className
  ]
  return <input type={type} data-ui="field" className={classes.filter(Boolean).join(' ')} {...props} />
}
