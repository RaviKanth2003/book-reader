import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { fsError, memoryDataFs, type MemoryDataFs, type Op } from '../../../test-utils/memory-data-fs'
import { KNOWN_VERSIONS, type Backup } from './backup-rules'
import { RESTORE_PENDING, restoreAtStart, writeRestorePending, type RestoreOutcome } from './restore'

const DIR = 'C:\\Users\\reader\\AppData\\Roaming\\BookReader'
const NOW = new Date(2026, 10, 28, 14, 5, 0)
const STAMP = '20261128-140500'
const SET_ASIDE = `before-restore-${STAMP}`
const FILE_NAME = 'My backup.json'
const hex = (n: number): string => n.toString(16).padStart(32, '0')
const pathOf = (name: string): string => join(DIR, ...name.split('/'))
const PENDING = join(DIR, RESTORE_PENDING)

/** What is on disk before the restore: name to exact text. Not all of it is in the backup. */
const ORIGINALS: Record<string, string> = {
  'settings.json': '{"schemaVersion":1,"theme":"dark","old":true}',
  'session.json': '{\n  "schemaVersion": 1,\n  "lastBook": null\n}',
  [`books/${hex(1)}.json`]: '{"schemaVersion":1,"page":9,"onlyHere":true}',
  [`highlights/${hex(2)}.json`]: '{"schemaVersion":1,"highlights":[{"id":"old"}]}'
}
/** Files that are not part of a backup and must never be touched. */
const OTHERS: Record<string, string> = {
  'covers/aaa.webp': 'cover',
  'logs/main.log': 'log',
  'settings.corrupt-20261120-143005.json': 'kept aside',
  'before-restore-20250101-000000/settings.json': 'an earlier restore'
}

