// Fixtures for F-007's unit tests: book identities, highlights and uuids.
import type { BookIdentity, Highlight, NewHighlight } from '../src/shared/ipc'

/** A lowercase UUID v4 made from a number. */
export const uuid = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

export const RAHULA_PATH = 'D:\\Books\\Rahula.pdf'

export function identity(overrides: Partial<BookIdentity> = {}): BookIdentity {
  return { path: RAHULA_PATH, fingerprint: 'fp-rahula', pageCount: 65, fileSize: 1000, ...overrides }
}

export function newText(page = 3, text = 'A test sentence.'): NewHighlight {
  return { kind: 'text', page, rects: [[72, 500, 300, 514]], text }
}

export function newArea(page = 3): NewHighlight {
  return { kind: 'area', page, rects: [[10, 20, 110, 220]] }
}

/** A stored highlight (text) with id `uuid(n)`. */
export function stored(n: number, page = 3, text = `Sentence ${n}.`): Highlight {
  return { ...newText(page, text), id: uuid(n), createdAt: '2026-11-20T10:00:00.000Z' } as Highlight
}
