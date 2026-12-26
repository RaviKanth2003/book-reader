import { existsSync } from 'node:fs'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  deferred,
  FIXED_NOW,
  fsError,
  makeFs,
  makeHarness,
  makeTempFolder,
  type Harness,
  type TempFolder
} from '../../../test-utils/storage-harness'
import { identity, newArea, newText, RAHULA_PATH, stored, uuid } from '../../../test-utils/highlights'
import type { Highlight } from '../../shared/ipc'
import { nodeStorageFs, type StorageFs } from '../storage/storage-fs'
import { bookKey } from './book-key'
import { createHighlights, type Highlights } from './highlights'

const failing = (): string => {
  throw new Error('ENOENT')
}
const KEY = bookKey(RAHULA_PATH, failing)
const KEY8 = KEY.slice(0, 8)
const OPENED = identity()
const BLOCKED_PATH = 'D:\\Blocked\\x.pdf'
const FIXED_ID = uuid(500)

let tmp: TempFolder
let h: Harness
let info: ReturnType<typeof vi.fn<(message: string) => void>>
let warn: ReturnType<typeof vi.fn<(message: string) => void>>
let bookNames: Map<string, string>

const fileOf = (key = KEY): string => join(tmp.dir, `${key}.json`)
const raw = (key = KEY): Promise<string> => readFile(fileOf(key), 'utf8')
const parsed = async (key = KEY): Promise<{ schemaVersion: number; book: unknown; highlights: unknown[] }> =>
  JSON.parse(await raw(key))
const listing = async (): Promise<string[]> => (await readdir(tmp.dir)).sort()
const lines = (): string[] => [...info.mock.calls, ...warn.mock.calls].map(([line]) => String(line))

async function seed(
  highlights: unknown[],
  options: { book?: unknown; schemaVersion?: number } = {}
): Promise<string> {
  const book = 'book' in options ? options.book : OPENED
  const text = JSON.stringify({ schemaVersion: options.schemaVersion ?? 1, book, highlights }, null, 2)
  await writeFile(fileOf(), text, 'utf8')
  return text
}

function make(
  options: { fs?: StorageFs; harness?: Harness } = {}
): Highlights {
  const storage = (options.harness ?? h).create(options.fs === undefined ? {} : { fs: options.fs })
  let n = 0
  return createHighlights({
    storage,
    access: { isAllowed: (path) => path !== BLOCKED_PATH },
    log: { info, warn },
    bookNames,
    now: () => FIXED_NOW,
    randomUUID: () => (n++ === 0 ? FIXED_ID : uuid(500 + n)),
    realpath: failing
  })
}

beforeEach(async () => {
  tmp = await makeTempFolder()
  h = makeHarness(tmp.dir)
  info = vi.fn<(message: string) => void>()
  warn = vi.fn<(message: string) => void>()
  bookNames = new Map()
})
afterEach(async () => {
  await tmp.cleanup()
})

