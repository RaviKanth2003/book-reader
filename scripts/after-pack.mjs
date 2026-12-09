// F-018: electron-builder's afterPack hook. Stamps build/icon.ico and the version info into
// `Book Reader.exe` with the npm `rcedit` package (its own bundled rcedit-x64.exe, no download).
// electron-builder's own stamping is off (`win.signAndEditExecutable: false`) because it would
// download winCodeSign. Runs before the fuses are flipped, so the fuse wire is written last.
import { readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { rcedit } from 'rcedit'

const root = fileURLToPath(new URL('..', import.meta.url))

/** @param {{ appOutDir: string, packager: { appInfo: { productFilename: string } } }} context */
export default async function afterPack(context) {
  const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const name = pkg.productName
  const exeName = `${context.packager.appInfo.productFilename}.exe`
  await rcedit(join(context.appOutDir, exeName), {
    icon: join(root, 'build', 'icon.ico'),
    'product-version': pkg.version,
    'file-version': pkg.version,
    'version-string': {
      ProductName: name,
      CompanyName: name,
      LegalCopyright: `Copyright (C) ${new Date().getFullYear()} ${name}`,
      FileDescription: name,
      InternalName: name,
      OriginalFilename: exeName
    }
  })
  // electron-builder only deletes Electron's default_app.asar for a downloaded Electron, not for
  // `electronDist`. It is never loaded while app.asar exists, so drop it from the folder.
  await rm(join(context.appOutDir, 'resources', 'default_app.asar'), { force: true })
}
