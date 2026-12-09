// Helpers for F-018's e2e: read and change the TEST registry root with reg.exe (absolute path,
// no shell). Never touches HKCU\Software\Classes.
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const REG = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'reg.exe')

/** The test root the app uses in test mode (spec AC-5). */
export const TEST_ROOT = 'HKCU\\Software\\BookReaderTest\\Classes'
/** Deleted after each test: the parent of the test root. */
const TEST_PARENT = 'HKCU\\Software\\BookReaderTest'

export interface RegValue {
  type: string
  data: string
}

async function reg(args: string[]): Promise<{ code: number; stdout: string }> {
  try {
    const { stdout } = await run(REG, args, { windowsHide: true, shell: false })
    return { code: 0, stdout }
  } catch (error) {
    const failure = error as { code?: number; stdout?: string }
    return { code: typeof failure.code === 'number' ? failure.code : 1, stdout: failure.stdout ?? '' }
  }
}

/** The values directly in `key` (`(Default)` for the default value), or null if the key is missing. */
export async function regValues(key: string): Promise<Record<string, RegValue> | null> {
  const { code, stdout } = await reg(['query', key])
  if (code !== 0) return null
  const values: Record<string, RegValue> = {}
  for (const line of stdout.split(/\r?\n/)) {
    const match = /^ {4}(.+?) {4}(REG_[A-Z_]+)(?: {4}(.*))?$/.exec(line)
    if (match === null) continue
    const type = match[2] as string
    let data = match[3] ?? ''
    // reg.exe writes an "empty" REG_NONE value as one NUL character (2 bytes) and `reg query`
    // prints it as hex zeros ("0000"). Both mean empty, so only all-zero data counts as empty.
    if (type === 'REG_NONE' && /^(?:00)+$/.test(data)) data = ''
    values[match[1] as string] = { type, data }
  }
  return values
}

/** True when the key exists (with any values). */
export async function regKeyExists(key: string): Promise<boolean> {
  return (await regValues(key)) !== null
}

/** `reg add` of an empty REG_NONE value (another program's entry). */
export async function regAddNone(key: string, name: string): Promise<void> {
  const { code } = await reg(['add', key, '/v', name, '/t', 'REG_NONE', '/f'])
  if (code !== 0) throw new Error(`reg add ${key} failed`)
}

/** `reg add` of the default value of a key, as REG_SZ. */
export async function regAddDefault(key: string, data: string): Promise<void> {
  const { code } = await reg(['add', key, '/ve', '/t', 'REG_SZ', '/d', data, '/f'])
  if (code !== 0) throw new Error(`reg add ${key} failed`)
}

/** Removes the whole test root (HKCU\Software\BookReaderTest); a missing key is fine. */
export async function deleteTestRegistry(): Promise<void> {
  await reg(['delete', TEST_PARENT, '/f'])
}
