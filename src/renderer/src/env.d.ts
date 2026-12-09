import type { BookReaderE2EApi, BookReaderTestHook, RenderHarnessApi } from '../../shared/e2e'
import type { BookReaderApi, LinkQuestionApi } from '../../shared/ipc'

declare global {
  /** F-018: package.json's version, set at build time (electron.vite.config.ts `define`). */
  const __APP_VERSION__: string
  interface Window {
    /** The typed API exposed by the preload script. */
    bookReader: BookReaderApi
    /** Test-only file reader; exists only when the app runs with BOOK_READER_E2E=1 (F-002). */
    bookReaderE2E?: BookReaderE2EApi
    /** The render harness's API; exists only on the harness page, under e2e tests (F-002). */
    __renderHarness?: RenderHarnessApi
    /** The open-book test hook; exists only when the app runs with BOOK_READER_E2E=1 (F-001). */
    __bookReaderTest?: BookReaderTestHook
    /** F-028: the link question's API; exists only in the link question's own view. */
    linkQuestion?: LinkQuestionApi
  }
}
