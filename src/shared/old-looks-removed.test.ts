// F-068: the code of the old looks is gone (AC-2, AC-4) and the tests that prove nothing changed
// for the reader are still there (AC-1).
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Every file stages 1 and 2 deleted, under src/renderer/src. */
const DELETED = [
  'features/open-book/toolbar.tsx',
  'features/fullscreen/fullscreen-button.tsx',
  'features/library/library-button.tsx',
  'features/settings/settings-button.tsx',
  'features/settings/settings-dialog.tsx',
  'features/search/search-box.tsx',
  'features/navigation/page-indicator.tsx',
  'features/library/recent-card.tsx',
  'components/ui/card-button.tsx',
  'features/open-book/empty-state.tsx',
  'features/open-book/open-book-illustration.tsx',
  'components/art/library-art.tsx'
]

/** The only files that may name an old look: they are about saved values from before F-067. */
const MAY_NAME_THEM = [
  'main/saved/app-files.ts',
  'main/saved/app-files.test.ts',
  'main/ipc/saved-ipc.test.ts',
  'main/link-question/link-question.test.ts',
  'shared/themes.ts',
  'shared/themes.test.ts',
  'shared/margin-everywhere.test.ts',
  'shared/old-looks-removed.test.ts'
]

const inRenderer = (file: string): string => resolve('src/renderer/src', file)

const sources = readdirSync(resolve('src'), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name))
  .map((path) => ({
    name: path.slice(resolve('src').length + 1).replaceAll('\\', '/'),
    text: readFileSync(path, 'utf8')
  }))

describe('Old looks removed', () => {
  // Catches: a picture test deleted or renamed, so that "the pictures are the same" proves nothing.
  it('F068_AC1_pictureTestsAndSuiteStillThere', () => {
    for (const [spec, name] of [
      ['margin-panels', 'F063_AC7_classicBackAndPictures'],
      ['margin-screens', 'F064_AC7_classicAndPictures'],
      ['margin-piles', 'F069_AC8_pictures'],
      ['margin-shelves', 'F057_AC10_looksLikeTheDesign'],
      ['margin-look', 'F058_AC3_fontsCornersNoShadow']
    ]) {
      expect(readFileSync(resolve('e2e', `${spec}.spec.ts`), 'utf8'), name).toContain(`test('${name}'`)
    }
  })

  // Catches: a deleted folder or font coming back, and a branch or comment still written for an old look.
  it('F068_AC2_oldLooksAreGone', () => {
    for (const gone of ['components/art', 'features/open-book/toolbar.tsx', 'features/settings/settings-dialog.tsx']) {
      expect(existsSync(inRenderer(gone)), gone).toBe(false)
    }
    // Guards the search itself: an empty list would pass everything.
    expect(sources.map((source) => source.name)).toEqual(expect.arrayContaining(MAY_NAME_THEM))

    const searched = sources.filter((source) => source.name !== 'shared/old-looks-removed.test.ts')
    const naming = (pattern: RegExp): string[] => searched.filter((source) => pattern.test(source.text)).map((s) => s.name)
    expect(naming(/Nunito|data-look=['"](japanese|classic)['"]/i)).toEqual([])
    expect(naming(/\b(classic|japanese)\b/i).filter((name) => !MAY_NAME_THEM.includes(name))).toEqual([])

    for (const file of ['package.json', 'package-lock.json']) {
      expect(readFileSync(resolve(file), 'utf8'), file).not.toMatch(/nunito/i)
    }
  })

  // Catches: a deleted file restored, or its unit test left behind testing nothing.
  it('F068_AC4_noTestWithoutItsFile', () => {
    const left = DELETED.flatMap((file) => [file, file.replace(/\.tsx$/, '.test.ts'), file.replace(/\.tsx$/, '.test.tsx')])
    expect(left.filter((file) => existsSync(inRenderer(file)))).toEqual([])
    expect(DELETED).toHaveLength(12)
  })
})
