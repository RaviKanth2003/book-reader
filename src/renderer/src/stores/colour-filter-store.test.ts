import { describe, expect, it } from 'vitest'
import { createStore } from 'zustand/vanilla'
import { createColourFilterStore } from './colour-filter-store'
import type { OpenBookStore } from './open-book-store'

describe('colour filter store (F-048)', () => {
  // Catches: a filter that survives the book closing or another book; one cleared by any other
  // change of the open book (a page turn).
  it('F048_AC5_filterClearsWhenBookClosesOrChanges', () => {
    const books = createStore(() => ({ document: {} as object | null, page: 1 }))
    const filter = createColourFilterStore(books as unknown as OpenBookStore)
    const pressed = () => [...filter.getState().pressed]

    filter.getState().toggle('pink')
    books.setState({ page: 2 })
    expect(pressed()).toEqual(['pink'])

    books.setState({ document: null })
    expect(pressed(), 'the book closed').toEqual([])

    books.setState({ document: {} })
    filter.getState().toggle('mint')
    books.setState({ document: {} })
    expect(pressed(), 'another book opened').toEqual([])
  })
})
