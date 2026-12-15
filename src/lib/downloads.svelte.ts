// Downloads: direct http(s) links and magnet links (torrents run natively in a foreground service).
// Finished books go straight into the library. Direct links then leave this list; finished
// torrents stay in a Finished section so they can be synced again (fetching only missing books).
import { db, type Delivered, type DownloadRecord } from './db'
import { library, type ImportResult } from './library.svelte'
import { parseLink } from './links'
import { nativeDownloads, readNativeFile } from './native'
import { isNative } from './platform'
import { storage } from './storage.svelte'
import { toast } from './toast.svelte'

export class Downloads {
  items = $state<DownloadRecord[]>([])
  private started = false

  /** Downloads still going or failed. */
  get active(): DownloadRecord[] {
    return this.items.filter((d) => d.status !== 'done')
  }

  /** Finished torrents, newest first. */
  get finished(): DownloadRecord[] {
    return this.items.filter((d) => d.status === 'done').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
  }

  /** How many of a torrent's books are in the library now. */
  inLibrary(d: DownloadRecord): number {
    return inLibrary(d.delivered, onShelf)
  }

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
      await nativeDownloads.addListener('file', (f) => this.inOrder(f.id, () => this.importEarly(f.id, f)))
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
    // Progress comes often; only touch the screen when it visibly moves.
    if (!rename && !counted && d.status === 'running' && !visiblyMoved(d.progress, progress)) return
    const patch: Partial<DownloadRecord> = { status: 'running', progress }
    if (rename) patch.title = title
    if (counted) patch.books = books
    await this.patch(id, patch, rename || counted)
  }

  /** Every download's events run one at a time, so imports never pile up or race cleanup. */
  private queue: Promise<void> = Promise.resolve()

  private inOrder(_id: string, work: () => Promise<void>) {
    this.queue = this.queue.then(work, work).catch(() => {})
  }

  /** Books delivered by the current run of each download, for its final message. */
  private thisRun = new Map<string, Delivered[]>()

  /** Note a book a download put in the library (once per download, and once per run). */
  private async delivered(id: string, r: ImportResult, source?: string) {
    if (!('book' in r)) return
    const duplicate = r.status === 'duplicate'
    this.thisRun.set(id, deliver(this.thisRun.get(id), r.book.id, duplicate))
    const d = this.items.find((x) => x.id === id)
    if (!d) return
    const delivered = deliver(d.delivered, r.book.id, duplicate, source)
    if (delivered !== d.delivered) await this.patch(id, { delivered })
  }

  /** A torrent with several books hands each one over as soon as it is complete. */
  private async importEarly(id: string, f: { path: string; name: string; source?: string }) {
    try {
      await this.delivered(id, await library.importFile(await readNativeFile(f.path, f.name)), f.source)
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
      if (existing.status === 'done') await this.sync(existing.id)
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
    // Books it already delivered stay counted, so a retry never counts them twice.
    await this.patch(id, { status: 'queued', progress: 0, error: undefined })
    void this.run(d)
  }

  /** Fetch a finished torrent again, but only the books that aren't in the library now. */
  async sync(id: string) {
    const d = this.items.find((x) => x.id === id)
    if (!d || d.status !== 'done') return
    if (d.books && this.inLibrary(d) >= d.books) {
      toast.show(d.books === 1 ? 'The book is already in your library.' : `All ${d.books} books are already in your library.`)
      return
    }
    await this.patch(id, { status: 'queued', progress: 0, error: undefined })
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
    this.thisRun.delete(d.id)
    await this.patch(d.id, { status: 'running' })
    if (!isNative) return this.fetchInBrowser(d)
    // Books already in the library aren't fetched again (after a restart, a retry or a sync).
    const current = this.items.find((x) => x.id === d.id) ?? d
    const skip = d.kind === 'magnet' ? skipSources(current.delivered, onShelf) : []
    await nativeDownloads.start({ id: d.id, url: d.url, title: current.title, keepSharing: storage.keepSharing, skip })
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
  private async finishNative(id: string, files: { path: string; name: string; source?: string }[]) {
    try {
      const read: File[] = []
      for (const f of files) read.push(await readNativeFile(f.path, f.name))
      await this.finish(id, read, files.map((f) => f.source))
    } catch {
      await this.fail(id, 'Download failed')
    } finally {
      void nativeDownloads.remove({ id })
    }
  }

  private async finish(id: string, files: File | File[], sources: (string | undefined)[] = []) {
    const results = await library.importFiles(Array.isArray(files) ? files : [files])
    for (const [i, r] of results.entries()) await this.delivered(id, r, sources[i])
    const d = this.items.find((x) => x.id === id)
    const run = this.thisRun.get(id) ?? []
    this.thisRun.delete(id)
    const books = run.map((b) => ({ title: library.get(b.id)?.title ?? 'The book', duplicate: b.duplicate }))
    if (d?.kind === 'magnet' && d.delivered?.length) {
      // Torrents stay listed under Finished, so they can be synced later.
      await this.patch(id, { status: 'done', progress: 1, finishedAt: Date.now() })
      toast.show(books.length ? finishedMessage(books) : 'Every book is already in your library.')
      return
    }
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

/**
 * Add a book to a download's delivered list once. A resumed or retried torrent hands the same
 * files over again; they count once, and keep the first answer to "was it there before?".
 */
export function deliver(list: Delivered[] | undefined, id: string, duplicate: boolean, source?: string): Delivered[] {
  const current = list ?? []
  const i = current.findIndex((b) => b.id === id)
  if (i < 0) return [...current, source ? { id, duplicate, source } : { id, duplicate }]
  // Learn where an older entry came from, so a later sync can skip it.
  if (source && !current[i].source) return current.map((b, j) => (j === i ? { ...b, source } : b))
  return current
}

/** True when the book is on the shelf (not removed). */
const onShelf = (id: string) => {
  const b = library.get(id)
  return !!b && !b.removedAt
}

/** How many delivered books are still in the library. */
export function inLibrary(list: Delivered[] | undefined, has: (id: string) => boolean): number {
  return (list ?? []).filter((b) => has(b.id)).length
}

/** Paths inside the torrent of books the library still has, so a sync skips them. */
export function skipSources(list: Delivered[] | undefined, has: (id: string) => boolean): string[] {
  return (list ?? []).flatMap((b) => (b.source && has(b.id) ? [b.source] : []))
}

/** Whether progress moved enough (half a percent, or finished) to be worth showing. */
export function visiblyMoved(before: number, after: number): boolean {
  return after >= 1 || Math.abs(after - before) >= 0.005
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
