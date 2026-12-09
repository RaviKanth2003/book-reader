// What each generated fixture must look like. Shared by generate-fixtures.mjs (builds them) and
// verify-fixtures.mjs (proves them), so the two can't drift apart. Described in
// test-fixtures/FIXTURES.md, "Generated fixtures".
import { fileURLToPath } from 'node:url'

export const GENERATED_DIR = fileURLToPath(new URL('../../test-fixtures/generated/', import.meta.url))
export const ROTATED_REF_DIR = fileURLToPath(
  new URL('../../test-fixtures/generated/rotated-ref/', import.meta.url)
)

/** Default page size of the synthetic books: 6 x 9 in, portrait. */
export const BOOK_SIZE = [432, 648]

export const PASSWORDS = { user: 'reader-test', owner: 'owner-test' }

export const SCANNED_PAGES = 6
export const MIXED_SCANNED = { pages: 6, imageOnlyPages: [3, 4, 6] }
export const TWO_UP = { pages: 4, size: [864, 648] }
export const RTL_PAGES = 12
export const BROKEN = { pages: 10, brokenPage: 7 }
export const CJK_PAGES = 2

/** rotated.pdf: one portrait page per /Rotate value; reference images 300 px wide. */
export const ROTATED = { size: [300, 400], rotations: [0, 90, 180, 270], refWidth: 300 }

/** mixed-sizes.pdf page sizes in points; pages 2 and 3 differ in height. */
export const MIXED_SIZES = [
  [600, 800],
  [600, 800],
  [500, 700],
  [600, 800],
  [550, 750],
  [600, 800]
]

export const LINKS = {
  pages: 5,
  // page 1 (contents) links to these pages; pages 3 and 5 link back to page 1
  contentsTargets: [3, 5],
  url: 'https://example.com/'
}

/**
 * outline.pdf (F-013): 8 pages, 432 x 648 pt, "Page n" headings. Page labels: page 1 "Cover", pages
 * 2-3 "i"-"ii", pages 4-8 "1"-"5". Entries: `page` is a 1-based page, `dest` a named destination
 * (`part-two` is in the document's /Names /Dests, `missing` is not), `url` a URI action.
 */
export const OUTLINE = {
  pages: 8,
  labels: ['Cover', 'i', 'ii', '1', '2', '3', '4', '5'],
  namedDests: { 'part-two': 8 },
  entries: [
    { title: 'Preface', page: 2 },
    {
      title: 'Part One',
      page: 4,
      children: [
        { title: 'Chapter 1 Lantern', page: 4 },
        { title: 'Chapter 2 Orchid', page: 6, children: [{ title: 'Section 2.1', page: 7 }] }
      ]
    },
    { title: 'Broken entry', dest: 'missing' },
    { title: 'Website', url: 'https://example.com/' },
    { title: 'Part Two', dest: 'part-two' }
  ]
}

export const SCRIPTED = {
  field: 'probe',
  value: 'untouched',
  script: 'app.alert("SCRIPT RAN"); this.getField("probe").value = "SCRIPT RAN";'
}

export const NOT_A_PDF_TEXT =
  'This is a plain text file with a .pdf name. It is not a PDF.\n' +
  'Book Reader must refuse it with a friendly message instead of crashing.\n'

/**
 * highlight-text.pdf (F-008): 4 pages, 432 x 648 pt, Helvetica 11 pt, leading 15 pt, x = 54.
 * Page 1 "Cover"; page 2 S1, S2 (two lines) and the first part of S3 at the bottom; page 3 the
 * second part of S3 at the top; page 4 is /Rotate 90 and holds S4. A line's box is in unrotated
 * PDF user space: [x, baseline - 0.207 * size, x + width, baseline + 0.718 * size] (Helvetica's
 * descent and ascent); widths are PDF.js item widths (Helvetica advance widths at 11 pt, no kerning). Each sentence's lines have
 * at least 40 pt of empty page above and below them.
 */
export const HIGHLIGHT_TEXT = {
  pages: 4,
  size: [432, 648],
  fontSize: 11,
  rotatedPage: 4,
  sentences: {
    S1: {
      text: 'The quick brown fox jumps over the lazy dog quietly',
      lines: [
        { page: 2, text: 'The quick brown fox jumps over the lazy dog quietly', x: 54, baseline: 520, box: [54, 517.723, 306.494, 527.898] }
      ]
    },
    S2: {
      text: 'Two lines of text make this sentence wrap onto a second line, so its highlight needs two rects and nothing in between them',
      lines: [
        { page: 2, text: 'Two lines of text make this sentence wrap onto a second line, so', x: 54, baseline: 400, box: [54, 397.723, 368.259, 407.898] },
        { page: 2, text: 'its highlight needs two rects and nothing in between them', x: 54, baseline: 385, box: [54, 382.723, 333.422, 392.898] }
      ]
    },
    S3: {
      text: 'This third sentence starts near the bottom of page two and ends at the top of page three, neatly',
      lines: [
        { page: 2, text: 'This third sentence starts near the bottom of page two', x: 54, baseline: 80, box: [54, 77.723, 316.911, 87.898] },
        { page: 3, text: 'and ends at the top of page three, neatly', x: 54, baseline: 568, box: [54, 565.723, 251.527, 575.898] }
      ]
    },
    S4: {
      text: 'Turned pages keep their highlight exactly in place, precisely',
      lines: [
        { page: 4, text: 'Turned pages keep their highlight exactly in place, precisely', x: 54, baseline: 320, box: [54, 317.723, 345.016, 327.898] }
      ]
    }
  }
}

// F-027: the titles inside the generated books (one-page.pdf and two-pages.pdf have none).
export const RTL_TITLE = 'ספר בדיקה'
export const CJK_TITLE = '中文测试书'
/** bad-title.pdf: the sensible-title rule rejects it (producer prefix, file-name ending). */
export const BAD_TITLE = 'Microsoft Word - report.docx'
/** long-title.pdf: exactly 120 characters, the longest title the rule keeps. */
export const LONG_TITLE =
  'The Long and Winding Road of a Very Patient Reader Who Wants Every Single Word of This Title to Fit on the Card Cleanly.'
