import { describe, expect, it } from 'vitest'
import { launchEnv } from './launch-env.mjs'

describe('launchEnv', () => {
  it('removes the dev-server, test-mode and run-as-node variables and keeps the rest', () => {
    const env = {
      PATH: 'C:\\Windows',
      ELECTRON_RENDERER_URL: 'http://localhost:5173',
      BOOK_READER_E2E: '1',
      ELECTRON_RUN_AS_NODE: '1'
    }
    expect(launchEnv(env)).toEqual({ PATH: 'C:\\Windows' })
  })

  it('matches names case-insensitively, as Windows does', () => {
    expect(launchEnv({ electron_renderer_url: 'http://x', Book_Reader_E2E: '1' })).toEqual({})
  })

  it('does not change the env it was given', () => {
    const env = { BOOK_READER_E2E: '1' }
    launchEnv(env)
    expect(env).toEqual({ BOOK_READER_E2E: '1' })
  })
})
