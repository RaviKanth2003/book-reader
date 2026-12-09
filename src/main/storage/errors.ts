/** A save to a file that was loaded read-only (newer version, or a failed migration). */
export class StorageReadOnlyError extends Error {
  readonly file: string
  constructor(file: string) {
    super(`${file} is read-only; changes to it aren't saved.`)
    this.name = 'StorageReadOnlyError'
    this.file = file
  }
}

/** Every save attempt failed. `cause` holds the last file-system error. */
export class StorageSaveError extends Error {
  readonly file: string
  constructor(file: string, cause: unknown) {
    super(`Couldn't save ${file}.`, { cause })
    this.name = 'StorageSaveError'
    this.file = file
  }
}

/**
 * A storage name that doesn't match `^[a-z0-9-]+$` (it could point outside the app's folder), or
 * a Windows device name such as `nul` or `com1`.
 */
export class InvalidStorageNameError extends Error {
  readonly storageName: unknown
  constructor(storageName: unknown) {
    super(`Invalid storage name: ${JSON.stringify(storageName) ?? String(storageName)}`)
    this.name = 'InvalidStorageNameError'
    this.storageName = storageName
  }
}

/** `save` was called for a name that was never loaded, so its version and read-only state are unknown. */
export class StorageNotLoadedError extends Error {
  readonly file: string
  constructor(file: string) {
    super(`${file} must be loaded before it is saved.`)
    this.name = 'StorageNotLoadedError'
    this.file = file
  }
}
