// The library: book records plus their files. Imports hash each file so the same
// book imported again keeps its progress and bookmarks, even after removal.
import { books, getSetting, setSetting, type BookRecord } from './db'
import { bookFiles } from './files'
import { detectFormat, looksLike, sha256Hex, titleFromFileName } from './formats'
import { readExtras, readMeta, type BookExtras, type BookMeta } from './bookmeta'

export type ImportResult =
  | { status: 'added' | 'restored' | 'duplicate'; book: BookRecord }
  | { status: 'unsupported' | 'failed'; name: string; error?: string }

export interface LibraryDeps {
  readMeta: (file: File) => Promise<BookMeta>
  readExtras: (file: File) => Promise<BookExtras>
  files: Pick<typeof bookFiles, 'write' | 'remove' | 'exists' | 'read'>
  now: () => number
}

const defaultDeps: LibraryDeps = { readMeta, readExtras, files: bookFiles, now: () => Date.now() }

export const DEMO_BOOKS = ['demo/pride-and-prejudice.epub', 'demo/tell-tale-heart.pdf']
const DEMO_SEEDED = 'library.demoSeeded'

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timed out')), ms))])

const recency = (b: BookRecord) => b.openedAt ?? b.addedAt

export class Library {
  all = $state<BookRecord[]>([])
  loaded = $state(false)
  busy = $state(0)

  constructor(private deps: LibraryDeps = defaultDeps) {}

  /** Books on the shelf, most recently opened or added first. */
  get visible(): BookRecord[] {
    return this.all.filter((b) => !b.removedAt).sort((a, b) => recency(b) - recency(a))
  }

  /** The book for the "continue reading" card. */
  get current(): BookRecord | undefined {
    return this.visible
      .filter((b) => b.openedAt && !b.finished)
      .sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0))[0]
  }

  async load() {
    this.all = await books.all()
    this.loaded = true
  }

  get(id: string) {
    return this.all.find((b) => b.id === id)
  }

  private async save(b: BookRecord) {
    await books.put($state.snapshot(b) as BookRecord)
    const i = this.all.findIndex((x) => x.id === b.id)
    if (i >= 0) this.all[i] = b
    else this.all.push(b)
  }

  async update(id: string, patch: Partial<BookRecord>) {
    const b = this.get(id)
    if (b) await this.save({ ...$state.snapshot(b), ...patch } as BookRecord)
  }

  async importFile(file: File, extra: Partial<BookRecord> = {}): Promise<ImportResult> {
    this.busy++
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const format = detectFormat(file.name, bytes)
      if (!format || !looksLike(format, bytes)) return { status: 'unsupported', name: file.name }
      const id = await sha256Hex(bytes)
      const name = `${id}.${format}`
      const existing = await books.get(id)
      if (existing && !existing.removedAt && (await this.deps.files.exists(name))) {
        return { status: 'duplicate', book: existing }
      }
      await this.deps.files.write(name, bytes)
      if (existing) {
        const restored = { ...existing, removedAt: undefined, addedAt: this.deps.now(), ...extra }
        await this.save(restored)
        return { status: 'restored', book: restored }
      }
      let meta: BookMeta = { title: '', author: '', description: '', series: '' }
      try {
        meta = await withTimeout(this.deps.readMeta(new File([bytes], file.name, { type: file.type })), 20_000)
      } catch (e) {
        console.warn('Could not read metadata', file.name, e)
      }
      const book: BookRecord = {
        id,
        title: meta.title || titleFromFileName(file.name),
        author: meta.author,
        format,
        size: bytes.length,
        file: name,
        cover: meta.cover,
        description: meta.description,
        series: meta.series,
        seriesIndex: meta.seriesIndex,
        addedAt: this.deps.now(),
        progress: 0,
        ...extra,
      }
      await this.save(book)
      return { status: 'added', book }
    } catch (e) {
      return { status: 'failed', name: file.name, error: String(e) }
    } finally {
      this.busy--
    }
  }

  async importFiles(files: Iterable<File>): Promise<ImportResult[]> {
    const out: ImportResult[] = []
    for (const f of files) out.push(await this.importFile(f))
    return out
  }

  /** The book's summary, read from its file the first time for books added before summaries were kept. */
  async description(id: string): Promise<string> {
    await this.extras(id)
    return this.get(id)?.description ?? ''
  }

  /** Read the summary and series of a book added before they were kept (once). */
  async extras(id: string) {
    const b = this.get(id)
    if (!b || (b.description !== undefined && b.series !== undefined)) return
    let found: BookExtras
    try {
      const bytes = await this.deps.files.read(b.file)
      found = await withTimeout(this.deps.readExtras(new File([bytes as BlobPart], b.file)), 20_000)
    } catch (e) {
      console.warn('Could not read details', b.file, e)
      return
    }
    // Keep anything already set (e.g. typed in by hand).
    const patch: Partial<BookRecord> = {}
    if (b.description === undefined) patch.description = found.description
    if (b.series === undefined) Object.assign(patch, { series: found.series, seriesIndex: found.seriesIndex })
    await this.update(id, patch)
  }

  /** The details as the book file has them, for "Reset to the file's details". */
  async fileDetails(id: string): Promise<BookMeta | undefined> {
    const b = this.get(id)
    if (!b) return undefined
    const bytes = await this.deps.files.read(b.file)
    return withTimeout(this.deps.readMeta(new File([bytes as BlobPart], b.file)), 20_000)
  }

  /** Fill in series and summaries for older books, one at a time, in the background. */
  async backfill() {
    for (const b of this.visible) {
      if (b.series !== undefined && b.description !== undefined) continue
      await this.extras(b.id)
      await new Promise((r) => setTimeout(r, 50))
    }
  }

  /** Take a book off the shelf and delete its file. Progress and bookmarks are kept. */
  async remove(id: string) {
    const b = this.get(id)
    if (!b) return
    await this.deps.files.remove(b.file)
    await this.update(id, { removedAt: this.deps.now() })
  }

  async setFinished(id: string, finished: boolean) {
    await this.update(id, finished ? { finished: true, progress: 1, finishedAt: Date.now() } : { finished: false, finishedAt: undefined })
  }

  /** Add the bundled demo books (or bring them back if removed). */
  async addDemoBooks(fetcher: typeof fetch = fetch) {
    for (const path of DEMO_BOOKS) {
      const res = await fetcher(new URL(path, document.baseURI).href)
      if (!res.ok) continue
      const name = path.split('/').pop()!
      await this.importFile(new File([await res.blob()], name), { demo: true })
    }
    await setSetting(DEMO_SEEDED, true)
  }

  /** First launch: add the demo books once. */
  async seedDemoBooksOnce() {
    if (await getSetting(DEMO_SEEDED, false)) return
    await this.addDemoBooks()
  }
}

export const library = new Library()
