import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { validateTestPdfPath } from './test-read-pdf'

// Records every realpath call (sync, native or promise form) made through node:fs, so a test can
// prove a path was refused as text, without touching the disk or the network.
const realpathCalls = vi.hoisted(() => ({ paths: [] as string[] }))
const record = (args: unknown[]): void => {
  realpathCalls.paths.push(String(args[0]))
}
vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>()
  const native = (...args: unknown[]) => {
    record(args)
    return (actual.realpathSync.native as (...a: unknown[]) => unknown)(...args)
  }
  const realpathSync = Object.assign(
    (...args: unknown[]) => {
      record(args)
      return (actual.realpathSync as (...a: unknown[]) => unknown)(...args)
    },
    { native }
  )
  return { ...actual, realpathSync, default: { ...actual, realpathSync } }
})
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  const realpath = (...args: unknown[]) => {
    record(args)
    return (actual.realpath as (...a: unknown[]) => unknown)(...args)
  }
  return { ...actual, realpath, default: { ...actual, realpath } }
})

const root = 'C:\\app\\test-fixtures'

describe('validateTestPdfPath', () => {
  it('testReadPdf_validatesPath', () => {
    expect(validateTestPdfPath(`${root}\\generated\\a.pdf`, root)).toBe(`${root}\\generated\\a.pdf`)
    expect(validateTestPdfPath(`${root}\\books\\B.PDF`, root)).toBe(`${root}\\books\\B.PDF`)

    const refused: unknown[] = [
      `${root}\\..\\x.pdf`,
      'C:\\app\\test-fixtures\\..\\secret.pdf',
      'D:\\a.pdf',
      'a.pdf',
      `${root}\\a.txt`,
      42,
      null,
      undefined,
      `${root}\\${'a'.repeat(2000)}.pdf`
    ]
    for (const input of refused) expect(validateTestPdfPath(input, root)).toBeNull()
  })

  it('testReadPdf_refusesSiblingFolderWithSamePrefix', () => {
    expect(validateTestPdfPath('C:\\app\\test-fixtures-evil\\a.pdf', root)).toBeNull()
  })
})

describe('validateTestPdfPath: links', () => {
  it('testReadPdf_refusesJunctionPointingOutsideRoot', async () => {
    const base = await mkdtemp(join(tmpdir(), 'book-reader-junction-'))
    try {
      const fixturesRoot = join(base, 'fixtures')
      const outside = join(base, 'outside')
      await mkdir(join(fixturesRoot, 'generated'), { recursive: true })
      await mkdir(outside)
      await writeFile(join(outside, 'secret.pdf'), '%PDF-1.4')
      await writeFile(join(fixturesRoot, 'generated', 'ok.pdf'), '%PDF-1.4')
      await symlink(outside, join(fixturesRoot, 'link'), 'junction')

      // Control: a real file inside the root is accepted.
      expect(await validateTestPdfPath(join(fixturesRoot, 'generated', 'ok.pdf'), fixturesRoot)).not.toBeNull()
      // The same file through the junction is outside the root, like any outside path.
      expect(await validateTestPdfPath(join(fixturesRoot, 'link', 'secret.pdf'), fixturesRoot)).toBeNull()
    } finally {
      await rm(base, { recursive: true, force: true })
    }
  })
})

describe('validateTestPdfPath: network paths', () => {
  it('testReadPdf_refusesUncPathWithoutTouchingDiskOrNetwork', async () => {
    const uncPaths = ['\\\\host\\share\\x.pdf', '\\\\127.0.0.1\\c$\\x.pdf']
    for (const unc of uncPaths) {
      realpathCalls.paths.length = 0
      const start = performance.now()
      const result = await validateTestPdfPath(unc, root)
      const ms = performance.now() - start
      expect(result, unc).toBeNull() // the same answer as any other outside path
      expect(
        realpathCalls.paths.filter((p) => p.startsWith('\\\\')),
        `${unc}: a link lookup on a UNC path opens it over SMB`
      ).toEqual([])
      expect(ms, `${unc} was refused slowly`).toBeLessThan(40)
    }
  })
})
