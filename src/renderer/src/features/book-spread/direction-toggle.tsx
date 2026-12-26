// Changing the reading direction (F-003, D12): changes the open book and saves the choice for it
// (F-021).
import { warn } from '../../app-log'
import { readingDirectionStore } from '../../stores/reading-direction-store'
import { createDirectionSetter } from './set-book-direction'

export const setBookDirection = createDirectionSetter({
  store: readingDirectionStore,
  save: (bookKey, direction) => window.bookReader.setBookDirection(bookKey, direction),
  warn
})

