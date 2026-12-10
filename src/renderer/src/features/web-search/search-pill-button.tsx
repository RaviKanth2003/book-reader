// F-035: the "Search" button of both highlight pills. Disabled (with a title) when the text has no
// letter or digit. It changes nothing saved, so a read-only file still searches.
import { Search } from 'lucide-react'
import { Button } from '../../components/ui/button'
import { hasSearchableChars } from '../../../../shared/lookup-text'
import { webSearch } from './index'

export function SearchPillButton({ text }: { text: string | null }): React.JSX.Element | null {
  if (text === null) return null
  const searchable = hasSearchableChars(text)
  return (
    <Button
      variant="ghost"
      size="sm"
      shape="pill"
      disabled={!searchable}
      title={searchable ? 'Search the web (S)' : 'Nothing to search'}
      // Keeps the page's selection and focus where they are.
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        webSearch.run(text).catch(() => undefined)
      }}
    >
      <Search aria-hidden="true" className="size-4 shrink-0" />
      Search
    </Button>
  )
}
