import { describe, expect, it } from 'vitest'
import type { Highlight } from '../../../shared/ipc'
import type { PageGeometry } from '../pdf/types'
import { escapeMarkdown, exportFileName, exportNames, highlightsToMarkdown, localDateString } from './highlights-markdown'

const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
type Rect = [number, number, number, number]
type Extra = { color?: string; note?: unknown }
const NO_GEOMETRIES: ReadonlyMap<number, PageGeometry> = new Map()

function text(n: number, page: number, body: string, extra: Extra = {}, rect: Rect = [72, 500, 300, 514]): Highlight {
  return { id: uuid(n), createdAt: '2026-11-20T10:00:00.000Z', kind: 'text', page, rects: [rect], text: body, ...extra }
}
function area(n: number, page: number, extra: Extra = {}): Highlight {
  return { id: uuid(n), createdAt: '2026-11-20T10:00:00.000Z', kind: 'area', page, rects: [[80, 300, 230, 380]], ...extra }
}

/** Effective Java's labels as FIXTURES.md gives them for the pages used here: 13 -> xii, 22 -> 1, 30 -> 9. */
function javaLabels(): string[] {
  const labels = Array.from({ length: 413 }, (_, i) => String(i + 1))
  labels[12] = 'xii'
  labels[21] = '1'
  labels[29] = '9'
  return labels
}

/** One highlight on a page with the given text, for the escaping tables. */
function render(body: string, extra: Extra = {}, labels: string[] | null = null, title = 'Book'): string {
  return highlightsToMarkdown({
    title,
    highlights: [text(1, 13, body, extra)],
    labels,
    geometries: NO_GEOMETRIES,
    exportedOn: '2026-11-21'
  })
}

