// F-050: the Notebook's part of the test hook (`window.__bookReaderTest.notebookState()` and friends).
import type { BookReaderTestHook } from '../../../../shared/e2e'
import type { NotebookStore } from '../../stores/notebook-store'
import { notebookItems } from './notebook-rows'

type NotebookHook = Pick<BookReaderTestHook, 'notebookState' | 'notebookRows' | 'setNotebookDelay' | 'failNextNotebookLoad'>

export function notebookTestHook(
  store: NotebookStore,
  setDelay: (ms: number) => void,
  failNext: (reason?: string) => void
): NotebookHook {
  return {
    notebookState: () => {
      const { status, result } = store.getState()
      const books = result?.books ?? []
      return {
        status,
        books: books.length,
        rows: books.reduce((sum, book) => sum + book.rows.length, 0),
        unreadable: result?.unreadable ?? 0,
        truncated: result?.truncated ?? null
      }
    },
    notebookRows: () => {
      const { result } = store.getState()
      if (result === null) return []
      const out: ReturnType<BookReaderTestHook['notebookRows']> = []
      for (const item of notebookItems(result)) {
        if (item.kind === 'row') {
          out.push({
            bookTitle: item.bookTitle,
            pageText: item.pageText,
            text: item.row.text,
            note: item.row.note,
            color: item.row.color
          })
        }
      }
      return out
    },
    setNotebookDelay: setDelay,
    failNextNotebookLoad: failNext
  }
}

