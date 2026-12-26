// Wires the library service (F-011) to the real file system, the app's saved settings, the
// `covers\` folder and F-007's book key. Everything with logic lives in the files it imports.
import { lstat, mkdir, readdir, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises'
import type { BookAccess } from '../book-access'
import type { BookStates } from '../book-state'
import { nodeBookFs } from '../book-files'
import { bookKey, bookKeyFromNormalized, normalizeBookPath } from '../highlights/book-key'
import type { Log } from '../log'
import type { SettingsFile } from '../saved/app-files'
import type { SavedFile } from '../saved/saved-file'
import type { TitlesFile } from '../saved/titles-file'
import { createCovers, type CoversFs } from './covers'
import { createLibrary, type Library } from './library'
import type { ScanFs } from './library-scan'

export { LibraryRefusal, type Library } from './library'

const nodeScanFs: ScanFs = {
  realpath: (path) => realpath(path),
  readdir: (path) => readdir(path),
  lstat: (path) => lstat(path)
}

const nodeCoversFs: CoversFs = {
  mkdir: (path, options) => mkdir(path, options),
  readdir: (path) => readdir(path),
  readFile: (path) => readFile(path),
  writeFile: (path, data) => writeFile(path, data),
  rename: (from, to) => rename(from, to),
  rm: (path, options) => rm(path, options)
}

/** No realpath: a scanned path is already real, and a network path must not be touched (F-062). */
const noRealpath = (path: string): string => path

export function createAppLibrary(deps: {
  settings: SavedFile<SettingsFile>
  /** F-012: the Recent list and its paths. */
  recent: Pick<BookStates, 'recent' | 'recentPaths' | 'positions' | 'markOpened' | 'openedThisSession'>
  coversDir: string
  /** F-027: titles.json, in its own storage folder. */
  titles: SavedFile<TitlesFile>
  access: BookAccess
  chooseFolder(): Promise<string | null>
  notify(message: string): void
  log: Log
}): Library {
  const { log } = deps
  return createLibrary({
    settings: deps.settings,
    covers: createCovers({ dir: deps.coversDir, fs: nodeCoversFs, log: (line) => log.warn(line) }),
    titles: deps.titles,
    scanFs: nodeScanFs,
    bookFs: nodeBookFs,
    access: deps.access,
    bookKey: (path) => bookKey(path),
    scanKeyOf: (realPath) => bookKeyFromNormalized(normalizeBookPath(realPath, noRealpath)),
    recent: () => deps.recent.recent(),
    positions: (keys) => deps.recent.positions(keys),
    extraPaths: () => deps.recent.recentPaths(),
    openedThisSession: (path) => deps.recent.openedThisSession(path),
    onOpen: (path) => deps.recent.markOpened(path),
    networkKey: (path) => bookKeyFromNormalized(normalizeBookPath(path, noRealpath)),
    chooseFolder: deps.chooseFolder,
    notify: deps.notify,
    log,
    now: () => performance.now()
  })
}
