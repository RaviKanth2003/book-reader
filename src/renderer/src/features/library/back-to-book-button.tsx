// "Back to <book>" (F-011, ADV-10): while the library covers an open book it takes the title's
// place and closes the library at the same page, like Ctrl+L and Escape do.
import { ArrowLeft } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { toggleLibrary } from './index'

export function BackToBookButton({ title }: { title: string }): React.JSX.Element {
  return (
    <Button variant="ghost" size="sm" title={`Back to ${title}`} onClick={toggleLibrary} className="min-w-0 max-w-full">
      <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
      <span className="truncate">Back to {title}</span>
    </Button>
  )
}
