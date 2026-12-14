// The LIBRARY and DOWNLOADS rows of app Settings: book folder, backup, restore and
// keep sharing after download.
import { appSettings } from './settings.svelte'
import {
  LAST_BACKUP_KEY,
  applyManifest,
  backupFileName,
  buildManifest,
  parseManifest,
  unzipBackup,
  zipBackup,
  type RestoreSummary,
} from './backup'
import { getSetting, setSetting } from './db'
import { bookFiles, bookStore } from './files'
import { library } from './library.svelte'
import { nativeDownloads } from './native'
import { isNative } from './platform'
import { reading } from './reading.svelte'

const KEEP_SHARING_KEY = 'downloads.keepSharing'

export function restoreMessage(s: RestoreSummary): string {
  if (!s.added && !s.updated) return 'Restored settings. Your books were already here.'
  const parts: string[] = []
  if (s.added) parts.push(s.added === 1 ? '1 book' : `${s.added} books`)
  if (s.updated) parts.push(s.updated === 1 ? 'progress for 1 book' : `progress for ${s.updated} books`)
  return `Restored ${parts.join(' and ')}.`
}

class Storage {
  /** Picked book folder, e.g. "Documents/TReader", or null for app storage. */
  folder = $state<string | null>(null)
  lastBackupAt = $state<number | null>(null)
  keepSharing = $state(false)
  busy = $state<'folder' | 'backup' | 'restore' | null>(null)

  async load() {
    this.lastBackupAt = await getSetting<number | null>(LAST_BACKUP_KEY, null)
    this.keepSharing = await getSetting(KEEP_SHARING_KEY, false)
    if (isNative) this.folder = (await bookStore.info()).folder
  }

  private bookFileNames(): string[] {
    return library.all.filter((b) => !b.removedAt).map((b) => b.file)
  }

  private async run<T>(kind: NonNullable<Storage['busy']>, work: () => Promise<T>): Promise<T | undefined> {
    if (this.busy) return undefined
    this.busy = kind
    try {
      return await work()
    } finally {
      this.busy = null
    }
  }

  /** Native only. Returns false if the picker was cancelled. */
  changeFolder(): Promise<boolean | undefined> {
    return this.run('folder', async () => {
      const r = await bookStore.pickFolder({ names: this.bookFileNames() })
      if (r.cancelled) return false
      this.folder = r.folder ?? null
      return true
    })
  }

  useAppStorage(): Promise<void> {
    return this.run('folder', async () => {
      await bookStore.useAppStorage({ names: this.bookFileNames() })
      this.folder = null
    })
  }

  /** Returns false if cancelled. */
  backup(): Promise<boolean | undefined> {
    return this.run('backup', async () => {
      const manifest = await buildManifest()
      const names = manifest.books.map((b) => b.file)
      if (isNative) {
        const r = await bookStore.backup({ manifest: JSON.stringify(manifest), names, fileName: backupFileName() })
        if (r.cancelled) return false
      } else {
        const files = new Map<string, Uint8Array>()
        for (const n of names) if (await bookFiles.exists(n)) files.set(n, await bookFiles.read(n))
        download(new Blob([zipBackup(manifest, files) as BlobPart], { type: 'application/zip' }), backupFileName())
      }
      this.lastBackupAt = manifest.createdAt
      await setSetting(LAST_BACKUP_KEY, manifest.createdAt)
      return true
    })
  }

  /** Returns null if cancelled. Throws with a readable message for a bad file. */
  restore(): Promise<RestoreSummary | null | undefined> {
    return this.run('restore', async () => {
      let summary: RestoreSummary
      if (isNative) {
        const r = await bookStore.restore()
        if (r.cancelled || !r.manifest) return null
        summary = await applyManifest(parseManifest(r.manifest), (n) => bookFiles.exists(n))
      } else {
        const file = await pickOne('.zip,application/zip')
        if (!file) return null
        const { manifest, files } = unzipBackup(new Uint8Array(await file.arrayBuffer()))
        for (const [name, bytes] of files) if (!(await bookFiles.exists(name))) await bookFiles.write(name, bytes)
        summary = await applyManifest(manifest, (n) => bookFiles.exists(n))
      }
      await Promise.all([library.load(), reading.load(), appSettings.load(), this.load()])
      return summary
    })
  }

  async setKeepSharing(on: boolean) {
    this.keepSharing = on
    await setSetting(KEEP_SHARING_KEY, on)
    if (isNative) await nativeDownloads.setKeepSharing({ on })
  }
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.style.display = 'none'
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

function pickOne(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.style.display = 'none'
    input.addEventListener('change', () => {
      const f = input.files?.[0] ?? null
      input.remove()
      resolve(f)
    })
    input.addEventListener('cancel', () => {
      input.remove()
      resolve(null)
    })
    document.body.append(input)
    input.click()
  })
}

export const storage = new Storage()
