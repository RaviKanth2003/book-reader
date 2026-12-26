// F-051: the Notebook's filter, as plain data.
import { describe, expect, it } from 'vitest'
import { nbBook, nbRow } from '../../../../test-utils/notebook'
import { filterNotebook } from './notebook-filter'

const books = [
  nbBook(1, {
    title: 'Deep Work',
    fileName: 'scan-0042.pdf',
    rows: [
      nbRow(1, { text: 'Turned pages keep', note: 'Ask  Maria\nabout this' }),
      nbRow(2, { text: 'The ﬁrst dis­tinct line', note: null }),
      nbRow(3, { kind: 'area', text: null, note: 'maria again' })
    ]
  }),
  nbBook(2, { fileName: 'outline.pdf', rows: [nbRow(4, { text: 'ΟΔΟΣ ends here' }), nbRow(5, { text: 'a'.repeat(200) })] })
]
const ids = (query: string): number[] =>
  filterNotebook(books, query).books.flatMap((book) => book.rows.map((row) => Number(row.id.slice(-12))))

describe('notebook filter', () => {
  it('F051_AC1_filterTable', () => {
    const table: Array<[string, number[]]> = [
      ['turned', [1]], // text
      ['MARIA', [1, 3]], // note, any case
      ['ask   maria', [1]], // runs of spaces on both sides
      ['deep work', [1, 2, 3]], // the title keeps all the book's rows
      ['0042', [1, 2, 3]], // the file name, also when there is a title
      ['outline', [4, 5]], // no title: the file name
      ['pdf', []], // .pdf is not part of the name
      ['first', [2]], // NFKC: the ligature
      ['distinct', [2]], // soft hyphen dropped
      ['οδοσ', [4]], // a final sigma is a sigma
      [`${'a'.repeat(200)}zzz`, [5]], // only the first 200 characters count
      ['nothing like this', []]
    ]
    for (const [query, expected] of table) expect(ids(query), JSON.stringify(query.slice(0, 40))).toEqual(expected)

    for (const empty of ['', '   \n ']) {
      const all = filterNotebook(books, empty)
      expect(all).toMatchObject({ shown: 5, total: 5, active: false })
      expect(all.books).toHaveLength(2)
    }
    const some = filterNotebook(books, 'maria')
    expect(some).toMatchObject({ shown: 2, total: 5, active: true })
    // A book without a matching row is left out; the list handed in is not changed.
    expect(some.books.map((book) => book.key)).toEqual([books[0]!.key])
    expect(books[0]!.rows).toHaveLength(3)
  })

  it('F051_AC7_fifteenThousandRowsFast', () => {
    const many = [1, 2, 3].map((n) =>
      nbBook(n, {
        rows: Array.from({ length: 5000 }, (_, i) =>
          nbRow(n * 10_000 + i, { text: `${'Word '.repeat(38)}${String(i).padStart(8, '0')}` })
        )
      })
    )
    const started = performance.now()
    const result = filterNotebook(many, 'w')
    // The app has 300 ms; the bound is wide because other tests run beside this one.
    expect(performance.now() - started).toBeLessThan(1_000)
    expect(result).toMatchObject({ shown: 15_000, total: 15_000 })
  })
})
