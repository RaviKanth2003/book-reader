// F-050: the Library's `Books | Notebook` switch, in the place of the Library's heading. A tab list:
// ArrowLeft and ArrowRight move to the other tab and show it (the focus ring comes from the global
// :focus-visible style, `--focus-ring`). Only the selected tab is in the Tab order.
import { useRef } from 'react'
import { Button } from '../../components/ui/button'

export type LibraryTab = 'books' | 'notebook'

const TABS: ReadonlyArray<{ id: LibraryTab; label: string }> = [
  { id: 'books', label: 'Books' },
  { id: 'notebook', label: 'Notebook' }
]

export function NotebookTabs({ tab, onSelect }: { tab: LibraryTab; onSelect(tab: LibraryTab): void }): React.JSX.Element {
  const refs = useRef<Array<HTMLButtonElement | null>>([])

  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>): void {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    const from = refs.current.findIndex((element) => element === event.target)
    if (from === -1) return
    event.preventDefault()
    const step = event.key === 'ArrowRight' ? 1 : TABS.length - 1
    const next = (from + step) % TABS.length
    refs.current[next]?.focus()
    onSelect((TABS[next] as (typeof TABS)[number]).id)
  }

  return (
    <div role="tablist" aria-label="Library view" className="flex items-center gap-1" onKeyDown={onKeyDown}>
      {TABS.map((entry, index) => {
        const selected = entry.id === tab
        return (
          <Button
            key={entry.id}
            ref={(element) => {
              refs.current[index] = element
            }}
            role="tab"
            id={`library-tab-${entry.id}`}
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            variant={selected ? 'selected' : 'ghost'}
            onClick={() => onSelect(entry.id)}
          >
            {entry.label}
          </Button>
        )
      })}
    </div>
  )
}
