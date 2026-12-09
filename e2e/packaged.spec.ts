import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { asarFileList, parseLogTime, readFuseWire } from '../scripts/lib/packaged-checks.mjs'
import { bookKey } from '../src/main/highlights/book-key'
import { generated } from './helpers/fixtures'
import {
  closePackaged,
  exitsWithin,
  listTree,
  makeTempDir,
  PACKAGED_EXE,
  packagedLastBook,
  packagedLog,
  removeDir,
  startPackaged,
  UNPACKED_DIR,
  versionInfo,
  waitUntil,
  type PackagedApp
} from './helpers/packaged'
import { copyToTemp } from './helpers/reopen'
import { SERIAL } from './helpers/serial'
import { writeSettingsFile } from './helpers/settings'

// F-018 packaged smoke test (tag @package). It runs only at the release gate, after
// `npm run package` (playwright.config.ts filters @package out unless the exe exists). It spawns
// the real exe with temp user-data folders and copies of fixture PDFs. Its windows are visible:
// the shipped app has no test mode, so C-005's quiet window can't apply.

test.describe('packaged app', () => {
  const apps: PackagedApp[] = []
  const folders: string[] = []

  const start = (options: Parameters<typeof startPackaged>[0]): PackagedApp => {
    const app = startPackaged(options)
    apps.push(app)
    return app
  }
  const tempDir = async (prefix: string): Promise<string> => {
    const dir = await makeTempDir(prefix)
    folders.push(dir)
    return dir
  }
  const pdfCopy = async (fixture: string, name: string): Promise<string> => {
    const { dir, path } = await copyToTemp(generated(fixture), name)
    folders.push(dir)
    return path
  }

  test.afterEach(async () => {
    for (const app of apps) await closePackaged(app)
    apps.length = 0
    for (const folder of folders) await removeDir(folder)
    folders.length = 0
  })

  test('F018_AC1_packagedOpensAndDrawsBook @package', async () => {
    const info = await versionInfo(PACKAGED_EXE)
    expect(info.ProductName).toBe('Book Reader')
    expect(info.FileDescription).toBe('Book Reader')
    expect(info.ProductVersion).toBe('0.4.0')

    const userDataDir = await tempDir('book-reader-pkg-')
    const onePage = await pdfCopy('one-page.pdf', 'one-page.pdf')
    const app = start({ userDataDir, args: [onePage] })

    // Within 10 s lastBook is the launch book.
    expect((await waitUntil(() => packagedLastBook(userDataDir)))?.path).toBe(onePage)
    const log = await waitUntil(async () => {
      const text = await packagedLog(userDataDir)
      return text.includes('[render] first page drawn') ? text : ''
    })
    expect(log).toContain('packaged, test mode off')
    expect(log).toContain('[render] first page drawn')

    // After a normal close, the exit line: no network request was made or blocked.
    expect(await closePackaged(app)).toBe(true)
    expect(await packagedLog(userDataDir)).toContain('[net] blocked requests: 0')
  })

  test('F018_AC2_packagedLaunchAndSecondLaunch @package', async () => {
    const userDataDir = await tempDir('book-reader-pkg-')
    const twoPages = await pdfCopy('two-pages.pdf', 'two-pages.pdf')
    const onePage = await pdfCopy('one-page.pdf', 'one-page.pdf')
    const another = await pdfCopy('one-page.pdf', 'another.pdf')

    // lastBook = two-pages.pdf.
    const seed = start({ userDataDir, args: [twoPages] })
    expect((await waitUntil(() => packagedLastBook(userDataDir)))?.path).toBe(twoPages)
    expect(await closePackaged(seed)).toBe(true)

    // A launch with a PDF: lastBook becomes it, two-pages.pdf isn't reopened.
    const first = start({ userDataDir, args: [onePage] })
    expect(
      await waitUntil(async () => (await packagedLastBook(userDataDir))?.path === onePage)
    ).toBe(true)

    // A second launch hands over and exits within 10 s; the running window opens the other PDF.
    const second = start({ userDataDir, args: [another] })
    expect(await exitsWithin(second, 10_000)).toBe(true)
    expect(
      await waitUntil(async () => (await packagedLastBook(userDataDir))?.path === another)
    ).toBe(true)
    expect(await closePackaged(first)).toBe(true)
  })

  test('F018_AC3_packagedStartUnder3s @package', SERIAL, async () => {
    const userDataDir = await tempDir('book-reader-pkg-')
    const app = start({ userDataDir })

    const line = await waitUntil(async () =>
      (await packagedLog(userDataDir)).split(/\r?\n/).find((l) => l.includes('[window] ready-to-show')) ?? ''
    )
    expect(line).not.toBe('')
    expect(parseLogTime(line) - app.spawnedAt).toBeLessThan(3000)
  })

  test('F018_AC4_packagedContentsAndHardening @package', async () => {
    // The asar holds only the built app.
    const listing = asarFileList(await readFile(join(UNPACKED_DIR, 'resources', 'app.asar')))
    expect(listing.length).toBeGreaterThan(0)
    expect(listing.some((path) => path.startsWith('out/'))).toBe(true)
    const forbidden = ['node_modules/@napi-rs', 'src/', 'e2e/', 'docs/', 'scripts/', 'test-fixtures/']
    for (const prefix of forbidden) {
      expect(listing.filter((path) => path.startsWith(prefix)), prefix).toEqual([])
    }
    expect(listing.filter((path) => /\.test\./.test(path))).toEqual([])
    // No @napi-rs file anywhere in the folder.
    expect((await listTree(UNPACKED_DIR)).filter((path) => path.includes('@napi-rs'))).toEqual([])

    // The fuses.
    const fuses = readFuseWire(await readFile(PACKAGED_EXE))
    expect(fuses.runAsNode).toBe(false)
    expect(fuses.enableNodeOptionsEnvironmentVariable).toBe(false)
    expect(fuses.enableNodeCliInspectArguments).toBe(false)
    expect(fuses.onlyLoadAppFromAsar).toBe(true)

    // ELECTRON_RUN_AS_NODE=1 does not turn the exe into Node.
    const nodeDir = await tempDir('book-reader-pkg-')
    const asNode = start({
      userDataDir: nodeDir,
      args: ['-e', "console.log('node-ran')"],
      env: { ELECTRON_RUN_AS_NODE: '1' }
    })
    await waitUntil(async () => (await packagedLog(nodeDir)).includes('started'), 5000)
    expect(asNode.stdout()).not.toContain('node-ran')
    await closePackaged(asNode)
    expect(asNode.stdout()).not.toContain('node-ran')

    // BOOK_READER_E2E=1 doesn't turn test mode on in the shipped app.
    const testDir = await tempDir('book-reader-pkg-')
    start({ userDataDir: testDir, env: { BOOK_READER_E2E: '1' } })
    const log = await waitUntil(async () => {
      const text = await packagedLog(testDir)
      return text.includes('started') ? text : ''
    })
    const startLine = log.split(/\r?\n/).find((l) => l.includes('started')) ?? ''
    expect(startLine).toContain('test mode off')
  })

  test('F019_AC5_packagedReadsPageAndShipsOnlyLstm @package', async () => {
    // The asar holds exactly one English data file and only the two LSTM cores.
    const listing = asarFileList(await readFile(join(UNPACKED_DIR, 'resources', 'app.asar')))
    // With asarUnpack (the fallback) the files are in app.asar.unpacked instead.
    const unpacked = (await listTree(UNPACKED_DIR)).map((path) => path.split('\\').join('/'))
    const all = [...listing, ...unpacked]
    expect(all.filter((path) => path.endsWith('eng.traineddata.gz')).length, 'one eng.traineddata.gz').toBeGreaterThanOrEqual(1)
    const distinct = (pattern: RegExp) => new Set(all.filter((path) => pattern.test(path)).map((path) => path.split('/').pop())).size
    expect(distinct(/eng\.traineddata\.gz$/), 'one eng.traineddata.gz').toBe(1)
    const cores = new Set(all.filter((path) => /tesseract-core/.test(path) && /\.wasm(\.js)?$/.test(path)).map((path) => path.split('/').pop()))
    for (const core of cores) expect(core, `core ${core}`).toMatch(/-(relaxedsimd|simd)-lstm\.wasm(\.js)?$/)
    expect(cores.size, 'both LSTM cores are there').toBe(4)
    expect(all.filter((path) => path.includes('node_modules/tesseract.js-core'))).toEqual([])

    // The packaged app reads page 2 of a scanned book: its cache file appears.
    const userDataDir = await tempDir('book-reader-pkg-')
    const copy = await pdfCopy('ocr-text.pdf', 'ocr-text.pdf')
    await writeSettingsFile(userDataDir, { schemaVersion: 1, ocr: 'auto' }) // the default is Automatically (F-020); seeded anyway
    start({ userDataDir, args: [copy] })
    const file = join(userDataDir, 'BookReader', 'ocr', bookKey(copy), 'page-2.json')
    expect(
      await waitUntil(async () => (await readFile(file, 'utf8').catch(() => '')) !== '', 60_000)
    ).toBe(true)
  })
})
