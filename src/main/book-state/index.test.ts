// The book-state module as the app wires it: the real storage and the real `hasFile` on a folder.
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { RAHULA_PATH } from '../../../test-utils/highlights'
import { makeTempFolder, type TempFolder } from '../../../test-utils/storage-harness'
import type { StorageNotice } from '../../shared/ipc'
import { bookKey } from '../highlights/book-key'
import { createAppBookStates, type BookStates } from './index'

const KEY = bookKey(RAHULA_PATH)
const SHELF = '00000000-0000-4000-8000-000000000001'

let tmp: TempFolder
let notices: StorageNotice[]
let states: BookStates

beforeEach(async () => {
  tmp = await makeTempFolder()
  notices = []
  states = createAppBookStates({
    dir: tmp.dir,
    notify: (notice) => notices.push(notice),
    access: { allow: () => undefined, isAllowed: () => true },
    session: { get: () => ({ data: { recentBooks: [] }, readOnly: false }) } as never,
    log: { info: () => undefined, warn: () => undefined } as never
  }).states
})
afterEach(() => tmp.cleanup())

// Catches: a wired `hasFile` that answers "no file" for a damaged one: the shelf change would then
// rename the reader's file aside and start a new one.
it('F057_AC9_wiredHasFileRefusesAShelfChangeOnADamagedFile', async () => {
  const damaged = '{ "schemaVersion": 1, "page": 12'
  await writeFile(join(tmp.dir, `${KEY}.json`), damaged, 'utf8')

  expect(await states.canSetShelves(RAHULA_PATH, KEY)).toBe(false)
  expect(await states.setShelves(RAHULA_PATH, KEY, { on: SHELF }, new Set([SHELF]))).toEqual({
    ok: false,
    reason: 'read-only'
  })

  expect(await readdir(tmp.dir)).toEqual([`${KEY}.json`])
  expect(await readFile(join(tmp.dir, `${KEY}.json`), 'utf8')).toBe(damaged)
  expect(notices).toEqual([])
})

// Catches: a wired `hasFile` that always answers "there is one": a book never opened could not go
// on a shelf.
it('F057_AC9_wiredHasFileLetsABookWithoutAFileGoOnAShelf', async () => {
  expect(await states.canSetShelves(RAHULA_PATH, KEY)).toBe(true)
  expect(await states.setShelves(RAHULA_PATH, KEY, { on: SHELF }, new Set([SHELF]))).toMatchObject({
    ok: true,
    changed: true
  })
  const saved = JSON.parse(await readFile(join(tmp.dir, `${KEY}.json`), 'utf8')) as { shelfIds: unknown }
  expect(saved.shelfIds).toEqual([SHELF])
})
