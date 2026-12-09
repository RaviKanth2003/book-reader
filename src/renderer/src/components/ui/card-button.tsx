// The app's card button (ui-design skill, F-011): a whole card that is one button, such as a book
// in the library. No fixed height or padding (the card's content sets them); the focus ring comes
// from the global :focus-visible style.

export interface CardButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: React.Ref<HTMLButtonElement>
}

export function CardButton({ type = 'button', className, ...props }: CardButtonProps): React.JSX.Element {
  const classes = [
    'group flex min-w-0 cursor-pointer flex-col items-stretch gap-2 rounded-md bg-transparent p-0 text-left text-text',
    className
  ]
  return <button type={type} className={classes.filter(Boolean).join(' ')} {...props} />
}
