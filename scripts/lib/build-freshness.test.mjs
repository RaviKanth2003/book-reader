import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { buildProblem } from './build-freshness.mjs'

const OUT = ['main/index.js', 'preload/index.js', 'preload/link-dialog.js', 'renderer/index.html', 'renderer/link-dialog.html']
let root

function file(path, seconds) {
  const full = join(root, path)
  mkdirSync(dirname(full), { recursive: true })
  writeFileSync(full, '')
  utimesSync(full, seconds, seconds)
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'book-reader-freshness-'))
  file('src/main/index.ts', 1000)
  for (const path of OUT) file(`out/${path}`, 2000)
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

test('a complete build newer than the source is fine; a newer unit test does not matter', () => {
  file('src/main/index.test.ts', 3000)
  expect(buildProblem(root)).toBeUndefined()
})

test('a missing output file is a problem', () => {
  rmSync(join(root, 'out/preload/link-dialog.js'))
  expect(buildProblem(root)).toContain('link-dialog.js')
})

test('source newer than the build is a problem', () => {
  file('src/main/index.ts', 3000)
  expect(buildProblem(root)).toContain('index.ts')
})