describe('highlights module: load, add, remove, restore', () => {
  it('F007_AC1_loadWithoutFileCreatesNothing', async () => {
    const highlights = make()
    const result = await highlights.load(OPENED)
    expect(result).toEqual({ bookKey: KEY, status: 'ok', highlights: [], hiddenCount: 0, readOnly: false })
    expect(await listing()).toEqual([])
    expect(bookNames.get(KEY)).toBe('Rahula.pdf')
  })

  it('F007_AC1_addSavesIdentityAndHighlight', async () => {
    const highlights = make()
    await highlights.load(OPENED)
    const input = newText(12, 'A test sentence.')

    const added = await highlights.add(KEY, input)

    expect(added).toEqual({ ...input, id: FIXED_ID, createdAt: FIXED_NOW.toISOString() })
    // at resolve, the file is on disk
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, highlights: [added] })
  })

  it('F007_AC1_twoQuickAddsBothSaved', async () => {
    const highlights = make()
    await highlights.load(OPENED)
    const first = highlights.add(KEY, newText(1, 'one'))
    const second = highlights.add(KEY, newText(2, 'two'))
    const [a, b] = await Promise.all([first, second])

    const file = await parsed()
    expect(file.highlights).toEqual([a, b])
    expect(a.id).not.toBe(b.id)
    // a restart sees both
    const again = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(again.highlights).toEqual([a, b])
  })

  it('F007_AC1_removeAndUnknownId', async () => {
    const storage = h.create()
    const save = vi.spyOn(storage, 'save')
    let n = 0
    const highlights = createHighlights({
      storage,
      access: { isAllowed: () => true },
      log: { info, warn },
      bookNames,
      now: () => FIXED_NOW,
      randomUUID: () => uuid(600 + n++),
      realpath: failing
    })
    await highlights.load(OPENED)
    const added = await highlights.add(KEY, newText())
    expect((await parsed()).highlights).toEqual([added])
    const savesBefore = save.mock.calls.length

    expect(await highlights.remove(KEY, added.id)).toEqual([added])
    expect((await parsed()).highlights).toEqual([])
    const afterRemove = save.mock.calls.length
    expect(afterRemove).toBe(savesBefore + 1)
    const bytes = await raw()

    expect(await highlights.remove(KEY, uuid(999))).toEqual([])
    expect(save.mock.calls.length).toBe(afterRemove)
    expect(await raw()).toBe(bytes)
  })

  it('F007_AC1_restorePutsBackSameItem', async () => {
    const highlights = make()
    await highlights.load(OPENED)
    const added = await highlights.add(KEY, newText(7, 'Restore me.'))
    await highlights.remove(KEY, added.id)

    const restored = await highlights.restore(KEY, [added])

    expect(restored).toEqual([added])
    const file = await parsed()
    expect(file.highlights).toEqual([added])
    expect(file.highlights[0]).toMatchObject({
      id: added.id,
      createdAt: added.createdAt,
      page: 7,
      rects: added.kind === 'text' ? added.rects : [],
      text: 'Restore me.'
    })
  })

  it('F007_AC5_refusalsChangeNothingAndLogFieldReason', async () => {
    const existing = stored(1, 4, 'existing sentence')
    const bytes = await seed([existing])
    const highlights = make()
    const loaded = await highlights.load(OPENED)
    expect(loaded.highlights).toEqual([existing])
    expect(warn).not.toHaveBeenCalled()

    const SECRET = 'secret-sentence'
    const garbageKey = 'GARBAGE-KEY-<b>'
    const rows: Array<[string, () => Promise<unknown>, RegExp]> = [
      ['page 0', () => highlights.add(KEY, newText(0, SECRET)), /page/],
      ['page above count', () => highlights.add(KEY, newText(66, SECRET)), /page/],
      ['text empty', () => highlights.add(KEY, newText(3, '')), /text/],
      ['unknown kind', () => highlights.add(KEY, { ...newText(), kind: 'underline', text: SECRET }), /kind/],
      ['non-object', () => highlights.add(KEY, 5), /\(/],
      ['unknown bookKey', () => highlights.add('f'.repeat(32), newText(3, SECRET)), /unknown-book/],
      ['garbage bookKey', () => highlights.add(garbageKey, newText(3, SECRET)), /unknown-book/],
      ['remove with unknown bookKey', () => highlights.remove('f'.repeat(32), existing.id), /unknown-book/],
      ['restore, id already present', () => highlights.restore(KEY, [existing]), /duplicate-id/],
      ['restore, id not a uuid', () => highlights.restore(KEY, [{ ...existing, id: 'nope' }]), /id/],
      ['load, path not chosen', () => highlights.load(identity({ path: BLOCKED_PATH })), /not-chosen/]
    ]
    for (const [label, call, expectedLine] of rows) {
      const before = warn.mock.calls.length
      await expect(call(), label).rejects.toBeInstanceOf(Error)
      expect(warn.mock.calls.length, `${label}: exactly one warn line`).toBe(before + 1)
      const line = String(warn.mock.calls[before]?.[0])
      expect(line, label).toMatch(expectedLine)
      expect(line, label).toContain('[highlights]')
      expect(line, label).not.toContain(SECRET)
      expect(line, label).not.toContain(garbageKey)
      expect(line.toLowerCase(), label).not.toContain('d:\\')
    }
    // the rejection message names the operation, never the text
    const error = await highlights.add(KEY, newText(0, SECRET)).catch((e: unknown) => e)
    expect(String((error as Error).message)).toMatch(/^highlights:add was refused: ".+" \(.+\)\.$/)
    expect(String((error as Error).message)).not.toContain(SECRET)

    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
    // memory too: the list is as before
    expect((await highlights.load(OPENED)).highlights).toEqual([existing])
  })

  it('F016_AC5_restoreOverSizeCapRefused', async () => {
    const existing = stored(1, 4, 'existing sentence')
    const bytes = await seed([existing])
    const highlights = make()
    await highlights.load(OPENED)
    const SECRET = 'secret-extra'
    // a valid stored item with one unknown key that takes it past 32,768 characters
    const base = { ...stored(2, 5), extra: '' }
    const fill = 32_768 - JSON.stringify(base).length
    const atCap = { ...base, extra: `${SECRET}${'x'.repeat(fill - SECRET.length)}` }
    const overCap = { ...atCap, extra: `${atCap.extra}x` }
    expect(JSON.stringify(overCap)).toHaveLength(32_769)

    const before = warn.mock.calls.length
    const error = await highlights.restore(KEY, [overCap]).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toBe('highlights:restore was refused: "input" (too-large).')
    expect(warn.mock.calls.length).toBe(before + 1)
    const line = String(warn.mock.calls[before]?.[0])
    expect(line).toBe(`[highlights] ${KEY8}: refused restore: "input" (too-large)`)
    expect(line).not.toContain(SECRET)
    expect(await raw()).toBe(bytes)
    expect((await highlights.load(OPENED)).highlights).toEqual([existing])

    // exactly at the cap still restores, unknown key kept
    const restored = await highlights.restore(KEY, [atCap])
    expect(restored).toEqual([atCap])
    expect((await parsed()).highlights).toEqual([existing, atCap])
  })

  it('F007_AC5_limitCountsValidItemsOnly', async () => {
    const valid = (count: number, from = 1): Highlight[] =>
      Array.from({ length: count }, (_, i) => stored(from + i, 1 + (i % 65), `s${from + i}`))
    // 5,000 valid and 1 invalid: full
    await seed([...valid(5000), { ...stored(9000), page: 'x' }])
    const full = make()
    const loaded = await full.load(OPENED)
    expect(loaded.highlights).toHaveLength(5000)
    const bytes = await raw()
    await expect(full.add(KEY, newText())).rejects.toBeInstanceOf(Error)
    await expect(full.restore(KEY, [stored(9100)])).rejects.toBeInstanceOf(Error)
    expect(warn.mock.calls.filter(([line]) => String(line).includes('limit'))).toHaveLength(2)
    expect(await raw()).toBe(bytes)

    // 4,999 valid and 3 invalid: one more fits
    const bad = [1, 2, 3].map((n) => ({ ...stored(9000 + n), page: 'x' }))
    await seed([...valid(4999), ...bad])
    const room = make({ harness: makeHarness(tmp.dir) })
    expect((await room.load(OPENED)).highlights).toHaveLength(4999)
    const added = await room.add(KEY, newText())
    expect(added.id).toBe(FIXED_ID)
    expect((await parsed()).highlights).toHaveLength(5003)
    // 5,000-item files are slow to write on a busy PC: the default 5 s is a timing dependency, not a rule
  }, 60_000)

  it('F007_AC7_invalidItemsKeptOnSave', async () => {
    const good = [stored(1, 2), stored(3, 5)]
    const invalid = { ...stored(2, 3), page: 'x' }
    await seed([good[0], invalid, good[1]])
    const highlights = make()

    const loaded = await highlights.load(OPENED)
    expect(loaded.highlights).toEqual(good)
    const countLines = info.mock.calls.map(([line]) => String(line)).filter((line) => /\b1\b/.test(line))
    expect(countLines).toHaveLength(1)
    expect(countLines[0]).toContain('[highlights]')

    const added = await highlights.add(KEY, newText(9, 'later'))
    const file = await parsed()
    expect(file.highlights).toHaveLength(4)
    expect(file.highlights).toContainEqual(invalid)
    expect(file.highlights).toContainEqual(good[0])
    expect(file.highlights).toContainEqual(good[1])
    expect(file.highlights).toContainEqual(added)
  })

  it('F029_restoreLogLinePrintsPagesInPageOrder', async () => {
    const highlights = make()
    await highlights.load(OPENED)
    const a = { ...stored(1, 3), groupId: uuid(900) }
    const b = { ...stored(2, 2), groupId: uuid(900) }
    await highlights.restore(KEY, [a, b])
    expect(lines()).toContain(`[highlights] ${KEY8}: restored a pair (pages 2–3)`)
    // two items that are not a linked pair are not called a pair
    await highlights.restore(KEY, [stored(3, 5), stored(4, 4)])
    expect(lines()).toContain(`[highlights] ${KEY8}: restored 2 items (pages 4–5)`)
    // the same non-UUID groupId on adjacent pages is not a linked pair either
    await highlights.restore(KEY, [{ ...stored(5, 6), groupId: 'not-a-uuid' }, { ...stored(6, 7), groupId: 'not-a-uuid' }])
    expect(lines()).toContain(`[highlights] ${KEY8}: restored 2 items (pages 6–7)`)
  })

  it('F007_AC7_logsNeverTextOrPath', async () => {
    const highlights = make()
    await highlights.load(OPENED)

    const added = await highlights.add(KEY, newText(3, 'zebra-quartz-7'))
    await highlights.remove(KEY, added.id)
    await highlights.restore(KEY, [added])
    await expect(highlights.add(KEY, newText(3, `zebra-quartz-7${'x'.repeat(2001)}`))).rejects.toBeInstanceOf(Error)

    const all = lines()
    // the success lines exist, in the plan's format
    expect(all).toContain(`[highlights] ${KEY8}: added (page 3)`)
    expect(all).toContain(`[highlights] ${KEY8}: removed (page 3)`)
    expect(all).toContain(`[highlights] ${KEY8}: restored (page 3)`)
    expect(warn).toHaveBeenCalledTimes(1)
    const joined = all.join('\n')
    expect(joined).not.toContain('zebra-quartz-7')
    expect(joined).not.toContain(RAHULA_PATH)
    expect(joined.toLowerCase()).not.toContain(RAHULA_PATH.toLowerCase())
    expect(joined).not.toContain(KEY)
  })
})

