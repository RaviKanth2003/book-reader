// What a Recent card shows about reading progress (F-012). Pure.

/** The percentage read, rounded and clamped to 0-100; 0 when the page count is unknown. */
export const progressPercent = (page: number, pageCount: number): number =>
  pageCount < 1 ? 0 : Math.min(100, Math.max(0, Math.round((page / pageCount) * 100)))

/** "Page 120 of 190"; null when the page count is unknown. */
export const pageOfLabel = (page: number, pageCount: number): string | null =>
  pageCount < 1 ? null : `Page ${page} of ${pageCount}`
