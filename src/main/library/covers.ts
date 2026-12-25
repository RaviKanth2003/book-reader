// The cover cache (F-011): `covers\<book key>.<size>-<floor(mtimeMs)>.webp`. A new stamp (the
// file was replaced or changed) is a new name, so a stale cover is never shown; saving a cover
// deletes that key's other covers. Pure apart from the injected file system.
//
//   save(key, stamp, bytes): mkdir ─► write <name>.tmp ─► rename to <name> ─► rm <key>.*.webp / .tmp
import { join } from 'node:path'

export const MAX_COVER_BYTES = 512 * 1024

/** `<size>-<whole milliseconds of mtime>`, computed by main from its own stat. */
export const coverStamp = (stat: { size: number; mtimeMs: number }): string =>
  `${stat.size}-${Math.floor(stat.mtimeMs)}`

export const coverFileName = (key: string, stamp: string): string => `${key}.${stamp}.webp`

/** A Uint8Array of at most MAX_COVER_BYTES starting with 'RIFF' at 0 and 'WEBP' at 8. */
export function isWebp(bytes: unknown): bytes is Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12 || bytes.length > MAX_COVER_BYTES) return false
  const riff = [0x52, 0x49, 0x46, 0x46]
  const webp = [0x57, 0x45, 0x42, 0x50]
  return riff.every((byte, i) => bytes[i] === byte) && webp.every((byte, i) => bytes[8 + i] === byte)
}

/** The node:fs/promises subset the cache uses. */
export interface CoversFs {
  mkdir(path: string, options: { recursive: true }): Promise<unknown>
  readdir(path: string): Promise<string[]>
  readFile(path: string): Promise<Uint8Array>
  writeFile(path: string, data: Uint8Array): Promise<unknown>
  rename(from: string, to: string): Promise<unknown>
  rm(path: string, options: { force: true }): Promise<unknown>
}

export interface Covers {
  /** The file names in the folder (empty when it doesn't exist yet). */
  cached(): Promise<Set<string>>
  read(key: string, stamp: string): Promise<Uint8Array | null>
  /** F-062: the key's saved cover whatever its stamp (its file is gone); saving keeps only one. */
  readLatest(key: string): Promise<Uint8Array | null>
  /** Never throws for I/O: the first failure per session logs one line, later ones are silent. */
  save(key: string, stamp: string, bytes: Uint8Array): Promise<void>
}

/** An fs error's code; never its message, which holds the path. */
function errorCode(error: unknown): string {
  const code = error instanceof Error && 'code' in error ? error.code : undefined
  return typeof code === 'string' && /^[A-Z0-9_]{1,32}$/.test(code) ? code : 'write-error'
}

export function createCovers(deps: { dir: string; fs: CoversFs; log: (line: string) => void }): Covers {
  const { dir, fs, log } = deps
  let failureLogged = false

  const readFile = async (name: string): Promise<Uint8Array | null> => {
    try {
      const bytes = await fs.readFile(join(dir, name))
      return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    } catch {
      return null
    }
  }

  return {
    async cached() {
      try {
        return new Set(await fs.readdir(dir))
      } catch {
        return new Set()
      }
    },

    read: (key, stamp) => readFile(coverFileName(key, stamp)),

    async readLatest(key) {
      try {
        const name = (await fs.readdir(dir)).find((file) => file.startsWith(`${key}.`) && file.endsWith('.webp'))
        return name === undefined ? null : await readFile(name)
      } catch {
        return null
      }
    },

    async save(key, stamp, bytes) {
      const name = coverFileName(key, stamp)
      const temp = `${name}.tmp`
      try {
        await fs.mkdir(dir, { recursive: true })
        await fs.writeFile(join(dir, temp), bytes)
        await fs.rename(join(dir, temp), join(dir, name))
        const stale = (await fs.readdir(dir)).filter(
          (file) => file !== name && file.startsWith(`${key}.`) && (file.endsWith('.webp') || file.endsWith('.tmp'))
        )
        for (const file of stale) await fs.rm(join(dir, file), { force: true })
      } catch (error) {
        if (!failureLogged) {
          failureLogged = true
          log(`[library] covers can't be written: ${errorCode(error)}`)
        }
      }
    }
  }
}
