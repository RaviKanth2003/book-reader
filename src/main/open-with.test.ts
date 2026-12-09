import type { execFile as execFileType } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import {
  commandFor,
  createOpenWith,
  createRegRunner,
  openWithCommands,
  parseExportedCommand,
  PROG_ID,
  REAL_ROOT,
  regExePath,
  TEST_ROOT,
  type RegResult,
  type RegRunner
} from './open-with'

// F-018 AC-5: the per-user "Open with" registry entries, written with reg.exe argument lists.

const EXES = [
  'C:\\Apps\\Book Reader\\Book Reader.exe',
  'C:\\100%\\%PATH%\\Book Reader.exe',
  'C:\\ספרים\\Book Reader.exe'
]
const ROOTS = [REAL_ROOT, TEST_ROOT]

interface Added {
  key: string
  /** '@' for the default value, else the value name. */
  value: string
  type: string | undefined
  data: string | undefined
  force: boolean
}

/** Reads one `reg add` argument list: add <key> (/ve | /v <name>) /t <type> [/d <data>] /f */
function parseAdd(args: readonly string[]): Added {
  expect(args[0]).toBe('add')
  const rest = args.slice(2)
  const after = (flag: string): string | undefined => {
    const i = rest.indexOf(flag)
    return i < 0 ? undefined : rest[i + 1]
  }
  return {
    key: args[1] ?? '',
    value: rest.includes('/ve') ? '@' : (after('/v') ?? '?'),
    type: after('/t'),
    data: after('/d'),
    force: rest.includes('/f')
  }
}

const sortByKey = (list: Added[]): Added[] =>
  [...list].sort((a, b) => `${a.key}|${a.value}`.localeCompare(`${b.key}|${b.value}`))

const exeName = (exe: string): string => exe.slice(exe.lastIndexOf('\\') + 1)

function expectedEntries(exe: string, root: string): Added[] {
  const cmd = `"${exe}" "%1"`
  const name = exeName(exe)
  const sz = (key: string, value: string, data: string): Added => ({
    key,
    value,
    type: 'REG_SZ',
    data,
    force: true
  })
  return sortByKey([
    sz(`${root}\\BookReader.pdf`, '@', 'PDF book'),
    sz(`${root}\\BookReader.pdf\\DefaultIcon`, '@', `"${exe}",0`),
    sz(`${root}\\BookReader.pdf\\shell\\open\\command`, '@', cmd),
    {
      key: `${root}\\.pdf\\OpenWithProgids`,
      value: 'BookReader.pdf',
      type: 'REG_NONE',
      data: undefined,
      force: true
    },
    sz(`${root}\\Applications\\${name}\\shell\\open\\command`, '@', cmd),
    sz(`${root}\\Applications\\${name}`, 'FriendlyAppName', 'Book Reader'),
    sz(`${root}\\Applications\\${name}\\SupportedTypes`, '.pdf', '')
  ])
}

describe('openWithCommands', () => {
  it('F018_AC5_registerCommands', () => {
    expect(PROG_ID).toBe('BookReader.pdf')
    expect(REAL_ROOT).toBe('HKCU\\Software\\Classes')
    expect(TEST_ROOT).toBe('HKCU\\Software\\BookReaderTest\\Classes')
    for (const exe of EXES) {
      for (const root of ROOTS) {
        const lists = openWithCommands(exe, root, 'register')
        expect(lists).toHaveLength(7)
        expect(sortByKey(lists.map(parseAdd))).toEqual(expectedEntries(exe, root))
        for (const list of lists) {
          // Never REG_EXPAND_SZ, so %VAR% in a path is never expanded.
          expect(list).not.toContain('REG_EXPAND_SZ')
          expect(list).toContain('/f')
        }
      }
    }
  })

  it('F018_AC5_unregisterCommands', () => {
    for (const exe of EXES) {
      for (const root of ROOTS) {
        const lists = openWithCommands(exe, root, 'unregister')
        expect(lists).toHaveLength(3)
        for (const list of lists) {
          expect(list[0]).toBe('delete')
          expect(list).toContain('/f')
          expect(list.join(' ')).not.toMatch(/UserChoice/i)
          // Never a wipe of every value of a key.
          expect(list).not.toContain('/va')
        }
        const wholeKeys = lists.filter((list) => !list.includes('/v')).map((list) => list[1])
        expect([...wholeKeys].sort()).toEqual(
          [`${root}\\BookReader.pdf`, `${root}\\Applications\\${exeName(exe)}`].sort()
        )
        const valueDelete = lists.filter((list) => list.includes('/v'))
        expect(valueDelete).toHaveLength(1)
        expect(valueDelete[0]?.[1]).toBe(`${root}\\.pdf\\OpenWithProgids`)
        expect(valueDelete[0]?.[(valueDelete[0]?.indexOf('/v') ?? -2) + 1]).toBe('BookReader.pdf')
      }
    }
  })

  it('F018_AC5_commandForQuotesTheExe', () => {
    expect(commandFor('C:\\A B\\Book Reader.exe')).toBe('"C:\\A B\\Book Reader.exe" "%1"')
  })
})