describe('highlights module: changed books (D4, criterion 13)', () => {
  const CHANGED = identity({ fileSize: 999 })

  it('F007_AC4_changedLoadHidesAndKeepsFile', async () => {
    const items = [stored(1, 2), stored(2, 3), stored(3, 4)]
    const bytes = await seed(items, { book: CHANGED })
    const highlights = make()

    const result = await highlights.load(OPENED)

    expect(result).toEqual({ bookKey: KEY, status: 'changed', highlights: [], hiddenCount: 3, readOnly: false })
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F007_AC4_firstAddOnChangedKeepsAsideAndStartsFresh', async () => {
    const bytes = await seed([stored(1, 2), stored(2, 3), stored(3, 4)], { book: CHANGED })
    const highlights = make()
    await highlights.load(OPENED)

    const added = await highlights.add(KEY, newText(5, 'on the new file'))

    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(bytes)
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, highlights: [added] })
    const next = await highlights.load(OPENED)
    expect(next).toEqual({ bookKey: KEY, status: 'ok', highlights: [added], hiddenCount: 0, readOnly: false })
    expect(await listing()).toEqual([`${KEY}.changed-20261120-143005.json`, `${KEY}.json`])
  })

  it('F007_AC4_keepAsideFailureRejectsNothingChanges', async () => {
    const bytes = await seed([stored(1, 2), stored(2, 3), stored(3, 4)], { book: CHANGED })
    const fs = makeFs({
      rename: (from, to) =>
        from.endsWith(`${KEY}.json`) ? Promise.reject(fsError('EACCES')) : nodeStorageFs.rename(from, to)
    })
    const highlights = make({ fs })
    await highlights.load(OPENED)

    await expect(highlights.add(KEY, newText())).rejects.toBeInstanceOf(Error)

    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
    const again = await highlights.load(OPENED)
    expect(again.status).toBe('changed')
    expect(again.hiddenCount).toBe(3)
    expect(again.highlights).toEqual([])
  })

  it('F007_AC4_readOnlyChangedRefusesAddNoRename', async () => {
    const bytes = await seed([stored(1, 2)], { book: CHANGED, schemaVersion: 999 })
    const highlights = make()

    const result = await highlights.load(OPENED)
    expect(result.status).toBe('changed')
    expect(result.readOnly).toBe(true)
    expect(result.highlights).toEqual([])

    await expect(highlights.add(KEY, newText())).rejects.toBeInstanceOf(Error)
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F007_AC4_missingBookWithItemsIsChanged', async () => {
    // learner decision 2: stored items next to a missing or invalid `book` never load as ok
    for (const book of [null, { path: 'relative.pdf', fingerprint: 'x', pageCount: 3, fileSize: 1 }, 'junk']) {
      const bytes = await seed([stored(1, 2), { ...stored(2), page: 'x' }], { book })
      const result = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
      expect(result.status, JSON.stringify(book)).toBe('changed')
      expect(result.highlights).toEqual([])
      expect(result.hiddenCount).toBe(1)
      expect(await raw()).toBe(bytes)
    }
    // control: a missing book with no items is just an empty ok file
    await seed([], { book: null })
    const empty = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(empty.status).toBe('ok')
    expect(empty.hiddenCount).toBe(0)
  })

  it('F007_AC4_changedBookRemoveIsNoopRestoreRefused', async () => {
    // learner decision 4
    const hidden = stored(1, 2)
    const bytes = await seed([hidden, stored(2, 3)], { book: CHANGED })
    const highlights = make()
    await highlights.load(OPENED)

    await expect(highlights.remove(KEY, hidden.id)).resolves.toEqual([])
    expect(await raw()).toBe(bytes)

    const before = warn.mock.calls.length
    await expect(highlights.restore(KEY, [stored(9, 4)])).rejects.toBeInstanceOf(Error)
    expect(warn.mock.calls.length).toBe(before + 1)
    expect(String(warn.mock.calls[before]?.[0])).toContain('changed-book')
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })
})

