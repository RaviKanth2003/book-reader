// The one side dock of the four panels (contents, highlights, bookmarks, search). Docked beside the
// page at the right; below 900 px it lies over the page (ADV-07). F-063: the Margin look moves it to
// the left (styles.css, `[data-dock]`).
export const DOCK_CLASSES =
  'relative w-80 shrink-0 overflow-hidden border-l border-border bg-surface max-[899px]:absolute max-[899px]:inset-y-0 max-[899px]:right-0 max-[899px]:z-20 max-[899px]:max-w-full max-[899px]:shadow-page'
