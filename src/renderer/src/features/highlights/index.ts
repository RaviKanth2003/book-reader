// Highlights (F-007 store, F-008 text highlighter, F-009 area highlighter): the app's store and
// actions, and the layers the book view mounts on each page.
export {
  clearDomSelection,
  highlightAction,
  highlightDeleter,
  highlightsStore,
  setHighlightsLoadDelay,
  setHighlightStepHandler,
  failNextHighlightsLoad,
  startSelectionWatch,
  useHighlights
} from './app-highlights'
export { areaSelection } from './area-selection'
export { AreaTool } from './area-tool'
export { FloatingButtons } from './floating-buttons'
export { HighlightLayer } from './highlight-layer'
export { MarginSlips } from './margin-slips'
export { TextLayer } from './text-layer'
export { useNoteForm } from './use-note-form'
export { highlightBoxes, ocrLayerBoxes, textRangeBoxes } from './text-range'