const EXE = EXES[0] as string

function fakeLog() {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}

/** A runner that records every call and answers with `code(callNumber)` (1-based). */
function recordingRunner(code: (call: number) => number = () => 0) {
  const calls: string[][] = []
  const run: RegRunner = (args) => {
    calls.push([...args])
    return Promise.resolve<RegResult>({ code: code(calls.length), stdout: '' })
  }
  return { run, calls }
}

/** What `reg export` writes for entry 1's command key (already decoded from UTF-16LE). */
function exportText(command: string): string {
  const escaped = command.replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return [
    'Windows Registry Editor Version 5.00',
    '',
    '[HKEY_CURRENT_USER\\Software\\BookReaderTest\\Classes\\BookReader.pdf\\shell\\open\\command]',
    `@="${escaped}"`,
    ''
  ].join('\r\n')
}

describe('createOpenWith', () => {
  it('F018_AC5_failedRegisterRollsBack', async () => {
    const register = openWithCommands(EXE, TEST_ROOT, 'register')
    const unregister = openWithCommands(EXE, TEST_ROOT, 'unregister')
    // Step 4 fails, and so does every delete of the rollback: the others must still run.
    const { run, calls } = recordingRunner((call) => (call >= 4 ? 1 : 0))
    const openWith = createOpenWith({
      exe: EXE,
      root: TEST_ROOT,
      available: true,
      run,
      exportKey: () => Promise.resolve(null),
      log: fakeLog()
    })

    await expect(openWith.register()).rejects.toBeInstanceOf(Error)

    expect(calls.slice(0, 4)).toEqual(register.slice(0, 4))
    const after = calls.slice(4)
    // Steps 5 to 7 never ran; every unregister list did, in spite of the failures.
    for (const list of register.slice(4)) expect(after).not.toContainEqual(list)
    for (const list of unregister) expect(after).toContainEqual(list)
  })

  it('F018_AC5_registerRunsAllSevenAndReportsStatus', async () => {
    const { run, calls } = recordingRunner()
    const log = fakeLog()
    const openWith = createOpenWith({
      exe: EXE,
      root: TEST_ROOT,
      available: true,
      run,
      exportKey: () => Promise.resolve(exportText(commandFor(EXE))),
      log
    })

    const status = await openWith.register()

    expect(calls).toEqual(openWithCommands(EXE, TEST_ROOT, 'register'))
    expect(status).toEqual({ available: true, state: 'registered' })
    // The log says the action and the result, never a path or a registry value (D10).
    const logged = JSON.stringify([log.info.mock.calls, log.warn.mock.calls, log.error.mock.calls])
    expect(logged).toContain('[open-with] register')
    expect(logged).not.toContain('Book Reader.exe')
    expect(logged).not.toContain('%1')
    expect(logged).not.toContain('PDF book')
  })

  it('F018_AC5_unregisterTreatsMissingKeysAsDone', async () => {
    // reg delete of a missing key or value exits 1: not a failure of `unregister`.
    const { run, calls } = recordingRunner(() => 1)
    const openWith = createOpenWith({
      exe: EXE,
      root: TEST_ROOT,
      available: true,
      run,
      exportKey: () => Promise.resolve(null),
      log: fakeLog()
    })

    await expect(openWith.unregister()).resolves.toEqual({ available: true, state: 'not-registered' })
    expect(calls).toEqual(openWithCommands(EXE, TEST_ROOT, 'unregister'))
  })

  it('F018_AC5_statusFromExport', async () => {
    const exportKey = vi.fn<(key: string) => Promise<string | null>>()
    const make = (exe: string) =>
      createOpenWith({
        exe,
        root: TEST_ROOT,
        available: true,
        run: recordingRunner().run,
        exportKey,
        log: fakeLog()
      })

    exportKey.mockResolvedValue(exportText(commandFor(EXE)))
    expect(await make(EXE).status()).toEqual({ available: true, state: 'registered' })
    expect(exportKey).toHaveBeenCalledWith(`${TEST_ROOT}\\BookReader.pdf\\shell\\open\\command`)

    const hebrew = EXES[2] as string
    exportKey.mockResolvedValue(exportText(commandFor(hebrew)))
    expect(await make(hebrew).status()).toEqual({ available: true, state: 'registered' })

    exportKey.mockResolvedValue(exportText(commandFor('C:\\Elsewhere\\Book Reader.exe')))
    expect(await make(EXE).status()).toEqual({ available: true, state: 'other-location' })

    exportKey.mockResolvedValue(null)
    expect(await make(EXE).status()).toEqual({ available: true, state: 'not-registered' })
  })

  it('F018_AC5_unavailableMakesNoRegCall', async () => {
    const { run, calls } = recordingRunner()
    const exportKey = vi.fn<(key: string) => Promise<string | null>>(() => Promise.resolve(null))
    const openWith = createOpenWith({
      exe: EXE,
      root: REAL_ROOT,
      available: false,
      run,
      exportKey,
      log: fakeLog()
    })

    expect((await openWith.status()).available).toBe(false)
    expect(calls).toEqual([])
    expect(exportKey).not.toHaveBeenCalled()
  })
})

