import { describe, expect, it } from 'vitest'
import { checkDrop, type DropEntry } from './drop'

const file = (name: string): DropEntry => ({ name, isDirectory: false })
const folder = (name: string): DropEntry => ({ name, isDirectory: true })

describe('checkDrop', () => {
  const cases: Array<{ label: string; entries: DropEntry[]; ok: boolean }> = [
    { label: 'nothing', entries: [], ok: false },
    { label: 'two PDFs', entries: [file('a.pdf'), file('b.pdf')], ok: false },
    { label: 'a markdown file', entries: [file('notes.md')], ok: false },
    { label: 'FIXTURES.md', entries: [file('FIXTURES.md')], ok: false },
    { label: 'a shortcut', entries: [file('Book.lnk')], ok: false },
    { label: 'a PDF shortcut', entries: [file('Book.pdf.lnk')], ok: false },
    { label: 'a folder named like a PDF', entries: [folder('Books.pdf')], ok: false },
    { label: 'a folder', entries: [folder('Books')], ok: false },
    { label: 'one PDF', entries: [file('Book.pdf')], ok: true },
    { label: 'one PDF in capitals', entries: [file('Book.PDF')], ok: true }
  ]

  it.each(cases)('F001_AC4_checkDropRules: $label', ({ entries, ok }) => {
    expect(checkDrop(entries)).toBe(ok)
  })
})
