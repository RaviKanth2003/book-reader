// F-036 AC-6: the popup draws a result as text, never as HTML. A `.ts` file (vitest only includes
// `*.test.ts`), so no JSX: the component is rendered with createElement.
//
// The plan names the file, not the props. The contract these tests fix: `MeaningPopupView` is the card
// (everything inside the positioned wrapper) with
//   { text: string; result: MeaningResult; expanded: boolean; onShowMore(): void; onSearch(): void; onClose(): void }
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { MeaningResult } from '../../../../shared/ipc'
import { MeaningPopupView } from './meaning-popup'

const EVIL = '<img src=x onerror=alert(1)>'
const noop = () => undefined

function render(result: MeaningResult, text = 'run', expanded = false): string {
  return renderToStaticMarkup(
    createElement(MeaningPopupView, { text, result, expanded, onShowMore: noop, onSearch: noop, onClose: noop })
  )
}

describe('MeaningPopupView (F-036)', () => {
  // Catches: dangerouslySetInnerHTML (or any HTML string building) for the headword, the "Form of" line, a
  // gloss or an example, an unescaped selection text in the label or the "No entry" line. The control: the
  // same markup does show the characters as text, so the test is not passing on an empty popup.
  it('F036_AC6_resultIsTextNotHtml', () => {
    const found = render(
      {
        status: 'found',
        headword: `head${EVIL}`,
        formOf: `base${EVIL}`,
        senses: [{ pos: `noun${EVIL}`, gloss: `gloss ${EVIL}`, example: `example ${EVIL}` }]
      },
      `sel${EVIL}`
    )
    expect(found).toContain('&lt;img')
    expect(found).toContain('gloss ')
    expect(found).toContain('example ')
    expect(found).toContain('head&lt;img')
    expect(found).toContain('base&lt;img')
    expect(found.toLowerCase()).not.toMatch(/<img/)
    expect(found.toLowerCase()).not.toMatch(/<[^>]*\sonerror=/)
    // every `<` in the markup starts a tag the app wrote: none of them is an img or script, and the only
    // svgs are the app's two icons (Search, Close)
    expect(found.toLowerCase()).not.toMatch(/<(img|script|iframe|style|object)\b/)
    expect(found.match(/<svg\b[^>]*>/g)).toEqual([expect.stringContaining('lucide-search'), expect.stringContaining('lucide-x')])

    const none = render({ status: 'none' }, `a${EVIL}`)
    expect(none).toContain('No entry for')
    expect(none).toContain('&lt;img')
    expect(none.toLowerCase()).not.toMatch(/<img/)

    const unreadable = render({ status: 'unreadable' }, `a${EVIL}`)
    expect(unreadable).toContain("The dictionary couldn&#x27;t be read.")
    expect(unreadable.toLowerCase()).not.toMatch(/<img/)
  })
})
