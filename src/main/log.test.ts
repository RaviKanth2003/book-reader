// Needs electron-log 5.4.4 (the builder adds it in step 1). `electron-log/node` is the same
// file transport as `electron-log/main`, without Electron (plan risk R2).
import nodeLog from 'electron-log/node'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { configureLog, createRendererLogGate } from './log'

let dir = ''
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'book-reader-log-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

const filler = 'x'.repeat(180)

describe('configureLog', () => {
  it('F023_AC5_logRotatesToOldLogAtMaxSize', async () => {
    const file = join(dir, 'logs', 'main.log')
    const old = join(dir, 'logs', 'main.old.log')
    const log = configureLog(nodeLog.create({ logId: 'f023-rotation' }), { file, maxSize: 2048 })

    // First batch: well past 2 KiB, so main.log rotates at least once.
    log.warn(`first-batch-first-line ${filler}`)
    for (let i = 1; i < 16; i += 1) log.warn(`first-batch-line-${i} ${filler}`)
    expect(existsSync(old)).toBe(true)
    expect(await readFile(old, 'utf8')).toContain('first-batch-')
    expect(await readFile(file, 'utf8')).toContain('first-batch-')
    expect((await readFile(file, 'utf8')).length).toBeLessThan(2048 + 400)

    // Second batch: more rotations replace main.old.log; the first line is gone, never kept.
    for (let i = 0; i < 30; i += 1) log.warn(`second-batch-line-${i} ${filler}`)
    const oldText = await readFile(old, 'utf8')
    expect(oldText).toContain('second-batch-line-')
    expect(oldText).not.toContain('first-batch-first-line')
    expect(await readFile(file, 'utf8')).toContain('second-batch-line-')
    // Only one archive: no main.old.1.log or similar next to the two files.
    expect((await readdir(join(dir, 'logs'))).sort()).toEqual(['main.log', 'main.old.log'])
  })

  it('F023_AC5_logWritesInfoWarnErrorToTheFile', async () => {
    const file = join(dir, 'logs', 'main.log')
    const log = configureLog(nodeLog.create({ logId: 'f023-levels' }), { file })
    log.info('an-info-line')
    log.warn('a-warn-line')
    log.error('an-error-line')
    const text = await readFile(file, 'utf8')
    expect(text).toContain('an-info-line')
    expect(text).toContain('a-warn-line')
    expect(text).toContain('an-error-line')
  })
})

describe('createRendererLogGate', () => {
  it('F023_AC5_rendererLogGateLengthAndRate', () => {
    let now = 1_000_000
    const gate = createRendererLogGate({ now: () => now })

    // Rejected: empty, too long, not a string, an unknown level.
    expect(gate.accept('warn', '')).toBeNull()
    expect(gate.accept('warn', 'x'.repeat(501))).toBeNull()
    expect(gate.accept('warn', 123)).toBeNull()
    expect(gate.accept('warn', undefined)).toBeNull()
    expect(gate.accept('info', 'fine text')).toBeNull()
    expect(gate.accept(7, 'fine text')).toBeNull()

    // Accepted: 500 characters; both levels.
    expect(gate.accept('warn', 'x'.repeat(500))).toEqual({ level: 'warn', message: 'x'.repeat(500) })
    expect(gate.accept('error', 'boom')).toEqual({ level: 'error', message: 'boom' })

    // Control characters become spaces: a page can't forge a second log line.
    expect(gate.accept('warn', 'one\ntwo')).toEqual({ level: 'warn', message: 'one two' })
    expect(gate.accept('warn', 'one\r\ntwo')?.message).not.toMatch(/[\r\n]/)

    // Rate: at most 50 in any 1000 ms (sliding). Fresh gate, 60 calls at one instant.
    const rated = createRendererLogGate({ now: () => now })
    let accepted = 0
    for (let i = 0; i < 60; i += 1) if (rated.accept('warn', `line ${i}`) !== null) accepted += 1
    expect(accepted).toBe(50)
    expect(rated.accept('warn', 'one more')).toBeNull()
    now += 1000
    expect(rated.accept('warn', 'later')).toEqual({ level: 'warn', message: 'later' })
  })
})

describe('createRendererLogGate: first page signal', () => {
  const FIRST_PAGE = '[render] first page drawn'

  it('F018_AC1_logGateAcceptsOnlyFirstPageInfo', () => {
    const gate = createRendererLogGate({ now: () => 1_000_000 })
    expect(gate.accept('info', FIRST_PAGE)).toEqual({ level: 'info', message: FIRST_PAGE })
    // Any other info text, or the fixed text with extra characters, is dropped.
    expect(gate.accept('info', 'fine text')).toBeNull()
    expect(gate.accept('info', `${FIRST_PAGE} `)).toBeNull()
    expect(gate.accept('info', `${FIRST_PAGE}!`)).toBeNull()
    expect(gate.accept('info', `x${FIRST_PAGE}`)).toBeNull()
    expect(gate.accept('info', FIRST_PAGE.toUpperCase())).toBeNull()
    expect(gate.accept('info', '')).toBeNull()
    // warn and error are unchanged.
    expect(gate.accept('warn', 'a warning')).toEqual({ level: 'warn', message: 'a warning' })
    expect(gate.accept('error', 'boom')).toEqual({ level: 'error', message: 'boom' })
    expect(gate.accept('debug', FIRST_PAGE)).toBeNull()
  })

  it('F018_AC1_firstPageInfoIsStillRateLimited', () => {
    const gate = createRendererLogGate({ now: () => 1_000_000 })
    let accepted = 0
    for (let i = 0; i < 60; i += 1) if (gate.accept('info', FIRST_PAGE) !== null) accepted += 1
    expect(accepted).toBe(50)
  })

  it('F018_AC1_firstPageConstantIsTheFixedText', async () => {
    const shared = await import('../shared/ipc')
    expect((shared as Record<string, unknown>)['FIRST_PAGE_DRAWN']).toBe(FIRST_PAGE)
  })
})
