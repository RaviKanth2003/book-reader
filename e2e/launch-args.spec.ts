import { expect, test } from '@playwright/test'
import { expectedWindowTitle } from './helpers/titles'
import { rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { generated } from './helpers/fixtures'
import { launchApp, logLines, makeUserDataDir, secondLaunch, type LaunchedApp } from './helpers/launch'
import { libraryHeading, openRecentBook, recentCards } from './helpers/library'
import {
  expectNativeTitle,
  expectOpenBook,
  getOpenBook,
  openPath,
  setCurrentPage,
  toastTexts
} from './helpers/open-book'
import { copyToTemp, killApp, readLastBook } from './helpers/reopen'
import { expectBlocked } from './helpers/saved'

// F-018 AC-2 and AC-3 (unpacked): a PDF on the first launch's command line opens that book; any
// other start shows the Library (D20). `lastBook` is a copy of two-pages.pdf at page 2, made by a
// real first run.

const UNREADABLE = (name: string) =>
  `"${name}" couldn't be read. It may have been moved, deleted or opened by another program.`

test.describe('first launch with a PDF argument', () => {
  const launches: LaunchedApp[] = []
  const folders: string[] = []

  const track = (launched: LaunchedApp): LaunchedApp => {
    launches.push(launched)
    folders.push(launched.userDataDir)
    return launched
  }
  const copy = async (fixture: string, name: string): Promise<string> => {
    const { dir, path } = await copyToTemp(generated(fixture), name)
    folders.push(dir)
    return path
  }

  test.afterEach(async () => {
    for (const launched of launches.reverse()) await launched.close({ keepUserData: true })
    launches.length = 0
    for (const folder of folders) await rm(folder, { recursive: true, force: true })
    folders.length = 0
  })

  /** A user-data folder whose session.json has `lastBook` = a copy of two-pages.pdf at page 2. */
  async function seededUserData(): Promise<{ userDataDir: string; twoPages: string }> {
    const twoPages = await copy('two-pages.pdf', 'two-pages.pdf')
    const first = track(await launchApp({ userDataDir: await makeUserDataDir() }))
    expect(await openPath(first.window, twoPages)).toBe('opened')
    await setCurrentPage(first.window, 2)
    await expect
      .poll(
        async () => ((await readLastBook(first.userDataDir)) as { page?: number } | undefined)?.page,
        { timeout: 10_000 }
      )
      .toBe(2)
    await killApp(first.app)
    await first.close({ keepUserData: true })
    return { userDataDir: first.userDataDir, twoPages }
  }

  test('F018_AC2_launchPdfOpensInsteadOfLastBook', async () => {
    const { userDataDir, twoPages } = await seededUserData()
    const onePage = await copy('one-page.pdf', 'one-page.pdf')

    const launched = track(await launchApp({ userDataDir, args: [onePage], reload: false }))

    await expectOpenBook(launched.window, {
      path: onePage,
      fileName: 'one-page.pdf',
      pageCount: 1,
      currentPage: 1
    })
    await expectNativeTitle(launched.app, await expectedWindowTitle(onePage))
    // two-pages.pdf was not reopened, and lastBook becomes the launch book.
    await expect
      .poll(async () => ((await readLastBook(userDataDir)) as { path?: string } | undefined)?.path, {
        timeout: 10_000
      })
      .toBe(onePage)
    expect((await getOpenBook(launched.window))?.path).not.toBe(twoPages)
    await expect(launched.window.getByTestId('toast')).toHaveCount(0)
    await expectBlocked(launched.app)
  })

  test('F018_AC2_relativeLaunchPath', async () => {
    const { userDataDir } = await seededUserData()
    const onePage = await copy('one-page.pdf', 'one-page.pdf')

    const launched = track(
      await launchApp({ userDataDir, cwd: dirname(onePage), args: [basename(onePage)], reload: false })
    )

    await expectOpenBook(launched.window, {
      path: onePage,
      fileName: 'one-page.pdf',
      pageCount: 1,
      currentPage: 1
    })
    await expectBlocked(launched.app)
  })

  // D20 changed this clause: a non-PDF argument starts like a normal start (the Library, with the
  // last book first in Recent and nothing opened); the Recent card reopens it at its saved page.
  test('F018_AC2_nonPdfArgumentStartsLikeANormalStart', async () => {
    const { userDataDir, twoPages } = await seededUserData()
    const before = await readLastBook(userDataDir)

    const launched = track(await launchApp({ userDataDir, args: ['notes.txt'], reload: false }))

    await expect(libraryHeading(launched.window)).toBeVisible()
    await expect(recentCards(launched.window).first()).toHaveAttribute('data-file-stem', 'two-pages')
    await launched.window.waitForTimeout(1000) // time for a wrong open to show up
    expect(await getOpenBook(launched.window)).toBeNull()
    await expect(launched.window.getByTestId('toast')).toHaveCount(0)
    expect(await readLastBook(userDataDir)).toEqual(before)

    await openRecentBook(launched.window, 'two-pages')
    await expectOpenBook(launched.window, {
      path: twoPages,
      fileName: 'two-pages.pdf',
      pageCount: 2,
      currentPage: 2
    })
    await expectBlocked(launched.app)
  })

  test('F018_AC2_missingPdfShowsMessage', async () => {
    const { userDataDir, twoPages } = await seededUserData()
    const before = await readLastBook(userDataDir)
    expect((before as { path?: string }).path).toBe(twoPages)
    const gone = await copy('one-page.pdf', 'gone.pdf')
    await rm(gone)

    const launched = track(await launchApp({ userDataDir, args: [gone], reload: false }))

    await expect.poll(() => toastTexts(launched.window)).toEqual([UNREADABLE('gone.pdf')])
    expect(await getOpenBook(launched.window)).toBeNull()
    // two-pages.pdf isn't reopened and lastBook is unchanged.
    await launched.window.waitForTimeout(1000)
    expect(await getOpenBook(launched.window)).toBeNull()
    expect(await readLastBook(userDataDir)).toEqual(before)
    await expectBlocked(launched.app)
  })

  test('F018_AC2_secondLaunchOpensPdf', async () => {
    const launched = track(await launchApp())
    const onePage = await copy('one-page.pdf', 'one-page.pdf')

    // Resolves only when the second process exits with code 0 within 10 s (F-000 AC-7).
    await secondLaunch(launched, [onePage])

    await expectOpenBook(launched.window, {
      path: onePage,
      fileName: 'one-page.pdf',
      pageCount: 1,
      currentPage: 1
    })
    await expectBlocked(launched.app)
  })

  test('F018_AC3_appNameAndStartLine', async () => {
    const launched = track(await launchApp())

    const name = await launched.app.evaluate(({ app }) => app.getName())
    const version = await launched.app.evaluate(({ app }) => app.getVersion())
    expect(name).toBe('Book Reader')
    expect(version).toBe('0.4.0')

    await expect.poll(() => logLines(launched, 'started')).toHaveLength(1)
    expect((await logLines(launched, 'started'))[0]).toContain('unpacked, test mode on')
    await expect.poll(() => logLines(launched, '[window] ready-to-show')).toHaveLength(1)
  })
})
