// F-045 AC-6: the card's error state. A `.ts` file (vitest only includes `*.test.ts`), so no JSX.
//
// The plan names PeekCardView, not its props. The contract this test fixes (any further prop must be
// optional):
//   { state: 'loading' | 'shown' | 'error'; slow: boolean; label: string; onGoTo(): void }
// `label` is the target page's name ("3", "xii"). The card is the element with data-testid="link-peek".
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PeekCardView } from './peek-popup'

const render = (state: 'loading' | 'shown' | 'error'): string =>
  renderToStaticMarkup(createElement(PeekCardView, { state, slow: false, label: '3', onGoTo: () => undefined }))
    .replaceAll('<!-- -->', '')
    .replaceAll('&#x27;', "'")

describe('PeekCardView (F-045)', () => {
  // Catches: no message for a page that can't be drawn (or one shown always), the button gone or
  // disabled in the error state, a dialog role or a focusable button.
  it('F045_AC6_errorAndFilter', () => {
    const failed = render('error')
    expect(failed).toContain('data-testid="link-peek"')
    expect(failed).toContain("This page can't be shown.")
    expect(failed).toContain('>Page 3<')
    const button = /<button[^>]*>(?:(?!<\/button>).)*Go to page 3/.exec(failed)?.[0]
    expect(button, 'the Go to page button').toBeDefined()
    expect(button).not.toMatch(/\sdisabled(=|\s|>)/)
    expect(button).toContain('tabindex="-1"')
    expect(failed).toContain('aria-hidden="true"')
    expect(failed).not.toContain('role="dialog"')

    const shown = render('shown')
    expect(shown).toContain('Go to page 3')
    expect(shown).not.toContain("This page can't be shown.")
  })
})
