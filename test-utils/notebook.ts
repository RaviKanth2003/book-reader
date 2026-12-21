// Fixtures for F-050's unit tests (Notebook): the interfaces of docs/features/F-050-notebook.md
// (with `pageCount`, plan Spec problem 1), written here so the tests compile before the app has them.
import type { HighlightColor } from '../src/shared/ipc'

export interface NotebookRow {
  id: string
  page: number
  lastPage: number
  kind: 'text' | 'area'
  text: string | null
  color: HighlightColor
  note: string | null
  createdAt: string
}
export interface NotebookBook {
  key: string
  path: string
  fileName: string
  title: string | null
  place: 'ok' | 'missing' | 'network'
  pageOffset: number
  pageCount: number
  rows: NotebookRow[]
}
export interface NotebookLoadResult {
  books: NotebookBook[]
  unreadable: number
  filesLeftOut: number
  truncated: { shown: number; total: number } | null
}

export const hex32 = (n: number): string => n.toString(16).padStart(32, '0')

/** A row; `i` makes the id unique. */
export function nbRow(i: number, overrides: Partial<NotebookRow> = {}): NotebookRow {
  return {
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    page: 1,
    lastPage: 1,
    kind: 'text',
    text: `Row ${i}.`,
    color: 'sunny',
    note: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    ...overrides
  }
}

/** A book with `rows` (or `count` default rows). */
export function nbBook(n: number, overrides: Partial<NotebookBook> = {}, count = 1): NotebookBook {
  return {
    key: hex32(n),
    path: `D:\\Books\\book-${n}.pdf`,
    fileName: `book-${n}.pdf`,
    title: null,
    place: 'ok',
    pageOffset: 0,
    pageCount: 100,
    rows: Array.from({ length: count }, (_, i) => nbRow(n * 100_000 + i)),
    ...overrides
  }
}

export function nbResult(books: NotebookBook[], overrides: Partial<NotebookLoadResult> = {}): NotebookLoadResult {
  return { books, unreadable: 0, filesLeftOut: 0, truncated: null, ...overrides }
}
