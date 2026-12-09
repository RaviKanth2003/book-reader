// Page-side helpers for F-007's specs: the highlights test hooks and the preload's highlight API.
// e2e code has no DOM types: the page reads everything through globalThis.
import { expect, type Page } from '@playwright/test'
import type { BookReaderTestHook } from '../../src/shared/e2e'
import type { Highlight, NewHighlight } from '../../src/shared/ipc'

type HookHost = { __bookReaderTest: BookReaderTestHook }
interface HighlightsPreload {
  addHighlight(bookKey: string, input: unknown): Promise<Highlight>
  addHighlightPair(bookKey: string, inputs: unknown): Promise<Highlight[]>
  removeHighlight(bookKey: string, id: unknown): Promise<Highlight[]>
  restoreHighlights(bookKey: string, items: unknown): Promise<Highlight[]>
}
type PreloadHost = { bookReader: HighlightsPreload }

export type HighlightsSnapshot = ReturnType<BookReaderTestHook['getHighlights']>

export function getHighlights(window: Page): Promise<HighlightsSnapshot> {
  return window.evaluate(() => (globalThis as unknown as HookHost).__bookReaderTest.getHighlights())
}

/** Waits until the store has finished loading (status ok or changed) and returns it. */
export async function settledHighlights(window: Page): Promise<HighlightsSnapshot> {
  await expect
    .poll(async () => (await getHighlights(window)).status, { timeout: 15_000 })
    .toMatch(/^(ok|changed)$/)
  return getHighlights(window)
}

/** window.__bookReaderTest.addHighlightViaStore(input); rejects when the store does. */
export function addViaStore(window: Page, input: NewHighlight): Promise<Highlight> {
  return window.evaluate(
    (value) => (globalThis as unknown as HookHost).__bookReaderTest.addHighlightViaStore(value),
    input
  )
}

/** window.bookReader.addHighlight(bookKey, input), straight through the preload. */
export function addViaPreload(window: Page, bookKey: string, input: unknown): Promise<Highlight> {
  return window.evaluate(
    ({ key, value }) => (globalThis as unknown as PreloadHost).bookReader.addHighlight(key, value),
    { key: bookKey, value: input }
  )
}

/** `addViaPreload`, timed in the page (ms from the call until it resolves). */
export function addViaPreloadTimed(
  window: Page,
  bookKey: string,
  input: unknown
): Promise<{ highlight: Highlight; ms: number }> {
  return window.evaluate(
    async ({ key, value }) => {
      const api = (globalThis as unknown as PreloadHost).bookReader
      const start = performance.now()
      const highlight = await api.addHighlight(key, value)
      return { highlight, ms: performance.now() - start }
    },
    { key: bookKey, value: input }
  )
}

/** window.bookReader.addHighlightPair(bookKey, inputs) (F-029): both parts in one save. */
export function addPairViaPreload(window: Page, bookKey: string, inputs: unknown): Promise<Highlight[]> {
  return window.evaluate(
    ({ key, value }) => (globalThis as unknown as PreloadHost).bookReader.addHighlightPair(key, value),
    { key: bookKey, value: inputs }
  )
}

/** Every item removed (one, or the two parts of a cross-page highlight); `[]` when nothing was. */
export function removeViaPreload(window: Page, bookKey: string, id: unknown): Promise<Highlight[]> {
  return window.evaluate(
    ({ key, value }) => (globalThis as unknown as PreloadHost).bookReader.removeHighlight(key, value),
    { key: bookKey, value: id }
  )
}

/** `items`: what `highlights:restore` takes (1 or 2 items). Any value, so refusals can be tested. */
export function restoreViaPreload(window: Page, bookKey: string, items: unknown): Promise<Highlight[]> {
  return window.evaluate(
    ({ key, value }) => (globalThis as unknown as PreloadHost).bookReader.restoreHighlights(key, value),
    { key: bookKey, value: items }
  )
}

/** A text highlight input for page `page` with `text`. */
export function textInput(page: number, text: string): NewHighlight {
  return { kind: 'text', page, rects: [[72, 500, 300, 514]], text }
}

export const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

// ---- F-016: update (recolor, note) ---------------------------------------------------------

/** What `highlights:update` takes (F-016): `note: null` removes the note. */
export interface UpdateChanges {
  color?: string
  note?: string | null
}
interface UpdatePreload {
  updateHighlight(bookKey: unknown, id: unknown, changes: unknown): Promise<Highlight[]>
}
type UpdatePreloadHost = { bookReader: UpdatePreload }
type UpdateHookHost = {
  __bookReaderTest: { updateHighlightViaStore(id: string, changes: UpdateChanges): Promise<Highlight[]> }
}

/** window.__bookReaderTest.updateHighlightViaStore(id, changes); rejects when the store does. */
export function updateViaStore(window: Page, id: string, changes: UpdateChanges): Promise<Highlight[]> {
  return window.evaluate(
    ({ id: value, changes: change }) =>
      (globalThis as unknown as UpdateHookHost).__bookReaderTest.updateHighlightViaStore(value, change),
    { id, changes }
  )
}

/** window.bookReader.updateHighlight(bookKey, id, changes), straight through the preload (any values). */
export function updateViaPreload(window: Page, bookKey: unknown, id: unknown, changes: unknown): Promise<Highlight[]> {
  return window.evaluate(
    ({ key, value, change }) =>
      (globalThis as unknown as UpdatePreloadHost).bookReader.updateHighlight(key, value, change),
    { key: bookKey, value: id, change: changes }
  )
}

/** `updateViaPreload`, timed in the page (ms from the call until it resolves). */
export function updateViaPreloadTimed(
  window: Page,
  bookKey: string,
  id: string,
  changes: UpdateChanges
): Promise<{ highlight: Highlight[]; ms: number }> {
  return window.evaluate(
    async ({ key, value, change }) => {
      const api = (globalThis as unknown as UpdatePreloadHost).bookReader
      const start = performance.now()
      const highlight = await api.updateHighlight(key, value, change)
      return { highlight, ms: performance.now() - start }
    },
    { key: bookKey, value: id, change: changes }
  )
}