describe('highlightsToMarkdown', () => {
  it('F017_AC1_markdownGolden', () => {
    const h13 = text(1, 13, 'The highlighted text, with *stars* escaped.', {
      color: 'sunny',
      note: 'First line of the note\nsecond line of the note'
    })
    const a22 = area(2, 22, { color: 'mint' })
    const h30 = text(3, 30, 'Another highlighted text.', { color: 'sky' })

    // Stored out of order on purpose: the export follows F-010's order.
    const md = highlightsToMarkdown({
      title: 'Effective Java (2017, Addison-Wesley)',
      highlights: [h30, a22, h13],
      labels: javaLabels(),
      geometries: NO_GEOMETRIES,
      exportedOn: '2026-11-21'
    })

    expect(md).toBe(
      [
        '# Effective Java (2017, Addison-Wesley)',
        '',
        '3 highlights, exported from Book Reader on 2026-11-21.',
        '',
        '## xii · page 13',
        '',
        '> The highlighted text, with \\*stars\\* escaped.',
        '',
        '*Sunny* — First line of the note\\',
        'second line of the note',
        '',
        '## 1 · page 22',
        '',
        '> *Area highlight*',
        '',
        '*Mint*',
        '',
        '## 9 · page 30',
        '',
        '> Another highlighted text.',
        '',
        '*Sky*',
        ''
      ].join('\n')
    )
    expect(md.endsWith('*Sky*\n')).toBe(true)
    expect(md.endsWith('\n\n')).toBe(false)
    expect(md).not.toContain('\r')
    expect(md.charCodeAt(0)).not.toBe(0xfeff)

    // No labels (DeepWork): the heading reads "Page 13"; one highlight is singular; a stored
    // color that is missing reads Sunny (F-016's displayColor).
    const plain = highlightsToMarkdown({
      title: 'DeepWork',
      highlights: [text(4, 13, 'Deep text.')],
      labels: null,
      geometries: NO_GEOMETRIES,
      exportedOn: '2026-11-21'
    })
    expect(plain).toBe(
      ['# DeepWork', '', '1 highlight, exported from Book Reader on 2026-11-21.', '', '## Page 13', '', '> Deep text.', '', '*Sunny*', ''].join('\n')
    )

    // One heading per page: two highlights on page 13 (higher rect first) share it; a highlight
    // split across two pages without a groupId (made before F-029) gives two quotes under two headings.
    const high = text(5, 13, 'High on the page.', {}, [72, 700, 300, 714])
    const low = text(6, 13, 'Low on the page.', {}, [72, 100, 300, 114])
    const splitA = text(7, 14, 'Split part one,')
    const splitB = text(8, 15, 'split part two.')
    const shared = highlightsToMarkdown({
      title: 'T',
      highlights: [low, splitB, high, splitA],
      labels: null,
      geometries: NO_GEOMETRIES,
      exportedOn: '2026-11-21'
    })
    expect(shared.match(/^## Page 13$/gm)).toHaveLength(1)
    expect(shared.indexOf('High on the page.')).toBeLessThan(shared.indexOf('Low on the page.'))
    expect(shared.indexOf('## Page 14')).toBeLessThan(shared.indexOf('## Page 15'))
    expect(shared).toContain('> Split part one,\n')
    expect(shared).toContain('> split part two.\n')
    expect(shared).toContain('4 highlights, exported')
  })

  it('F029_AC4_pairIsOneQuoteUnderFirstPage', () => {
    const G = uuid(900)
    const grouped = { groupId: G } as unknown as Extra
    const single1 = text(1, 1, 'Single on page one.', { color: 'mint' })
    const single2 = text(2, 5, 'Single on page five.')
    // stored page-3 part first, on purpose
    const part2 = text(4, 3, 'part two.', { color: 'pink', note: 'second note', ...grouped })
    const part1 = text(3, 2, 'Part one,', { color: 'sky', note: 'first note', ...grouped })

    const md = highlightsToMarkdown({
      title: 'T',
      highlights: [single2, part2, single1, part1],
      labels: null,
      geometries: NO_GEOMETRIES,
      exportedOn: '2026-11-21'
    })

    expect(md).toContain('3 highlights, exported from Book Reader on 2026-11-21.')
    expect(md).toBe(
      [
        '# T',
        '',
        '3 highlights, exported from Book Reader on 2026-11-21.',
        '',
        '## Page 1',
        '',
        '> Single on page one.',
        '',
        '*Mint*',
        '',
        '## Page 2',
        '',
        '> Part one, part two.',
        '',
        '*Sky* — first note',
        '',
        '## Page 5',
        '',
        '> Single on page five.',
        '',
        '*Sunny*',
        ''
      ].join('\n')
    )
    expect(md).not.toContain('## Page 3')
    expect(md).not.toContain('second note')
    expect(md.match(/first note/g)).toHaveLength(1)
  })

  it('F017_AC1_exportedOnIsTheLocalDate', () => {
    expect(localDateString(new Date(2026, 10, 21, 12, 0, 0))).toBe('2026-11-21')
    expect(localDateString(new Date(2026, 0, 5, 23, 59, 59))).toBe('2026-01-05')
    expect(localDateString(new Date(2026, 11, 31, 0, 0, 1))).toBe('2026-12-31')
  })

  const TEXT_CASES: Array<[string, string, string]> = [
    ['# heading start', '# Heading', '\\# Heading'],
    ['block quote start', '> quoted', '\\> quoted'],
    ['bullet start', '- item', '\\- item'],
    ['plus start', '+ item', '\\+ item'],
    ['equals start', '=== rule', '\\=== rule'],
    ['ordered list dot', '1. first', '1\\. first'],
    ['ordered list paren', '12) twelfth', '12\\) twelfth'],
    ['table bar', 'a | b', 'a \\| b'],
    ['stars and underscores', 'a*b_c', 'a\\*b\\_c'],
    ['backtick', 'use `code` here', 'use \\`code\\` here'],
    ['link syntax', '[x](y)', '\\[x\\](y)'],
    ['html', '<script>alert(1)</script>', '\\<script\\>alert(1)\\</script\\>'],
    ['ampersand', 'fish & chips', 'fish \\& chips'],
    ['tilde', '~~gone~~', '\\~\\~gone\\~\\~'],
    ['backslash', 'a\\b', 'a\\\\b'],
    ['backslash before a star', '\\*', '\\\\\\*'],
    ['line-start mark after leading spaces', '  # idea', '  \\# idea'],
    ['line-start dash after leading spaces', '   - point', '   \\- point'],
    ['line-start rule after leading spaces', '  ---', '  \\---'],
    ['line-start number after leading spaces', '  1. first', '  1\\. first'],
    ['marks inside a line stay plain', 'a # b - c + d = e', 'a # b - c + d = e'],
    ['a number inside a line stays plain', 'see 1. ok', 'see 1. ok'],
    ['plain text', 'Plain words, and (parentheses).', 'Plain words, and (parentheses).']
  ]

  it.each(TEXT_CASES)('F017_AC2_escapingAndNotes: %s', (_label, input, expected) => {
    expect(escapeMarkdown(input)).toBe(expected)
    expect(render(input)).toContain(`\n> ${expected}\n`)
  })

  it('F017_AC2_escapingAndNotes: title and page labels from the PDF are escaped', () => {
    const md = render('Body.', {}, Object.assign(Array.from({ length: 13 }, (_, i) => String(i + 1)), { 12: '*[x](y)* <b>' }), '# My *Book*_1')
    expect(md.startsWith('# \\# My \\*Book\\*\\_1\n')).toBe(true)
    expect(md).toContain('\n## \\*\\[x\\](y)\\* \\<b\\> · page 13\n')
  })

  it('F017_review_trailingLineBreaksOfANoteAreDropped', () => {
    const md = render('Body.', { color: 'pink', note: 'line one\n' })
    expect(md).toContain('\n*Pink* — line one\n')
    expect(md).not.toContain('\\')
    const many = render('Body.', { color: 'pink', note: 'a\n\nb\n\n\n' })
    expect(many).toContain('\n*Pink* — a\\\n\\\nb\n')
  })

  it('F017_AC2_escapingAndNotes: a three-line note with an empty line stays one note', () => {
    const md = render('Body.', { color: 'pink', note: 'line one\n\n# three' })
    expect(md).toContain('\n*Pink* — line one\\\n\\\n\\# three\n')
    // the last line has no trailing backslash, and the note is the last thing before the end
    expect(md.endsWith('\\# three\n')).toBe(true)
    // each note line is escaped on its own: a line start is a line start
    const lines = render('Body.', { note: 'first\n# second\n1. third\n- fourth' }).split('\n')
    expect(lines).toContain('\\# second\\')
    expect(lines).toContain('1\\. third\\')
    expect(lines).toContain('\\- fourth')
    // no blank line inside the note: it stays one paragraph
    const start = lines.findIndex((l) => l.startsWith('*Sunny* — first'))
    expect(lines.slice(start, start + 4).every((l) => l !== '')).toBe(true)
  })

  it('F017_AC2_escapingAndNotes: Hebrew text from rtl.pdf is written unchanged', () => {
    // HEBREW_SENTENCES[0] and [1] of scripts/lib/synthetic-text.mjs (what rtl.pdf shows).
    const sentences = ['זהו ספר בדיקה שנכתב בעברית', 'הטקסט נקרא מימין לשמאל']
    for (const sentence of sentences) {
      expect(escapeMarkdown(sentence)).toBe(sentence)
      expect(render(sentence)).toContain(`\n> ${sentence}\n`)
    }
  })
})

describe('exportFileName', () => {
  it('F017_AC3_fileNameRule', () => {
    expect(exportFileName('Effective Java (2017, Addison-Wesley).pdf')).toBe('Effective Java (2017, Addison-Wesley) - highlights.md')
    expect(exportFileName('DeepWork.pdf')).toBe('DeepWork - highlights.md')
    // Windows-invalid characters become "_" (safety only: such names can't exist)
    expect(exportFileName('a<b>c:d"e/f\\g|h?i*j.pdf')).toBe('a_b_c_d_e_f_g_h_i_j - highlights.md')
    expect(exportFileName('tab\there\u0001.pdf')).toBe('tab_here_ - highlights.md')
    // at most 200 characters, and it still ends with .md
    const long = exportFileName(`${'x'.repeat(400)}.pdf`)
    expect(long.length).toBeLessThanOrEqual(200)
    expect(long.endsWith('.md')).toBe(true)
    expect(long.startsWith('xxxx')).toBe(true)
  })
})

describe('exportNames', () => {
  it('ADV_exportUsesTheBookTitle', () => {
    // a sensible PDF title becomes the heading and the file name (F-027's rule)
    expect(exportNames('Clean Code: A Handbook', 'cc_v2.pdf')).toEqual({
      title: 'Clean Code: A Handbook',
      fileName: 'Clean Code_ A Handbook - highlights.md'
    })
    // no sensible title: the cleaned file name, as the cards show it
    expect(exportNames(null, 'Deep_Work+notes.pdf')).toEqual({
      title: 'Deep Work notes',
      fileName: 'Deep Work notes - highlights.md'
    })
  })
})
