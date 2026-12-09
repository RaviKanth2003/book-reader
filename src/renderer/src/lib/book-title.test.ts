import { describe, expect, it } from 'vitest'
import { cardTitle, displayTitle } from './book-title'

describe('displayTitle (F-027 AC-2)', () => {
  const FILE = 'some_file+name.pdf'
  const FILE_CLEANED = 'some file name'

  // [label, metadata title, file name, expected]
  const table: Array<[string, string | null, string, string]> = [
    // a sensible metadata title is used (cleaned)
    ['a plain title', 'Deep Work', 'dw.pdf', 'Deep Work'],
    ['a title with spaces around it', '  Deep Work  ', 'dw.pdf', 'Deep Work'],
    ['inner whitespace collapsed', 'Deep   Work\t\tRules', 'dw.pdf', 'Deep Work Rules'],
    ['a newline becomes a space', 'Deep\nWork', 'dw.pdf', 'Deep Work'],
    ['a CR LF pair becomes one space', 'Deep\r\nWork', 'dw.pdf', 'Deep Work'],
    ['control characters removed', 'De\u0000ep\u0007 Wo\u007fr\u009fk', 'dw.pdf', 'Deep Work'],
    ['U+FFFD removed', 'Deep� Work', 'dw.pdf', 'Deep Work'],
    ['only U+FFFD and spaces: nothing left', ' � ', 'dw.pdf', 'dw'],
    ['a title keeps + and _ as they are', 'C++_Primer', 'cpp.pdf', 'C++_Primer'],
    ['right-to-left kept', 'ספר בדיקה', 'c.pdf', 'ספר בדיקה'],
    ['CJK kept', '中文测试书', 'cjk.pdf', '中文测试书'],
    ['a title of digits only', '1984', 'x.pdf', '1984'],
    ['one character', 'Q', 'x.pdf', 'Q'],
    ['a title with a letter and punctuation', '... A ...', 'x.pdf', '... A ...'],
    ['"document" inside a longer title', 'Document Design', 'x.pdf', 'Document Design'],
    ['"Microsoft Word" without the dash rule', 'Microsoft Word tips', 'x.pdf', 'Microsoft Word tips'],
    ['a name that has .doc inside, not at the end', 'The .docx format', 'x.pdf', 'The .docx format'],

    // the length rule: 1 to 120 characters (code points)
    ['120 characters', 'a'.repeat(120), 'x.pdf', 'a'.repeat(120)],
    ['121 characters fall back', 'a'.repeat(121), 'long_name.pdf', 'long name'],
    ['400 characters fall back', 'a'.repeat(400), 'long_name.pdf', 'long name'],
    ['120 astral letters count as 120', '\u{1D400}'.repeat(120), 'x.pdf', '\u{1D400}'.repeat(120)],
    ['121 astral letters fall back', '\u{1D400}'.repeat(121), 'x.pdf', 'x'],
    ['120 CJK characters', '中'.repeat(120), 'x.pdf', '中'.repeat(120)],
    ['the length counts after cleaning', `${' '.repeat(50)}${'a'.repeat(120)}${' '.repeat(50)}`, 'x.pdf', 'a'.repeat(120)],

    // empty and no letter or digit: the file name
    ['null', null, 'My_Book.pdf', 'My Book'],
    ['an empty title', '', 'My_Book.pdf', 'My Book'],
    ['only spaces', '   \t\n ', 'My_Book.pdf', 'My Book'],
    ['only control characters', '\u0000\u0001\u0002', 'My_Book.pdf', 'My Book'],
    ['only punctuation', '--- *** ...', 'My_Book.pdf', 'My Book'],
    ['only symbols', '\u{1F4DA}\u{1F4DA}', 'My_Book.pdf', 'My Book'],

    // generic names, any case
    ['untitled', 'untitled', 'a_b.pdf', 'a b'],
    ['Untitled', 'Untitled', 'a_b.pdf', 'a b'],
    ['UNTITLED DOCUMENT', 'UNTITLED DOCUMENT', 'a_b.pdf', 'a b'],
    ['untitled document with spaces around', '  Untitled   Document ', 'a_b.pdf', 'a b'],
    ['document', 'Document', 'a_b.pdf', 'a b'],
    ['title', 'TITLE', 'a_b.pdf', 'a b'],

    // producer prefixes, any case
    ['Microsoft Word - ', 'Microsoft Word - report.docx', 'bad-title.pdf', 'bad-title'],
    ['Microsoft Word - a fine title', 'Microsoft Word - Chapter One', 'ch.pdf', 'ch'],
    ['microsoft word - lower case', 'microsoft word - Chapter One', 'ch.pdf', 'ch'],
    ['Microsoft PowerPoint - ', 'Microsoft PowerPoint - Slides', 'ch.pdf', 'ch'],
    ['Microsoft Excel - ', 'Microsoft Excel - Sheet', 'ch.pdf', 'ch'],

    // file-name endings, any case
    ['.doc', 'report.doc', 'ch.pdf', 'ch'],
    ['.docx', 'report.docx', 'ch.pdf', 'ch'],
    ['.DOCX', 'REPORT.DOCX', 'ch.pdf', 'ch'],
    ['.indd', 'layout.indd', 'ch.pdf', 'ch'],
    ['.tex', 'thesis.tex', 'ch.pdf', 'ch'],
    ['.pdf', 'scan.pdf', 'ch.pdf', 'ch'],
    ['.Pdf', 'scan.Pdf', 'ch.pdf', 'ch'],
    ['.qxd', 'book.qxd', 'ch.pdf', 'ch'],
    ['an ending after trimming', 'report.docx  ', 'ch.pdf', 'ch']
  ]

  for (const [label, meta, file, expected] of table) {
    it(`F027_AC2_displayTitleTable: ${label}`, () => {
      expect(displayTitle(meta, file)).toBe(expected)
    })
  }

  it('F027_AC2_fileNameCleaning', () => {
    expect(displayTitle(null, 'Build+Your+API+with+Spring.pdf')).toBe('Build Your API with Spring')
    expect(displayTitle(null, 'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf')).toBe(
      'Dr Walpola Rahula What the Buddha Taught'
    )
    // runs of spaces collapse, the result is trimmed
    expect(displayTitle(null, '__a++b__.pdf')).toBe('a b')
    expect(displayTitle(null, 'a  b   c.pdf')).toBe('a b c')
    expect(displayTitle(null, ' spaced .pdf')).toBe('spaced')
    // .pdf in any case, once
    expect(displayTitle(null, 'Book.PDF')).toBe('Book')
    expect(displayTitle(null, 'Book.Pdf')).toBe('Book')
    expect(displayTitle(null, 'a.pdf.pdf')).toBe('a.pdf')
    // another extension is not removed
    expect(displayTitle(null, 'notes.txt')).toBe('notes.txt')
    // a name empty after cleaning keeps the original
    expect(displayTitle(null, '.pdf')).toBe('.pdf')
    expect(displayTitle(null, '+++.pdf')).toBe('+++.pdf')
    expect(displayTitle(null, '___')).toBe('___')
    // codes stay as they are: no guessing
    expect(displayTitle(null, '1i3kWDCzNEnyAfXUTYnSbp.pdf')).toBe('1i3kWDCzNEnyAfXUTYnSbp')
    expect(displayTitle(null, '9780140449464.pdf')).toBe('9780140449464')
    // right-to-left and CJK names
    expect(displayTitle(null, 'ספר_בדיקה.pdf')).toBe('ספר בדיקה')
    expect(displayTitle(null, '中文_测试.pdf')).toBe('中文 测试')
    // the title is not the file's: a sensible title does not get its + and _ changed
    expect(displayTitle('A+B_C', 'x.pdf')).toBe('A+B_C')
  })

  it('F027_AC4_cardTitleShowsTheCleanedNameUntilTheTitleIsRead', () => {
    expect(cardTitle(undefined, 'Dr_Walpola.pdf')).toBe('Dr Walpola')
    expect(cardTitle({ state: 'unread' }, 'Dr_Walpola.pdf')).toBe('Dr Walpola')
    expect(cardTitle({ state: 'read', title: null }, 'Dr_Walpola.pdf')).toBe('Dr Walpola')
    expect(cardTitle({ state: 'read', title: 'Real Title' }, 'Dr_Walpola.pdf')).toBe('Real Title')
    expect(cardTitle({ state: 'read', title: 'Microsoft Word - x.docx' }, 'bad-title.pdf')).toBe('bad-title')
    // a PDF whose title is literally "unread" shows "unread" (it can't collide with the unread state)
    expect(cardTitle({ state: 'read', title: 'unread' }, 'file.pdf')).toBe('unread')
    expect(displayTitle('unread', FILE)).toBe('unread')
    expect(displayTitle(null, FILE)).toBe(FILE_CLEANED)
  })
})
