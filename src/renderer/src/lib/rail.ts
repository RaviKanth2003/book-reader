// F-061: what a click on the rail's "Library" does.

/** `shown`: the Library or Notebook is what the reader sees (always so with no book). */
export function libraryRailAction(
  shown: boolean,
  tab: 'books' | 'notebook',
  hasBook: boolean
): 'show' | 'books' | 'back' | 'none' {
  if (!shown) return 'show'
  if (tab === 'notebook') return 'books'
  return hasBook ? 'back' : 'none'
}
