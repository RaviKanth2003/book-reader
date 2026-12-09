// Helpers for F-027's e2e: titles.json, PDFs with a chosen metadata title, and the title the app
// should show for a real book (read with PDF.js in Node, then the same rule the app uses).
import { PDFDocument } from '@cantoo/pdf-lib'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { storageFolder } from './launch'

export interface TitleEntry {
  stamp: string
  title: string | null
}

/** `<storage dir>\titles\titles.json` as an object, or null while it doesn't exist or isn't JSON. */
export async function readTitlesFile(
  userDataDir: string
): Promise<{ titles: Record<string, TitleEntry>; schemaVersion?: number } | null> {
  try {
    const text = await readFile(join(storageFolder(userDataDir), 'titles', 'titles.json'), 'utf8')
    return JSON.parse(text) as { titles: Record<string, TitleEntry>; schemaVersion?: number }
  } catch {
    return null
  }
}

/** The raw bytes of titles.json (null while it doesn't exist), to compare before and after. */
export async function readTitlesBytes(userDataDir: string): Promise<Buffer | null> {
  try {
    return await readFile(join(storageFolder(userDataDir), 'titles', 'titles.json'))
  } catch {
    return null
  }
}

/**
 * Writes a one-page PDF at `path` with `title` as its Info Title (null: no Title at all), the
 * page text being `label` so each copy is a different file.
 */
export async function makeTitledPdf(path: string, title: string | null, label = 'x'): Promise<void> {
  const doc = await PDFDocument.create({ updateMetadata: false })
  const page = doc.addPage([300, 400])
  page.drawText(label.slice(0, 40), { x: 20, y: 200, size: 20 })
  if (title !== null) doc.setTitle(title, { showInWindowTitleBar: false })
  await writeFile(path, await doc.save())
}

/** A new temporary folder with a titled PDF `name` inside; returns both and a cleanup. */
export async function titledPdfInTemp(
  name: string,
  title: string | null
): Promise<{ dir: string; path: string; remove(): Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), 'book-reader-title-'))
  const path = join(dir, name)
  await makeTitledPdf(path, title, name)
  return { dir, path, remove: () => rm(dir, { recursive: true, force: true }) }
}

/** The raw metadata title of a PDF as PDF.js reads it (XMP dc:title, else Info Title), or null. */
export async function metaTitleOf(path: string): Promise<string | null> {
  const { openPdf } = await import('../../scripts/lib/pdfjs-node.mjs')
  const doc = await openPdf(await readFile(path))
  try {
    const meta = await doc.getMetadata()
    const xmp = meta.metadata?.get('dc:title')
    if (typeof xmp === 'string') return xmp
    const info = meta.info?.Title
    return typeof info === 'string' ? info : null
  } finally {
    await doc.destroy?.()
  }
}

/** The title the app shows for the book at `path`: the real metadata through the app's rule. */
export async function expectedTitleOf(path: string): Promise<string> {
  // loaded when needed, so a spec that never asks for it doesn't depend on the module at load time
  const { displayTitle } = await import('../../src/renderer/src/lib/book-title')
  return displayTitle(await metaTitleOf(path), basename(path))
}

/** The window title the app shows while `path` is open. */
export async function expectedWindowTitle(path: string): Promise<string> {
  return `${await expectedTitleOf(path)} — Book Reader`
}
