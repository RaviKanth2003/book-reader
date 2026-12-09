import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** `test-fixtures/generated/` (tests run with the project root as the working folder). */
export const GENERATED_DIR = resolve('test-fixtures', 'generated')

/** The bytes of a generated fixture. A fresh copy each call: PDF.js detaches the buffer it is given. */
export function readGenerated(name: string): Uint8Array {
  return new Uint8Array(readFileSync(resolve(GENERATED_DIR, name)))
}

/** File names of the 17 real books in `test-fixtures/books/` (see test-fixtures/FIXTURES.md). */
export const REAL_BOOK_FILES: readonly string[] = [
  '1i3kWDCzNEnyAfXUTYnSbp.pdf',
  '9780140449464.pdf',
  'America Against America.pdf',
  'Atomic Habits by James Clear.pdf',
  'buffalo-nationalism-1.pdf',
  'Build+Your+API+with+Spring.pdf',
  'DeepWork.pdf',
  'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf',
  'Effective Java (2017, Addison-Wesley).pdf',
  'I Will Teach You To Be Rich.pdf',
  'java precisely.pdf',
  'Java SE 17 BOOK.pdf',
  'javabook.pdf',
  'Robert_Glover_-_No_More_Mr_Nice_Guy.pdf',
  'THE-INTELLIGENT-INVESTOR.pdf',
  'TheReignoftheStoics_10033347.pdf',
  'toaz.info-alla-prima-ii-everything-i-know-about-painting-amp-more-traduzido-pr_5da25bb4bb50657d23a9d13b828a0d7e.pdf'
]
