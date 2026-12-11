// F-036: IndexFs over node:fs (the real file; tests use a fake).
import { open } from 'node:fs/promises'
import type { IndexFs } from './index-file'

export const nodeIndexFs: IndexFs = {
  open: async (path) => {
    const file = await open(path, 'r')
    try {
      const { size } = await file.stat()
      return {
        size,
        read: async (offset, length) => {
          const buffer = new Uint8Array(length)
          const { bytesRead } = await file.read(buffer, 0, length, offset)
          return bytesRead === length ? buffer : buffer.subarray(0, bytesRead)
        },
        close: () => file.close()
      }
    } catch (error) {
      await file.close().catch(() => undefined)
      throw error
    }
  }
}
