// Pictures for the ui-designer agent (.claude/agents/ui-designer.md).
//   node scripts/design-shots.mjs draw <folder>                        a PNG beside each *.dc.html
//   node scripts/design-shots.mjs app <out folder> [light|sepia|dark]  the built app: Library, open book
// Nothing visible opens: drawings render in headless Edge, the app runs in its quiet test mode with
// a temporary data folder and the generated test books. Web requests of a drawing are blocked; the
// app's own fonts stand in for the ones it names.
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { _electron, chromium } from '@playwright/test'

// resolve() drops the closing backslash: Windows would read `\\"` as an escaped quote and Electron wouldn't start.
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)))
const FONTS = ['next', 'mono']
  .map((kind) => {
    const name = `atkinson-hyperlegible-${kind}`
    const file = join(ROOT, `node_modules/@fontsource-variable/${name}/files/${name}-latin-wght-normal.woff2`)
    const family = `Atkinson Hyperlegible ${kind === 'next' ? 'Next' : 'Mono'}`
    return `@font-face{font-family:'${family}';font-weight:200 800;src:url('${pathToFileURL(file)}')}`
  })
  .join('')

async function draw(folder) {
  const files = (await readdir(folder)).filter((name) => name.endsWith('.dc.html'))
  if (files.length === 0) throw new Error(`No .dc.html drawing in ${folder}`)
  const browser = await chromium.launch({ channel: 'msedge', headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
    await page.route(/^https?:/, (route) => route.abort())
    for (const name of files) {
      await page.goto(pathToFileURL(join(folder, name)).href)
      await page.addStyleTag({ content: `${FONTS} x-dc{display:block}` })
      await page.waitForTimeout(300)
      const png = join(folder, name.replace('.dc.html', '.png'))
      await page.screenshot({ path: png, fullPage: true })
      console.log(png)
    }
  } finally {
    await browser.close()
  }
}

async function app(out, theme) {
  await mkdir(out, { recursive: true })
  const temp = await mkdtemp(join(tmpdir(), 'book-reader-design-'))
  try {
    const books = join(temp, 'Books')
    const data = join(temp, 'data')
    await mkdir(books)
    await mkdir(join(data, 'BookReader'), { recursive: true })
    for (const name of ['outline', 'long-title', 'two-pages', 'highlight-text', 'links', 'rtl', 'corrupt'])
      await copyFile(join(ROOT, 'test-fixtures/generated', `${name}.pdf`), join(books, `${name}.pdf`))
    // F-069: enough books for piles on a second shelf.
    const more = join(temp, 'More')
    await mkdir(more)
    for (let i = 1; i <= 30; i++)
      await copyFile(join(ROOT, 'test-fixtures/generated/one-page.pdf'), join(more, `Book ${String(i).padStart(2, '0')}.pdf`))
    const recent = ['outline', 'highlight-text', 'gone', 'two-pages'].map((name, i) => ({
      path: join(books, `${name}.pdf`),
      openedAt: `2026-11-${28 - i}T10:00:00.000Z`
    }))
    const save = (name, value) =>
      writeFile(join(data, 'BookReader', name), JSON.stringify({ schemaVersion: 1, ...value }))
    await save('settings.json', { look: 'margin', theme, ocr: 'off', libraryFolders: [books, more] })
    await save('session.json', { lastBook: null, recentBooks: recent })
    const running = await _electron.launch({
      args: [ROOT, `--user-data-dir=${data}`, '--force-device-scale-factor=1'],
      env: { ...process.env, BOOK_READER_E2E: '1' }
    })
    try {
      const window = await running.firstWindow()
      const shoot = async (name) => {
        const png = join(out, `app-${name}-${theme}.png`)
        await window.screenshot({ path: png })
        console.log(png)
      }
      await window.locator('[data-spine]').first().waitFor()
      await window.waitForTimeout(4000)
      await shoot('library')
      await window.evaluate(
        `window.__bookReaderTest.openPath(${JSON.stringify(join(books, 'outline.pdf'))})`
      )
      await window.getByTestId('margin-bar').waitFor()
      await window.keyboard.press('ArrowRight')
      await window.waitForTimeout(2500)
      await shoot('reading')
      // F-069: the book just read lies open in Reading now.
      await window.keyboard.press('ArrowRight')
      await window.waitForTimeout(1500)
      await window.keyboard.press('Control+l')
      await window.locator('[data-continue]').waitFor()
      await window.waitForTimeout(2000)
      await shoot('library-reading')
    } finally {
      await running.close()
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

const [mode, folder, theme = 'light'] = process.argv.slice(2)
if (mode === 'draw' && folder) await draw(resolve(folder))
else if (mode === 'app' && folder && ['light', 'sepia', 'dark'].includes(theme)) await app(resolve(folder), theme)
else {
  console.error('Usage: design-shots.mjs draw <folder> | app <out folder> [light|sepia|dark]')
  process.exitCode = 1
}
