// F-051 "The allow rule": which paths of a Notebook answer library:open may accept.
import { describe, expect, it } from 'vitest'
import { openablePaths } from './openable'

const listed = (path: string): string[] => openablePaths([{ path }])

describe('notebook openable paths', () => {
  it('F051_AC6_openablePathsOnly', () => {
    for (const good of ['D:\\Books\\a.pdf', 'c:/books/B.PDF']) expect(listed(good), good).toEqual([good])
    const bad: Array<[string, string]> = [
      ['relative', 'books\\a.pdf'],
      ['rooted without a drive', '\\books\\a.pdf'],
      ['drive-relative', 'C:a.pdf'],
      ['too long', `C:\\${'a'.repeat(32_767)}.pdf`],
      ['a NUL', 'C:\\a\0.pdf'],
      ['not a pdf', 'C:\\Windows\\win.ini'],
      ['.pdf not at the end', 'C:\\a.pdf.exe'],
      ['a share', '\\\\nas\\books\\a.pdf'],
      ['a share with slashes', '//nas/books/a.pdf'],
      ['a share, mixed', '\\/nas\\books\\a.pdf'],
      ['a share, mixed the other way', '/\\nas\\books\\a.pdf']
    ]
    for (const [what, path] of bad) expect(listed(path), what).toEqual([])
  })
})
