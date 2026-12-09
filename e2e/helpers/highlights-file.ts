// Helpers for F-007 and later highlight specs: write and read `highlights\<key>.json` files.
// The identity comes from the same values the app uses (PDF.js fingerprint with the app's options,
// page count, file size, win32.resolve path), through scripts/lib/pdfjs-node.mjs.
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join, win32 } from 'node:path'
import { bookKey } from '../../src/main/highlights/book-key'
import type { BookIdentity } from '../../src/shared/ipc'
import { storageFolder } from './launch'

/** `<userData>\BookReader\highlights`. */
export function highlightsFolder(userDataDir: string): string {
  return join(storageFolder(userDataDir), 'highlights')
}

/** The book's identity as the app computes it when the book is opened from `bookPath`. */
export async function bookIdentity(bookPath: string): Promise<BookIdentity> {
  // R1: a dynamic import of an ES module from Playwright's TypeScript works (tried 2026-11-21).
  const { openPdf } = await import('../../scripts/lib/pdfjs-node.mjs')
  const bytes = new Uint8Array(await readFile(bookPath))
  const pdf = await openPdf(bytes)
  try {
    const { size } = await stat(bookPath)
    return {
      path: win32.resolve(bookPath),
      fingerprint: pdf.fingerprints[0] ?? '',
      pageCount: pdf.numPages,
      fileSize: size
    }
  } finally {
    await pdf.cleanup?.()
  }
}

/** The key of the book at `bookPath` (what names its file). */
export function keyOf(bookPath: string): string {
  return bookKey(bookPath)
}

/** `<userData>\BookReader\highlights\<key>.json` for the book at `bookPath`. */
export function highlightsFilePath(userDataDir: string, bookPath: string): string {
  return join(highlightsFolder(userDataDir), `${bookKey(bookPath)}.json`)
}

/**
 * Writes the highlights file of the book at `bookPath` before a launch:
 * `{ schemaVersion: 1, book, highlights }`, or `options.raw` as is (a damaged file).
 * Returns the file's path.
 */
export async function writeHighlightsFile(
  userDataDir: string,
  bookPath: string,
  highlights: unknown[],
  options: { schemaVersion?: number; raw?: string } = {}
): Promise<string> {
  const file = highlightsFilePath(userDataDir, bookPath)
  await mkdir(highlightsFolder(userDataDir), { recursive: true })
  if (options.raw !== undefined) {
    await writeFile(file, options.raw, 'utf8')
    return file
  }
  const book = await bookIdentity(bookPath)
  const content = { schemaVersion: options.schemaVersion ?? 1, book, highlights }
  await writeFile(file, JSON.stringify(content, null, 2), 'utf8')
  return file
}

/** The text of the book's highlights file, or null while it doesn't exist. */
export async function readHighlightsFile(userDataDir: string, bookPath: string): Promise<string | null> {
  try {
    return await readFile(highlightsFilePath(userDataDir, bookPath), 'utf8')
  } catch {
    return null
  }
}

/** The file names in `highlights\` (empty while the folder doesn't exist), sorted. */
export async function highlightsListing(userDataDir: string): Promise<string[]> {
  try {
    return (await readdir(highlightsFolder(userDataDir))).sort()
  } catch {
    return []
  }
}

/** A valid text highlight for tests: page `page`, one rect, text `text`. */
export function sampleHighlight(
  index: number,
  page = 1 + (index % 60)
): {
  id: string
  createdAt: string
  kind: 'text'
  page: number
  rects: Array<[number, number, number, number]>
  text: string
} {
  const hex = index.toString(16).padStart(12, '0')
  return {
    id: `00000000-0000-4000-8000-${hex}`,
    createdAt: '2026-11-20T10:00:00.000Z',
    kind: 'text',
    page,
    rects: [[72, 500, 300, 514]],
    text: `Sample sentence ${index}.`
  }
}
