// Types for the parts of scripts/lib/*.mjs that F-008's e2e helpers read.
declare module '*/fixture-spec.mjs' {
  export interface HighlightTextLine {
    page: number
    text: string
    x: number
    baseline: number
    /** [x1, y1, x2, y2] in unrotated PDF user space. */
    box: [number, number, number, number]
  }
  export interface HighlightTextSentence {
    text: string
    lines: HighlightTextLine[]
  }
  export const HIGHLIGHT_TEXT: {
    pages: number
    size: [number, number]
    fontSize: number
    rotatedPage: number
    sentences: { S1: HighlightTextSentence; S2: HighlightTextSentence; S3: HighlightTextSentence; S4: HighlightTextSentence }
  }
}
declare module '*/synthetic-text.mjs' {
  export function hebrewHeading(n: number): string
}

// F-018: the pure helpers of the packaged smoke test.
declare module '*/packaged-checks.mjs' {
  export function readFuseWire(exe: Buffer): Record<
    | 'runAsNode'
    | 'enableNodeOptionsEnvironmentVariable'
    | 'enableNodeCliInspectArguments'
    | 'enableEmbeddedAsarIntegrityValidation'
    | 'onlyLoadAppFromAsar',
    boolean
  >
  export function asarFileList(asar: Buffer): string[]
  export function parseLogTime(line: string): number
}
