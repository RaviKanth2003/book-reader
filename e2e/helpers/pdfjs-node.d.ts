// Types for the function of scripts/lib/pdfjs-node.mjs that e2e helpers use.
declare module '*/pdfjs-node.mjs' {
  export function openPdf(data: Uint8Array): Promise<{
    numPages: number
    fingerprints: Array<string | null>
    cleanup?: () => Promise<void>
    /** F-027: the document's metadata (XMP and Info), and destroy. */
    getMetadata(): Promise<{ info?: { Title?: unknown }; metadata?: { get(name: string): unknown } | null }>
    destroy?: () => Promise<void>
    /** F-013: PDF.js's outline (null when there is none) and its destination lookups. */
    getOutline(): Promise<Array<{ title?: string; dest?: unknown; url?: string | null; items?: unknown[] }> | null>
    getDestination(id: string): Promise<unknown[] | null>
    getPageIndex(ref: { num: number; gen: number }): Promise<number>
    /** F-025: only what the link helper reads. */
    getPage(pageNumber: number): Promise<{
      view: number[]
      getAnnotations(): Promise<Array<{ subtype?: string; rect?: number[]; url?: string; dest?: unknown }>>
    }>
  }>
}
