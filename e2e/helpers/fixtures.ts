import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'

const FIXTURES = resolve(__dirname, '..', '..', 'test-fixtures')

/** Absolute path of a generated fixture (committed, always present). */
export function generated(name: string): string {
  const path = join(FIXTURES, 'generated', name)
  if (!existsSync(path)) throw new Error(`Generated fixture missing: ${path}. Run npm run fixtures.`)
  return path
}

/** Absolute path of a real book. Throws, naming the file, when it is missing: never a skip. */
export function book(name: string): string {
  const path = join(FIXTURES, 'books', name)
  if (!existsSync(path)) throw new Error(`Test book missing: test-fixtures/books/${name}`)
  return path
}

/** Absolute path of a reference image of rotated.pdf. */
export function rotatedRef(pageNumber: number): string {
  return join(FIXTURES, 'generated', 'rotated-ref', `page-${pageNumber}.png`)
}

export const ALLA_PRIMA =
  'toaz.info-alla-prima-ii-everything-i-know-about-painting-amp-more-traduzido-pr_5da25bb4bb50657d23a9d13b828a0d7e.pdf'

/** Page counts of the 17 real books (test-fixtures/FIXTURES.md). */
export const BOOK_PAGES: Record<string, number> = {
  '1i3kWDCzNEnyAfXUTYnSbp.pdf': 411,
  '9780140449464.pdf': 320,
  'America Against America.pdf': 349,
  'Atomic Habits by James Clear.pdf': 285,
  'buffalo-nationalism-1.pdf': 239,
  'Build+Your+API+with+Spring.pdf': 106,
  'DeepWork.pdf': 190,
  'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf': 65,
  'Effective Java (2017, Addison-Wesley).pdf': 413,
  'I Will Teach You To Be Rich.pdf': 314,
  'java precisely.pdf': 119,
  'Java SE 17 BOOK.pdf': 243,
  'javabook.pdf': 1313,
  'Robert_Glover_-_No_More_Mr_Nice_Guy.pdf': 155,
  'THE-INTELLIGENT-INVESTOR.pdf': 641,
  'TheReignoftheStoics_10033347.pdf': 253,
  [ALLA_PRIMA]: 329
}
