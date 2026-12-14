// Drives a foliate-js <foliate-view> for one open book.
import { foliateUrl } from '../bookmeta'
import type { BookRecord } from '../db'
import { bookFiles } from '../files'
import {
  buildChapters,
  chapterAt,
  flattenToc,
  sectionStarts,
  type Chapter,
  type TocEntry,
} from './chapters'

interface Relocate {
  fraction?: number
  section?: { current: number; total: number }
  location?: { current: number; next: number; total: number }
  tocItem?: { label?: string; href?: string } | null
  cfi?: string
  range?: Range | null
}

interface FoliateSection {
  id: string | number
  size?: number
  linear?: string
}

interface FoliateBook {
  sections: FoliateSection[]
  toc?: { label?: string; href?: string; subitems?: unknown[] }[]
  splitTOCHref?: (href: string) => Promise<[string | number, unknown] | null> | [string | number, unknown] | null
  resolveHref?: (href: string) => Promise<{ index: number }> | { index: number }
  dir?: string
}

export interface FoliateView extends HTMLElement {
  book: FoliateBook
  isFixedLayout: boolean
  renderer: HTMLElement & {
    setStyles?: (css: string) => void
    next: () => Promise<void>
    prev: () => Promise<void>
  }
  open(file: File): Promise<void>
  init(opts: { lastLocation?: string; showTextStart?: boolean }): Promise<void>
  goTo(target: string | number): Promise<unknown>
  goToFraction(f: number): Promise<void>
  goLeft(): Promise<void>
  goRight(): Promise<void>
  next(): Promise<void>
  prev(): Promise<void>
  close(): void
  search(opts: { query: string }): AsyncGenerator<unknown>
  clearSearch(): void
}

export interface SearchHit {
  cfi: string
  chapter: string
  pre: string
  match: string
  post: string
}

export interface Place {
  cfi: string
  fraction: number
  page: number
  total: number
  chapter: string
  excerpt: string
}

export class ReaderSession {
  loading = $state(true)
  error = $state<string | null>(null)
  page = $state(1)
  total = $state(1)
  fraction = $state(0)
  chapterLabel = $state('')
  chapters = $state<Chapter[]>([])
  fixed = $state(false)
  cfi = $state('')

  view: FoliateView | null = null
  private starts: number[] = []
  private range: Range | null = null
  private listeners: Array<(p: Place) => void> = []
  private loadListeners: Array<(doc: Document) => void> = []

  onRelocate(fn: (p: Place) => void) {
    this.listeners.push(fn)
  }

  onLoad(fn: (doc: Document) => void) {
    this.loadListeners.push(fn)
  }

  async open(container: HTMLElement, book: BookRecord) {
    try {
      await import(/* @vite-ignore */ foliateUrl('view.js'))
      const bytes = await bookFiles.read(book.file)
      const file = new File([bytes as Uint8Array<ArrayBuffer>], `book.${book.format}`)
      const view = document.createElement('foliate-view') as FoliateView
      view.style.display = 'block'
      view.style.width = '100%'
      view.style.height = '100%'
      container.append(view)
      this.view = view
      view.addEventListener('relocate', (e) => this.handleRelocate((e as CustomEvent<Relocate>).detail))
      view.addEventListener('load', (e) => {
        const { doc } = (e as CustomEvent<{ doc: Document }>).detail
        for (const fn of this.loadListeners) fn(doc)
      })
      await view.open(file)
      this.fixed = view.isFixedLayout
      await this.buildChapters(view.book)
      await view.init({ lastLocation: book.position, showTextStart: !book.position && !this.fixed })
      this.loading = false
    } catch (e) {
      console.error('open failed', e)
      this.error = "Can't open this book."
      this.loading = false
    }
  }

  private async buildChapters(book: FoliateBook) {
    const { starts, total } = sectionStarts(book.sections, this.fixed)
    this.starts = starts
    this.total = total
    const ids = book.sections.map((s) => s.id)
    const entries: TocEntry[] = []
    for (const e of flattenToc(book.toc as never)) {
      let index = -1
      try {
        if (book.splitTOCHref) {
          const split = await book.splitTOCHref(e.href)
          if (split) index = ids.indexOf(split[0])
        } else if (book.resolveHref) {
          index = (await book.resolveHref(e.href)).index
        }
      } catch {
        // Unresolvable entry.
      }
      entries.push({ ...e, index })
    }
    this.chapters = buildChapters(entries, starts, total)
  }

  private handleRelocate(d: Relocate) {
    this.range = d.range ?? null
    this.fraction = d.fraction ?? 0
    this.cfi = d.cfi ?? ''
    if (this.fixed && d.section) {
      this.page = d.section.current + 1
      this.total = d.section.total
    } else if (d.location) {
      this.total = Math.max(1, d.location.total)
      this.page = Math.min(this.total, d.location.current + 1)
    }
    this.chapterLabel = d.tocItem?.label?.trim() || chapterAt(this.chapters, this.page)?.label || ''
    const place = this.place()
    for (const fn of this.listeners) fn(place)
  }

  place(): Place {
    return {
      cfi: this.cfi,
      fraction: this.fraction,
      page: this.page,
      total: this.total,
      chapter: this.chapterLabel,
      excerpt: this.excerpt(),
    }
  }

  excerpt(max = 180): string {
    const text = (this.range?.toString() ?? '').replace(/\s+/g, ' ').trim()
    return text.length > max ? text.slice(0, max).replace(/\s\S*$/, '') + '…' : text
  }

  get currentChapter(): Chapter | undefined {
    return chapterAt(this.chapters, this.page)
  }

  setStyles(css: string) {
    this.view?.renderer?.setStyles?.(css)
  }

  setRendererAttr(name: string, value: string | null) {
    const r = this.view?.renderer
    if (!r) return
    if (value === null) r.removeAttribute(name)
    else r.setAttribute(name, value)
  }

  next() {
    return this.view?.next()
  }

  prev() {
    return this.view?.prev()
  }

  async goToPage(page: number) {
    if (!this.view) return
    const p = Math.max(1, Math.min(this.total, Math.round(page)))
    if (this.fixed) await this.view.goTo(p - 1)
    else await this.view.goToFraction((p - 1) / this.total)
  }

  async goTo(target: string) {
    await this.view?.goTo(target)
  }

  async goToChapter(c: Chapter) {
    if (!this.view) return
    if (this.fixed) await this.view.goTo(c.index)
    else await this.view.goTo(c.href)
  }

  private searchRun = 0

  /** Search the whole book, reporting hits as they are found. Returns false if superseded. */
  async search(query: string, onHits: (hits: SearchHit[]) => void, max = 200): Promise<boolean> {
    const run = ++this.searchRun
    this.view?.clearSearch()
    if (!this.view || !query.trim()) return true
    let count = 0
    for await (const r of this.view.search({ query })) {
      if (run !== this.searchRun) return false
      if (r === 'done') break
      const res = r as { label?: string; subitems?: { cfi: string; excerpt: { pre: string; match: string; post: string } }[] }
      if (!res.subitems) continue
      const hits = res.subitems.map((x) => ({ cfi: x.cfi, chapter: res.label ?? '', ...x.excerpt }))
      count += hits.length
      onHits(hits)
      if (count >= max) break
    }
    return run === this.searchRun
  }

  clearSearch() {
    this.searchRun++
    this.view?.clearSearch()
  }

  destroy() {
    this.view?.close()
    this.view?.remove()
    this.view = null
  }
}
