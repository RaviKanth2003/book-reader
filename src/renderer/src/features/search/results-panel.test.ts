// F-049 "Data and interfaces": a row never builds HTML from page text. The list is drawn to a string
// with its stores faked; a page whose text looks like markup must come out as text.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { ResultsList } from './results-panel'

const state = vi.hoisted(() => ({
  query: 'x',
  matches: [
    {
      page: 1,
      start: 0,
      end: 1,
      snippet: { before: '<img src=a onerror=b> ', match: '<i>x</i>', after: ' <script>c</script>' }
    }
  ],
  current: 0,
  running: false,
  capped: false,
  stopped: false,
  scannedSkipped: 0,
  unreadSkipped: 0,
  offSkipped: 0,
  failedPages: 0
}))

vi.mock('./index', () => ({
  useSearch: (selector: (s: typeof state) => unknown) => selector(state),
  searchStore: {},
  openSearch: () => {},
  closeResultsList: () => {},
  publishListLabels: () => {}
}))
vi.mock('../highlights-panel', () => ({ panelStore: {}, usePanel: () => 'search' }))
vi.mock('../highlights-panel/use-row-focus', () => ({ useRowFocus: () => ({ onKeyDown: () => {} }) }))
vi.mock('../library', () => ({
  libraryStore: {
    subscribe: () => () => {},
    getState: () => ({ shown: false }),
    getInitialState: () => ({ shown: false })
  }
}))
vi.mock('../navigation/use-page-labels', () => ({ usePageLabels: () => null }))
vi.mock('../themes', () => ({ useSettings: () => 'off' }))
vi.mock('../book-spread/use-element-size', () => ({
  useElementSize: () => [{ current: null }, { width: 320, height: 400 }]
}))
vi.mock('../../stores/open-book-store', () => ({ useOpenBook: () => null }))

describe('result rows (F-049)', () => {
  // Wrong implementation caught: a snippet joined into a string and set with dangerouslySetInnerHTML.
  it('F049_AC5_pageTextIsNeverDrawnAsHtml', () => {
    const html = renderToStaticMarkup(createElement(ResultsList, { rowHeight: 80 }))
    const rule = 'page text is drawn as text, never as HTML'
    expect(html, rule).toContain('&lt;img src=a onerror=b&gt;')
    expect(html, rule).toContain('&lt;i&gt;x&lt;/i&gt;</mark>')
    expect(html, rule).toContain('&lt;script&gt;c&lt;/script&gt;')
    expect(html, rule).not.toMatch(/<(img|i|script)[ >]/)
  })
})
