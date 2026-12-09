// Helpers for F-018's packaged smoke test: start and close release\win-unpacked\Book Reader.exe.
// The fuses stop Playwright from attaching, so the exe is a plain child process; everything is
// read from its temp user-data folder. Never touches %APPDATA%\BookReader or the real registry.
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)

export const UNPACKED_DIR = resolve(__dirname, '..', '..', 'release', 'win-unpacked')
export const PACKAGED_EXE = join(UNPACKED_DIR, 'Book Reader.exe')
export const packagedExists = (): boolean => existsSync(PACKAGED_EXE)

export interface PackagedApp {
  child: ChildProcess
  pid: number
  userDataDir: string
  /** Epoch ms just before the process was spawned. */
  spawnedAt: number
  /** Everything the process wrote to stdout. */
  stdout(): string
  /** Resolves with the exit code when the process ends. */
  exited: Promise<number | null>
}

export function makeTempDir(prefix: string): Promise<string> {
  return mkdtemp(join(tmpdir(), prefix))
}

export function removeDir(dir: string): Promise<void> {
  return rm(dir, { recursive: true, force: true })
}

/** Spawns the exe with `--user-data-dir=<userDataDir>` and `args`; `env` adds to the environment. */
export function startPackaged(options: {
  userDataDir: string
  args?: string[]
  env?: Record<string, string>
}): PackagedApp {
  const env: Record<string, string> = {}
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && !name.startsWith('BOOK_READER_E2E') && name !== 'ELECTRON_RUN_AS_NODE') {
      env[name] = value
    }
  }
  const spawnedAt = Date.now()
  const child = spawn(PACKAGED_EXE, [`--user-data-dir=${options.userDataDir}`, ...(options.args ?? [])], {
    env: { ...env, ...options.env },
    stdio: ['ignore', 'pipe', 'ignore']
  })
  let out = ''
  child.stdout?.on('data', (chunk: Buffer) => {
    out += chunk.toString('utf8')
  })
  const exited = new Promise<number | null>((resolveExit) => {
    child.once('exit', (code) => resolveExit(code))
    child.once('error', () => resolveExit(null))
  })
  return { child, pid: child.pid ?? -1, userDataDir: options.userDataDir, spawnedAt, stdout: () => out, exited }
}

/** Waits for the exit up to `ms`; true when the process ended in time. */
export async function exitsWithin(app: PackagedApp, ms: number): Promise<boolean> {
  const timeout = new Promise<'timeout'>((resolveTimeout) => setTimeout(() => resolveTimeout('timeout'), ms))
  return (await Promise.race([app.exited, timeout])) !== 'timeout'
}

/**
 * Closes the app like a user: `taskkill /PID` without /F sends WM_CLOSE, so `will-quit` runs and
 * writes its last log lines. Waits up to 10 s; if it is still there, kills it and returns false.
 */
export async function closePackaged(app: PackagedApp): Promise<boolean> {
  if (app.child.exitCode !== null) return true
  await run('taskkill', ['/PID', String(app.pid)]).catch(() => undefined)
  if (await exitsWithin(app, 10_000)) return true
  await run('taskkill', ['/PID', String(app.pid), '/F', '/T']).catch(() => undefined)
  await app.exited
  return false
}

/** `<userData>\BookReader\logs\main.log`, or '' while it doesn't exist. */
export async function packagedLog(userDataDir: string): Promise<string> {
  try {
    return await readFile(join(userDataDir, 'BookReader', 'logs', 'main.log'), 'utf8')
  } catch {
    return ''
  }
}

/** `lastBook` of `<userData>\BookReader\session.json`, or undefined. */
export async function packagedLastBook(userDataDir: string): Promise<{ path?: string } | undefined> {
  try {
    const text = await readFile(join(userDataDir, 'BookReader', 'session.json'), 'utf8')
    return (JSON.parse(text) as { lastBook?: { path?: string } | null }).lastBook ?? undefined
  } catch {
    return undefined
  }
}

/** Polls `check` every 100 ms until it returns a truthy value or `ms` passes (then returns it anyway). */
export async function waitUntil<T>(check: () => Promise<T>, ms = 10_000): Promise<T> {
  const end = Date.now() + ms
  let value = await check()
  while (!value && Date.now() < end) {
    await new Promise((resolveWait) => setTimeout(resolveWait, 100))
    value = await check()
  }
  return value
}

/** The exe's version resource: ProductName, FileDescription and ProductVersion (PowerShell). */
export async function versionInfo(
  exe: string
): Promise<{ ProductName: string; FileDescription: string; ProductVersion: string }> {
  const quoted = exe.replace(/'/g, "''")
  const { stdout } = await run('powershell', [
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    `(Get-Item -LiteralPath '${quoted}').VersionInfo | Select-Object ProductName, FileDescription, ProductVersion | ConvertTo-Json -Compress`
  ])
  return JSON.parse(stdout) as { ProductName: string; FileDescription: string; ProductVersion: string }
}

/** Every file and folder name under `dir`, recursively (full paths). */
export async function listTree(dir: string): Promise<string[]> {
  const out: string[] = []
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    out.push(path)
    if (entry.isDirectory()) out.push(...(await listTree(path)))
  }
  return out
}
