import { _electron as electron, expect, test } from '@playwright/test'
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const appDir = resolve(__dirname, '..')
// The fixture is only passed on as a path; nothing reads the file.
const fixturePath = resolve(
  appDir,
  'test-fixtures',
  'books',
  'Dr_Walpola_Rahula_What_the_Buddha_Taught.pdf'
)

test('F000_AC7_secondLaunchHandsPathToRunningWindow', async () => {
  const userDataDir = await mkdtemp(join(tmpdir(), 'book-reader-e2e-'))
  const env = { ...process.env, BOOK_READER_E2E: '1' }
  const app = await electron.launch({
    args: [appDir, `--user-data-dir=${userDataDir}`],
    env
  })

  try {
    const window = await app.firstWindow()
    await window.waitForLoadState('load')

    // Resolves with the first path the main process sends to the page.
    const firstPath = window.evaluate(
      () =>
        new Promise<string>((resolvePath) => {
          const api = (
            globalThis as unknown as {
              bookReader: { onOpenPath(callback: (path: string) => void): () => void }
            }
          ).bookReader
          api.onOpenPath((path) => resolvePath(path))
        })
    )

    // Windows restores a just-shown window shortly after it appears: wait until it is visible
    // and stays so for two checks 100 ms apart before minimizing.
    const visible = (): Promise<boolean> =>
      app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible() ?? false)
    await expect.poll(visible).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 100))
    await expect.poll(visible).toBe(true)

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]
      if (!win) throw new Error('no window')
      const state = globalThis as unknown as { focusCalls?: number }
      state.focusCalls = 0
      const original = win.focus.bind(win)
      win.focus = () => {
        state.focusCalls = (state.focusCalls ?? 0) + 1
        original()
      }
      win.minimize()
    })
    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMinimized()))
      .toBe(true)

    const electronPath = createRequire(__filename)('electron') as unknown as string
    const exitCode = await new Promise<number | null>((resolveExit, reject) => {
      const child = spawn(electronPath, [appDir, `--user-data-dir=${userDataDir}`, fixturePath], {
        env,
        stdio: 'ignore'
      })
      const timer = setTimeout(() => {
        child.kill()
        reject(new Error('second process did not exit within 10 s'))
      }, 10_000)
      child.on('exit', (code) => {
        clearTimeout(timer)
        resolveExit(code)
      })
      child.on('error', reject)
    })
    expect(exitCode).toBe(0)

    await expect
      .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isMinimized()))
      .toBe(false)
    const focusCalls = await app.evaluate(
      () => (globalThis as unknown as { focusCalls?: number }).focusCalls ?? 0
    )
    expect(focusCalls).toBeGreaterThan(0)
    expect(await firstPath).toBe(fixturePath)
  } finally {
    await app.close()
    await rm(userDataDir, { recursive: true, force: true })
  }
})
