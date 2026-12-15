// Downloads: direct http(s) links and magnet links (torrents run natively in a foreground service).
// Finished books go straight into the library and leave this list.
import { db, type DownloadRecord } from './db'
import { library } from './library.svelte'
import { parseLink } from './links'
import { nativeDownloads, readNativeFile } from './native'
import { isNative } from './platform'
import { storage } from './storage.svelte'
import { toast } from './toast.svelte'

export class Downloads {
  items = $state<DownloadRecord[]>([])
  private started = false

  /** Items that need the user: failed ones. */
  get attention(): number {
    return this.items.filter((d) => d.status === 'failed').length
  }

  async init() {
    if (this.started) return
    this.started = true
    this.items = (await (await db()).getAll('downloads')).sort((a, b) => a.createdAt - b.createdAt)
    if (isNative) {
      await nativeDownloads.addListener('progress', ({ id, received, total, title, books }) =>
        this.progress(id, total > 0 ? received / total : 0, title, books),
      )
      await nativeDownloads.addListener('file', ({ id, path, name }) =>
        this.inOrder(id, () => this.importEarly(id, path, name)),
      )
      await nativeDownloads.addListener('done', ({ id, path, name, files }) =>
        this.inOrder(id, () => this.finishNative(id, files ?? (path && name ? [{ path, name }] : []))),
      )
      await nativeDownloads.addListener('error', ({ id, message }) => void this.fail(id, message))
    }
    // Downloads cut off by the app closing start again.
    for (const d of this.items) if (d.status === 'running' || d.status === 'queued') void this.run(d)
  }

  /** Torrents report their real name and book count once the metadata arrives; keep them. */
  private async progress(id: string, progress: number, title?: string, books?: number) {
    const d = this.items.find((x) => x.id === id)
    if (!d) return
    const rename = !!title && title !== d.title
    const counted = !!books && books !== d.books
    const patch: Partial<DownloadRecord> = { status: 'running', progress }
    if (rename) patch.title = title
    if (counted) patch.books = books
    await this.patch(id, patch, rename || counted)
  }

  /** Books a torrent has already delivered, for the final message. */
  private early = new Map<string, { title: string; duplicate: boolean }[]>()
  private queues = new Map<string, Promise<void>>()

  /** Run one download's events one after another, so cleanup never races an import. */
  private inOrder(id: string, work: () => Promise<void>) {
    const next = (this.queues.get(id) ?? Promise.resolve()).then(work, work)
    this.queues.set(id, next.catch(() => {}))
  }

  /** A torrent with several books hands each one over as soon as it is complete. */
  private async importEarly(id: string, path: string, name: string) {
    try {
      const r = await library.importFile(await readNativeFile(path, name))
      if (!('book' in r)) return
      const list = this.early.get(id) ?? []
      list.push({ title: r.book.title, duplicate: r.status === 'duplicate' })
      this.early.set(id, list)
      const d = this.items.find((x) => x.id === id)
      if (d) await this.patch(id, { added: (d.added ?? 0) + 1 })
    } catch {
      // The final step reports anything that went wrong.
    }
  }

  private async save(d: DownloadRecord) {
    await (await db()).put('downloads', $state.snapshot(d) as DownloadRecord)
  }

  private async patch(id: string, p: Partial<DownloadRecord>, persist = true) {
    const i = this.items.findIndex((d) => d.id === id)
    if (i < 0) return
    this.items[i] = { ...this.items[i], ...p }
    if (persist) await this.save(this.items[i])
  }

  /** Add a magnet or http(s) link. Returns false if it isn't one. */
  async add(url: string): Promise<boolean> {
    const info = parseLink(url)
    if (!info) return false
    const existing = this.items.find((d) => d.url === info.url)
    if (existing) {
      if (existing.status === 'failed') await this.retry(existing.id)
      return true
    }
    const d: DownloadRecord = {
      id: crypto.randomUUID(),
      kind: info.kind,
      url: info.url,
      title: info.title,
      status: 'queued',
      progress: 0,
      createdAt: Date.now(),
    }
    this.items.push(d)
    await this.save(d)
    void this.run(d)
    return true
  }

  async retry(id: string) {
    const d = this.items.find((x) => x.id === id)
    if (!d) return
    this.early.delete(id)
    await this.patch(id, { status: 'queued', progress: 0, error: undefined, added: 0 })
    void this.run(d)
  }

  async remove(id: string) {
    const d = this.items.find((x) => x.id === id)
    if (!d) return
    await (await db()).delete('downloads', id)
    this.items = this.items.filter((x) => x.id !== id)
    if (isNative) await nativeDownloads.cancel({ id })
  }

  private async run(d: DownloadRecord) {
    if (d.kind === 'magnet' && !isNative) {
      await this.fail(d.id, 'Torrents need the Android app')
      return
    }
    await this.patch(d.id, { status: 'running' })
    if (isNative) await nativeDownloads.start({ id: d.id, url: d.url, title: d.title, keepSharing: storage.keepSharing })
    else await this.fetchInBrowser(d)
  }

  /** Web build only (and the UI tests): fetch, subject to CORS. */
  private async fetchInBrowser(d: DownloadRecord) {
    try {
      const res = await fetch(d.url)
      if (!res.ok) throw new Error(`Server error ${res.status}`)
      const total = Number(res.headers.get('content-length')) || 0
      const reader = res.body!.getReader()
      const chunks: Uint8Array[] = []
      let received = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.length
        if (total) await this.patch(d.id, { progress: received / total }, false)
      }
      const name = new URL(d.url).pathname.split('/').pop() || 'book'
      await this.finish(d.id, new File(chunks as BlobPart[], decodeURIComponent(name)))
    } catch (e) {
      await this.fail(d.id, e instanceof TypeError ? 'Download failed' : String((e as Error).message ?? e))
    }
  }

  /** A direct link brings one file; a torrent brings every book it holds. */
  private async finishNative(id: string, files: { path: string; name: string }[]) {
    try {
      const read: File[] = []
      for (const f of files) read.push(await readNativeFile(f.path, f.name))
      await this.finish(id, read)
    } catch {
      await this.fail(id, 'Download failed')
    } finally {
      void nativeDownloads.remove({ id })
    }
  }

  private async finish(id: string, files: File | File[]) {
    const results = await library.importFiles(Array.isArray(files) ? files : [files])
    const books = [
      ...(this.early.get(id) ?? []),
      ...results.flatMap((r) => ('book' in r ? [{ title: r.book.title, duplicate: r.status === 'duplicate' }] : [])),
    ]
    this.early.delete(id)
    if (!books.length) {
      await this.fail(id, 'No valid book file')
      return
    }
    this.items = this.items.filter((x) => x.id !== id)
    await (await db()).delete('downloads', id)
    toast.show(finishedMessage(books))
  }

  private async fail(id: string, message: string) {
    await this.patch(id, { status: 'failed', error: message })
  }
}

/** "Emma is in your library." or "3 books are in your library." */
export function finishedMessage(books: { title: string; duplicate: boolean }[]): string {
  if (books.length === 1) {
    const [b] = books
    return b.duplicate ? `${b.title} is already in your library.` : `${b.title} is in your library.`
  }
  const added = books.filter((b) => !b.duplicate).length
  const dupes = books.length - added
  if (!added) return `All ${dupes} books are already in your library.`
  const head = added === 1 ? '1 book is in your library.' : `${added} books are in your library.`
  return dupes ? `${head} ${dupes} ${dupes === 1 ? 'was' : 'were'} already there.` : head
}

export const downloads = new Downloads()
