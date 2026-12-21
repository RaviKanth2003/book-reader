import { describe, expect, it } from 'vitest'
import { nbBook, nbResult, nbRow } from '../../../../../test-utils/notebook'
import { countLine, footerLines, notebookItems, pageText } from './notebook-rows'

describe('notebook rows', () => {
  it('F050_AC1_countLineAndGroupCounts', () => {
    const outline = nbBook(2, { fileName: 'outline.pdf' }, 1)
    const text = nbBook(1, { fileName: 'highlight-text.pdf' }, 2)
    const result = nbResult([outline, text])
    // catches: "1 highlights", a book count that counts rows, a missing plural
    expect(countLine(result)).toBe('3 highlights in 2 books')
    expect(countLine(nbResult([nbBook(1, {}, 1)]))).toBe('1 highlight in 1 book')
    expect(countLine(nbResult([nbBook(1, {}, 2)]))).toBe('2 highlights in 1 book')

    const items = notebookItems(result)
    // header, row, header, row, row: a header per book, then its rows in the order given
    expect(items.map((item) => item.kind)).toEqual(['header', 'row', 'header', 'row', 'row'])
    expect(items[0]).toMatchObject({ kind: 'header', title: 'outline', countText: '1 highlight', place: 'ok' })
    expect(items[2]).toMatchObject({ kind: 'header', title: 'highlight-text', countText: '2 highlights' })
  })

  it('F050_AC1_groupTitleIsTheCachedTitleElseTheFileNameWithoutPdf', () => {
    const items = notebookItems(
      nbResult([nbBook(1, { title: 'A Real Title', fileName: 'x.pdf' }), nbBook(2, { title: null, fileName: 'old-book.pdf' })])
    )
    expect(items.filter((item) => item.kind === 'header').map((item) => (item as { title: string }).title)).toEqual([
      'A Real Title',
      'old-book'
    ])
  })

  it('F050_AC3_headerCarriesThePlaceForTheBadge', () => {
    const items = notebookItems(
      nbResult([nbBook(1, { place: 'missing' }), nbBook(2, { place: 'network' }), nbBook(3, { place: 'ok' })])
    )
    // catches: the badge decided from the path in the renderer
    expect(items.filter((item) => item.kind === 'header').map((item) => (item as { place: string }).place)).toEqual([
      'missing',
      'network',
      'ok'
    ])
  })

  it('F050_AC2_pageTextWithAndWithoutOffset', () => {
    const plain = nbBook(1, { pageOffset: 0, pageCount: 20 })
    const offset = nbBook(2, { pageOffset: 2, pageCount: 20 })
    // catches: the offset ignored; a pair shown as one page; "Pages" with a hyphen instead of an en dash
    expect(pageText(nbRow(1, { page: 2, lastPage: 2 }), plain)).toBe('Page 2')
    expect(pageText(nbRow(1, { page: 2, lastPage: 3 }), plain)).toBe('Pages 2–3')
    expect(pageText(nbRow(1, { page: 3, lastPage: 3 }), offset)).toBe('1 · page 3')
    expect(pageText(nbRow(1, { page: 2, lastPage: 3 }), offset)).toBe('ii–1 · pages 2–3')
    expect(pageText(nbRow(1, { page: 4, lastPage: 4 }), offset)).toBe('2 · page 4')
  })

  it('F050_AC2_anOffsetThatDoesNotFitTheBookGivesPlainPages', () => {
    // F-040's rule: an offset at or beyond the page count shows no labels
    const tooBig = nbBook(1, { pageOffset: 5, pageCount: 5 })
    expect(pageText(nbRow(1, { page: 3, lastPage: 3 }), tooBig)).toBe('Page 3')
  })

  it('F050_AC2_rowItemsCarryTheirBooksPageText', () => {
    const items = notebookItems(nbResult([nbBook(2, { pageOffset: 2 }, 1)]))
    expect(items[1]).toMatchObject({ kind: 'row', pageText: 'i · page 1' })
  })

  it('F050_AC4_unreadableLine', () => {
    // catches: the plural of "book's" built by adding an s
    expect(footerLines(nbResult([nbBook(1)], { unreadable: 1 }))).toEqual(["1 book's highlights couldn't be read."])
    expect(footerLines(nbResult([nbBook(1)], { unreadable: 2 }))).toEqual(["2 books' highlights couldn't be read."])
    expect(footerLines(nbResult([nbBook(1)]))).toEqual([])
  })

  it('F050_AC7_tooManyLines', () => {
    expect(footerLines(nbResult([nbBook(1)], { truncated: { shown: 20_000, total: 25_000 } }))).toEqual([
      'Showing 20,000 of 25,000 highlights.'
    ])
    expect(footerLines(nbResult([nbBook(1)], { filesLeftOut: 3 }))).toEqual(['Some books were left out.'])
    // both lines, the unreadable one first
    expect(
      footerLines(nbResult([nbBook(1)], { unreadable: 2, filesLeftOut: 1, truncated: { shown: 20_000, total: 25_000 } }))
    ).toEqual(["2 books' highlights couldn't be read.", 'Showing 20,000 of 25,000 highlights.', 'Some books were left out.'])
  })
})