describe('highlights module: damaged, newer and failing files', () => {
  it('F007_AC6_failedSaveRejectsAndMemoryClean', async () => {
    const failNext = { on: true }
    const fs = makeFs({
      rename: (from, to) => {
        if (failNext.on) {
          failNext.on = false
          return Promise.reject(fsError('EACCES'))
        }
        return nodeStorageFs.rename(from, to)
      }
    })
    const highlights = make({ fs })
    await highlights.load(OPENED)

    await expect(highlights.add(KEY, newText(1, 'failed one'))).rejects.toMatchObject({
      name: 'StorageSaveError'
    })
    expect(h.notices.map((n) => n.kind)).toEqual(['save-failed'])
    expect((await highlights.load(OPENED)).highlights).toEqual([]) // main's memory is clean
    expect(existsSync(fileOf())).toBe(false)

    const good = await highlights.add(KEY, newText(2, 'good one'))
    expect((await parsed()).highlights).toEqual([good])

    // a new module instance (a restart) loads only the second
    const restarted = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(restarted.highlights).toEqual([good])
  })

  it('F007_AC6_newerVersionReadOnlyRefusesChanges', async () => {
    const items = [stored(1, 2), stored(2, 3)]
    const bytes = await seed(items, { schemaVersion: 999 })
    const highlights = make()

    const result = await highlights.load(OPENED)
    expect(result.status).toBe('ok')
    expect(result.readOnly).toBe(true)
    expect(result.highlights).toEqual(items)

    await expect(highlights.add(KEY, newText())).rejects.toBeInstanceOf(Error)
    await expect(highlights.remove(KEY, items[0]?.id)).rejects.toBeInstanceOf(Error)
    await expect(highlights.restore(KEY, [stored(9, 4)])).rejects.toBeInstanceOf(Error)
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
    expect((await highlights.load(OPENED)).highlights).toEqual(items)
  })

  it('F007_AC6_damagedFileIsKeptAsideAndLoadsEmpty', async () => {
    await writeFile(fileOf(), '{broken', 'utf8')
    const highlights = make()

    const result = await highlights.load(OPENED)

    expect(result).toEqual({ bookKey: KEY, status: 'ok', highlights: [], hiddenCount: 0, readOnly: false })
    expect(await readFile(join(tmp.dir, `${KEY}.corrupt-20261120-143005.json`), 'utf8')).toBe('{broken')
    expect(h.notices.map((n) => n.kind)).toEqual(['recovered'])
  })

  it('F007_flushAllWaitsForPendingSaves', async () => {
    const renameReached = deferred()
    const release = deferred()
    const fs = makeFs({
      rename: async (from, to) => {
        renameReached.resolve()
        await release.promise
        return nodeStorageFs.rename(from, to)
      }
    })
    const highlights = make({ fs })
    await highlights.load(OPENED)
    expect(Object.keys(highlights.flushAll())).toEqual([`highlights\\${KEY}.json`])

    const pending = highlights.add(KEY, newText(4, 'slow save'))
    await renameReached.promise
    const flush = highlights.flushAll()[`highlights\\${KEY}.json`]
    expect(flush).toBeDefined()
    let flushed = false
    void flush?.then(() => {
      flushed = true
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(flushed).toBe(false)
    expect(existsSync(fileOf())).toBe(false)

    release.resolve()
    await flush
    expect(flushed).toBe(true)
    const added = await pending
    expect((await parsed()).highlights).toEqual([added])
  })
})

describe('highlights module: update (F-016)', () => {
  const CHANGED = identity({ fileSize: 999 })
  const asItems = (list: unknown[]): Array<Record<string, unknown>> => list as Array<Record<string, unknown>>

  it('F016_AC2_updateKeepsOtherKeysAndNullDropsNote', async () => {
    const first = { ...stored(1, 4, 'first sentence'), future: { keep: [1, 2] }, color: 'red', note: 42 }
    const second = { ...stored(2, 5, 'second sentence'), note: 'old note' }
    const third = stored(3, 6, 'third sentence')
    await seed([first, second, third])
    const highlights = make()
    await highlights.load(OPENED)

    // recolor: every other key of the item stays
    const recolored = await highlights.update(KEY, first.id, { color: 'sky' })
    expect(recolored).toEqual([{ ...first, color: 'sky' }])
    expect(asItems((await parsed()).highlights)).toEqual([{ ...first, color: 'sky' }, second, third])

    // a note change keeps the rest
    const noted = await highlights.update(KEY, second.id, { note: 'new note' })
    expect(noted).toEqual([{ ...second, note: 'new note' }])
    const both = await highlights.update(KEY, third.id, { color: 'pink', note: 'both' })
    expect(both).toEqual([{ ...third, color: 'pink', note: 'both' }])

    // note: null removes the key from the file
    const cleared = await highlights.update(KEY, second.id, { note: null })
    expect(cleared).toHaveLength(1)
    expect('note' in (cleared[0] ?? {})).toBe(false)
    expect(cleared).toEqual([stored(2, 5, 'second sentence')])
    const onDisk = asItems((await parsed()).highlights)
    expect(onDisk[1]).toEqual(stored(2, 5, 'second sentence'))
    expect(Object.keys(onDisk[1] ?? {})).not.toContain('note')

    // memory agrees with the file; a restart sees the same
    const loaded = await highlights.load(OPENED)
    expect(loaded.highlights).toEqual(onDisk)
    const again = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(again.highlights).toEqual(onDisk)

    // CRLF is stored as LF
    const crlf = await highlights.update(KEY, first.id, { note: 'a\r\nb' })
    expect((crlf[0] as unknown as { note: string }).note).toBe('a\nb')

    // the log line holds the page, never the note
    const all = lines().join('\n')
    expect(all).toContain(`[highlights] ${KEY8}: updated (page 4)`)
    expect(all).not.toContain('new note')
    expect(all).not.toContain('both')
  })

  it('F016_review_updateSyncAppliesAtOnceAndRefusalIsAValue', async () => {
    const existing = { ...stored(1, 4, 'existing sentence'), note: 'old note' }
    const bytes = await seed([existing])
    const highlights = make()
    await highlights.load(OPENED)

    // refusals never throw and never touch the file
    expect(highlights.updateSync(KEY, uuid(999), { note: 'x' })).toMatchObject({ ok: false })
    expect(highlights.updateSync(KEY, 5, { note: 'x' })).toMatchObject({ ok: false })
    expect(highlights.updateSync('f'.repeat(32), existing.id, { note: 'x' })).toMatchObject({ ok: false })
    expect(highlights.updateSync(KEY, existing.id, { note: 42 })).toMatchObject({ ok: false })
    await Promise.all(Object.values(highlights.flushAll()))
    expect(await raw()).toBe(bytes)

    // an accepted update is in memory before it returns, and reaches the file
    expect(highlights.updateSync(KEY, existing.id, { note: 'new note' })).toEqual({ ok: true })
    const loaded = await highlights.load(OPENED)
    expect((loaded.highlights[0] as unknown as { note: string }).note).toBe('new note')
    await Promise.all(Object.values(highlights.flushAll()))
    expect(asItems((await parsed()).highlights)[0]).toEqual({ ...existing, note: 'new note' })
  })

  it('F016_AC5_updateAndAddRefusals', async () => {
    const existing = { ...stored(1, 4, 'existing sentence'), note: 'old note' }
    const bytes = await seed([existing])
    const highlights = make()
    await highlights.load(OPENED)
    const SECRET = 'secret-note-text'
    const garbageKey = 'GARBAGE-KEY-<b>'

    const rows: Array<[string, () => Promise<unknown>, RegExp]> = [
      ['unknown id', () => highlights.update(KEY, uuid(999), { note: SECRET }), /"id" \(unknown-id\)/],
      ['id not a string', () => highlights.update(KEY, 5, { note: SECRET }), /"id"/],
      ['unknown bookKey', () => highlights.update('f'.repeat(32), existing.id, { note: SECRET }), /unknown-book/],
      ['garbage bookKey', () => highlights.update(garbageKey, existing.id, { note: SECRET }), /unknown-book/],
      ['missing bookKey', () => highlights.update(undefined, existing.id, { note: SECRET }), /unknown-book/],
      ['color outside the five', () => highlights.update(KEY, existing.id, { color: 'red' }), /color/],
      [
        'note of 2,001 characters',
        () => highlights.update(KEY, existing.id, { note: SECRET + 'x'.repeat(2001) }),
        /note/
      ],
      ['note not a string', () => highlights.update(KEY, existing.id, { note: 5 }), /note/],
      ['note empty', () => highlights.update(KEY, existing.id, { note: '' }), /note/],
      ['no change key', () => highlights.update(KEY, existing.id, {}), /\(/],
      ['unknown key', () => highlights.update(KEY, existing.id, { colour: 'mint' }), /\(/],
      ['changes not an object', () => highlights.update(KEY, existing.id, null), /\(/],
      [
        'note of 40,000 characters',
        () => highlights.update(KEY, existing.id, { note: SECRET + 'x'.repeat(40_000) }),
        /"input" \(too-large\)/
      ],
      ['add with an unknown color', () => highlights.add(KEY, { ...newText(3, SECRET), color: 'red' }), /color/]
    ]
    for (const [label, call, expectedLine] of rows) {
      const before = warn.mock.calls.length
      await expect(call(), label).rejects.toBeInstanceOf(Error)
      expect(warn.mock.calls.length, `${label}: exactly one warn line`).toBe(before + 1)
      const line = String(warn.mock.calls[before]?.[0])
      expect(line, label).toMatch(expectedLine)
      expect(line, label).toContain('[highlights]')
      expect(line, label).not.toContain(SECRET)
      expect(line, label).not.toContain(garbageKey)
      expect(line.toLowerCase(), label).not.toContain('d:\\')
    }
    const error = await highlights.update(KEY, uuid(999), { note: 'x' }).catch((e: unknown) => e)
    expect(String((error as Error).message)).toMatch(/^highlights:update was refused: ".+" \(.+\)\.$/)

    expect(await raw()).toBe(bytes)
    expect((await highlights.load(OPENED)).highlights).toEqual([existing])
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F016_AC5_updateAndRestoreRefusedOnChangedAndReadOnly', async () => {
    const item = { ...stored(1, 4, 'hidden sentence'), note: 'old note' }

    // a changed book: update and restore refused, nothing written, one log line each
    const changedBytes = await seed([item], { book: CHANGED })
    const changed = make()
    expect((await changed.load(OPENED)).status).toBe('changed')
    const changedCalls: Array<[string, () => Promise<unknown>]> = [
      ['update on changed', () => changed.update(KEY, item.id, { note: 'secret-new' })],
      ['restore on changed', () => changed.restore(KEY, [stored(9, 4)])]
    ]
    for (const [label, call] of changedCalls) {
      const before = warn.mock.calls.length
      await expect(call(), label).rejects.toBeInstanceOf(Error)
      expect(warn.mock.calls.length, label).toBe(before + 1)
      expect(String(warn.mock.calls[before]?.[0]), label).toContain('"bookKey" (changed-book)')
      expect(String(warn.mock.calls[before]?.[0]), label).not.toContain('secret-new')
    }
    expect(await raw()).toBe(changedBytes)
    expect(await listing()).toEqual([`${KEY}.json`])

    // a read-only (newer) file: update, restore and add refused
    const readOnlyBytes = await seed([item], { schemaVersion: 999 })
    const readOnly = make({ harness: makeHarness(tmp.dir) })
    expect((await readOnly.load(OPENED)).readOnly).toBe(true)
    const readOnlyCalls: Array<[string, () => Promise<unknown>]> = [
      ['update on read-only', () => readOnly.update(KEY, item.id, { color: 'mint' })],
      ['restore on read-only', () => readOnly.restore(KEY, [stored(9, 4)])],
      ['add on read-only', () => readOnly.add(KEY, { ...newText(), color: 'mint' })]
    ]
    for (const [label, call] of readOnlyCalls) {
      const before = warn.mock.calls.length
      await expect(call(), label).rejects.toBeInstanceOf(Error)
      expect(warn.mock.calls.length, label).toBe(before + 1)
      expect(String(warn.mock.calls[before]?.[0]), label).toContain('"highlights" (read-only)')
    }
    expect(await raw()).toBe(readOnlyBytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F016_AC5_saveFailureRollsBackUpdate', async () => {
    const item = { ...stored(1, 4, 'sentence'), note: 'old note', color: 'mint' }
    const bytes = await seed([item])
    const failNext = { on: false }
    const fs = makeFs({
      rename: (from, to) => {
        if (failNext.on) {
          failNext.on = false
          return Promise.reject(fsError('EACCES'))
        }
        return nodeStorageFs.rename(from, to)
      }
    })
    const highlights = make({ fs })
    await highlights.load(OPENED)

    failNext.on = true
    await expect(highlights.update(KEY, item.id, { note: 'lost note', color: 'pink' })).rejects.toMatchObject({
      name: 'StorageSaveError'
    })
    expect(await raw()).toBe(bytes)
    // main's memory still has the old note and color
    expect((await highlights.load(OPENED)).highlights).toEqual([item])

    // and the next update works from the old state
    const good = await highlights.update(KEY, item.id, { note: 'kept note' })
    expect(good).toEqual([{ ...item, note: 'kept note' }])
    expect(asItems((await parsed()).highlights)).toEqual([{ ...item, note: 'kept note' }])
  })
})

describe('highlights module: cross-page pairs (F-029)', () => {
  const CHANGED = identity({ fileSize: 999 })
  const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  const GROUP = uuid(900)
  const pairOf = (): [Highlight, Highlight] => [
    { ...stored(1, 2, 'first half'), groupId: GROUP } as unknown as Highlight,
    { ...stored(2, 3, 'second half'), groupId: GROUP } as unknown as Highlight
  ]
  const halves = (): [ReturnType<typeof newText>, ReturnType<typeof newText>] => [
    newText(2, 'first half'),
    newText(3, 'second half')
  ]
  const items = async (): Promise<Array<Record<string, unknown>>> =>
    (await parsed()).highlights as Array<Record<string, unknown>>

  function spied(options: { fs?: StorageFs } = {}): {
    highlights: Highlights
    save: ReturnType<typeof vi.fn>
    keepAside: ReturnType<typeof vi.fn>
  } {
    const storage = h.create(options.fs === undefined ? {} : { fs: options.fs })
    const save = vi.spyOn(storage, 'save')
    const keepAside = vi.spyOn(storage, 'keepAside')
    let n = 0
    const highlights = createHighlights({
      storage,
      access: { isAllowed: () => true },
      log: { info, warn },
      bookNames,
      now: () => FIXED_NOW,
      randomUUID: () => uuid(700 + n++),
      realpath: failing
    })
    return { highlights, save: save as never, keepAside: keepAside as never }
  }

  const failingRename = (): { fs: StorageFs; failNext: { on: boolean } } => {
    const failNext = { on: false }
    const fs = makeFs({
      rename: (from, to) => {
        if (failNext.on) {
          failNext.on = false
          return Promise.reject(fsError('EACCES'))
        }
        return nodeStorageFs.rename(from, to)
      }
    })
    return { fs, failNext }
  }

  it('F029_AC1_addPairOnePatchSameGroupId', async () => {
    const { highlights, save } = spied()
    await highlights.load(OPENED)
    const before = save.mock.calls.length

    const added = (await highlights.add(KEY, halves())) as unknown as Highlight[]

    expect(save.mock.calls.length).toBe(before + 1)
    expect(added).toHaveLength(2)
    expect(added.map((item) => item.page)).toEqual([2, 3])
    const file = await parsed()
    expect(file.schemaVersion).toBe(1)
    expect(file.highlights).toEqual(added)
    const [a, b] = await items()
    expect(a?.groupId).toMatch(V4)
    expect(a?.groupId).toBe(b?.groupId)
    expect(a?.id).not.toBe(b?.id)
    expect(a?.text).toBe('first half')
    expect(b?.text).toBe('second half')
    expect(`${String(a?.text)} ${String(b?.text)}`).toBe('first half second half')

    // a single add has no groupId
    const single = (await highlights.add(KEY, newText(5, 'single'))) as unknown as Highlight
    expect('groupId' in single).toBe(false)
    expect((await items())[2]).not.toHaveProperty('groupId')

    // the pair given in the other page order is saved in page order
    const reversed = (await highlights.add(KEY, [newText(8, 'later half'), newText(7, 'earlier half')])) as unknown as Highlight[]
    expect(reversed.map((item) => item.page)).toEqual([7, 8])

    // refused: nothing saved
    const bytes = await raw()
    const calls = save.mock.calls.length
    const refusals: Array<[string, unknown]> = [
      ['input carries a groupId', [{ ...newText(2, 'x'), groupId: uuid(1) }, newText(3, 'y')]],
      ['array of 1', [newText(2, 'x')]],
      ['array of 3', [newText(2, 'x'), newText(3, 'y'), newText(4, 'z')]],
      ['pages 2 and 4', [newText(2, 'x'), newText(4, 'y')]],
      ['same page twice', [newText(2, 'x'), newText(2, 'y')]],
      ['an area part', [newText(2, 'x'), newArea(3)]]
    ]
    for (const [label, input] of refusals) {
      await expect(highlights.add(KEY, input), label).rejects.toBeInstanceOf(Error)
    }
    expect(save.mock.calls.length).toBe(calls)
    expect(await raw()).toBe(bytes)
    expect(warn).toHaveBeenCalledTimes(refusals.length)
    const logged = lines().join('\n')
    expect(logged).not.toContain('first half')
    expect(logged).toContain(`[highlights] ${KEY8}: added a pair (pages 2–3)`)
  })

  it('F029_AC1_addPairFailedSaveSavesNeither', async () => {
    const { fs, failNext } = failingRename()
    const { highlights } = spied({ fs })
    await highlights.load(OPENED)

    failNext.on = true
    await expect(highlights.add(KEY, halves())).rejects.toMatchObject({ name: 'StorageSaveError' })

    expect(existsSync(fileOf())).toBe(false)
    expect((await highlights.load(OPENED)).highlights).toEqual([])

    const single = (await highlights.add(KEY, newText(5, 'only me'))) as unknown as Highlight
    expect((await parsed()).highlights).toEqual([single])
    const restarted = await make({ harness: makeHarness(tmp.dir) }).load(OPENED)
    expect(restarted.highlights).toEqual([single])
  })

  it('F029_AC1_addPairChangedBookAndReadOnly', async () => {
    const old = [stored(1, 2), stored(2, 3)]
    const bytes = await seed(old, { book: CHANGED })
    const { highlights, keepAside } = spied()
    expect((await highlights.load(OPENED)).status).toBe('changed')

    const added = (await highlights.add(KEY, halves())) as unknown as Highlight[]

    expect(keepAside).toHaveBeenCalledTimes(1)
    expect(await readFile(join(tmp.dir, `${KEY}.changed-20261120-143005.json`), 'utf8')).toBe(bytes)
    expect(await parsed()).toEqual({ schemaVersion: 1, book: OPENED, highlights: added })
    expect(added).toHaveLength(2)

    // a read-only file: refused, no save, no keep-aside
    const readOnlyBytes = await seed([stored(1, 2)], { schemaVersion: 999, book: CHANGED })
    const second = spied()
    expect((await second.highlights.load(OPENED)).readOnly).toBe(true)
    await expect(second.highlights.add(KEY, halves())).rejects.toBeInstanceOf(Error)
    expect(second.save).not.toHaveBeenCalled()
    expect(second.keepAside).not.toHaveBeenCalled()
    expect(await raw()).toBe(readOnlyBytes)
  })

  it('F029_AC6_pairOverLimitRefusedWhole', async () => {
    const valid = (count: number): Highlight[] =>
      Array.from({ length: count }, (_, i) => stored(1 + i, 1 + (i % 65), `s${i}`))
    await seed(valid(4999))
    const { highlights, save } = spied()
    expect((await highlights.load(OPENED)).highlights).toHaveLength(4999)
    const bytes = await raw()

    await expect(highlights.add(KEY, halves())).rejects.toBeInstanceOf(Error)

    expect(save).not.toHaveBeenCalled()
    expect(await raw()).toBe(bytes)
    expect((await highlights.load(OPENED)).highlights).toHaveLength(4999)
    expect(warn.mock.calls.filter(([line]) => String(line).includes('limit'))).toHaveLength(1)

    // 4,998 + 2 = 5,000 is allowed
    await seed(valid(4998))
    const room = spied()
    await room.highlights.load(OPENED)
    const added = (await room.highlights.add(KEY, halves())) as unknown as Highlight[]
    expect(added).toHaveLength(2)
    expect((await parsed()).highlights).toHaveLength(5000)
  }, 30_000) // 5,000 highlights on a real disk: over 5 s when the PC is busy

  it('F029_AC3_pairUpdateRemoveRestoreOnePatch', async () => {
    const [a, b] = pairOf()
    await seed([a, b])
    const { highlights, save } = spied()
    await highlights.load(OPENED)

    // update from the page-3 half: both change, in one save
    let before = save.mock.calls.length
    const updated = await highlights.update(KEY, b.id, { color: 'sky', note: 'shared note' })
    expect(save.mock.calls.length).toBe(before + 1)
    expect(updated).toHaveLength(2)
    expect(updated.map((item) => item.id).sort()).toEqual([a.id, b.id].sort())
    const changed = [
      { ...a, color: 'sky', note: 'shared note' },
      { ...b, color: 'sky', note: 'shared note' }
    ]
    expect(await items()).toEqual(changed)

    // remove from the page-3 half: both go, in one save, returned in page order
    before = save.mock.calls.length
    const removed = await highlights.remove(KEY, b.id)
    expect(save.mock.calls.length).toBe(before + 1)
    expect(removed).toEqual(changed)
    expect(removed.map((item) => item.page)).toEqual([2, 3])
    expect(await items()).toEqual([])

    // restore what remove returned: both back, one save, same groupId, colour and note
    before = save.mock.calls.length
    const restored = await highlights.restore(KEY, removed)
    expect(save.mock.calls.length).toBe(before + 1)
    expect(restored).toEqual(removed)
    expect(await items()).toEqual(changed)
    expect(lines().join('\n')).not.toContain('shared note')
  })

  it('F029_AC3_pairRestoreAllOrNone', async () => {
    const existing = stored(5, 4, 'existing')
    const [a, b] = pairOf()
    const bytes = await seed([existing])
    const { fs, failNext } = failingRename()
    const { highlights, save } = spied({ fs })
    await highlights.load(OPENED)

    const cases: Array<[string, unknown]> = [
      ['one id already present', [a, { ...b, id: existing.id }]],
      ['one item over 32,768 characters', [a, { ...b, extra: 'x'.repeat(40_000) }]],
      ['two equal ids', [a, { ...b, id: a.id }]],
      ['three items', [a, b, stored(3, 4)]],
      ['not an array', a],
      ['empty array', []]
    ]
    for (const [label, input] of cases) {
      await expect(highlights.restore(KEY, input), label).rejects.toBeInstanceOf(Error)
    }
    expect(save).not.toHaveBeenCalled()
    expect(await raw()).toBe(bytes)
    expect((await highlights.load(OPENED)).highlights).toEqual([existing])

    // a failed save on a pair restore rejects and leaves memory as it was
    failNext.on = true
    await expect(highlights.restore(KEY, [a, b])).rejects.toMatchObject({ name: 'StorageSaveError' })
    expect(await raw()).toBe(bytes)
    expect((await highlights.load(OPENED)).highlights).toEqual([existing])

    // the same pair restores now (nothing was half kept), with its groupId unchanged
    const restored = await highlights.restore(KEY, [a, b])
    expect(restored).toEqual([a, b])
    expect(await items()).toEqual([existing, a, b])

    // a failed save on pair update and remove rejects, memory unchanged
    const afterRestore = await raw()
    failNext.on = true
    await expect(highlights.update(KEY, a.id, { color: 'pink' })).rejects.toMatchObject({
      name: 'StorageSaveError'
    })
    expect(await raw()).toBe(afterRestore)
    expect((await highlights.load(OPENED)).highlights).toEqual([existing, a, b])
    failNext.on = true
    await expect(highlights.remove(KEY, b.id)).rejects.toMatchObject({ name: 'StorageSaveError' })
    expect(await raw()).toBe(afterRestore)
    expect((await highlights.load(OPENED)).highlights).toEqual([existing, a, b])
  })

  it('F029_AC5_mainChangesOnlyTheItemForNonPairs', async () => {
    const G = GROUP
    const lone = { ...stored(1, 2, 'lone'), groupId: G } as unknown as Highlight
    const three = [2, 3, 4].map((page, i) => ({ ...stored(10 + i, page, `t${i}`), groupId: G }) as unknown as Highlight)
    const goodHalf = { ...stored(20, 2, 'good half'), groupId: G } as unknown as Highlight
    const badHalf = { ...stored(21, 3, 'bad half'), groupId: G, createdAt: 'not a date' }
    const notUuid = [2, 3].map((page, i) => ({ ...stored(30 + i, page, `n${i}`), groupId: 'abc' }) as unknown as Highlight)
    const farPages = [2, 4].map((page, i) => ({ ...stored(40 + i, page, `f${i}`), groupId: G }) as unknown as Highlight)

    const cases: Array<[string, unknown[], number]> = [
      ['a lone half', [lone], 0],
      ['a group of three (middle)', three, 1],
      ['a group of three (first)', three, 0],
      ['a valid half next to an invalid half', [goodHalf, badHalf], 0],
      ['a groupId that is not a UUID', notUuid, 0],
      ['pages that are not consecutive', farPages, 1]
    ]
    for (const [label, list, at] of cases) {
      const target = list[at] as Highlight
      const validItems = list.filter((item) => (item as { createdAt: unknown }).createdAt !== 'not a date')

      // load changes nothing
      const text = await seed(list)
      const first = make({ harness: makeHarness(tmp.dir) })
      const loaded = await first.load(OPENED)
      expect(loaded.highlights, label).toEqual(validItems)
      await Promise.all(Object.values(first.flushAll()))
      expect(await raw(), `${label}: load leaves the file`).toBe(text)

      // remove touches exactly the one item
      const removed = await first.remove(KEY, target.id)
      expect(removed, `${label}: remove`).toEqual([target])
      expect((await parsed()).highlights, `${label}: file after remove`).toEqual(
        list.filter((item) => item !== target)
      )

      // update touches exactly the one item
      await seed(list)
      const second = make({ harness: makeHarness(tmp.dir) })
      await second.load(OPENED)
      const updated = await second.update(KEY, target.id, { color: 'mint' })
      expect(updated, `${label}: update`).toEqual([{ ...target, color: 'mint' }])
      expect((await parsed()).highlights, `${label}: file after update`).toEqual(
        list.map((item) => (item === target ? { ...target, color: 'mint' } : item))
      )
    }
    // the invalid half stays byte-equal in the file
    await seed([goodHalf, badHalf])
    const module = make({ harness: makeHarness(tmp.dir) })
    await module.load(OPENED)
    await module.remove(KEY, goodHalf.id)
    expect(JSON.stringify((await parsed()).highlights)).toBe(JSON.stringify([badHalf]))
  })
})

describe('highlights module: snapshot (F-050, the Notebook reads the loaded entry)', () => {
  it('F050_AC5_snapshotShowsAnItemAddedAMomentAgoAndNotLoadedGivesNull', async () => {
    await seed([stored(1, 2)])
    const storage = h.create()
    const save = vi.spyOn(storage, 'save')
    const highlights = createHighlights({
      storage,
      access: { isAllowed: () => true },
      log: { info, warn },
      bookNames,
      now: () => FIXED_NOW,
      randomUUID: () => FIXED_ID,
      realpath: failing
    })
    // catches: a snapshot that reads the file for a book nobody loaded (it must answer null)
    expect(await highlights.snapshot(KEY)).toBeNull()

    await highlights.load(OPENED)
    // the add is still in the queue when the snapshot is asked for: the snapshot waits for it
    const pending = highlights.add(KEY, newText(7, 'a second ago'))
    const snapshot = await highlights.snapshot(KEY)
    const added = await pending
    // catches: a stale read of the file or of the entry before the queue's pending add
    expect(snapshot?.highlights).toEqual([stored(1, 2), added])
    expect(snapshot?.book).toEqual(OPENED)

    // looking changes nothing: no save after the add's own, the file is as the add left it
    const savesAfterAdd = save.mock.calls.length
    const bytes = await raw()
    await highlights.snapshot(KEY)
    await highlights.snapshot(KEY)
    expect(save.mock.calls.length).toBe(savesAfterAdd)
    expect(await raw()).toBe(bytes)
    expect(await listing()).toEqual([`${KEY}.json`])
  })

  it('F050_AC5_snapshotOfAnUnknownKeyIsNullAndWritesNothing', async () => {
    const highlights = make()
    expect(await highlights.snapshot(uuid(1).replace(/-/g, '').padEnd(32, '0'))).toBeNull()
    expect(await listing()).toEqual([])
  })
})
