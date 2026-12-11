// F-036: the "Meaning" button of the text-selection pill, after "Search". Disabled (with a title) beyond
// 4 words or 80 characters. It changes nothing saved, so a read-only file still looks words up.
import { BookOpen } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { checkMeaningText } from '../../../../shared/meaning-text'
import { meaning, selectionRects } from './index'

export const MEANING_TOO_MANY_TITLE = 'Select up to 4 words'

export function MeaningPillButton({ text }: { text: string | null }): React.JSX.Element | null {
  if (text === null) return null
  const checked = checkMeaningText(text)
  if (!checked.ok && checked.reason === 'empty') return null
  return (
    <Button
      variant="ghost"
      size="sm"
      shape="pill"
      data-meaning-button=""
      disabled={!checked.ok}
      title={checked.ok ? 'Meaning (D)' : MEANING_TOO_MANY_TITLE}
      // Keeps the page's selection and focus where they are.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (checked.ok) meaning.request(checked.text, selectionRects(window.getSelection())).catch(() => undefined)
      }}
    >
      <BookOpen aria-hidden="true" className="size-4 shrink-0" />
      Meaning
    </Button>
  )
}
