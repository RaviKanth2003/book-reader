// F-039: the bookmarks panel's id and the ref of the button that opens it (the rail's).
import { createRef } from 'react'

export const BOOKMARKS_PANEL_ID = 'bookmarks-panel'

/** Escape in the panel closes it and gives this the focus. */
export const bookmarksButtonRef = createRef<HTMLButtonElement>()