const BACKUP: Backup = {
  format: 1,
  createdAt: '2026-11-20T10:00:00.000Z',
  appVersion: '0.4.0',
  files: {
    'settings.json': { schemaVersion: 1, theme: 'sepia', futureField: [1] },
    'session.json': { schemaVersion: 1, lastBook: { path: 'C:\\Books\\a.pdf', page: 1 }, recentBooks: [] },
    'titles/titles.json': { schemaVersion: 1, titles: { x: 'X' } },
    [`highlights/${hex(2)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: 'a' }, { id: 'b' }] },
    [`highlights/${hex(3)}.json`]: { schemaVersion: KNOWN_VERSIONS.highlights, highlights: [{ id: 'c' }] },
    [`books/${hex(4)}.json`]: { schemaVersion: KNOWN_VERSIONS.books, page: 3 }
  }
}

function scene(): MemoryDataFs {
  const m = memoryDataFs({}, [DIR])
  for (const [name, text] of Object.entries({ ...ORIGINALS, ...OTHERS })) m.put(pathOf(name), text)
  return m
}

function harness(m: MemoryDataFs, extra: { failOnWrite?: number } = {}) {
  const lines: string[] = []
  const notify = vi.fn<(message: string) => void>()
  const deps = {
    dir: DIR,
    fs: m.fs,
    now: () => NOW,
    log: { info: (line: string) => lines.push(line), warn: (line: string) => lines.push(line) },
    notify,
    sleep: () => Promise.resolve(),
    ...extra
  }
  return { deps, lines, notify }
}

async function pend(m: MemoryDataFs, backup: Backup = BACKUP) {
  return writeRestorePending({ dir: DIR, fs: m.fs, now: () => NOW }, FILE_NAME, backup)
}

const allowedOnDisk = (m: MemoryDataFs): string[] =>
  m.files().filter(
    (p) =>
      /\\(settings|session)\.json$|\\titles\.json$|\\(highlights|books)\\[0-9a-f]{32}\.json$/.test(p) &&
      !p.includes('before-restore-')
  )

function expectOthersUntouched(m: MemoryDataFs): void {
  for (const [name, text] of Object.entries(OTHERS)) expect(m.read(pathOf(name)), name).toBe(text)
}

/** The restore is finished: AC-2's end state. */
function expectRestored(m: MemoryDataFs, setAside = SET_ASIDE): void {
  for (const [name, text] of Object.entries(ORIGINALS)) {
    expect(m.read(join(DIR, setAside, ...name.split('/'))), `${name} set aside byte-identical`).toBe(text)
  }
  for (const [name, entry] of Object.entries(BACKUP.files)) {
    const text = m.read(pathOf(name))
    expect(text, `${name} written`).toBeDefined()
    expect(JSON.parse(text ?? 'null'), name).toEqual(entry)
  }
  // an original that is not in the backup is only in the set-aside folder
  expect(m.read(pathOf(`books/${hex(1)}.json`))).toBeUndefined()
  expect(m.read(PENDING)).toBeUndefined()
  // the one set-aside folder of this restore, next to the earlier one
  expect(m.list(DIR).filter((n) => n.startsWith('before-restore-'))).toEqual(['before-restore-20250101-000000', setAside])
  // nothing else was put in the set-aside folder
  expect(m.files().filter((p) => p.startsWith(join(DIR, setAside))).length).toBe(Object.keys(ORIGINALS).length)
  expectOthersUntouched(m)
}

function expectBackToOriginal(m: MemoryDataFs): void {
  for (const [name, text] of Object.entries(ORIGINALS)) expect(m.read(pathOf(name)), name).toBe(text)
  expect(allowedOnDisk(m).sort()).toEqual(Object.keys(ORIGINALS).map(pathOf).sort())
  expect(m.list(DIR)).not.toContain(SET_ASIDE)
  expect(m.read(PENDING)).toBeUndefined()
  expectOthersUntouched(m)
}

const noPath = (line: string): boolean => !/[\\/]/.test(line)

describe('restoreAtStart: a finished restore', () => {
  it('F031_AC2_restoreFinishesAfterAnyCrash', async () => {
    // a clean run first: the end state, the outcome, the log, and how many steps there are
    const clean = scene()
    const pending = await pend(clean)
    expect(pending.setAside).toBe(SET_ASIDE)
    expect(pending.originals).toEqual(Object.keys(ORIGINALS).sort())
    clean.crashAt(Number.MAX_SAFE_INTEGER, 'before') // only resets the counter
    const h = harness(clean)
    expect(await restoreAtStart(h.deps)).toBe('restored')
    expectRestored(clean)
    expect(h.notify).not.toHaveBeenCalled()
    expect(h.lines.some((l) => /^\[data\] restore: restored \(\d+ files\)$/.test(l))).toBe(true)
    expect(h.lines.every(noPath)).toBe(true)
    const steps = clean.opCount()
    expect(steps).toBeGreaterThan(Object.keys(BACKUP.files).length + Object.keys(ORIGINALS).length)

    // every step is a place to crash (before it ran, or after it ran and before it answered)
    for (let step = 1; step <= steps; step += 1) {
      for (const mode of ['before', 'after'] as const) {
        const m = scene()
        await pend(m)
        const { crashed } = m.crashAt(step, mode)
        const dead = restoreAtStart(harness(m).deps)
        const outcome = await Promise.race([crashed.then(() => 'crashed'), dead.then(() => 'finished')])
        expect(outcome, `step ${step} ${mode}`).toBe('crashed')

        // the next start
        m.crashAt(Number.MAX_SAFE_INTEGER, 'before')
        const waiting = m.read(PENDING) !== undefined
        const second = harness(m)
        const result = await restoreAtStart(second.deps)
        expect(result, `step ${step} ${mode}`).toBe(waiting ? 'restored' : 'none')
        expectRestored(m)
        expect(second.notify).not.toHaveBeenCalled()
      }
    }
  })
})

/** A failure that stays: every move into the set-aside folder after the first one. */
const secondMoveFails = (): ((op: Op) => Error | undefined) => {
  let moves = 0
  return (op) => {
    if (op.kind === 'rename' && op.to?.includes('before-restore-') === true) {
      moves += 1
      if (moves >= 2) return fsError('EBUSY')
    }
    return undefined
  }
}

const ROLLED_BACK_TOAST = (reason: string): string =>
  `Couldn't restore from "${FILE_NAME}": ${reason}. Your data is as it was before.`

describe('restoreAtStart: a failed restore', () => {
  const cases: Array<[string, (m: MemoryDataFs) => { failOnWrite?: number }, string]> = [
    [
      'the second move of step 2 fails',
      (m) => {
        m.failWhen(secondMoveFails())
        return {}
      },
      'a file was in use by another program'
    ],
    ['the third write of step 3 fails', () => ({ failOnWrite: 3 }), "a file couldn't be written"]
  ]

  it.each(cases)('F031_AC4_failedRestoreRollsBackByteIdentical: %s', async (_label, arrange, reason) => {
    const m = scene()
    await pend(m)
    const extra = arrange(m)
    const h = harness(m, extra)
    expect(await restoreAtStart(h.deps)).toBe('rolled-back')
    expectBackToOriginal(m)
    expect(h.notify).toHaveBeenCalledTimes(1)
    expect(h.notify).toHaveBeenCalledWith(ROLLED_BACK_TOAST(reason))
    expect(h.lines.some((l) => l.startsWith('[data] restore: rolled-back'))).toBe(true)
    expect(h.lines.every(noPath)).toBe(true)
    // the next start has nothing to do
    m.failWhen(null)
    expect(await restoreAtStart(harness(m).deps)).toBe('none')
    expectBackToOriginal(m)
  })

  it('F031_AC4_crashInTheMiddleOfARollbackIsFinishedByTheNextStart', async () => {
    // one failing run to count its steps
    const probe = scene()
    await pend(probe)
    probe.crashAt(Number.MAX_SAFE_INTEGER, 'before')
    expect(await restoreAtStart(harness(probe, { failOnWrite: 3 }).deps)).toBe('rolled-back')
    const steps = probe.opCount()

    for (let step = 1; step <= steps; step += 1) {
      for (const mode of ['before', 'after'] as const) {
        const m = scene()
        await pend(m)
        const { crashed } = m.crashAt(step, mode)
        const dead = restoreAtStart(harness(m, { failOnWrite: 3 }).deps)
        expect(
          await Promise.race([crashed.then(() => 'crashed'), dead.then(() => 'finished')]),
          `step ${step} ${mode}`
        ).toBe('crashed')

        m.crashAt(Number.MAX_SAFE_INTEGER, 'before')
        const waiting = m.read(PENDING) !== undefined
        const result = await restoreAtStart(harness(m).deps) // no failure this time
        if (waiting) {
          // the restore goes forward and every original ends in the one set-aside folder (P5)
          expect(result, `step ${step} ${mode}`).toBe('restored')
          expectRestored(m)
        } else {
          // the rollback had finished: the data from before the restore is in place
          expect(result, `step ${step} ${mode}`).toBe('none')
          expectBackToOriginal(m)
        }
      }
    }
  })
})

/** A rollback that can't remove a restored file: every unlink of a saved file in place fails. */
function stuckUnlink(m: MemoryDataFs, extra?: (op: Op) => Error | undefined): void {
  const names = new Set([...Object.keys(ORIGINALS), ...Object.keys(BACKUP.files)].map(pathOf))
  m.failWhen((op) => {
    if (op.kind === 'unlink' && names.has(op.path)) return fsError('EBUSY')
    return extra?.(op)
  })
}

const TRY_AGAIN = `Couldn't restore from "${FILE_NAME}": a file was in use by another program. Book Reader will try again at the next start.`
const STOPPED = `Couldn't restore from "${FILE_NAME}": a file was in use by another program. Book Reader has stopped trying. Some of your earlier data is in the folder "${SET_ASIDE}".`
const FAILED_FILE = join(DIR, `restore-pending.failed-${STAMP}.json`)

describe('restoreAtStart: a rollback that fails too (LD1)', () => {
  it('F031_AC4_rollbackFailsOnceThenACleanStartEndsRestored', async () => {
    const m = scene()
    await pend(m)
    stuckUnlink(m)
    const first = harness(m, { failOnWrite: 3 })
    expect(await restoreAtStart(first.deps)).toBe('rollback-failed')
    expect(first.notify).toHaveBeenCalledTimes(1)
    expect(first.notify).toHaveBeenCalledWith(TRY_AGAIN)
    expect(first.lines.some((l) => /^\[data\] restore: rollback failed \(\d+ files\)$/.test(l))).toBe(true)
    expect(first.lines.every(noPath)).toBe(true)
    // the pending file stays, with the count; the set-aside folder stays; nothing is given up
    const pending = JSON.parse(m.read(PENDING) ?? 'null') as {
      failedStarts?: number
      backup: unknown
      fileName: string
    }
    expect(pending.failedStarts).toBe(1)
    expect(pending.backup).toEqual(BACKUP)
    expect(pending.fileName).toBe(FILE_NAME)
    expect(m.list(DIR)).toContain(SET_ASIDE)
    expect(m.files().some((p) => p.includes('restore-pending.failed-'))).toBe(false)

    // the cause is gone: the next start runs the restore forward and finishes it
    m.failWhen(null)
    const second = harness(m)
    expect(await restoreAtStart(second.deps)).toBe('restored')
    expectRestored(m)
    expect(second.notify).not.toHaveBeenCalled()
  })

  it('F031_AC4_rollbackFailsAtThreeStartsThenStopsAndTellsWhereTheDataIs', async () => {
    const m = scene()
    await pend(m)
    stuckUnlink(m)

    for (const [start, failOnWrite] of [
      [1, 3],
      [2, 1]
    ] as const) {
      const h = harness(m, { failOnWrite })
      expect(await restoreAtStart(h.deps), `start ${start}`).toBe('rollback-failed')
      expect(h.notify).toHaveBeenCalledWith(TRY_AGAIN)
      const pending = JSON.parse(m.read(PENDING) ?? 'null') as { failedStarts?: number }
      expect(pending.failedStarts, `start ${start}`).toBe(start)
    }
    const before = m.snapshot()

    // the third failed rollback: the pending file is kept aside, the reader is told where the data is
    const third = harness(m, { failOnWrite: 1 })
    await restoreAtStart(third.deps)
    expect(m.read(PENDING)).toBeUndefined()
    const kept = JSON.parse(m.read(FAILED_FILE) ?? 'null') as { backup: unknown; fileName: string; setAside: string }
    expect(kept.backup).toEqual(BACKUP)
    expect(kept.fileName).toBe(FILE_NAME)
    expect(kept.setAside).toBe(SET_ASIDE)
    expect(third.notify).toHaveBeenCalledTimes(1)
    expect(third.notify).toHaveBeenCalledWith(STOPPED)
    expect(third.lines.some((l) => /^\[data\] restore: gave up \(\d+ files\)$/.test(l))).toBe(true)
    expect(third.lines.every(noPath)).toBe(true)
    // nothing was deleted: every file of before (but the pending one) is still there as it was
    for (const [path, text] of Object.entries(before)) {
      if (path === PENDING) continue
      expect(m.read(path), path).toBe(text)
    }

    // no fourth try: the next start does nothing at all
    m.failWhen(null)
    const after = m.snapshot()
    const opsBefore = m.ops.length
    const fourth = harness(m)
    expect(await restoreAtStart(fourth.deps)).toBe('none')
    expect(m.snapshot()).toEqual(after)
    expect(m.ops.length).toBe(opsBefore)
    expect(fourth.notify).not.toHaveBeenCalled()
  })

  it('F031_AC4_rollbackFailsAndTheCountCantBeWrittenStopsAtOnce', async () => {
    const m = scene()
    await pend(m)
    stuckUnlink(m, (op) =>
      op.kind === 'writeFileDurable' && op.path.includes('restore-pending') ? fsError('EIO') : undefined
    )
    const h = harness(m, { failOnWrite: 3 })
    await restoreAtStart(h.deps)
    // the first failed rollback already gave up
    expect(m.read(PENDING)).toBeUndefined()
    expect(JSON.parse(m.read(FAILED_FILE) ?? 'null')).toMatchObject({ fileName: FILE_NAME, setAside: SET_ASIDE })
    expect(h.notify).toHaveBeenCalledTimes(1)
    expect(h.notify).toHaveBeenCalledWith(STOPPED)
    expect(h.lines.some((l) => /^\[data\] restore: gave up \(\d+ files\)$/.test(l))).toBe(true)
    expect(m.list(DIR)).toContain(SET_ASIDE)
    // and no later start tries again
    m.failWhen(null)
    const after = m.snapshot()
    expect(await restoreAtStart(harness(m).deps)).toBe('none')
    expect(m.snapshot()).toEqual(after)
  })
})

const UNREADABLE_TOAST = "A restore that was waiting couldn't be read, so it didn't run. Your data is as it was."
const CORRUPT_FILE = join(DIR, `restore-pending.corrupt-${STAMP}.json`)

describe('restoreAtStart: a restore-pending.json that can not be used', () => {
  const valid = (): Record<string, unknown> => ({
    schemaVersion: 1,
    fileName: FILE_NAME,
    setAside: SET_ASIDE,
    originals: Object.keys(ORIGINALS).sort(),
    backup: BACKUP
  })
  const withChange = (changes: Record<string, unknown>): string => JSON.stringify({ ...valid(), ...changes })
  const uncBackup = {
    ...BACKUP,
    files: {
      ...BACKUP.files,
      'session.json': { schemaVersion: 1, lastBook: { path: '\\\\server\\share\\a.pdf', page: 1 } }
    }
  }
  const bad: Array<[string, string]> = [
    ['damaged text', '{"schemaVersion":1,"fileName":'],
    ['not an object', '[1,2]'],
    ['schemaVersion 2', withChange({ schemaVersion: 2 })],
    ['set-aside folder going up', withChange({ setAside: '..\\x' })],
    ['set-aside folder with dots inside', withChange({ setAside: 'before-restore-1\\..\\..' })],
    ['an original going up', withChange({ originals: ['../a.json'] })],
    ['an original that is not a saved file', withChange({ originals: ['covers/aaa.webp'] })],
    ['the same original twice', withChange({ originals: ['settings.json', 'settings.json'] })],
    ['a file name with a slash', withChange({ fileName: 'a/b.json' })],
    ['a backup with a network book path', withChange({ backup: uncBackup })],
    ['a backup entry going up', withChange({ backup: { ...BACKUP, files: { '../x.json': { schemaVersion: 1 } } } })]
  ]

  it('F031_AC6_badPendingFileIsKeptAside_controlRuns', async () => {
    // the table's good row: the same file without a fault is a restore
    const m = scene()
    m.put(PENDING, JSON.stringify(valid()))
    const h = harness(m)
    expect(await restoreAtStart(h.deps)).toBe<RestoreOutcome>('restored')
    expectRestored(m)
  })

  it.each(bad)('F031_AC6_badPendingFileIsKeptAside: %s', async (_label, text) => {
    const m = scene()
    m.put(PENDING, text)
    const before = m.snapshot()
    const h = harness(m)
    expect(await restoreAtStart(h.deps)).toBe('corrupt')
    // only the rename: nothing else moved, written or removed
    expect(m.ops.map((op) => [op.kind, op.path, op.to])).toEqual([['rename', PENDING, CORRUPT_FILE]])
    const expected = { ...before }
    delete expected[PENDING]
    expected[CORRUPT_FILE] = text
    expect(m.snapshot()).toEqual(expected)
    expect(h.notify).toHaveBeenCalledTimes(1)
    expect(h.notify).toHaveBeenCalledWith(UNREADABLE_TOAST)
    expect(h.lines).toContain('[data] restore: pending unreadable (0 files)')
    // the next start is a normal one
    expect(await restoreAtStart(harness(m).deps)).toBe('none')
  })

  it('F031_AC6_badPendingFileIsRemovedWhenItCantBeRenamed', async () => {
    const m = scene()
    m.put(PENDING, 'damaged')
    const before = m.snapshot()
    m.failWhen((op) => (op.kind === 'rename' ? fsError('EPERM') : undefined))
    const h = harness(m)
    expect(await restoreAtStart(h.deps)).toBe('corrupt')
    const expected = { ...before }
    delete expected[PENDING]
    expect(m.snapshot()).toEqual(expected)
    expect(h.notify).toHaveBeenCalledWith(UNREADABLE_TOAST)
    expect(h.lines).toContain('[data] restore: pending unreadable (0 files)')
  })
})