describe('parseExportedCommand', () => {
  it('F018_AC5_statusFromExport: parses the default value of a reg export', () => {
    expect(parseExportedCommand(exportText('"C:\\Users\\me\\Book Reader.exe" "%1"'))).toBe(
      '"C:\\Users\\me\\Book Reader.exe" "%1"'
    )
    expect(parseExportedCommand(exportText('"C:\\ספרים\\Book Reader.exe" "%1"'))).toBe(
      '"C:\\ספרים\\Book Reader.exe" "%1"'
    )
    expect(
      parseExportedCommand('Windows Registry Editor Version 5.00\r\n\r\n[HKEY_CURRENT_USER\\x]\r\n')
    ).toBeNull()
    expect(parseExportedCommand('')).toBeNull()
  })
})

type ExecCallback = (error: (Error & { code?: number }) | null, stdout: string, stderr: string) => void

describe('createRegRunner', () => {
  const fakeExecFile = (answer: (cb: ExecCallback) => void) =>
    vi.fn((file: string, args: readonly string[], options: unknown, callback: ExecCallback) => {
      void file
      void args
      void options
      answer(callback)
      return {}
    })

  it('F018_AC5_runnerUsesAbsoluteRegExe', async () => {
    expect(regExePath({ SystemRoot: 'C:\\Windows' })).toBe('C:\\Windows\\System32\\reg.exe')
    expect(() => regExePath({})).toThrow()

    const execFile = fakeExecFile((cb) => cb(null, 'done', ''))
    const run = createRegRunner({
      execFile: execFile as unknown as typeof execFileType,
      env: { SystemRoot: 'C:\\Windows' }
    })

    const result = await run(['query', 'HKCU\\Software'])

    expect(execFile).toHaveBeenCalledTimes(1)
    const call = execFile.mock.calls[0]
    expect(call?.[0]).toBe('C:\\Windows\\System32\\reg.exe')
    expect(call?.[1]).toEqual(['query', 'HKCU\\Software'])
    expect((call?.[2] as { shell?: unknown }).shell).toBe(false)
    expect(result.code).toBe(0)
  })

  it('F018_AC5_runnerReportsExitCodeInsteadOfRejecting', async () => {
    const execFile = fakeExecFile((cb) => cb(Object.assign(new Error('failed'), { code: 1 }), '', 'ERROR'))
    const run = createRegRunner({
      execFile: execFile as unknown as typeof execFileType,
      env: { SystemRoot: 'C:\\Windows' }
    })
    expect((await run(['delete', 'HKCU\\Nothing', '/f'])).code).toBe(1)
  })

  it('F018_AC5_runnerWithoutSystemRootNeverRunsAnything', async () => {
    const execFile = vi.fn()
    const run = createRegRunner({ execFile: execFile as unknown as typeof execFileType, env: {} })
    await expect(Promise.resolve().then(() => run(['query', 'x']))).rejects.toBeInstanceOf(Error)
    expect(execFile).not.toHaveBeenCalled()
  })
})
