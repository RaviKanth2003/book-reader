import { win32 } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  bookTitle,
  fileNameOf,
  isSameBookPath,
  isSharePath,
  normalizeWindowsPath,
  windowTitle
} from './book-file'

describe('window title', () => {
  it('F001_AC2_windowTitle', () => {
    // F-027: the argument is the book's display title; windowTitle strips nothing any more
    expect(windowTitle(null)).toBe('Book Reader')
    expect(windowTitle('Dr Walpola Rahula What the Buddha Taught')).toBe(
      'Dr Walpola Rahula What the Buddha Taught — Book Reader'
    )
    expect(windowTitle('Effective Java (2017, Addison-Wesley)')).toBe(
      'Effective Java (2017, Addison-Wesley) — Book Reader'
    )
    expect(windowTitle('ספר בדיקה')).toBe('ספר בדיקה — Book Reader')
    expect(windowTitle('a.pdf')).toBe('a.pdf — Book Reader')
    // The dash is U+2014 with a space on each side.
    expect(windowTitle('x')).toBe('x\u0020\u2014\u0020Book Reader')
    expect(bookTitle('a.pdf.pdf')).toBe('a.pdf')
    expect(bookTitle('notes')).toBe('notes')
  })

  it('F001_AC2_fileNameOf', () => {
    expect(fileNameOf('C:\\Books\\x y.pdf')).toBe('x y.pdf')
    expect(fileNameOf('C:/Books/a.pdf')).toBe('a.pdf')
    expect(fileNameOf('\\\\srv\\share\\b.PDF')).toBe('b.PDF')
    expect(fileNameOf('plain.pdf')).toBe('plain.pdf')
  })
})

describe('same book', () => {
  it('F001_AC6_sameBookPathRules', () => {
    const absolute = [
      'C:\\Books\\A.pdf',
      'c:/books/a.PDF',
      'C:\\Books\\.\\x\\..\\a.pdf',
      'C:\\Books\\\\a.pdf',
      'C:/Books//x///../a.pdf',
      'D:/x/y/',
      'C:\\Books\\a.pdf\\',
      '\\\\srv\\share\\B.pdf',
      '\\\\SRV\\Share\\x\\..\\b.PDF',
      '\\\\srv\\share\\x\\..\\..\\..\\b.pdf',
      'C:\\..\\..\\a.pdf',
      'C:\\Books\\..\\..\\..\\a.pdf'
    ]
    for (const path of absolute) {
      expect(normalizeWindowsPath(path), path).toBe(win32.resolve(path).toLowerCase())
    }

    for (const path of ['a.pdf', 'C:a.pdf', '', '\\rooted.pdf', 'Books\\a.pdf']) {
      expect(normalizeWindowsPath(path), path).toBeNull()
    }

    expect(isSameBookPath('C:\\Books\\A.pdf', 'c:/books/./x/../a.PDF')).toBe(true)
    expect(isSameBookPath('\\\\srv\\share\\B.pdf', '//srv/share/b.PDF')).toBe(true)
  })

  it('F001_AC6_differentBooksNotSame', () => {
    expect(isSameBookPath('C:\\Books\\A.pdf', 'C:\\Books\\A.pdf')).toBe(true) // control
    expect(isSameBookPath('C:\\Books\\A.pdf', 'C:\\Other\\A.pdf')).toBe(false)
    expect(isSameBookPath('C:\\Books\\A.pdf', 'D:\\Books\\A.pdf')).toBe(false)
    expect(isSameBookPath('C:\\a.pdf', 'C:\\a.pdf.pdf')).toBe(false)
    expect(isSameBookPath('a.pdf', 'a.pdf')).toBe(false) // relative: never the same
    expect(isSameBookPath('C:\\Books\\A.pdf', 'a.pdf')).toBe(false)
    expect(isSameBookPath('C:\\Books\\A.pdf', null)).toBe(false)
  })
})

it('F012_backlog_sharePathStartsWithTwoSlashes', () => {
  for (const path of ['\\\\nas\\books\\a.pdf', '//nas/books/a.pdf', '\\/nas/a.pdf']) expect(isSharePath(path), path).toBe(true)
  for (const path of ['D:\\Books\\a.pdf', '\\rooted.pdf', 'a\\\\b.pdf', '']) expect(isSharePath(path), path).toBe(false)
})
